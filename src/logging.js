// Operational events only: never serialize arbitrary messages, URLs or Error objects.
const EVENTS = new Set(
  "archive_refresh_completed archive_refresh_started collection_failed container_failed container_fetch_completed container_fetch_failed container_started container_stopped dependency_failed dependency_retry health_check_failed ingestion_unhealthy job_failed logging_event_rejected maintenance_step_failed process_log request_failed request_timing sheet_request_failed summary_publication_failed unknown_cron unstructured_log usage_read_failed usage_write_failed".split(
    " ",
  ),
);
const NUMERIC_FIELDS = new Set(
  "attempt consecutive_failures delay_ms duration_ms error_count processed_count snapshot_age_minutes".split(
    " ",
  ),
);
const BOOL_FIELDS = new Set("has_coordinates has_query".split(" "));
const ENUM_FIELDS = new Map(
  Object.entries({
    route: new Set(
      "about autocomplete blocked collect collect_aip collect_bis collect_changed collect_disclosures container cost_health cron_disclosures cron_disclosures_batch cron_disclosures_parse_source cron_hydro cron_hydro_durable_fetch debug_timing_search durable_history_nearby durable_hydro durable_nearby durable_runtime durable_status favicon_alias healthz humans_txt index ingestion_health internal_disclosure_source_file internal_disclosures_export internal_raw_snapshot leaflet_css_tombstone leaflet_js_tombstone llms_txt map_context_geometries map_layer robots_txt search search_location search_map_alias security_txt_alias service_worker sheet sitemap_xml static unmatched usage_collection usage_evidence well_known_security_txt".split(
        " ",
      ),
    ),
    operation: new Set(
      "archive_health archive_summary container_fetch container_hydro_sync d1_idempotent derived_hydro_feed_history disclosure_sync durable_history durable_hydro durable_nearby durable_runtime geocode_cache hydro_schedule ingestion_health listen maintenance_schedule municipal_archive shutdown signal startup usage_evidence worker_exit worker_start worker_timeout".split(
        " ",
      ),
    ),
    error_type: new Set(
      "AbortError AggregateError ConnectionError DatabaseError Error HTTPError JSONDecodeError OSError OperationalError RangeError ReferenceError RuntimeError SyntaxError TimeoutError TypeError URIError URLError ValueError exception".split(
        " ",
      ),
    ),
    error_code: new Set(
      "aborted d1_overloaded http_error invalid_data operation_failed timeout".split(" "),
    ),
    job_name: new Set(
      "disclosure_archive disclosure_sync disclosures disclosures_batch hydro_changed maintenance".split(
        " ",
      ),
    ),
    method: new Set("DELETE GET HEAD OPTIONS PATCH POST PUT".split(" ")),
    domain: new Set("archive context current overview planned".split(" ")),
    scope: new Set("local province".split(" ")),
    language: new Set("en fr".split(" ")),
    source: new Set("aip bis".split(" ")),
  }),
);
const FRAME_MODULES = new Set(
  "web.py perf.py services.py hydro.py disclosures.py durable_runtime.py geocoding.py safe_files.py db.py logging.py worker.js container.js container-proxy.js usage-evidence.js d1-retry.js logging.js".split(
    " ",
  ),
);
const FRAME = /^([a-z0-9_-]{1,64}\.(?:py|js)):[1-9][0-9]{0,6}(?::[1-9][0-9]{0,5})?$/;
const CURSOR = /^bispoly:[0-9]{14}:[0-9]{1,10}$/;
function safeFrame(value) {
  const match = typeof value === "string" && value.length <= 80 ? value.match(FRAME) : null;
  return Boolean(match && FRAME_MODULES.has(match[1]));
}
export const LOG_CONTRACT = Object.freeze({
  events: [...EVENTS].sort(),
  frame_modules: [...FRAME_MODULES].sort(),
  numeric_fields: [...NUMERIC_FIELDS].sort(),
  boolean_fields: [...BOOL_FIELDS].sort(),
  enum_fields: Object.fromEntries(
    [...ENUM_FIELDS].map(([key, values]) => [key, [...values].sort()]),
  ),
});
const REQUEST_ID =
  /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[a-f0-9]{16,32}-[A-Z0-9]{3})$/;
export const MAX_EVENT_BYTES = 8192;

export function safeError(error) {
  try {
    const name = error?.name;
    const error_type = ENUM_FIELDS.get("error_type").has(name) ? name : "exception";
    const message = typeof error?.message === "string" ? error.message : "";
    const error_code = message.includes("D1 DB is overloaded")
      ? "d1_overloaded"
      : name === "TimeoutError"
        ? "timeout"
        : name === "AbortError"
          ? "aborted"
          : message === "http_error"
            ? "http_error"
            : "operation_failed";
    const result = { error_type, error_code };
    if (
      Number.isInteger(error?.status_code) &&
      error.status_code >= 100 &&
      error.status_code <= 599
    )
      result.status_code = error.status_code;
    if (typeof error?.stack === "string") {
      const frames = error.stack
        .slice(0, 20000)
        .split("\n")
        .slice(1, 21)
        .flatMap((line) => {
          const match = line.match(
            /(?:^|[ /])([a-z0-9_-]{1,64}\.js:[1-9][0-9]{0,6}:[1-9][0-9]{0,5})\)?$/,
          );
          return match && safeFrame(match[1]) ? [match[1]] : [];
        });
      if (frames.length) result.error_frames = frames;
    }
    return result;
  } catch {
    return { error_type: "exception", error_code: "operation_failed" };
  }
}

export function safeErrorSummary(error) {
  const { error_code, error_type, status_code } = safeError(error);
  return `${error_code}:${error_type}${status_code ? `:${status_code}` : ""}`;
}

export function httpError(statusCode) {
  const error = new Error("http_error");
  error.status_code = statusCode;
  return error;
}

export function buildEvent(event, level = "INFO", fields = {}) {
  const payload = {
    log_schema_version: 1,
    timestamp: new Date().toISOString(),
    level: ["DEBUG", "INFO", "WARN", "ERROR"].includes(level) ? level : "INFO",
    event: EVENTS.has(event) ? event : "logging_event_rejected",
    service: "worker",
    environment: "production",
  };
  if (!EVENTS.has(event)) return payload;
  for (const [key, value] of Object.entries(fields)) {
    if (ENUM_FIELDS.has(key) && typeof value === "string" && ENUM_FIELDS.get(key).has(value))
      payload[key] = value;
    else if (
      NUMERIC_FIELDS.has(key) &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 1e15
    )
      payload[key] = value;
    else if (BOOL_FIELDS.has(key) && typeof value === "boolean") payload[key] = value;
    else if (key === "status_code" && Number.isInteger(value) && value >= 100 && value <= 599)
      payload[key] = value;
    else if (key === "request_id" && typeof value === "string" && REQUEST_ID.test(value))
      payload[key] = value;
    else if (key === "source_cursor" && typeof value === "string" && CURSOR.test(value))
      payload[key] = value;
    else if (key === "error_frames" && Array.isArray(value))
      payload[key] = value.slice(0, 20).filter(safeFrame);
    else if (key === "run_id" && Number.isInteger(value) && value > 0 && value <= 1e15)
      payload[key] = value;
  }
  if (new TextEncoder().encode(JSON.stringify(payload)).length > MAX_EVENT_BYTES)
    return { ...buildEvent("logging_event_rejected"), truncated: true };
  return payload;
}

export function logEvent(event, options = {}) {
  try {
    const { level = "INFO", error, ...fields } = options;
    const payload = buildEvent(event, level, {
      ...fields,
      ...(error === undefined ? {} : safeError(error)),
    });
    const method = { DEBUG: "debug", INFO: "log", WARN: "warn", ERROR: "error" }[payload.level];
    console[method](payload);
  } catch {
    // A logger/serialization failure must not alter request or job behavior.
  }
}

export function requestRoute(pathname) {
  const routes = {
    "/": "index",
    "/about": "about",
    "/sheet": "sheet",
    "/search": "search",
    "/search-location": "search_location",
    "/autocomplete": "autocomplete",
    "/healthz": "healthz",
    "/robots.txt": "robots_txt",
    "/sitemap.xml": "sitemap_xml",
    "/service-worker.js": "service_worker",
  };
  if (Object.hasOwn(routes, pathname)) return routes[pathname];
  return pathname.startsWith("/static/") ? "static" : "unmatched";
}
