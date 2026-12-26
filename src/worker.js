import { unzipSync } from "fflate";
import { jsonResponse } from "./http-response.js";
import { httpError, logEvent, safeErrorSummary } from "./logging.js";

export { ContainerProxy } from "@cloudflare/containers";
export { PannesContainer } from "./container.js";

import { archiveBinDatabase } from "./archive-bin-storage.js";
import { archiveHealthCutoffs, summarizeArchiveCompleteness } from "./archive-health.js";
import {
  archiveSummaryFreshnessProblem,
  archiveSummaryHealthFindings,
  archiveSummaryIncoherences,
  archiveWindow,
  isUsableArchiveSummary,
  municipalArchiveLatestRow,
} from "./archive-summary.js";
import { fetchContainerRequest } from "./container-proxy.js";
import { D1_RESOURCE_COOLDOWN_MS, retryD1Operation, waitForD1 } from "./d1-retry.js";
import {
  clamp,
  distanceMeters,
  durableHistoryNearbyResponse,
  durableHydroResponse,
  durableNearbyResponse,
  latestRows,
  latestRowsForVersion,
  numberParam,
} from "./durable-read-handlers.js";
import { evaluateIngestionHealth } from "./ingestion-health.js";
import {
  assignPolygonToTerritories,
  compareHydroPolygonIds,
  normalizePolygonRow,
  parseHydroPolygonId,
  pointInGeometry,
  simplifyTerritoryCoverage,
  territoryFromFeature,
} from "./municipal-archive.js";
import { isOperationalRequest, runtimeEndpointRequiresOperationToken } from "./runtime-policy.js";
import {
  cleanupUsageEvidence,
  usageCollectionResponse,
  usageEvidenceResponse,
} from "./usage-evidence.js";
import { workerRouteForPath } from "./worker-routing.js";

const HYDRO_CRONS = new Set([
  "7,22,37,52 * * * *",
  "7,37 * * * *", // Accept events queued by Cloudflare before the trigger update propagated.
]);
const MAINTENANCE_CRONS = new Set(["43 * * * *"]);
const DISCLOSURE_CRONS = new Set(["0 10 */14 * *", "13 10 */14 * *"]);
const DISCLOSURE_BATCH_SIZE = 1;
const DISCLOSURE_RUN_BUDGET_MS = 90_000;
const DISCLOSURE_FETCH_TIMEOUT_MS = 45_000;
const DISCLOSURE_PARSE_TIMEOUT_MS = 60_000;
const DISCLOSURE_SOURCE_DEFER_MS = 24 * 60 * 60 * 1000;
const CONTAINER_INSTANCE_NAME = "web-v043-runtime-hotfix";
const ADMIN_TERRITORY_LAYER_URL =
  "https://servicescarto.mern.gouv.qc.ca/pes/rest/services/Territoire/SDA_WMS/MapServer/2/query";
const ADMIN_TERRITORY_SOURCE_LAYER = "donnees_quebec_sda_municipalite";
const ADMIN_TERRITORY_DISPLAY_MIN_WEIGHT = 0.00000002;
const GEOCODE_CACHE_RETENTION_DAYS = 30;
const MUNICIPAL_ARCHIVE_SUMMARY_REFRESH_MS = 24 * 60 * 60 * 1000;

export default {
  async fetch(request, env) {
    try {
      return await handleFetch(request, env);
    } catch (error) {
      logEvent("request_failed", { level: "ERROR", error });
      throw new Error("request_failed");
    }
  },

  async scheduled(controller, env, ctx) {
    const safeJob = (promise) =>
      promise.catch((error) => {
        logEvent("job_failed", { level: "ERROR", error });
        throw new Error("scheduled_job_failed");
      });
    if (DISCLOSURE_CRONS.has(controller.cron)) ctx.waitUntil(safeJob(runDisclosureSchedule(env)));
    else if (MAINTENANCE_CRONS.has(controller.cron))
      ctx.waitUntil(safeJob(runMaintenanceSchedule(env)));
    else if (HYDRO_CRONS.has(controller.cron)) ctx.waitUntil(safeJob(runHydroSchedule(env)));
    else logEvent("unknown_cron", { level: "ERROR" });
  },
};

async function handleFetch(request, env) {
  const url = new URL(request.url);
  if (url.protocol === "http:" || url.hostname === "www.pannes.ca") {
    url.protocol = "https:";
    url.hostname = "pannes.ca";
    return Response.redirect(url.toString(), 308);
  }
  const route = workerRouteForPath(url.pathname);
  if (route === "blocked") return new Response("Not found", { status: 404 });
  if (route === "ingestion_health") env = { ...env, DB: await archiveBinDatabase(env.DB) };
  if (route === "cost_health") {
    if (!operationalRequest(request, env)) return new Response("Not found", { status: 404 });
    return costHealthResponse({ ...env, DB: await archiveBinDatabase(env.DB) });
  }
  if (route === "usage_evidence") {
    return usageEvidenceResponse(env.DB, { authorized: operationalRequest(request, env) });
  }
  if (route === "usage_collection") return usageCollectionResponse(request, env.DB);
  if (route === "ingestion_health") return ingestionHealthResponse(env);
  if (route === "durable_hydro") return durableHydroResponse(env);
  if (route === "durable_status") {
    if (!operationalRequest(request, env)) {
      return new Response("Not found", { status: 404 });
    }
    return durableStatusResponse({ ...env, DB: await archiveBinDatabase(env.DB) });
  }
  if (route === "durable_nearby") return durableNearbyResponse(request, env);
  if (route === "durable_history_nearby") return durableHistoryNearbyResponse(request, env);
  if (route === "durable_runtime") return durableRuntimeResponse(request, env);
  if (isLowCostMode(env)) return lowCostContainerResponse();
  return fetchContainerRequest(request, env, CONTAINER_INSTANCE_NAME);
}

function operationalRequest(request, env) {
  return isOperationalRequest(request, env.PANNES_OPERATION_TOKEN);
}

function isLowCostMode(env) {
  return env.PANNES_LOW_COST_MODE === "1";
}

function lowCostContainerResponse() {
  return new Response("Public container routes are temporarily paused.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "retry-after": "300",
      "x-pannes-runtime": "worker-low-cost",
    },
  });
}

async function runHydroSchedule(env) {
  env = { ...env, DB: await archiveBinDatabase(env.DB) };
  const started = new Date().toISOString();
  const run = await recordRunStarted(env.DB, "hydro_changed", started);
  const summary = {
    archive_bin_schema: env.DB.archiveBinGeneration,
    d1: null,
    container: null,
    municipal_archive: null,
    archive_health: null,
    geocode_cache: null,
    usage_evidence: null,
    errors: [],
  };
  try {
    const versions = await currentFeedVersionMap(env.DB);
    summary.container = {
      status: 200,
      body: await callContainerJsonPost(
        env,
        "/cron/hydro/durable-fetch",
        { versions },
        { timeoutMs: 90_000 },
      ),
    };
    summary.d1 = await syncHydroFromContainerResult(env, summary.container);
  } catch (error) {
    summary.errors.push({ step: "container_hydro_sync", error: safeErrorSummary(error) });
  }
  if (summary.d1?.some((source) => source.source === "bis" && source.changed)) {
    try {
      summary.municipal_archive = await runMunicipalArchiveBackfill(env, {
        limit: 500,
        preferStoredCursor: true,
        refreshSummary: false,
      });
    } catch (error) {
      summary.errors.push({ step: "municipal_archive", error: safeErrorSummary(error) });
    }
  } else {
    summary.municipal_archive = { skipped: "hydro_bis_unchanged" };
  }
  const status = summary.errors.length ? "error" : "ok";
  if (summary.errors.length)
    logEvent("job_failed", {
      level: "ERROR",
      job_name: "hydro_changed",
      run_id: run.meta.last_row_id,
      error_count: summary.errors.length,
    });
  await recordRunFinished(env.DB, run.meta.last_row_id, status, summary);
  if (
    !(await storeRuntimeSummary(env.DB, "hydro_schedule", { status, ...summary }, started, {
      retryOverload: true,
    }))
  )
    logEvent("summary_publication_failed", {
      level: "ERROR",
      operation: "hydro_schedule",
      run_id: run.meta.last_row_id,
    });
}

async function runMaintenanceSchedule(env) {
  env = { ...env, DB: await archiveBinDatabase(env.DB) };
  const started = new Date().toISOString();
  const run = await recordRunStarted(env.DB, "maintenance", started);
  const summary = {
    archive_health: null,
    derived_hydro_feed_history: null,
    municipal_archive: null,
    geocode_cache: null,
    usage_evidence: null,
    ingestion_health: null,
    errors: [],
  };
  try {
    summary.archive_health = await cleanupIngestionRuns(env.DB);
  } catch (error) {
    summary.archive_health = { error: safeErrorSummary(error) };
    summary.errors.push({ step: "archive_health", error: safeErrorSummary(error) });
    logEvent("maintenance_step_failed", {
      level: "ERROR",
      operation: "archive_health",
      run_id: run.meta.last_row_id,
      error,
    });
  }
  try {
    summary.derived_hydro_feed_history = await cleanupDerivedHydroFeedHistory(env.DB);
  } catch (error) {
    summary.derived_hydro_feed_history = { error: safeErrorSummary(error) };
    summary.errors.push({
      step: "derived_hydro_feed_history",
      error: safeErrorSummary(error),
    });
    logEvent("maintenance_step_failed", {
      level: "ERROR",
      operation: "derived_hydro_feed_history",
      run_id: run.meta.last_row_id,
      error,
    });
  }
  try {
    summary.municipal_archive = await runMunicipalArchiveBackfill(env, {
      limit: 500,
      preferStoredCursor: true,
    });
  } catch (error) {
    summary.municipal_archive = { error: safeErrorSummary(error) };
    summary.errors.push({ step: "municipal_archive", error: safeErrorSummary(error) });
    logEvent("maintenance_step_failed", {
      level: "ERROR",
      operation: "municipal_archive",
      run_id: run.meta.last_row_id,
      error,
    });
  }
  try {
    if (await shouldRunDailyMaintenance(env.DB, "geocode_cache_last_cleanup_at", started)) {
      summary.geocode_cache = await cleanupGeocodeCache(env.DB);
      await setBuildState(env.DB, "geocode_cache_last_cleanup_at", started);
    } else {
      summary.geocode_cache = { skipped: "daily_cleanup_not_due" };
    }
  } catch (error) {
    summary.geocode_cache = { error: safeErrorSummary(error) };
    summary.errors.push({ step: "geocode_cache", error: safeErrorSummary(error) });
    logEvent("maintenance_step_failed", {
      level: "ERROR",
      operation: "geocode_cache",
      run_id: run.meta.last_row_id,
      error,
    });
  }
  try {
    if (await shouldRunDailyMaintenance(env.DB, "usage_evidence_last_cleanup_at", started)) {
      summary.usage_evidence = await cleanupUsageEvidence(env.DB);
      await setBuildState(env.DB, "usage_evidence_last_cleanup_at", started);
    } else {
      summary.usage_evidence = { skipped: "daily_cleanup_not_due" };
    }
  } catch (error) {
    summary.usage_evidence = { error: safeErrorSummary(error) };
    summary.errors.push({ step: "usage_evidence", error: safeErrorSummary(error) });
    logEvent("maintenance_step_failed", {
      level: "ERROR",
      operation: "usage_evidence",
      run_id: run.meta.last_row_id,
      error,
    });
  }
  try {
    summary.ingestion_health = await reportIngestionHealth(env);
  } catch (error) {
    summary.ingestion_health = { error: safeErrorSummary(error) };
    summary.errors.push({ step: "ingestion_health", error: safeErrorSummary(error) });
  }
  const status = summary.errors.length ? "error" : "ok";
  if (summary.errors.length)
    logEvent("job_failed", {
      level: "ERROR",
      job_name: "maintenance",
      run_id: run.meta.last_row_id,
      error_count: summary.errors.length,
    });
  await recordRunFinished(env.DB, run.meta.last_row_id, status, summary);
  if (
    !(await storeRuntimeSummary(env.DB, "maintenance_schedule", { status, ...summary }, started, {
      retryOverload: true,
    }))
  )
    logEvent("summary_publication_failed", {
      level: "ERROR",
      operation: "maintenance_schedule",
      run_id: run.meta.last_row_id,
    });
}

// A single failed run is noise; a sustained stall is an incident. Evaluate the
// same health the public probe reports and emit one structured, greppable line
// so Cloudflare log filters / Logpush can alert on it. Ingestion previously
// failed on its scheduled cadence for five days without surfacing anywhere.
async function reportIngestionHealth(env) {
  try {
    const health = await readIngestionHealth(env.DB);
    if (health.healthy) return health;
    logEvent("ingestion_unhealthy", {
      level: "ERROR",
      snapshot_age_minutes: health.snapshot_age_minutes,
      consecutive_failures: health.consecutive_failures,
      error_count: health.problems.length,
    });
    return health;
  } catch (error) {
    logEvent("health_check_failed", { level: "ERROR", operation: "ingestion_health", error });
    throw error;
  }
}

async function currentFeedVersionMap(db) {
  const rows = await db.prepare("SELECT source, version FROM feed_versions").all();
  return Object.fromEntries((rows.results || []).map((row) => [row.source, row.version]));
}

async function syncHydroFromContainerResult(env, containerResult) {
  if (containerResult?.status !== 200) {
    throw new Error(`container hydro returned HTTP ${containerResult?.status ?? "unknown"}`);
  }
  const body = containerResult.body || {};
  if (Array.isArray(body.errors) && body.errors.length) {
    throw new Error(`container hydro errors: ${JSON.stringify(body.errors)}`);
  }
  const snapshots = body.snapshots || [];
  const results = [];
  for (const sourceInfo of body.sources || []) {
    results.push(await syncHydroSourceFromContainer(env, sourceInfo, snapshots));
  }
  return results;
}

async function syncHydroSourceFromContainer(env, sourceInfo, snapshots) {
  const checkedAt = new Date().toISOString();
  const source = sourceInfo.source;
  const version = sourceInfo.version;
  if (!source || !version) return { source, version, changed: false, skipped: "missing_version" };
  if (!sourceInfo.changed) {
    await upsertFeedVersion(env.DB, source, version, checkedAt);
    return { source, version, changed: false };
  }

  const relevantSnapshots = snapshots.filter(
    (snapshot) =>
      snapshot.version === version &&
      [`${source}version`, `${source}markers`, `${source}poly`].includes(snapshot.source_type),
  );
  const markerSnapshot = relevantSnapshots.find(
    (snapshot) => snapshot.source_type === `${source}markers`,
  );
  const polySnapshot = relevantSnapshots.find(
    (snapshot) => snapshot.source_type === `${source}poly`,
  );
  if (!markerSnapshot) {
    throw new Error(`container hydro summary did not include ${source} marker snapshot`);
  }

  let markerPayload = null;
  let polyPayload = null;
  for (const snapshot of relevantSnapshots) {
    const payload = await fetchContainerRawSnapshot(env, snapshot);
    await storeSnapshot(
      env,
      snapshot.source_type,
      snapshot.version,
      payload,
      snapshotExtension(snapshot.source_type),
    );
    if (snapshot.source_type === `${source}markers`) markerPayload = payload;
    if (snapshot.source_type === `${source}poly`) polyPayload = payload;
  }

  if (!markerPayload) throw new Error(`container hydro did not provide ${source} marker payload`);
  if (!polySnapshot || !polyPayload)
    throw new Error(`container hydro summary did not include ${source} polygon payload`);
  const count =
    source === "bis"
      ? await ingestBisMarkers(env.DB, version, decodeUtf8(markerPayload.bytes), checkedAt)
      : await ingestAipMarkers(env.DB, version, decodeUtf8(markerPayload.bytes), checkedAt);
  const polygonCount = await ingestHydroPolygons(
    env.DB,
    `${source}poly`,
    version,
    polyPayload.bytes,
    checkedAt,
  );
  await upsertFeedVersion(env.DB, source, version, checkedAt);
  await storeRuntimeSummary(
    env.DB,
    `hydro_source:${source}`,
    { source, version, records: count, polygons: polygonCount },
    checkedAt,
  );
  return { source, version, changed: true, records: count, polygons: polygonCount };
}

async function fetchContainerRawSnapshot(env, snapshot) {
  const container = env.PANNES_CONTAINER.getByName(CONTAINER_INSTANCE_NAME);
  const url = new URL("https://pannes.ca/internal/raw-snapshot");
  url.searchParams.set("source_type", snapshot.source_type);
  url.searchParams.set("source_version", snapshot.version);
  const response = await container.fetch(
    new Request(url, {
      headers: {
        Accept: "*/*",
        "X-Cloudflare-Internal": "1",
      },
    }),
  );
  if (!response.ok) {
    throw httpError(response.status);
  }
  return {
    bytes: await response.arrayBuffer(),
    status: response.status,
    contentType:
      response.headers.get("content-type") || snapshot.content_type || "application/octet-stream",
  };
}

function snapshotExtension(sourceType) {
  return sourceType.endsWith("poly") ? "kmz" : "json";
}

async function callContainerJson(env, path) {
  const container = env.PANNES_CONTAINER.getByName(CONTAINER_INSTANCE_NAME);
  const response = await container.fetch(
    new Request(`https://pannes.ca${path}`, {
      headers: {
        Accept: "application/json",
        "X-Cloudflare-Internal": "1",
      },
    }),
  );
  const text = await response.text();
  if (!response.ok) {
    throw httpError(response.status);
  }
  return JSON.parse(text);
}

async function callContainerJsonPost(env, path, payload, { timeoutMs } = {}) {
  const container = env.PANNES_CONTAINER.getByName(CONTAINER_INSTANCE_NAME);
  const controller = timeoutMs ? new AbortController() : null;
  const timeoutId = timeoutMs
    ? setTimeout(() => controller.abort(`timed out after ${timeoutMs}ms`), timeoutMs)
    : null;
  try {
    const response = await container.fetch(
      new Request(`https://pannes.ca${path}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-Cloudflare-Scheduled": "1",
        },
        body: JSON.stringify(payload),
        signal: controller?.signal,
      }),
    );
    const text = await response.text();
    if (!response.ok) {
      throw httpError(response.status);
    }
    return JSON.parse(text);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function callContainerBytesPost(
  env,
  path,
  payload,
  { sourceKey, contentType, timeoutMs } = {},
) {
  const container = env.PANNES_CONTAINER.getByName(CONTAINER_INSTANCE_NAME);
  const controller = timeoutMs ? new AbortController() : null;
  const timeoutId = timeoutMs
    ? setTimeout(() => controller.abort(`timed out after ${timeoutMs}ms`), timeoutMs)
    : null;
  try {
    const response = await container.fetch(
      new Request(`https://pannes.ca${path}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": contentType || "application/octet-stream",
          "X-Cloudflare-Scheduled": "1",
          "X-Disclosure-Source-Key": sourceKey || "",
        },
        body: payload,
        signal: controller?.signal,
      }),
    );
    const text = await response.text();
    if (!response.ok) {
      throw httpError(response.status);
    }
    return JSON.parse(text);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function runDisclosureSchedule(env) {
  await runDisclosureBatchJob(env, {
    jobName: "disclosures",
    batchSize: DISCLOSURE_BATCH_SIZE,
    budgetMs: DISCLOSURE_RUN_BUDGET_MS,
  });
}

async function runDisclosureBatchJob(
  env,
  { jobName, batchSize, budgetMs, maxBatches = Number.POSITIVE_INFINITY },
) {
  const started = new Date().toISOString();
  const run = await recordRunStarted(env.DB, jobName, started);
  const summary = {
    archives: [],
    parses: [],
    total_sources: 0,
    total_events: 0,
    total_errors: 0,
  };
  try {
    const deadline = Date.now() + budgetMs;
    const attemptedArchives = new Set();
    const attemptedParses = new Set();
    while (Date.now() < deadline && summary.archives.length + summary.parses.length < maxBatches) {
      let didWork = false;
      const archiveSources = (await dueDisclosureArchiveSources(env.DB, 100)).filter(
        (source) => !attemptedArchives.has(source.source_key),
      );
      archiveSources.splice(batchSize);
      for (const source of archiveSources) {
        attemptedArchives.add(source.source_key);
        await markDisclosureSourceAttempt(env.DB, [source.source_key]);
        try {
          const archived = await archiveDisclosureSource(env, source);
          summary.archives.push(archived);
        } catch (error) {
          const errorText = safeErrorSummary(error);
          await markDisclosureSourceError(env.DB, [source.source_key], errorText);
          summary.archives.push({
            source_key: source.source_key,
            dai_number: source.dai_number,
            error: errorText,
          });
          summary.total_errors += 1;
        }
        didWork = true;
        if (Date.now() >= deadline) break;
      }

      if (Date.now() >= deadline) break;

      const parseSources = (await dueDisclosureParseSources(env.DB, 100)).filter(
        (source) => !attemptedParses.has(source.source_key),
      );
      parseSources.splice(batchSize);
      for (const source of parseSources) {
        attemptedParses.add(source.source_key);
        await markDisclosureParseAttempt(env.DB, [source.source_key]);
        try {
          const parsed = await parseDisclosureSource(env, source);
          summary.parses.push(parsed);
          summary.total_sources += parsed.d1.sources;
          summary.total_events += parsed.d1.events;
          summary.total_errors += parsed.d1.source_file_errors.length;
        } catch (error) {
          const errorText = safeErrorSummary(error);
          await markDisclosureParseError(env.DB, [source.source_key], errorText);
          summary.parses.push({
            source_key: source.source_key,
            dai_number: source.dai_number,
            error: errorText,
          });
          summary.total_errors += 1;
        }
        didWork = true;
        if (Date.now() >= deadline) break;
      }

      if (!didWork) {
        summary.done = true;
        break;
      }
    }
    if (!summary.done) {
      const [remainingArchives, remainingParses] = await Promise.all([
        dueDisclosureArchiveSources(env.DB, 1),
        dueDisclosureParseSources(env.DB, 1),
      ]);
      summary.remaining =
        remainingArchives.length || remainingParses.length
          ? {
              archives: remainingArchives.length ? "yes" : "no",
              parses: remainingParses.length ? "yes" : "no",
            }
          : "no";
    }
    await recordRunFinished(env.DB, run.meta.last_row_id, "ok", summary);
    return summary;
  } catch (error) {
    summary.error = safeErrorSummary(error);
    await recordRunFinished(env.DB, run.meta.last_row_id, "error", summary);
    throw error;
  }
}

async function dueDisclosureArchiveSources(db, limit) {
  const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `
      SELECT source_key, dai_number, attachment_url, format
      FROM disclosure_sources
      WHERE (r2_key IS NULL
         OR fetched_at IS NULL
         OR fetched_at < ?)
        AND (archival_deferred_until IS NULL OR archival_deferred_until <= ?)
      ORDER BY
        CASE WHEN r2_key IS NULL THEN 0 ELSE 1 END,
        archival_attempt_count,
        COALESCE(fetched_at, ''),
        dai_number
      LIMIT ?
      `,
    )
    .bind(cutoff, now, limit)
    .all();
  return result.results || [];
}

async function dueDisclosureParseSources(db, limit) {
  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `
      SELECT source_key, dai_number, attachment_url, format, r2_key, content_type, sha256, fetched_at
      FROM disclosure_sources
      WHERE r2_key IS NOT NULL
        AND (parsed_at IS NULL OR (fetched_at IS NOT NULL AND parsed_at < fetched_at))
        AND (parse_deferred_until IS NULL OR parse_deferred_until <= ?)
      ORDER BY parse_attempt_count, COALESCE(parsed_at, ''), dai_number
      LIMIT ?
      `,
    )
    .bind(now, limit)
    .all();
  return result.results || [];
}

async function markDisclosureSourceAttempt(db, sourceKeys) {
  const attemptedAt = new Date().toISOString();
  const statements = sourceKeys.map((sourceKey) =>
    db
      .prepare(
        `
        UPDATE disclosure_sources
        SET archival_attempt_count = COALESCE(archival_attempt_count, 0) + 1,
            archival_last_attempt_at = ?,
            archival_deferred_until = NULL
        WHERE source_key = ?
        `,
      )
      .bind(attemptedAt, sourceKey),
  );
  await batchInChunks(db, statements);
}

async function markDisclosureSourceError(db, sourceKeys, errorText) {
  const attemptedAt = new Date().toISOString();
  const deferredUntil = new Date(Date.now() + DISCLOSURE_SOURCE_DEFER_MS).toISOString();
  const statements = sourceKeys.map((sourceKey) =>
    db
      .prepare(
        `
        UPDATE disclosure_sources
        SET archival_last_attempt_at = ?,
            archival_last_error = ?,
            archival_deferred_until = ?
        WHERE source_key = ?
        `,
      )
      .bind(attemptedAt, errorText.slice(0, 1000), deferredUntil, sourceKey),
  );
  await batchInChunks(db, statements);
}

async function markDisclosureParseAttempt(db, sourceKeys) {
  const attemptedAt = new Date().toISOString();
  const statements = sourceKeys.map((sourceKey) =>
    db
      .prepare(
        `
        UPDATE disclosure_sources
        SET parse_attempt_count = COALESCE(parse_attempt_count, 0) + 1,
            parse_last_attempt_at = ?,
            parse_deferred_until = NULL
        WHERE source_key = ?
        `,
      )
      .bind(attemptedAt, sourceKey),
  );
  await batchInChunks(db, statements);
}

async function markDisclosureParseError(db, sourceKeys, errorText) {
  const attemptedAt = new Date().toISOString();
  const deferredUntil = new Date(Date.now() + DISCLOSURE_SOURCE_DEFER_MS).toISOString();
  const statements = sourceKeys.map((sourceKey) =>
    db
      .prepare(
        `
        UPDATE disclosure_sources
        SET parse_last_attempt_at = ?,
            parse_last_error = ?,
            parse_deferred_until = ?
        WHERE source_key = ?
        `,
      )
      .bind(attemptedAt, errorText.slice(0, 1000), deferredUntil, sourceKey),
  );
  await batchInChunks(db, statements);
}

async function markDisclosureParsed(db, sourceKey) {
  const parsedAt = new Date().toISOString();
  await db
    .prepare(
      `
      UPDATE disclosure_sources
      SET parsed_at = ?,
          parse_last_error = NULL,
          parse_deferred_until = NULL,
          updated_at = ?
      WHERE source_key = ?
      `,
    )
    .bind(parsedAt, parsedAt, sourceKey)
    .run();
}

async function archiveDisclosureSource(env, source) {
  if (!env.RAW_BUCKET) throw new Error("RAW_BUCKET binding is not configured");
  const fetchedAt = new Date().toISOString();
  const payload = await fetchArrayBuffer(source.attachment_url, {
    accept: source.format === "pdf" ? "application/pdf,*/*" : "*/*",
    timeoutMs: DISCLOSURE_FETCH_TIMEOUT_MS,
  });
  const digest = await sha256Hex(payload.bytes);
  const r2Key = disclosureR2Key(source, digest);
  await env.RAW_BUCKET.put(r2Key, payload.bytes, {
    httpMetadata: { contentType: payload.contentType },
    customMetadata: {
      daiNumber: source.dai_number || "",
      sourceKey: source.source_key,
      sha256: digest,
    },
  });
  await env.DB.prepare(
    `
    UPDATE disclosure_sources
    SET r2_key = ?,
        content_type = ?,
        sha256 = ?,
        fetched_at = ?,
        updated_at = ?,
        archival_last_error = NULL,
        archival_deferred_until = NULL,
        parsed_at = CASE WHEN sha256 = ? THEN parsed_at ELSE NULL END
    WHERE source_key = ?
    `,
  )
    .bind(r2Key, payload.contentType, digest, fetchedAt, fetchedAt, digest, source.source_key)
    .run();
  return {
    source_key: source.source_key,
    dai_number: source.dai_number,
    r2_key: r2Key,
    sha256: digest,
    bytes: payload.bytes.byteLength,
  };
}

async function parseDisclosureSource(env, source) {
  if (!env.RAW_BUCKET) throw new Error("RAW_BUCKET binding is not configured");
  const object = await env.RAW_BUCKET.get(source.r2_key);
  if (!object) throw new Error(`R2 object not found: ${source.r2_key}`);
  const bytes = await object.arrayBuffer();
  const container = await callContainerBytesPost(env, "/cron/disclosures/parse-source", bytes, {
    sourceKey: source.source_key,
    contentType:
      source.content_type || object.httpMetadata?.contentType || "application/octet-stream",
    timeoutMs: DISCLOSURE_PARSE_TIMEOUT_MS,
  });
  if ((container.errors || []).length) {
    throw new Error(JSON.stringify(container.errors));
  }
  const exportPayload = await callContainerDisclosureExport(env, [source.source_key]);
  const d1 = await syncDisclosures(env, exportPayload);
  await markDisclosureParsed(env.DB, source.source_key);
  return {
    source_key: source.source_key,
    dai_number: source.dai_number,
    container,
    d1,
  };
}

async function callContainerDisclosureExport(env, sourceKeys) {
  const path = new URL("https://pannes.ca/internal/disclosures/export");
  for (const sourceKey of sourceKeys) path.searchParams.append("source_key", sourceKey);
  return callContainerJson(env, `${path.pathname}${path.search}`);
}

async function fetchArrayBuffer(
  url,
  { accept = "application/json,text/plain,*/*", timeoutMs = null } = {},
) {
  const controller = timeoutMs ? new AbortController() : null;
  const timeoutId = timeoutMs
    ? setTimeout(() => controller.abort(`timed out after ${timeoutMs}ms`), timeoutMs)
    : null;
  try {
    const response = await fetch(url, {
      headers: {
        Accept: accept,
        "User-Agent": "pannes-historiques/0.1 (+https://pannes.ca)",
      },
      signal: controller?.signal,
    });
    if (!response.ok) {
      throw httpError(response.status);
    }
    const bytes = await response.arrayBuffer();
    return {
      bytes,
      status: response.status,
      contentType: response.headers.get("content-type") || "application/octet-stream",
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function decodeUtf8(buffer) {
  return new TextDecoder().decode(buffer);
}

async function storeSnapshot(env, sourceType, version, payload, extension) {
  const fetchedAt = new Date().toISOString();
  const digest = await sha256Hex(payload.bytes);
  const dated = fetchedAt.slice(0, 10);
  const r2Key =
    extension === "json" && sourceType.endsWith("version")
      ? `hydro_quebec/${sourceType}/date=${dated}/time=${fetchedAt.replaceAll(":", "-")}.${extension}`
      : `hydro_quebec/${sourceType}/version=${version}.${extension}`;
  if (env.RAW_BUCKET) {
    await env.RAW_BUCKET.put(r2Key, payload.bytes, {
      httpMetadata: { contentType: payload.contentType },
      customMetadata: { sourceType, version, sha256: digest },
    });
  }
  await env.DB.prepare(
    `
    INSERT OR REPLACE INTO hydro_snapshots
    (id, source_type, source_version, fetched_at, r2_key, content_type, sha256, http_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
    .bind(
      `${sourceType}:${version}:${digest}`,
      sourceType,
      version,
      fetchedAt,
      env.RAW_BUCKET ? r2Key : null,
      payload.contentType,
      digest,
      payload.status,
    )
    .run();
}

async function syncDisclosures(env, payload) {
  const syncedAt = new Date().toISOString();
  const sourceResult = await syncDisclosureSources(env, payload.sources || [], syncedAt);
  const [events, metrics, geometries] = await Promise.all([
    syncDisclosureEvents(env.DB, payload.events || [], syncedAt),
    syncDisclosureMetrics(env.DB, payload.metrics || [], syncedAt),
    syncDisclosureGeometries(env.DB, payload.geometries || [], syncedAt),
  ]);
  const summary = {
    sources: sourceResult.sources,
    source_files_archived: sourceResult.filesArchived,
    source_file_errors: sourceResult.fileErrors,
    events,
    metrics,
    geometries,
    exported_counts: payload.counts || null,
  };
  await storeRuntimeSummary(env.DB, "disclosure_sync", summary, syncedAt);
  await refreshRuntimeMapContextSummary(env.DB, syncedAt);
  return summary;
}

async function syncDisclosureSources(env, sources, syncedAt) {
  const statements = sources.map((source) =>
    env.DB.prepare(
      `
      INSERT INTO disclosure_sources
      (source_key, local_id, dai_number, title, source_url, attachment_url, format,
       published_date, transmitted_date, geography_label, geography_type, extraction_method,
       precision_label, notes, sha256, fetched_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(source_key) DO UPDATE SET
        local_id = excluded.local_id,
        dai_number = excluded.dai_number,
        title = excluded.title,
        source_url = excluded.source_url,
        attachment_url = excluded.attachment_url,
        format = excluded.format,
        published_date = excluded.published_date,
        transmitted_date = excluded.transmitted_date,
        geography_label = excluded.geography_label,
        geography_type = excluded.geography_type,
        extraction_method = excluded.extraction_method,
        precision_label = excluded.precision_label,
        notes = excluded.notes,
        sha256 = excluded.sha256,
        fetched_at = excluded.fetched_at,
        updated_at = excluded.updated_at
      `,
    ).bind(
      disclosureSourceKey(source),
      source.id,
      source.dai_number,
      source.title,
      source.source_url,
      source.attachment_url,
      source.format,
      source.published_date,
      source.transmitted_date,
      source.geography_label,
      source.geography_type,
      source.extraction_method,
      source.precision_label,
      source.notes,
      source.sha256,
      source.fetched_at,
      source.updated_at || source.fetched_at || syncedAt,
    ),
  );
  await batchInChunks(env.DB, statements);
  const fileResult = await syncDisclosureSourceFiles(env, sources, syncedAt);
  return { sources: sources.length, ...fileResult };
}

async function syncDisclosureSourceFiles(env, sources, syncedAt) {
  if (!env.RAW_BUCKET) return { filesArchived: 0, fileErrors: [] };
  let filesArchived = 0;
  const fileErrors = [];
  for (const source of sources) {
    if (!source.attachment_url || !source.sha256) continue;
    const sourceKey = disclosureSourceKey(source);
    const existing = await env.DB.prepare(
      "SELECT sha256, r2_key FROM disclosure_sources WHERE source_key = ?",
    )
      .bind(sourceKey)
      .first();
    if (existing?.sha256 === source.sha256 && existing?.r2_key) continue;
    try {
      const payload = await fetchContainerDisclosureSource(env, sourceKey);
      const digest = await sha256Hex(payload.bytes);
      const r2Key = disclosureR2Key(source, digest);
      await env.RAW_BUCKET.put(r2Key, payload.bytes, {
        httpMetadata: { contentType: payload.contentType },
        customMetadata: {
          daiNumber: source.dai_number || "",
          sourceKey,
          sha256: digest,
        },
      });
      await env.DB.prepare(
        `
        UPDATE disclosure_sources
        SET r2_key = ?, content_type = ?, sha256 = ?, fetched_at = COALESCE(fetched_at, ?),
            updated_at = ?,
            archival_last_error = NULL,
            archival_deferred_until = NULL
        WHERE source_key = ?
        `,
      )
        .bind(r2Key, payload.contentType, digest, syncedAt, syncedAt, sourceKey)
        .run();
      filesArchived += 1;
    } catch (error) {
      fileErrors.push({ source: source.dai_number, error: safeErrorSummary(error) });
    }
  }
  return { filesArchived, fileErrors };
}

async function fetchContainerDisclosureSource(env, sourceKey) {
  const container = env.PANNES_CONTAINER.getByName(CONTAINER_INSTANCE_NAME);
  const url = new URL("https://pannes.ca/internal/disclosures/source-file");
  url.searchParams.set("source_key", sourceKey);
  const response = await container.fetch(
    new Request(url, {
      headers: {
        Accept: "*/*",
        "X-Cloudflare-Internal": "1",
      },
    }),
  );
  if (!response.ok) {
    throw httpError(response.status);
  }
  return {
    bytes: await response.arrayBuffer(),
    status: response.status,
    contentType: response.headers.get("content-type") || "application/octet-stream",
  };
}

async function syncDisclosureEvents(db, events, syncedAt) {
  const statements = events.map((event) => {
    const sourceKey = event.source_key;
    const sourceRowId = String(event.source_row_id || event.id || "");
    return db
      .prepare(
        `
        INSERT INTO disclosure_outage_events
        (id, source_key, source_row_id, start_time, end_time, duration_seconds,
         duration_hours, customers_affected, interruption_type, cause, equipment,
         cause_group, category, geography_label, geography_type, centroid_lon, centroid_lat,
         precision_label, raw_row_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          start_time = excluded.start_time,
          end_time = excluded.end_time,
          duration_seconds = excluded.duration_seconds,
          duration_hours = excluded.duration_hours,
          customers_affected = excluded.customers_affected,
          interruption_type = excluded.interruption_type,
          cause = excluded.cause,
          equipment = excluded.equipment,
          cause_group = excluded.cause_group,
          category = excluded.category,
          geography_label = excluded.geography_label,
          geography_type = excluded.geography_type,
          centroid_lon = excluded.centroid_lon,
          centroid_lat = excluded.centroid_lat,
          precision_label = excluded.precision_label,
          raw_row_json = excluded.raw_row_json,
          updated_at = excluded.updated_at
        `,
      )
      .bind(
        disclosureRowKey(sourceKey, "event", sourceRowId),
        sourceKey,
        sourceRowId,
        event.start_time,
        event.end_time,
        event.duration_seconds,
        event.duration_hours,
        event.customers_affected,
        event.interruption_type,
        event.cause,
        event.equipment,
        event.cause_group,
        event.category,
        event.geography_label,
        event.geography_type,
        event.centroid_lon,
        event.centroid_lat,
        event.precision_label,
        event.raw_row_json,
        syncedAt,
      );
  });
  await batchInChunks(db, statements);
  return events.length;
}

async function syncDisclosureMetrics(db, metrics, syncedAt) {
  const statements = metrics.map((metric) => {
    const sourceKey = metric.source_key;
    const rowKey = [
      metric.year ?? "",
      metric.period_label ?? "",
      metric.geography_label ?? "",
    ].join("|");
    return db
      .prepare(
        `
        INSERT INTO disclosure_annual_metrics
        (id, source_key, year, period_label, geography_label, geography_type,
         outage_count, average_duration_minutes, continuity_index_minutes,
         long_outage_count, notes, raw_row_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          year = excluded.year,
          period_label = excluded.period_label,
          geography_label = excluded.geography_label,
          geography_type = excluded.geography_type,
          outage_count = excluded.outage_count,
          average_duration_minutes = excluded.average_duration_minutes,
          continuity_index_minutes = excluded.continuity_index_minutes,
          long_outage_count = excluded.long_outage_count,
          notes = excluded.notes,
          raw_row_json = excluded.raw_row_json,
          updated_at = excluded.updated_at
        `,
      )
      .bind(
        disclosureRowKey(sourceKey, "metric", rowKey),
        sourceKey,
        metric.year,
        metric.period_label,
        metric.geography_label,
        metric.geography_type,
        metric.outage_count,
        metric.average_duration_minutes,
        metric.continuity_index_minutes,
        metric.long_outage_count,
        metric.notes,
        metric.raw_row_json,
        syncedAt,
      );
  });
  await batchInChunks(db, statements);
  return metrics.length;
}

async function syncDisclosureGeometries(db, geometries, syncedAt) {
  const statements = geometries.map((geometry) => {
    const sourceKey = geometry.source_key;
    const rowKey = [
      geometry.geography_label ?? "",
      geometry.geography_type ?? "",
      geometry.geometry_source ?? "",
    ].join("|");
    return db
      .prepare(
        `
        INSERT INTO disclosure_geometries
        (id, source_key, geography_label, geography_type, geometry_source, centroid_lon,
         centroid_lat, bbox_min_lon, bbox_min_lat, bbox_max_lon, bbox_max_lat, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          geography_label = excluded.geography_label,
          geography_type = excluded.geography_type,
          geometry_source = excluded.geometry_source,
          centroid_lon = excluded.centroid_lon,
          centroid_lat = excluded.centroid_lat,
          bbox_min_lon = excluded.bbox_min_lon,
          bbox_min_lat = excluded.bbox_min_lat,
          bbox_max_lon = excluded.bbox_max_lon,
          bbox_max_lat = excluded.bbox_max_lat,
          updated_at = excluded.updated_at
        `,
      )
      .bind(
        disclosureRowKey(sourceKey, "geometry", rowKey),
        sourceKey,
        geometry.geography_label,
        geometry.geography_type,
        geometry.geometry_source,
        geometry.centroid_lon,
        geometry.centroid_lat,
        geometry.bbox_min_lon,
        geometry.bbox_min_lat,
        geometry.bbox_max_lon,
        geometry.bbox_max_lat,
        geometry.updated_at || syncedAt,
      );
  });
  await batchInChunks(db, statements);
  return geometries.length;
}

function disclosureSourceKey(source) {
  return source.attachment_url;
}

function disclosureRowKey(sourceKey, kind, rowKey) {
  return `${sourceKey}|${kind}|${rowKey}`;
}

function disclosureR2Key(source, digest) {
  const fileName = source.attachment_url.split("/").pop() || "source";
  return [
    "hydro_quebec/access_disclosures",
    sanitizePathPart(source.dai_number || "unknown"),
    `${digest.slice(0, 16)}-${sanitizePathPart(fileName)}`,
  ].join("/");
}

function sanitizePathPart(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);
}

async function ingestBisMarkers(db, version, text, updatedAt) {
  const payload = JSON.parse(text);
  const rows = Array.isArray(payload) ? payload : payload.pannes || [];
  const statements = rows.map((record, index) => {
    const [centroidLon, centroidLat] = parseCentroid(safeGet(record, 4));
    return db
      .prepare(
        `
        INSERT OR REPLACE INTO current_outage_records
        (id, source_version, record_index, customers_affected, outage_start_time,
         estimated_restore_time, interruption_type, status, cause_group_code,
         cause_detail_code, municipality_code, centroid_lon, centroid_lat, raw_record_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .bind(
        `bis:${version}:${index}`,
        version,
        index,
        maybeInt(safeGet(record, 0)),
        safeGet(record, 1),
        safeGet(record, 2),
        safeGet(record, 3),
        safeGet(record, 5),
        safeGet(record, 6),
        safeGet(record, 7),
        safeGet(record, 8),
        centroidLon,
        centroidLat,
        JSON.stringify(record),
        updatedAt,
      );
  });
  await batchInChunks(db, statements);
  await upsertResolvedEvents(db, "outage", version, rows, updatedAt);
  return rows.length;
}

async function ingestAipMarkers(db, version, text, updatedAt) {
  const payload = JSON.parse(text);
  const rows = Array.isArray(payload) ? payload : payload.interruptions || [];
  const statements = rows.map((record, index) => {
    const [centroidLon, centroidLat] = parseCentroid(safeGet(record, 15));
    return db
      .prepare(
        `
        INSERT OR REPLACE INTO current_planned_interruptions
        (id, source_version, record_index, notice_id, scheduled_start, scheduled_end,
         actual_start, actual_end, postponed_start, postponed_end, rescheduled_start,
         rescheduled_end, customers_affected, municipality_code, status, centroid_lon,
         centroid_lat, raw_record_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .bind(
        `aip:${version}:${index}`,
        version,
        index,
        safeGet(record, 1),
        safeGet(record, 2),
        safeGet(record, 3),
        safeGet(record, 4),
        safeGet(record, 5),
        safeGet(record, 6),
        safeGet(record, 7),
        safeGet(record, 8),
        safeGet(record, 9),
        maybeInt(safeGet(record, 10)),
        safeGet(record, 13),
        safeGet(record, 14),
        centroidLon,
        centroidLat,
        JSON.stringify(record),
        updatedAt,
      );
  });
  await batchInChunks(db, statements);
  await upsertResolvedEvents(db, "planned", version, rows, updatedAt);
  return rows.length;
}

async function ingestHydroPolygons(db, sourceType, version, kmzBuffer, updatedAt) {
  const features = parseKmzPolygons(kmzBuffer);
  const statements = features.map((feature, index) => {
    const polygonId = feature.polygon_id || String(index);
    return db
      .prepare(
        `
        INSERT OR REPLACE INTO hydro_polygon_geometries
        (id, source_type, source_version, polygon_id, name, centroid_lon, centroid_lat,
         bbox_min_lon, bbox_min_lat, bbox_max_lon, bbox_max_lat, geometry_geojson,
         raw_coordinates, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .bind(
        `${sourceType}:${version}:${polygonId}`,
        sourceType,
        version,
        polygonId,
        feature.name,
        feature.centroid_lon,
        feature.centroid_lat,
        feature.bbox[0],
        feature.bbox[1],
        feature.bbox[2],
        feature.bbox[3],
        JSON.stringify(feature.geometry),
        feature.raw_coordinates,
        updatedAt,
      );
  });
  await batchInChunks(db, statements);
  return features.length;
}

function parseKmzPolygons(kmzBuffer) {
  const files = unzipSync(new Uint8Array(kmzBuffer));
  const kmlName = Object.keys(files).find((name) => name.endsWith(".kml"));
  if (!kmlName) return [];
  return parseKmlPolygons(new TextDecoder().decode(files[kmlName]));
}

function parseKmlPolygons(kmlText) {
  const features = [];
  for (const placemark of kmlText.matchAll(/<Placemark\b[\s\S]*?<\/Placemark>/g)) {
    const placemarkText = placemark[0];
    const polygonMatch = placemarkText.match(/<Polygon\b[\s\S]*?<\/Polygon>/);
    if (!polygonMatch) continue;
    const coordinates = extractTagText(polygonMatch[0], "coordinates").trim();
    if (!coordinates) continue;
    const points = [];
    for (const chunk of coordinates.split(/\s+/)) {
      const [rawLon, rawLat] = chunk.split(",");
      const lon = Number.parseFloat(rawLon);
      const lat = Number.parseFloat(rawLat);
      if (Number.isFinite(lon) && Number.isFinite(lat)) points.push([lon, lat]);
    }
    if (points.length < 3) continue;
    const lons = points.map((point) => point[0]);
    const lats = points.map((point) => point[1]);
    const name = extractTagText(placemarkText, "name");
    features.push({
      polygon_id: name,
      name,
      centroid_lon: lons.reduce((sum, lon) => sum + lon, 0) / lons.length,
      centroid_lat: lats.reduce((sum, lat) => sum + lat, 0) / lats.length,
      bbox: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
      geometry: { type: "Polygon", coordinates: [points] },
      raw_coordinates: coordinates,
    });
  }
  return features;
}

function extractTagText(text, tagName) {
  const match = text.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`));
  if (!match) return "";
  return decodeXmlEntities(
    match[1]
      .replace(/^<!\[CDATA\[/, "")
      .replace(/\]\]>$/, "")
      .trim(),
  );
}

function decodeXmlEntities(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

async function upsertResolvedEvents(db, outageKind, version, rows, updatedAt) {
  const statements = rows.map((record) => {
    const isOutage = outageKind === "outage";
    const [centroidLon, centroidLat] = parseCentroid(safeGet(record, isOutage ? 4 : 15));
    const startTime = safeGet(record, isOutage ? 1 : 2) || "";
    const endTime = safeGet(record, isOutage ? 2 : 3) || "";
    const municipality = safeGet(record, isOutage ? 8 : 13) || "";
    const interruptionType = isOutage ? safeGet(record, 3) || "" : "AIP";
    const customers = maybeInt(safeGet(record, isOutage ? 0 : 10));
    const status = safeGet(record, isOutage ? 5 : 14) || "";
    const key = eventKey(
      outageKind,
      municipality,
      centroidLat,
      centroidLon,
      interruptionType,
      startTime,
    );
    return db
      .prepare(
        `
        INSERT INTO resolved_events
        (event_key, outage_kind, first_seen_at, last_seen_at, start_time, end_time,
         municipality_code, centroid_lon, centroid_lat, customers_min, customers_max,
         record_count, interruption_type, status, source_versions, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(event_key) DO UPDATE SET
          last_seen_at = excluded.last_seen_at,
          customers_min = MIN(COALESCE(resolved_events.customers_min, excluded.customers_min), COALESCE(excluded.customers_min, resolved_events.customers_min)),
          customers_max = MAX(COALESCE(resolved_events.customers_max, excluded.customers_max), COALESCE(excluded.customers_max, resolved_events.customers_max)),
          record_count = resolved_events.record_count + 1,
          status = excluded.status,
          source_versions = CASE
            WHEN instr(',' || resolved_events.source_versions || ',', ',' || excluded.source_versions || ',') > 0
            THEN resolved_events.source_versions
            ELSE resolved_events.source_versions || ',' || excluded.source_versions
          END,
          updated_at = excluded.updated_at
        `,
      )
      .bind(
        key,
        outageKind,
        updatedAt,
        updatedAt,
        startTime,
        endTime,
        municipality,
        centroidLon,
        centroidLat,
        customers,
        customers,
        1,
        interruptionType,
        status,
        version,
        updatedAt,
      );
  });
  await batchInChunks(db, statements);
}

async function batchInChunks(db, statements) {
  for (let index = 0; index < statements.length; index += 50) {
    await db.batch(statements.slice(index, index + 50));
  }
}

async function upsertFeedVersion(db, source, version, checkedAt) {
  await db
    .prepare(
      `
      INSERT INTO feed_versions (source, version, checked_at, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(source) DO UPDATE SET
        version = excluded.version,
        checked_at = excluded.checked_at,
        updated_at = excluded.updated_at
      `,
    )
    .bind(source, version, checkedAt, checkedAt)
    .run();
}

async function durableStatusResponse(env) {
  const [versions, runs, disclosureSync, hydroSchedule] = await Promise.all([
    env.DB.prepare("SELECT * FROM feed_versions").all(),
    env.DB.prepare("SELECT * FROM ingestion_runs ORDER BY started_at DESC, id DESC LIMIT 10").all(),
    readRuntimeSummary(env.DB, "disclosure_sync"),
    readRuntimeSummary(env.DB, "hydro_schedule"),
  ]);
  return jsonResponse({
    versions: versions.results || [],
    runs: runs.results || [],
    disclosures: disclosureSync?.summary || null,
    hydro_schedule: hydroSchedule?.summary || null,
  });
}

async function readIngestionHealth(db) {
  const [newest, lastOk, recent] = await Promise.all([
    db.prepare("SELECT fetched_at FROM hydro_snapshots ORDER BY fetched_at DESC LIMIT 1").first(),
    db
      .prepare(
        "SELECT started_at FROM ingestion_runs WHERE job_name = 'hydro_changed' AND status = 'ok' ORDER BY id DESC LIMIT 1",
      )
      .first(),
    db
      .prepare(
        "SELECT status FROM ingestion_runs WHERE job_name = 'hydro_changed' ORDER BY started_at DESC, id DESC LIMIT 10",
      )
      .all(),
  ]);
  return evaluateIngestionHealth({
    newestSnapshot: newest?.fetched_at || null,
    lastSuccessfulRun: lastOk?.started_at || null,
    recentStatuses: (recent?.results || []).map((row) => row.status),
  });
}

// Checks the summary that is actually being served, not a freshly built one,
// because the served copy is materialized and can outlive the code that wrote
// it. Its source cursor must still match the archive rows it summarizes.
async function readArchiveSummaryHealth(db) {
  try {
    const [stored, currentCursor] = await Promise.all([
      readStoredMunicipalArchiveSummary(db),
      getBuildState(db, "municipal_archive_last_polygon_id"),
    ]);
    return archiveSummaryHealthFindings({
      hasSummary: Boolean(stored),
      storedCursor: stored?.sourceCursor || "",
      currentCursor,
      summary: stored?.summary || null,
    });
  } catch (error) {
    // This body is public, so the detail goes to the log and the caller gets a
    // fixed string. A D1 error can name tables and columns.
    logEvent("health_check_failed", { level: "ERROR", operation: "archive_summary", error });
    return { problems: ["archive summary health check failed"], warnings: [] };
  }
}

async function ingestionHealthResponse(env) {
  let health;
  try {
    // The Archive tab served a count of municipalities as a count of outages
    // for months while every probe reported healthy. Numbers that contradict
    // each other are a data-plane fault, so they belong on the same alert.
    // The two reads are independent.
    let archiveHealth;
    [health, archiveHealth] = await Promise.all([
      readIngestionHealth(env.DB),
      readArchiveSummaryHealth(env.DB),
    ]);
    if (archiveHealth.problems.length) {
      health = {
        ...health,
        healthy: false,
        problems: [...(health.problems || []), ...archiveHealth.problems],
      };
    }
    if (archiveHealth.warnings.length) {
      health = { ...health, warnings: archiveHealth.warnings };
    }
  } catch (error) {
    // A health probe that cannot read its own data plane is unhealthy. The
    // detail is logged rather than returned, because this body is public.
    logEvent("health_check_failed", { level: "ERROR", operation: "ingestion_health", error });
    return jsonResponse({ healthy: false, problems: ["health check failed"] }, { status: 503 });
  }
  return jsonResponse(
    { generated_at: new Date().toISOString(), ...health },
    {
      status: health.healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function costHealthResponse(env) {
  const container = env.PANNES_CONTAINER.getByName(CONTAINER_INSTANCE_NAME);
  const [containerState, latestRun, latestHydro, archiveState] = await Promise.all([
    readContainerState(container),
    env.DB.prepare(
      "SELECT * FROM ingestion_runs ORDER BY started_at DESC, id DESC LIMIT 1",
    ).first(),
    env.DB.prepare(
      "SELECT * FROM ingestion_runs WHERE job_name = 'hydro_changed' ORDER BY started_at DESC, id DESC LIMIT 1",
    ).first(),
    readArchiveState(env.DB),
  ]);
  return jsonResponse({
    generated_at: new Date().toISOString(),
    low_cost_mode: isLowCostMode(env),
    container: containerState,
    ingestion: { latest_run: latestRun || null, latest_hydro_run: latestHydro || null },
    d1: {
      table_counts: null,
      table_count_note: "disabled by default to avoid D1 full-table row-read scans",
      storage_bytes: numberEnv(env.PANNES_D1_SIZE_BYTES),
    },
    r2: {
      object_count: numberEnv(env.PANNES_R2_OBJECT_COUNT),
      storage_bytes: numberEnv(env.PANNES_R2_STORAGE_BYTES),
    },
    archive: archiveState,
  });
}

async function readContainerState(container) {
  try {
    const state = await container.getState();
    return { state: state?.status || null, last_change_ms: state?.lastChange || null };
  } catch (error) {
    return { state: null, error: safeErrorSummary(error) };
  }
}

async function readArchiveState(db) {
  try {
    const rows = await db
      .prepare(
        "SELECT state_key, state_value, updated_at FROM municipal_archive_build_state ORDER BY state_key",
      )
      .all();
    return Object.fromEntries(
      (rows.results || []).map((row) => [
        row.state_key,
        { value: row.state_value, updated_at: row.updated_at },
      ]),
    );
  } catch (_error) {
    return {};
  }
}

async function cleanupIngestionRuns(db, now = new Date()) {
  const nowIso = now.toISOString();
  const { staleRunBefore, retainRunsAfter } = archiveHealthCutoffs(now);
  const expired = await db
    .prepare(
      `
      UPDATE ingestion_runs
      SET status = 'expired', finished_at = ?
      WHERE status = 'running' AND started_at < ?
      `,
    )
    .bind(nowIso, staleRunBefore)
    .run();
  const deleted = await db
    .prepare(
      `
      DELETE FROM ingestion_runs
      WHERE started_at < ? AND status IN ('ok', 'error', 'expired')
      `,
    )
    .bind(retainRunsAfter)
    .run();
  await setBuildState(db, "ingestion_runs_last_cleanup_at", nowIso);
  return {
    expired_stale_runs: expired.meta?.changes || 0,
    deleted_expired_runs: deleted.meta?.changes || 0,
    stale_run_before: staleRunBefore,
    retain_runs_after: retainRunsAfter,
  };
}

async function cleanupDerivedHydroFeedHistory(db) {
  const [outages, planned] = await Promise.all([
    pruneTableToLatestVersion(db, "current_outage_records"),
    pruneTableToLatestVersion(db, "current_planned_interruptions"),
  ]);
  return { outages, planned };
}

async function pruneTableToLatestVersion(db, tableName) {
  const deleted = await db
    .prepare(
      `
      DELETE FROM ${tableName}
      WHERE source_version <> (
        SELECT MAX(source_version) FROM ${tableName}
      )
      `,
    )
    .run();
  return { deleted: deleted.meta?.changes || 0 };
}

async function cleanupGeocodeCache(db, now = new Date()) {
  const retainedAfter = new Date(
    now.getTime() - GEOCODE_CACHE_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const deleted = await db
    .prepare("DELETE FROM runtime_geocode_cache WHERE updated_at < ?")
    .bind(retainedAfter)
    .run();
  return { deleted: deleted.meta?.changes || 0, retained_after: retainedAfter };
}

function numberEnv(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function durableRuntimeResponse(request, env) {
  const url = new URL(request.url);
  const suffix = url.pathname.replace("/api/durable/runtime", "") || "/";
  if (
    runtimeEndpointRequiresOperationToken(suffix, request.method) &&
    !operationalRequest(request, env)
  ) {
    return jsonResponse({ error: "not found" }, { status: 404 });
  }
  env = { ...env, DB: await archiveBinDatabase(env.DB) };
  if (suffix === "/geocode-cache") return runtimeGeocodeCacheResponse(request, env, url);
  if (suffix === "/address" && request.method === "POST")
    return runtimeAddressResponse(request, env);
  if (suffix === "/query" && request.method === "POST") return runtimeQueryResponse(request, env);
  if (suffix === "/query-count" && request.method === "GET")
    return runtimeQueryCountResponse(env, url);
  if (suffix === "/matches" && request.method === "POST")
    return runtimeMatchesResponse(request, env);
  if (suffix === "/previous-groups" && request.method === "GET")
    return runtimePreviousGroupsResponse(env, url);
  if (suffix === "/previous-archive-summary" && request.method === "GET")
    return runtimePreviousArchiveSummaryResponse(env);
  if (suffix === "/admin-territories/import" && request.method === "POST")
    return operationalRuntimeResponse(request, env, () =>
      runtimeAdminTerritoriesImportResponse(env),
    );
  if (suffix === "/municipal-archive/backfill" && request.method === "POST")
    return operationalRuntimeResponse(request, env, () =>
      runtimeMunicipalArchiveBackfillResponse(env, url),
    );
  if (suffix === "/municipal-archive/status" && request.method === "GET")
    return operationalRuntimeResponse(request, env, () =>
      runtimeMunicipalArchiveStatusResponse(env),
    );
  if (suffix === "/municipal-archive/completeness" && request.method === "GET")
    return operationalRuntimeResponse(request, env, () =>
      runtimeMunicipalArchiveCompletenessResponse(env),
    );
  if (suffix === "/operational-map-layers" && request.method === "GET")
    return runtimeOperationalMapLayersResponse(env, url);
  if (suffix === "/previous-map-layers" && request.method === "GET")
    return runtimePreviousMapLayersResponse(env, url);
  if (suffix === "/status" && request.method === "GET") return runtimeStatusResponse(env);
  if (suffix === "/map-context" && request.method === "GET") return runtimeMapContextResponse(env);
  return jsonResponse({ error: "runtime endpoint not found" }, { status: 404 });
}

function operationalRuntimeResponse(request, env, handler) {
  if (!operationalRequest(request, env))
    return jsonResponse({ error: "not found" }, { status: 404 });
  return handler();
}

async function runtimeAdminTerritoriesImportResponse(env) {
  const importedAt = new Date().toISOString();
  const url = new URL(ADMIN_TERRITORY_LAYER_URL);
  url.searchParams.set("where", "1=1");
  url.searchParams.set("outFields", "*");
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("geometryPrecision", "6");
  url.searchParams.set("maxAllowableOffset", "0.001");
  url.searchParams.set("f", "geojson");
  const response = await fetch(url, {
    headers: { Accept: "application/geo+json, application/json" },
  });
  if (!response.ok) {
    const text = await response.text();
    return jsonResponse(
      {
        error: `admin territory import returned HTTP ${response.status}`,
        body: text.slice(0, 300),
      },
      { status: 502 },
    );
  }
  const payload = await response.json();
  const features = payload.features || [];
  const displayCollection = simplifyTerritoryCoverage(features, {
    minWeight: ADMIN_TERRITORY_DISPLAY_MIN_WEIGHT,
  });
  const territories = features.map((feature, index) =>
    territoryFromFeature(feature, {
      displayGeometry: displayCollection.features[index]?.geometry || feature.geometry,
    }),
  );
  const statements = territories.map((territory) =>
    env.DB.prepare(
      `
      INSERT INTO admin_territories
      (territory_id, source_layer, source_object_id, code, name, normalized_name,
       designation, designation_code, mrc_code, mrc_name, region_code, region_name,
       source_version, area_km2, centroid_lon, centroid_lat, bbox_min_lon, bbox_min_lat,
       bbox_max_lon, bbox_max_lat, geometry_geojson, display_geometry_geojson,
       imported_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(territory_id) DO UPDATE SET
        source_object_id = excluded.source_object_id,
        code = excluded.code,
        name = excluded.name,
        normalized_name = excluded.normalized_name,
        designation = excluded.designation,
        designation_code = excluded.designation_code,
        mrc_code = excluded.mrc_code,
        mrc_name = excluded.mrc_name,
        region_code = excluded.region_code,
        region_name = excluded.region_name,
        source_version = excluded.source_version,
        area_km2 = excluded.area_km2,
        centroid_lon = excluded.centroid_lon,
        centroid_lat = excluded.centroid_lat,
        bbox_min_lon = excluded.bbox_min_lon,
        bbox_min_lat = excluded.bbox_min_lat,
        bbox_max_lon = excluded.bbox_max_lon,
        bbox_max_lat = excluded.bbox_max_lat,
        geometry_geojson = excluded.geometry_geojson,
        display_geometry_geojson = excluded.display_geometry_geojson,
        imported_at = excluded.imported_at,
        updated_at = excluded.updated_at
      `,
    ).bind(
      territory.territory_id,
      ADMIN_TERRITORY_SOURCE_LAYER,
      String(territory.source_object_id || ""),
      territory.code,
      territory.name,
      territory.normalized_name,
      territory.designation,
      territory.designation_code,
      territory.mrc_code,
      territory.mrc_name,
      territory.region_code,
      territory.region_name,
      territory.version,
      territory.area_km2,
      territory.centroid_lon,
      territory.centroid_lat,
      territory.bbox?.minLon,
      territory.bbox?.minLat,
      territory.bbox?.maxLon,
      territory.bbox?.maxLat,
      JSON.stringify(territory.geometry),
      JSON.stringify(territory.display_geometry),
      importedAt,
      importedAt,
    ),
  );
  await batchInChunks(env.DB, statements);
  await setBuildState(env.DB, "admin_territories_imported_at", importedAt);
  return jsonResponse({
    imported: territories.length,
    source_layer: ADMIN_TERRITORY_SOURCE_LAYER,
    imported_at: importedAt,
  });
}

async function runtimeMunicipalArchiveBackfillResponse(env, url) {
  const limit = Math.trunc(clamp(numberParam(url, "limit") ?? 100, 1, 500));
  const afterId = url.searchParams.get("after_id") || (await municipalArchiveCursor(env.DB));
  return jsonResponse(await runMunicipalArchiveBackfill(env, { limit, afterId }));
}

async function runMunicipalArchiveBackfill(
  env,
  { limit = 100, afterId = null, preferStoredCursor = false, refreshSummary = true } = {},
) {
  const boundedLimit = Math.trunc(clamp(limit, 1, 500));
  const cursor =
    afterId ||
    (preferStoredCursor
      ? (await getBuildState(env.DB, "municipal_archive_last_polygon_id")) || ""
      : await municipalArchiveCursor(env.DB));
  const polygons = await hydroPolygonsForMunicipalArchive(env.DB, cursor, boundedLimit);
  if (!polygons.length) {
    const summaryRefreshed =
      refreshSummary &&
      (await shouldRefreshMunicipalArchiveSummary(env.DB, new Date().toISOString()));
    if (summaryRefreshed) await refreshMunicipalArchiveSummary(env.DB, cursor || "");
    return {
      polygons_processed: 0,
      assignments: 0,
      last_polygon_id: cursor || "",
      has_more: false,
      summary_refreshed: summaryRefreshed,
    };
  }
  const territories = await adminTerritoryRows(env.DB);
  if (!territories.length) {
    return {
      skipped: "admin_territories_missing",
      polygons_processed: 0,
      assignments: 0,
      has_more: false,
    };
  }

  const updatedAt = new Date().toISOString();
  let assignmentCount = 0;
  const statements = [];
  for (const polygon of polygons) {
    const candidateTerritories = territories.filter((territory) =>
      bboxIntersectsRows(polygon, territory),
    );
    const assignments = assignPolygonToTerritories(polygon, candidateTerritories);
    const outageStats = await outageStatsForPolygon(env.DB, polygon);
    assignmentCount += assignments.length;
    for (const assignment of assignments) {
      statements.push(upsertMunicipalArchiveAssignment(env.DB, assignment, outageStats, updatedAt));
    }
  }
  await batchInChunks(env.DB, statements);
  const lastPolygonId = polygons.at(-1)?.id || cursor || "";
  if (lastPolygonId)
    await setBuildState(env.DB, "municipal_archive_last_polygon_id", lastPolygonId);
  await setBuildState(env.DB, "municipal_archive_last_backfill_at", updatedAt);
  const hasMore = polygons.length === boundedLimit;
  const summaryRefreshed =
    refreshSummary && !hasMore && (await shouldRefreshMunicipalArchiveSummary(env.DB, updatedAt));
  if (summaryRefreshed) await refreshMunicipalArchiveSummary(env.DB, lastPolygonId || cursor || "");
  return {
    polygons_processed: polygons.length,
    assignments: assignmentCount,
    last_polygon_id: lastPolygonId,
    has_more: hasMore,
    summary_refreshed: summaryRefreshed,
    updated_at: updatedAt,
  };
}

async function runtimeMunicipalArchiveStatusResponse(env) {
  const [
    territories,
    totalBins,
    primaryBins,
    overlapBins,
    distinctPolygons,
    importedAt,
    lastBackfillAt,
    lastPolygonId,
    completeness,
  ] = await Promise.all([
    countRows(env.DB, "admin_territories"),
    countRows(env.DB, "previous_outage_territory_bins"),
    countRows(env.DB, "previous_outage_territory_bins", "assignment_type = 'primary'"),
    countRows(env.DB, "previous_outage_territory_bins", "assignment_type = 'overlap'"),
    scalar(
      env.DB,
      "SELECT COUNT(DISTINCT hydro_polygon_id) AS value FROM previous_outage_territory_bins",
    ),
    getBuildState(env.DB, "admin_territories_imported_at"),
    getBuildState(env.DB, "municipal_archive_last_backfill_at"),
    getBuildState(env.DB, "municipal_archive_last_polygon_id"),
    municipalArchiveCompleteness(env.DB),
  ]);
  return jsonResponse({
    territories,
    bins: totalBins,
    primary_bins: primaryBins,
    overlap_bins: overlapBins,
    processed_polygons: distinctPolygons || 0,
    admin_territories_imported_at: importedAt || null,
    municipal_archive_last_backfill_at: lastBackfillAt || null,
    municipal_archive_last_polygon_id: lastPolygonId || null,
    completeness,
  });
}

async function runtimeMunicipalArchiveCompletenessResponse(env) {
  return jsonResponse(await municipalArchiveCompleteness(env.DB));
}

async function municipalArchiveCompleteness(db) {
  const [totalPolygons, polygonsWithAnyBin, polygonsWithPrimaryBin, candidateUnassigned] =
    await Promise.all([
      countRows(db, "hydro_polygon_geometries", "source_type = 'bispoly'"),
      scalar(
        db,
        `
        SELECT COUNT(DISTINCT b.hydro_polygon_id) AS value
        FROM previous_outage_territory_bins b
        JOIN hydro_polygon_geometries h ON h.id = b.hydro_polygon_id
        WHERE h.source_type = 'bispoly'
        `,
      ),
      scalar(
        db,
        `
        SELECT COUNT(DISTINCT b.hydro_polygon_id) AS value
        FROM previous_outage_territory_bins b
        JOIN hydro_polygon_geometries h ON h.id = b.hydro_polygon_id
        WHERE h.source_type = 'bispoly' AND b.assignment_type = 'primary'
        `,
      ),
      scalar(
        db,
        `
        SELECT COUNT(*) AS value
        FROM hydro_polygon_geometries h
        WHERE h.source_type = 'bispoly'
          AND NOT EXISTS (
            SELECT 1 FROM previous_outage_territory_bins b
            WHERE b.hydro_polygon_id = h.id
          )
          AND EXISTS (
            SELECT 1 FROM admin_territories t
            WHERE h.bbox_min_lon <= t.bbox_max_lon
              AND h.bbox_max_lon >= t.bbox_min_lon
              AND h.bbox_min_lat <= t.bbox_max_lat
              AND h.bbox_max_lat >= t.bbox_min_lat
          )
        `,
      ),
    ]);
  return summarizeArchiveCompleteness({
    totalPolygons,
    polygonsWithAnyBin,
    polygonsWithPrimaryBin,
    unassignedWithTerritoryCandidate: candidateUnassigned,
  });
}

async function adminTerritoryRows(db) {
  const result = await db
    .prepare(
      `
      SELECT *
      FROM admin_territories
      ORDER BY territory_id
      `,
    )
    .all();
  return (result.results || []).map((row) => ({
    ...row,
    territory_id: row.territory_id,
    code: row.code,
    name: row.name,
    designation: row.designation,
    mrc_code: row.mrc_code,
    mrc_name: row.mrc_name,
    region_code: row.region_code,
    region_name: row.region_name,
    bbox: {
      minLon: row.bbox_min_lon,
      minLat: row.bbox_min_lat,
      maxLon: row.bbox_max_lon,
      maxLat: row.bbox_max_lat,
    },
    geometry: JSON.parse(row.geometry_geojson),
  }));
}

async function hydroPolygonsForMunicipalArchive(db, afterId, limit) {
  const cursor = parseHydroPolygonId(afterId);
  const columns = `
    id, source_type, source_version, polygon_id, name,
    centroid_lon, centroid_lat,
    bbox_min_lon, bbox_min_lat, bbox_max_lon, bbox_max_lat,
    geometry_geojson
  `;
  if (!cursor) {
    const result = await db
      .prepare(
        `
        SELECT ${columns}
        FROM hydro_polygon_geometries
        WHERE source_type = 'bispoly'
        ORDER BY source_version, CAST(polygon_id AS INTEGER)
        LIMIT ?
        `,
      )
      .bind(limit)
      .all();
    return result.results || [];
  }

  // Keep each side of the compound cursor independently seekable. With bound
  // parameters, the equivalent OR predicate scanned the whole bispoly index.
  const sameVersion = await db
    .prepare(
      `
      SELECT ${columns}
      FROM hydro_polygon_geometries
      WHERE source_type = 'bispoly'
        AND source_version = ?
        AND CAST(polygon_id AS INTEGER) > ?
      ORDER BY CAST(polygon_id AS INTEGER)
      LIMIT ?
      `,
    )
    .bind(cursor.sourceVersion, cursor.polygonIndex, limit)
    .all();
  const rows = sameVersion.results || [];
  if (rows.length >= limit) return rows;

  const newerVersions = await db
    .prepare(
      `
      SELECT ${columns}
      FROM hydro_polygon_geometries
      WHERE source_type = 'bispoly'
        AND source_version > ?
      ORDER BY source_version, CAST(polygon_id AS INTEGER)
      LIMIT ?
      `,
    )
    .bind(cursor.sourceVersion, limit - rows.length)
    .all();
  return rows.concat(newerVersions.results || []);
}

async function municipalArchiveCursor(db) {
  const [stateCursor, processedCursor] = await Promise.all([
    getBuildState(db, "municipal_archive_last_polygon_id"),
    latestMunicipalArchiveHydroPolygonId(db),
  ]);
  if (!stateCursor) return processedCursor || "";
  if (!processedCursor) return stateCursor || "";
  return compareHydroPolygonIds(stateCursor, processedCursor) >= 0 ? stateCursor : processedCursor;
}

async function latestMunicipalArchiveHydroPolygonId(db) {
  const row = await db
    .prepare(
      `
      SELECT hydro_polygon_id
      FROM previous_outage_territory_bins
      WHERE source_type = 'bispoly'
      ORDER BY source_version DESC, CAST(polygon_id AS INTEGER) DESC
      LIMIT 1
      `,
    )
    .first();
  return row?.hydro_polygon_id || "";
}

async function outageStatsForPolygon(db, polygonRow) {
  const polygon = normalizePolygonRow(polygonRow);
  const result = await db
    .prepare(
      `
      SELECT customers_affected, outage_start_time, estimated_restore_time, centroid_lon, centroid_lat
      FROM current_outage_records
      WHERE source_version = ?
        AND centroid_lat BETWEEN ? AND ?
        AND centroid_lon BETWEEN ? AND ?
      `,
    )
    .bind(
      polygon.source_version,
      polygon.bbox.minLat,
      polygon.bbox.maxLat,
      polygon.bbox.minLon,
      polygon.bbox.maxLon,
    )
    .all();
  const matching = (result.results || []).filter((row) =>
    pointInGeometry({ lon: row.centroid_lon, lat: row.centroid_lat }, polygon.geometry),
  );
  if (!matching.length) {
    const observedAt = hydroVersionTimestamp(polygon.source_version);
    return {
      eventCount: 1,
      maxCustomers: null,
      latestStartTime: observedAt,
      latestEndTime: null,
    };
  }
  matching.sort((left, right) =>
    String(right.outage_start_time || "").localeCompare(String(left.outage_start_time || "")),
  );
  return {
    eventCount: matching.length,
    maxCustomers: Math.max(...matching.map((row) => Number(row.customers_affected || 0))),
    latestStartTime:
      matching[0]?.outage_start_time || hydroVersionTimestamp(polygon.source_version),
    latestEndTime: matching[0]?.estimated_restore_time || null,
  };
}

function upsertMunicipalArchiveAssignment(db, assignment, outageStats, updatedAt) {
  const observedAt = hydroVersionTimestamp(assignment.source_version) || updatedAt;
  return db
    .prepare(
      `
      INSERT INTO previous_outage_territory_bins
      (id, hydro_polygon_id, source_type, source_version, polygon_id, territory_id,
       assignment_type, territory_code, territory_name, designation, mrc_code, mrc_name,
       region_code, region_name, centroid_lon, centroid_lat, first_seen_at, last_seen_at,
       event_count, max_customers, latest_start_time, latest_end_time, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        last_seen_at = excluded.last_seen_at,
        event_count = excluded.event_count,
        max_customers = excluded.max_customers,
        latest_start_time = excluded.latest_start_time,
        latest_end_time = excluded.latest_end_time,
        updated_at = excluded.updated_at
      `,
    )
    .bind(
      assignment.id,
      assignment.hydro_polygon_id,
      assignment.source_type,
      assignment.source_version,
      assignment.polygon_id,
      assignment.territory_id,
      assignment.assignment_type,
      assignment.territory_code,
      assignment.territory_name,
      assignment.designation,
      assignment.mrc_code,
      assignment.mrc_name,
      assignment.region_code,
      assignment.region_name,
      assignment.centroid_lon,
      assignment.centroid_lat,
      observedAt,
      observedAt,
      outageStats.eventCount,
      outageStats.maxCustomers,
      outageStats.latestStartTime || observedAt,
      outageStats.latestEndTime,
      updatedAt,
    );
}

function bboxIntersectsRows(polygon, territory) {
  return (
    polygon.bbox_min_lon <= territory.bbox.maxLon &&
    polygon.bbox_max_lon >= territory.bbox.minLon &&
    polygon.bbox_min_lat <= territory.bbox.maxLat &&
    polygon.bbox_max_lat >= territory.bbox.minLat
  );
}

async function countRows(db, tableName, whereClause = "") {
  try {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS value FROM ${tableName}${whereClause ? ` WHERE ${whereClause}` : ""}`,
      )
      .first();
    return row?.value || 0;
  } catch (_error) {
    return 0;
  }
}

async function scalar(db, sql) {
  const row = await db.prepare(sql).first();
  return row?.value || null;
}

async function getBuildState(db, key) {
  const row = await db
    .prepare("SELECT state_value FROM municipal_archive_build_state WHERE state_key = ?")
    .bind(key)
    .first();
  return row?.state_value || null;
}

async function setBuildState(db, key, value) {
  const updatedAt = new Date().toISOString();
  await db
    .prepare(
      `
      INSERT INTO municipal_archive_build_state (state_key, state_value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(state_key) DO UPDATE SET
        state_value = excluded.state_value,
        updated_at = excluded.updated_at
      `,
    )
    .bind(key, value, updatedAt)
    .run();
}

async function readRuntimeSummary(db, key) {
  try {
    const row = await db
      .prepare(
        `
        SELECT summary_json, generated_at, updated_at
        FROM runtime_summaries
        WHERE summary_key = ?
        `,
      )
      .bind(key)
      .first();
    if (!row) return null;
    return {
      summary: JSON.parse(row.summary_json),
      generated_at: row.generated_at,
      updated_at: row.updated_at,
    };
  } catch (_error) {
    return null;
  }
}

async function storeRuntimeSummary(
  db,
  key,
  summary,
  generatedAt = new Date().toISOString(),
  { retryOverload = false } = {},
) {
  const updatedAt = new Date().toISOString();
  try {
    const write = () =>
      db
        .prepare(
          `
        INSERT INTO runtime_summaries (summary_key, summary_json, generated_at, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(summary_key) DO UPDATE SET
          summary_json = excluded.summary_json,
          generated_at = excluded.generated_at,
          updated_at = excluded.updated_at
        `,
        )
        .bind(key, JSON.stringify(summary), generatedAt, updatedAt)
        .run();
    await (retryOverload ? retryD1Operation(write) : write());
    return true;
  } catch (_error) {
    return false;
  }
}

function hydroVersionTimestamp(version) {
  const value = String(version || "");
  if (!/^\d{14}$/.test(value)) return null;
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)} ${value.slice(
    8,
    10,
  )}:${value.slice(10, 12)}:${value.slice(12, 14)}`;
}

async function runtimeGeocodeCacheResponse(request, env, url) {
  if (request.method === "GET") {
    const normalizedQuery = url.searchParams.get("normalized_query") || "";
    if (!normalizedQuery) return jsonResponse({ item: null });
    const row = await env.DB.prepare(
      `
      SELECT provider, confidence, quality, latitude, longitude, city, province, postal_code, raw_json
      FROM runtime_geocode_cache
      WHERE normalized_query = ?
      `,
    )
      .bind(normalizedQuery)
      .first();
    return jsonResponse({ item: row || null });
  }
  if (request.method !== "POST")
    return jsonResponse({ error: "method not allowed" }, { status: 405 });
  const payload = await request.json();
  const item = payload.item || payload;
  const now = new Date().toISOString();
  await env.DB.prepare(
    `
    INSERT INTO runtime_geocode_cache
    (normalized_query, provider, confidence, quality, latitude, longitude, city, province,
     postal_code, raw_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(normalized_query) DO UPDATE SET
      provider = excluded.provider,
      confidence = excluded.confidence,
      quality = excluded.quality,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      city = excluded.city,
      province = excluded.province,
      postal_code = excluded.postal_code,
      raw_json = excluded.raw_json,
      updated_at = excluded.updated_at
    `,
  )
    .bind(
      item.normalized_query,
      item.provider,
      item.confidence,
      item.quality,
      item.latitude,
      item.longitude,
      item.city || "",
      item.province || "",
      item.postal_code || "",
      JSON.stringify(item.raw_json || {}),
      now,
    )
    .run();
  return jsonResponse({ ok: true });
}

async function runtimeAddressResponse(request, env) {
  const payload = await request.json();
  const normalized = payload.normalized || {};
  const geocode = payload.geocode || {};
  const existing = await env.DB.prepare(
    "SELECT id FROM runtime_addresses WHERE normalized_line = ?",
  )
    .bind(normalized.normalized_line)
    .first();
  if (existing) {
    await env.DB.prepare(
      `
      UPDATE runtime_addresses
      SET updated_at = CURRENT_TIMESTAMP,
          latitude = ?,
          longitude = ?,
          geocoder = ?,
          geocoder_confidence = ?,
          geocode_quality = ?
      WHERE id = ?
      `,
    )
      .bind(
        geocode.latitude,
        geocode.longitude,
        geocode.provider,
        geocode.confidence,
        geocode.quality,
        existing.id,
      )
      .run();
    return jsonResponse({ address_id: existing.id, cache_hit: true });
  }
  const result = await env.DB.prepare(
    `
    INSERT INTO runtime_addresses
    (original_query, normalized_line, street_line, unit, city, province, postal_code,
     latitude, longitude, geocoder, geocoder_confidence, geocode_quality)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
    .bind(
      normalized.original || "",
      normalized.normalized_line,
      normalized.street_line || "",
      normalized.unit || "",
      geocode.city || normalized.city || "",
      normalized.province || "",
      geocode.postal_code || normalized.postal_code || "",
      geocode.latitude,
      geocode.longitude,
      geocode.provider,
      geocode.confidence,
      geocode.quality,
    )
    .run();
  return jsonResponse({ address_id: result.meta.last_row_id, cache_hit: false });
}

async function runtimeQueryResponse(request, env) {
  const payload = await request.json();
  await env.DB.prepare(
    `
    INSERT INTO runtime_query_history
    (address_id, original_query, normalized_query, language, radius_m, time_window_days,
     include_planned, cache_hit)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
    .bind(
      payload.address_id,
      payload.original_query || "",
      payload.normalized_query || "",
      payload.language || "fr",
      payload.radius_m,
      payload.days,
      payload.include_planned ? 1 : 0,
      payload.cache_hit ? 1 : 0,
    )
    .run();
  return runtimeQueryCountResponse(env, null, payload.address_id);
}

async function runtimeQueryCountResponse(env, url, addressId = null) {
  const resolvedAddressId = addressId ?? Number(url.searchParams.get("address_id"));
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM runtime_query_history WHERE address_id = ?",
  )
    .bind(resolvedAddressId)
    .first();
  return jsonResponse({ count: row?.count || 0 });
}

async function runtimeMatchesResponse(request, env) {
  const payload = await request.json();
  const addressId = payload.address_id;
  const matches = Array.isArray(payload.matches) ? payload.matches : [];
  const statements = matches
    .filter((item) => item.outage_kind === "outage" && item.event_key)
    .map((item) =>
      env.DB.prepare(
        `
        INSERT INTO runtime_address_outage_matches
        (address_id, outage_kind, record_id, event_key, geometry_id, match_type, distance_m,
         confidence, event_json, matched_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(address_id, outage_kind, event_key) DO UPDATE SET
          record_id = excluded.record_id,
          geometry_id = excluded.geometry_id,
          match_type = excluded.match_type,
          distance_m = excluded.distance_m,
          confidence = excluded.confidence,
          event_json = excluded.event_json,
          matched_at = excluded.matched_at
        `,
      ).bind(
        addressId,
        item.outage_kind,
        String(item.record_id ?? ""),
        item.event_key,
        item.geometry_id === null || item.geometry_id === undefined
          ? null
          : String(item.geometry_id),
        item.match_type,
        item.distance_m,
        item.confidence,
        JSON.stringify(item),
      ),
    );
  await batchInChunks(env.DB, statements);
  return jsonResponse({ ok: true, count: statements.length });
}

async function runtimePreviousGroupsResponse(env, url) {
  const addressId = Number(url.searchParams.get("address_id"));
  const result = await env.DB.prepare(
    `
    SELECT event_json, matched_at
    FROM runtime_address_outage_matches
    WHERE address_id = ?
      AND outage_kind = 'outage'
    ORDER BY matched_at DESC
    LIMIT 250
    `,
  )
    .bind(addressId)
    .all();
  const groups = new Map();
  for (const row of result.results || []) {
    const item = JSON.parse(row.event_json);
    const key =
      item.geometry_id !== null && item.geometry_id !== undefined
        ? `geometry:${item.geometry_id}`
        : `centroid:${Number(item.centroid_lat || 0).toFixed(3)}:${Number(item.centroid_lon || 0).toFixed(3)}`;
    if (!groups.has(key)) {
      groups.set(key, {
        geometry_id: item.geometry_id,
        label: item.municipality_code || `${item.centroid_lat}, ${item.centroid_lon}`,
        municipality_code: item.municipality_code,
        centroid_lat: item.centroid_lat,
        centroid_lon: item.centroid_lon,
        geometry_geojson: item.geometry_geojson || null,
        events: [],
      });
    }
    groups.get(key).events.push({ ...item, matched_at: row.matched_at });
  }
  const items = [...groups.values()].map((group) => {
    group.events.sort((left, right) =>
      String(right.sort_time || right.start_time || "").localeCompare(
        String(left.sort_time || left.start_time || ""),
      ),
    );
    group.event_count = group.events.length;
    group.latest_start_time = group.events[0]?.start_time || null;
    return group;
  });
  items.sort((left, right) =>
    String(right.latest_start_time || "").localeCompare(String(left.latest_start_time || "")),
  );
  return jsonResponse({ groups: items });
}

async function runtimeOperationalMapLayersResponse(env, url) {
  const includePlanned = url.searchParams.get("include_planned") !== "0";
  const versions = await env.DB.prepare("SELECT * FROM feed_versions").all();
  const versionMap = new Map((versions.results || []).map((row) => [row.source, row.version]));
  const [outageRows, plannedRows, outageGeometries, plannedGeometries] = await Promise.all([
    latestRowsForVersion(env.DB, "current_outage_records", versionMap.get("bis")),
    includePlanned
      ? latestRowsForVersion(env.DB, "current_planned_interruptions", versionMap.get("aip"))
      : [],
    hydroGeometryRows(env.DB, "bispoly", [versionMap.get("bis")]),
    includePlanned ? hydroGeometryRows(env.DB, "aippoly", [versionMap.get("aip")]) : [],
  ]);
  const layers = [
    ...operationalMapLayers(outageRows, outageGeometries, "outage"),
    ...operationalMapLayers(plannedRows, plannedGeometries, "planned"),
  ];
  return jsonResponse({ layers });
}

async function runtimePreviousMapLayersResponse(env, url) {
  const limit = Math.trunc(clamp(numberParam(url, "limit") ?? 120, 1, 250));
  const currentRows = await latestRows(env.DB, "bis", "current_outage_records");
  const currentKeys = new Set(
    currentRows.map((row) =>
      eventKey(
        "outage",
        row.municipality_code,
        row.centroid_lat,
        row.centroid_lon,
        row.interruption_type,
        row.outage_start_time,
      ),
    ),
  );
  const result = await env.DB.prepare(
    `
    SELECT *
    FROM resolved_events
    WHERE outage_kind = 'outage'
      AND centroid_lat IS NOT NULL
      AND centroid_lon IS NOT NULL
    ORDER BY COALESCE(start_time, last_seen_at, updated_at) DESC
    LIMIT ?
    `,
  )
    .bind(limit * 12)
    .all();
  const rows = (result.results || []).filter((row) => !currentKeys.has(row.event_key));
  const versions = [
    ...new Set(
      rows.flatMap((row) =>
        String(row.source_versions || "")
          .split(",")
          .map((version) => version.trim())
          .filter(Boolean),
      ),
    ),
  ];
  const geometries = await hydroGeometryRows(env.DB, "bispoly", versions);
  const layers = operationalMapLayers(rows, geometries, "previous_outage").slice(0, limit);
  return jsonResponse({ layers });
}

async function runtimePreviousArchiveSummaryResponse(env) {
  return runtimeMunicipalPreviousArchiveSummaryResponse(env);
}

async function runtimeMunicipalPreviousArchiveSummaryResponse(env) {
  const [stored, currentCursor] = await Promise.all([
    readStoredMunicipalArchiveSummary(env.DB),
    getBuildState(env.DB, "municipal_archive_last_polygon_id"),
  ]);
  const freshnessProblem = archiveSummaryFreshnessProblem({
    hasSummary: Boolean(stored),
    storedCursor: stored?.sourceCursor || "",
    currentCursor,
  });
  if (stored) {
    const summary = freshnessProblem
      ? { ...stored.summary, stale: true, staleReason: freshnessProblem }
      : stored.summary;
    return jsonResponse(summary);
  }

  return jsonResponse(emptyMunicipalArchiveSummary(freshnessProblem), {
    status: freshnessProblem ? 503 : 200,
  });
}

async function refreshMunicipalArchiveSummary(db, sourceCursor = "") {
  logEvent("archive_refresh_started", { source_cursor: sourceCursor });
  const summary = await buildMunicipalArchiveSummary(db);
  const problems = archiveSummaryIncoherences(summary);
  if (problems.length) throw new Error(problems.join("; "));
  await storeMunicipalArchiveSummary(db, summary, sourceCursor);
  logEvent("archive_refresh_completed", { source_cursor: sourceCursor });
  return summary;
}

async function shouldRefreshMunicipalArchiveSummary(db, nowIso) {
  const refreshedAt = await getBuildState(db, "municipal_archive_summary_refreshed_at");
  if (!refreshedAt) return true;
  const elapsedMs = Date.parse(nowIso) - Date.parse(refreshedAt);
  return !Number.isFinite(elapsedMs) || elapsedMs >= MUNICIPAL_ARCHIVE_SUMMARY_REFRESH_MS;
}

async function shouldRunDailyMaintenance(db, stateKey, nowIso) {
  const lastRunAt = await getBuildState(db, stateKey);
  if (!lastRunAt) return true;
  const elapsedMs = Date.parse(nowIso) - Date.parse(lastRunAt);
  return !Number.isFinite(elapsedMs) || elapsedMs >= 24 * 60 * 60 * 1000;
}

function emptyMunicipalArchiveSummary(reason = null) {
  return {
    mode: "municipal_archive",
    generatedAt: new Date().toISOString(),
    windows: [
      archiveWindow("previous_archive_last_24h", { outages: 0, totalCustomers: 0 }),
      archiveWindow("previous_archive_last_7d", { outages: 0, totalCustomers: 0 }),
      archiveWindow("previous_archive_last_30d", { outages: 0, totalCustomers: 0 }),
      archiveWindow("previous_archive_last_1y", { outages: 0, totalCustomers: 0 }),
    ],
    largest: null,
    latest: [],
    territories: [],
    unavailable: true,
    unavailableReason: reason || "archive summary is not materialized",
  };
}

async function storeMunicipalArchiveSummary(db, summary, sourceCursor = "") {
  return retryD1Operation(() =>
    db.batch([
      db
        .prepare(`
      INSERT INTO municipal_archive_summaries
        (summary_key, summary_json, source_cursor, generated_at, updated_at)
      VALUES ('previous_archive_summary', ?, ?, ?, ?)
      ON CONFLICT(summary_key) DO UPDATE SET
        summary_json = excluded.summary_json,
        source_cursor = excluded.source_cursor,
        generated_at = excluded.generated_at,
        updated_at = excluded.updated_at
    `)
        .bind(JSON.stringify(summary), sourceCursor, summary.generatedAt, summary.generatedAt),
      db
        .prepare(`
      INSERT INTO municipal_archive_build_state (state_key, state_value, updated_at)
      VALUES ('municipal_archive_summary_refreshed_at', ?, ?)
      ON CONFLICT(state_key) DO UPDATE SET
        state_value = excluded.state_value,
        updated_at = excluded.updated_at
    `)
        .bind(summary.generatedAt, summary.generatedAt),
    ]),
  );
}

async function readStoredMunicipalArchiveSummary(db) {
  const row = await db
    .prepare(
      `
      SELECT summary_json, source_cursor
      FROM municipal_archive_summaries
      WHERE summary_key = 'previous_archive_summary'
      LIMIT 1
      `,
    )
    .first();
  if (!row?.summary_json) return null;
  const summary = JSON.parse(row.summary_json);
  if (!isUsableArchiveSummary(summary)) return null;
  return { summary, sourceCursor: row.source_cursor || "" };
}

async function buildMunicipalArchiveSummary(db) {
  const cutoff24h = sqlTimestampHoursAgo(24);
  const cutoff7d = sqlTimestampDaysAgo(7);
  const cutoff30d = sqlTimestampDaysAgo(30);
  const cutoff1y = sqlTimestampDaysAgo(365);
  // Separate heavy reads across D1's resource windows and retry only transient overload.
  const windows = await retryD1Operation(() =>
    municipalArchiveWindows(db, {
      cutoff24h,
      cutoff7d,
      cutoff30d,
      cutoff1y,
    }),
  );
  await waitForD1(D1_RESOURCE_COOLDOWN_MS);
  const largest = await retryD1Operation(() => municipalArchiveLargest(db, cutoff1y));
  await waitForD1(D1_RESOURCE_COOLDOWN_MS);
  const latest = await retryD1Operation(() => municipalArchiveLatest(db, cutoff1y));
  await waitForD1(D1_RESOURCE_COOLDOWN_MS);
  const territoryResult = await retryD1Operation(() =>
    db
      .prepare(
        `
      SELECT b.territory_id,
             b.territory_name,
             b.designation,
             b.event_count,
             b.max_customers,
             b.latest_start_time,
             t.centroid_lon AS territory_centroid_lon,
             t.centroid_lat AS territory_centroid_lat,
             t.bbox_min_lon AS territory_bbox_min_lon,
             t.bbox_min_lat AS territory_bbox_min_lat,
             t.bbox_max_lon AS territory_bbox_max_lon,
             t.bbox_max_lat AS territory_bbox_max_lat,
             t.display_geometry_geojson AS territory_display_geometry_geojson
      FROM (
        -- Rank the compact aggregates before fetching display geometry. Joining
        -- every retained bin first carries repeated geometry into D1's GROUP BY
        -- temporary storage and can fail even though only 50 rows are returned.
        SELECT territory_id, territory_name, designation,
               SUM(COALESCE(event_count, 1)) AS event_count,
               MAX(COALESCE(max_customers, 0)) AS max_customers,
               MAX(COALESCE(latest_start_time, last_seen_at, updated_at, '')) AS latest_start_time
        FROM previous_outage_territory_bins
        WHERE assignment_type = 'primary'
          AND COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
        GROUP BY territory_id
        ORDER BY event_count DESC, max_customers DESC
        LIMIT 50
      ) b
      LEFT JOIN admin_territories t ON t.territory_id = b.territory_id
      ORDER BY b.event_count DESC, b.max_customers DESC
      LIMIT 50
      `,
      )
      .bind(cutoff1y)
      .all(),
  );
  const territories = (territoryResult.results || []).map(municipalArchiveTerritoryRow);
  return {
    mode: "municipal_archive",
    generatedAt: new Date().toISOString(),
    windows,
    largest,
    latest,
    territories,
  };
}

function municipalArchiveTerritoryRow(row) {
  return {
    eventCount: Number(row.event_count || 1),
    customersAffected: Number(row.max_customers || 0),
    territoryId: row.territory_id,
    territoryName: row.territory_name,
    designation: row.designation,
    latestStartTime: row.latest_start_time || "",
    geometryKey: `municipal_archive:${row.territory_id}`,
    centroidLon: row.territory_centroid_lon,
    centroidLat: row.territory_centroid_lat,
    bbox: {
      minLon: row.territory_bbox_min_lon,
      minLat: row.territory_bbox_min_lat,
      maxLon: row.territory_bbox_max_lon,
      maxLat: row.territory_bbox_max_lat,
    },
    geometry: parseOptionalJson(row.territory_display_geometry_geojson),
  };
}

function parseOptionalJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return null;
  }
}

async function municipalArchiveWindows(db, { cutoff24h, cutoff7d, cutoff30d, cutoff1y }) {
  // Each polygon contributes one primary assignment, even across municipal boundaries.
  const row = await db
    .prepare(`
    SELECT
      SUM(CASE WHEN COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
          THEN COALESCE(event_count, 1) ELSE 0 END) AS outages_24h,
      SUM(CASE WHEN COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
          THEN COALESCE(max_customers, 0) ELSE 0 END) AS customers_24h,
      SUM(CASE WHEN COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
          THEN COALESCE(event_count, 1) ELSE 0 END) AS outages_7d,
      SUM(CASE WHEN COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
          THEN COALESCE(max_customers, 0) ELSE 0 END) AS customers_7d,
      SUM(CASE WHEN COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
          THEN COALESCE(event_count, 1) ELSE 0 END) AS outages_30d,
      SUM(CASE WHEN COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
          THEN COALESCE(max_customers, 0) ELSE 0 END) AS customers_30d,
      SUM(COALESCE(event_count, 1)) AS outages_1y,
      SUM(COALESCE(max_customers, 0)) AS customers_1y
    FROM previous_outage_territory_bins
    WHERE assignment_type = 'primary'
      AND COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
  `)
    .bind(cutoff24h, cutoff24h, cutoff7d, cutoff7d, cutoff30d, cutoff30d, cutoff1y)
    .first();
  return [
    archiveWindow("previous_archive_last_24h", {
      outages: row?.outages_24h,
      totalCustomers: row?.customers_24h,
    }),
    archiveWindow("previous_archive_last_7d", {
      outages: row?.outages_7d,
      totalCustomers: row?.customers_7d,
    }),
    archiveWindow("previous_archive_last_30d", {
      outages: row?.outages_30d,
      totalCustomers: row?.customers_30d,
    }),
    archiveWindow("previous_archive_last_1y", {
      outages: row?.outages_1y,
      totalCustomers: row?.customers_1y,
    }),
  ];
}

async function municipalArchiveLargest(db, cutoff) {
  const row = await db
    .prepare(
      `
      SELECT territory_name,
             max_customers,
             COALESCE(latest_start_time, last_seen_at, updated_at, '') AS sort_time
      FROM previous_outage_territory_bins
      WHERE assignment_type = 'primary'
        AND COALESCE(latest_start_time, last_seen_at, updated_at, '') >= ?
      ORDER BY COALESCE(max_customers, 0) DESC, sort_time DESC
      LIMIT 1
      `,
    )
    .bind(cutoff)
    .first();
  if (!row) return null;
  return {
    key: "previous_archive_largest",
    startTime: row.sort_time || "",
    customersAffected: Number(row.max_customers || 0),
    territoryName: row.territory_name,
  };
}

async function municipalArchiveLatest(db, cutoff) {
  const result = await db
    .prepare(
      `
      SELECT b.territory_id, b.territory_name, b.max_customers,
             COALESCE(b.latest_start_time, b.last_seen_at, b.updated_at, '') AS sort_time
      FROM previous_outage_territory_bins AS b
        INDEXED BY idx_previous_outage_territory_bins_latest_dedupe
      WHERE b.assignment_type = 'primary'
        AND COALESCE(b.latest_start_time, b.last_seen_at, b.updated_at, '') >= ?
        AND NOT EXISTS (
          SELECT 1
          FROM previous_outage_territory_bins AS newer
            INDEXED BY idx_previous_outage_territory_bins_latest_dedupe
          WHERE newer.assignment_type = 'primary'
            AND COALESCE(newer.latest_start_time, newer.last_seen_at, newer.updated_at, '') =
                COALESCE(b.latest_start_time, b.last_seen_at, b.updated_at, '')
            AND newer.territory_id = b.territory_id
            AND (newer.updated_at > b.updated_at OR
                 (newer.updated_at = b.updated_at AND newer.hydro_polygon_id > b.hydro_polygon_id))
        )
      ORDER BY sort_time DESC, b.territory_id
      LIMIT 20
      `,
    )
    .bind(cutoff)
    .all();
  return (result.results || []).map(municipalArchiveLatestRow);
}

function sqlTimestampHoursAgo(hours) {
  return sqlTimestamp(new Date(Date.now() - hours * 60 * 60 * 1000));
}

function sqlTimestampDaysAgo(days) {
  return sqlTimestamp(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

function sqlTimestamp(date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

async function hydroGeometryRows(db, sourceType, versions) {
  const uniqueVersions = [...new Set((versions || []).filter(Boolean))];
  if (!uniqueVersions.length) return [];
  const rows = [];
  for (let index = 0; index < uniqueVersions.length; index += 80) {
    const versionChunk = uniqueVersions.slice(index, index + 80);
    const placeholders = versionChunk.map(() => "?").join(", ");
    const result = await db
      .prepare(
        `
        SELECT *
        FROM hydro_polygon_geometries
        WHERE source_type = ?
          AND source_version IN (${placeholders})
        `,
      )
      .bind(sourceType, ...versionChunk)
      .all();
    rows.push(...(result.results || []));
  }
  return rows;
}

function operationalMapLayers(rows, geometryRows, outageKind) {
  const groups = new Map();
  const geometriesByVersion = new Map();
  for (const geometry of geometryRows || []) {
    const parsed = { ...geometry, geometry_geojson: JSON.parse(geometry.geometry_geojson) };
    if (!geometriesByVersion.has(parsed.source_version)) {
      geometriesByVersion.set(parsed.source_version, []);
    }
    geometriesByVersion.get(parsed.source_version).push(parsed);
  }

  for (const row of rows || []) {
    if (!Number.isFinite(row.centroid_lat) || !Number.isFinite(row.centroid_lon)) continue;
    const geometry = assignedHydroGeometry(row, geometriesByVersion);
    const geometryId = geometry?.id || null;
    const stableGeometryKey = geometry
      ? [
          row.municipality_code || "",
          Number.isFinite(geometry.centroid_lat) ? geometry.centroid_lat.toFixed(2) : "",
          Number.isFinite(geometry.centroid_lon) ? geometry.centroid_lon.toFixed(2) : "",
        ].join(":")
      : null;
    const key = `${outageKind}:${
      outageKind === "previous_outage"
        ? stableGeometryKey || row.event_key || row.id
        : geometryId || row.id || row.event_key
    }`;
    const isOutage = outageKind === "outage" || outageKind === "previous_outage";
    const startTime =
      (isOutage ? row.outage_start_time || row.start_time : row.scheduled_start) || null;
    const endTime =
      (isOutage ? row.estimated_restore_time || row.end_time : row.scheduled_end) || null;
    const customersAffected = isOutage
      ? (row.customers_affected ?? row.customers_max ?? row.customers_min)
      : row.customers_affected;
    const event = {
      start_time: startTime,
      end_time: endTime,
      customers_affected: customersAffected,
      status: row.status,
      municipality_code: row.municipality_code,
      centroid_lat: row.centroid_lat,
      centroid_lon: row.centroid_lon,
      distance_m: null,
      sighting_count: row.record_count || 1,
    };
    const groupEventKey =
      row.event_key ||
      eventKey(
        isOutage ? "outage" : outageKind,
        row.municipality_code,
        row.centroid_lat,
        row.centroid_lon,
        isOutage ? row.interruption_type : "AIP",
        startTime,
      );
    if (!groups.has(key)) {
      groups.set(key, {
        outage_kind: outageKind,
        record_id: row.id || row.event_key,
        geometry_id: geometryId,
        geometry_key: geometryId != null ? `${outageKind}:${geometryId}` : null,
        geometry_geojson: geometry?.geometry_geojson || null,
        match_type: outageKind === "previous_outage" ? "previous_context_map" : "current_feed_map",
        distance_m: null,
        confidence: 0.5,
        municipality_code: row.municipality_code,
        customers_affected: customersAffected,
        status: row.status,
        interruption_type: isOutage ? row.interruption_type : "AIP",
        start_time: startTime,
        end_time: endTime,
        centroid_lat: row.centroid_lat,
        centroid_lon: row.centroid_lon,
        sort_time: startTime || row.last_seen_at || row.updated_at || null,
        event_count: outageKind === "previous_outage" ? 1 : row.record_count || 1,
        recent_events: [event],
        _eventKeys: outageKind === "previous_outage" ? new Set([groupEventKey]) : new Set(),
      });
    } else {
      const group = groups.get(key);
      if (outageKind === "previous_outage" && group._eventKeys.has(groupEventKey)) {
        continue;
      }
      if (outageKind === "previous_outage") group._eventKeys.add(groupEventKey);
      group.event_count += outageKind === "previous_outage" ? 1 : row.record_count || 1;
      group.recent_events.push(event);
      if (outageKind === "planned" || outageKind === "previous_outage") {
        group.customers_affected = Math.max(group.customers_affected || 0, customersAffected || 0);
      } else {
        group.customers_affected = (group.customers_affected || 0) + (customersAffected || 0);
      }
      if (String(startTime || "") > String(group.start_time || "")) {
        group.start_time = startTime;
        group.end_time = endTime;
        group.status = row.status;
        group.sort_time = startTime || row.last_seen_at || row.updated_at || null;
      }
    }
  }
  return [...groups.values()]
    .map((group) => {
      group._eventKeys = undefined;
      return group;
    })
    .sort((left, right) =>
      String(right.sort_time || "").localeCompare(String(left.sort_time || "")),
    );
}

function assignedHydroGeometry(row, geometriesByVersion) {
  const versions = [
    row.source_version,
    ...String(row.source_versions || "")
      .split(",")
      .map((version) => version.trim())
      .filter(Boolean),
  ].filter(Boolean);
  const candidates = versions.flatMap((version) => geometriesByVersion.get(version) || []);
  if (!candidates.length) return null;
  return candidates.reduce((best, candidate) => {
    const bestDistance = distanceMeters(
      row.centroid_lat,
      row.centroid_lon,
      best.centroid_lat,
      best.centroid_lon,
    );
    const candidateDistance = distanceMeters(
      row.centroid_lat,
      row.centroid_lon,
      candidate.centroid_lat,
      candidate.centroid_lon,
    );
    return candidateDistance < bestDistance ? candidate : best;
  }, candidates[0]);
}

async function runtimeStatusResponse(env) {
  const [versions, latest, earliest, outageSource, plannedSource, disclosureSync] =
    await Promise.all([
      env.DB.prepare("SELECT * FROM feed_versions").all(),
      env.DB.prepare(
        "SELECT source_type, source_version, fetched_at FROM hydro_snapshots ORDER BY fetched_at DESC LIMIT 1",
      ).first(),
      env.DB.prepare(
        "SELECT source_type, source_version, fetched_at FROM hydro_snapshots ORDER BY fetched_at ASC LIMIT 1",
      ).first(),
      readRuntimeSummary(env.DB, "hydro_source:bis"),
      readRuntimeSummary(env.DB, "hydro_source:aip"),
      readRuntimeSummary(env.DB, "disclosure_sync"),
    ]);
  const coverage = durableCoverageFromSummaries(
    outageSource?.summary,
    plannedSource?.summary,
    disclosureSync?.summary,
  );
  return jsonResponse({
    collector: {
      snapshot_count: null,
      snapshot_count_note: "disabled by default to avoid D1 full-table row-read scans",
      latest: latest || null,
      earliest: earliest || null,
    },
    coverage,
    versions: versions.results || [],
  });
}

function durableCoverageFromSummaries(outage = null, planned = null, disclosureSync = null) {
  return {
    outage_count: outage?.records ?? null,
    planned_count: planned?.records ?? null,
    event_count: null,
    geometry_count:
      outage?.polygons == null && planned?.polygons == null
        ? null
        : Number(outage?.polygons || 0) + Number(planned?.polygons || 0),
    outage_min_time: null,
    outage_max_time: null,
    planned_min_time: null,
    planned_max_time: null,
    disclosure_source_count: disclosureSync?.sources ?? null,
    disclosure_event_count: disclosureSync?.events ?? null,
    disclosure_metric_count: disclosureSync?.metrics ?? null,
  };
}

async function runtimeMapContextResponse(env) {
  const stored = await readRuntimeSummary(env.DB, "map_context");
  if (stored) return jsonResponse(stored.summary);
  return jsonResponse(await refreshRuntimeMapContextSummary(env.DB));
}

async function refreshRuntimeMapContextSummary(db, generatedAt = new Date().toISOString()) {
  const [regional, disclosure] = await Promise.all([
    runtimeRegionalMetricLayers(db),
    runtimeDisclosureLayers(db),
  ]);
  const summary = { regional_metric_layers: regional, disclosure_layers: disclosure };
  await storeRuntimeSummary(db, "map_context", summary, generatedAt);
  return summary;
}

async function runtimeRegionalMetricLayers(db) {
  const rows = await db
    .prepare(
      `
      SELECT m.*, s.dai_number, s.title, s.attachment_url, g.centroid_lon, g.centroid_lat
      FROM disclosure_annual_metrics m
      JOIN disclosure_sources s ON s.source_key = m.source_key
      LEFT JOIN disclosure_geometries g
        ON g.source_key = s.source_key
       AND g.geography_label = m.geography_label
      WHERE m.geography_type = 'administrative_region'
      ORDER BY m.geography_label, COALESCE(m.year, 0) DESC, s.dai_number DESC
      `,
    )
    .all();
  const groups = new Map();
  for (const item of rows.results || []) {
    const key = item.geography_label;
    if (!groups.has(key)) {
      groups.set(key, {
        outage_kind: "regional_metric",
        source_dai: item.dai_number,
        source_title: item.title,
        source_url: item.attachment_url,
        source_dais: [],
        geography_label: item.geography_label,
        geography_type: item.geography_type,
        year: item.year,
        period_label: item.period_label,
        outage_count: item.outage_count,
        average_duration_minutes: item.average_duration_minutes,
        continuity_index_minutes: item.continuity_index_minutes,
        long_outage_count: item.long_outage_count,
        centroid_lon: item.centroid_lon,
        centroid_lat: item.centroid_lat,
        geometry_geojson: null,
        metrics: [],
      });
    }
    const group = groups.get(key);
    if (!group.source_dais.includes(item.dai_number)) group.source_dais.push(item.dai_number);
    group.metrics.push({
      source_dai: item.dai_number,
      source_title: item.title,
      source_url: item.attachment_url,
      year: item.year,
      period_label: item.period_label,
      outage_count: item.outage_count,
      average_duration_minutes: item.average_duration_minutes,
      continuity_index_minutes: item.continuity_index_minutes,
      long_outage_count: item.long_outage_count,
    });
  }
  return [...groups.values()].sort((left, right) =>
    String(left.geography_label).localeCompare(String(right.geography_label)),
  );
}

async function runtimeDisclosureLayers(db) {
  const rows = await db
    .prepare(
      `
      SELECT e.id, e.start_time, e.end_time, e.duration_seconds, e.customers_affected,
             e.cause, e.equipment, e.geography_label, e.geography_type, e.precision_label,
             s.dai_number, s.title, s.attachment_url, g.centroid_lon, g.centroid_lat
      FROM disclosure_outage_events e
      JOIN disclosure_sources s ON s.source_key = e.source_key
      LEFT JOIN disclosure_geometries g
        ON g.source_key = s.source_key
       AND g.geography_label = e.geography_label
      ORDER BY COALESCE(e.start_time, e.updated_at) DESC
      `,
    )
    .all();
  const groups = new Map();
  for (const item of rows.results || []) {
    const key = `${item.geography_type}:${item.geography_label}`;
    if (!groups.has(key)) {
      groups.set(key, {
        outage_kind: "disclosure",
        source_dai: item.dai_number,
        source_title: item.title,
        source_url: item.attachment_url,
        source_dais: [],
        source_titles: {},
        municipality_code: item.geography_label,
        geography_type: item.geography_type,
        precision_label: item.precision_label,
        centroid_lon: item.centroid_lon,
        centroid_lat: item.centroid_lat,
        geometry_geojson: null,
        record_count: 0,
        start_min: null,
        start_max: null,
        duration_seconds_total: 0,
        cause_counts: {},
        recent_events: [],
      });
    }
    const group = groups.get(key);
    if (!group.source_dais.includes(item.dai_number)) {
      group.source_dais.push(item.dai_number);
      group.source_titles[item.dai_number] = item.title;
    }
    group.record_count += 1;
    if (item.start_time) {
      group.start_min = group.start_min
        ? String(group.start_min) < item.start_time
          ? group.start_min
          : item.start_time
        : item.start_time;
      group.start_max = group.start_max
        ? String(group.start_max) > item.start_time
          ? group.start_max
          : item.start_time
        : item.start_time;
    }
    if (item.duration_seconds !== null) group.duration_seconds_total += item.duration_seconds;
    const cause = item.cause || "Unknown";
    group.cause_counts[cause] = (group.cause_counts[cause] || 0) + 1;
    if (group.recent_events.length < 12) {
      group.recent_events.push({
        start_time: item.start_time,
        end_time: item.end_time,
        duration_seconds: item.duration_seconds,
        cause: item.cause,
        row_area: item.equipment,
        customers_affected: item.customers_affected,
        source_dai: item.dai_number,
      });
    }
  }
  return [...groups.values()]
    .map((group) => {
      const topCauses = Object.entries(group.cause_counts)
        .sort(
          (left, right) => right[1] - left[1] || String(right[0]).localeCompare(String(left[0])),
        )
        .slice(0, 4)
        .map(([cause, count]) => ({ cause, count }));
      const { cause_counts: _causeCounts, ...publicGroup } = group;
      return { ...publicGroup, top_causes: topCauses };
    })
    .sort((left, right) =>
      `${left.source_dai}:${left.municipality_code}`.localeCompare(
        `${right.source_dai}:${right.municipality_code}`,
      ),
    );
}

async function recordRunStarted(db, jobName, startedAt) {
  return db
    .prepare(
      "INSERT INTO ingestion_runs (job_name, started_at, status, summary_json) VALUES (?, ?, ?, ?)",
    )
    .bind(jobName, startedAt, "running", "{}")
    .run();
}

async function recordRunFinished(db, runId, status, summary) {
  const finishedAt = new Date().toISOString();
  return retryD1Operation(() =>
    db
      .prepare(
        "UPDATE ingestion_runs SET finished_at = ?, status = ?, summary_json = ? WHERE id = ?",
      )
      .bind(finishedAt, status, JSON.stringify(summary), runId)
      .run(),
  );
}

function safeGet(values, index) {
  return Array.isArray(values) && index < values.length ? values[index] : null;
}

function maybeInt(value) {
  if (value === null || value === undefined || value === "" || value === "null") return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseCentroid(raw) {
  if (!raw) return [null, null];
  if (Array.isArray(raw) && raw.length >= 2) return [Number(raw[0]), Number(raw[1])];
  if (typeof raw === "string") {
    const parts = raw.trim().replace(/^\[/, "").replace(/\]$/, "").split(",");
    if (parts.length >= 2) return [Number(parts[0]), Number(parts[1])];
  }
  return [null, null];
}

function eventKey(outageKind, municipality, centroidLat, centroidLon, interruptionType, startTime) {
  const roundedLat = Number.isFinite(centroidLat) ? centroidLat.toFixed(3) : "0.000";
  const roundedLon = Number.isFinite(centroidLon) ? centroidLon.toFixed(3) : "0.000";
  const timeBucket = String(startTime || "").slice(0, 16);
  return `${outageKind}|${municipality || ""}|${roundedLat}|${roundedLon}|${interruptionType || ""}|${timeBucket}`;
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
