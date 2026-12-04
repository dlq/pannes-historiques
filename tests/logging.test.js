import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { fetchContainerRequest } from "../src/container-proxy.js";
import {
  buildEvent,
  httpError,
  LOG_CONTRACT,
  logEvent,
  MAX_EVENT_BYTES,
  requestRoute,
  safeError,
  safeErrorSummary,
} from "../src/logging.js";

const contract = JSON.parse(
  readFileSync(new URL("fixtures/logging-contract.json", import.meta.url)),
);
const canary = "private-query-canary token-canary 45.9876543 203.0.113.71\nforged-log";

test("runtime event contract matches the shared fixture", () => {
  const { cases: _cases, ...expected } = contract;
  assert.deepEqual(LOG_CONTRACT, expected);
});
for (const [index, entry] of contract.cases.entries()) {
  test(`shared event and privacy contract ${index}`, () => {
    const row = buildEvent(entry.event, entry.level, entry.fields);
    const { log_schema_version, timestamp, level, service, environment, event, ...fields } = row;
    assert.equal(log_schema_version, 1);
    assert.match(timestamp, /Z$/);
    assert.equal(service, "worker");
    assert.equal(environment, "production");
    assert.equal(level, entry.level);
    assert.equal(
      event,
      contract.events.includes(entry.event) ? entry.event : "logging_event_rejected",
    );
    assert.deepEqual(fields, entry.expected);
    assert.ok(!JSON.stringify(row).includes("canary"));
  });
}

test("errors keep safe categories and HTTP status without raw message or stack", () => {
  const error = new Error(canary);
  assert.deepEqual(safeError(error), { error_type: "Error", error_code: "operation_failed" });
  assert.equal(safeErrorSummary(error), "operation_failed:Error");
  const { error_frames, ...httpDetails } = safeError(httpError(503));
  assert.deepEqual(httpDetails, {
    error_type: "Error",
    error_code: "http_error",
    status_code: 503,
  });
  assert.ok(error_frames.every((frame) => /^logging\.js:\d+:\d+$/.test(frame)));
  assert.equal(safeError(new Error(`D1 DB is overloaded ${canary}`)).error_code, "d1_overloaded");
  const hostile = new Proxy(
    {},
    {
      get() {
        throw new Error(canary);
      },
    },
  );
  assert.equal(safeError(hostile).error_code, "operation_failed");
});

test("unknown fields and oversized input remain bounded without stringifying objects", () => {
  const fields = Object.fromEntries(
    Array.from({ length: 1000 }, (_, i) => [
      `${i}-${canary}`,
      {
        toString() {
          throw new Error(canary);
        },
      },
    ]),
  );
  fields.steps = { [canary]: 1 };
  assert.ok(
    JSON.stringify(buildEvent("request_failed", "ERROR", fields)).length <= MAX_EVENT_BYTES,
  );
  for (const duration_ms of [NaN, Infinity, -Infinity, -1, true])
    assert.ok(!("duration_ms" in buildEvent("request_timing", "INFO", { duration_ms })));
  assert.equal(requestRoute(`/unknown-${canary}`), "unmatched");
  assert.equal(requestRoute(`/static/${canary}`), "static");
});

test("console and serialization failures do not break application code", () => {
  const original = console.error;
  try {
    console.error = () => {
      throw new Error(canary);
    };
    assert.doesNotThrow(() =>
      logEvent("request_failed", { level: "ERROR", error: new Error(canary) }),
    );
    assert.doesNotThrow(() =>
      logEvent(
        "request_failed",
        new Proxy(
          {},
          {
            ownKeys() {
              throw new Error(canary);
            },
          },
        ),
      ),
    );
  } finally {
    console.error = original;
  }
});

test("container failure keeps its original rejection while emitting a private-data-free event", async () => {
  const error = new Error(canary);
  const rows = [];
  const original = console.error;
  console.error = (row) => rows.push(row);
  try {
    const env = {
      PANNES_CONTAINER: {
        getByName() {
          return {
            fetch: async () => {
              throw error;
            },
          };
        },
      },
    };
    await assert.rejects(
      fetchContainerRequest(
        new Request("https://pannes.ca/private-query-canary?q=token-canary", {
          headers: { Authorization: "Bearer token-canary" },
        }),
        env,
      ),
      (value) => value === error,
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].event, "container_fetch_failed");
    assert.equal(rows[0].route, "unmatched");
    assert.equal(rows[0].error_type, "Error");
    assert.ok(!JSON.stringify(rows).includes("canary"));
  } finally {
    console.error = original;
  }
});

test("safe stack locations exclude messages, source lines, arbitrary paths and URL query strings", () => {
  const error = {
    name: "Error",
    message: canary,
    stack: `Error: ${canary}\n    at read (/app/src/worker.js:42:3)\n    at retry (/app/src/d1-retry.js:7:4)\n    at private (/unknown/private-query-canary.js:1:2)\n    at url (https://example.test/worker.js?q=token-canary:1:2)`,
  };
  const row = safeError(error);
  assert.deepEqual(row.error_frames, ["worker.js:42:3", "d1-retry.js:7:4"]);
  assert.ok(!JSON.stringify(row).includes("canary"));
});

function workerEntrypoints(context) {
  const source = readFileSync(new URL("../src/worker.js", import.meta.url), "utf8");
  const start = source.indexOf("export default {");
  const end = source.indexOf("async function handleFetch", start);
  return runInNewContext(
    source.slice(start, end).replace("export default", "globalThis.worker ="),
    {
      logEvent,
      HYDRO_CRONS: new Set(["hydro"]),
      MAINTENANCE_CRONS: new Set(["maintenance"]),
      DISCLOSURE_CRONS: new Set(["disclosures"]),
      ...context,
    },
  );
}

test("Worker platform entrypoints never propagate a raw private failure or cause", async () => {
  const error = new Error(canary);
  const rows = [];
  const original = console.error;
  console.error = (row) => rows.push(row);
  try {
    const worker = workerEntrypoints({
      handleFetch: async () => {
        throw error;
      },
      runHydroSchedule: async () => {
        throw error;
      },
    });
    await assert.rejects(
      worker.fetch(new Request("https://pannes.ca/?q=token-canary"), {}),
      (failure) => failure.message === "request_failed" && failure.cause === undefined,
    );
    const jobs = [];
    await worker.scheduled({ cron: "hydro" }, {}, { waitUntil: (promise) => jobs.push(promise) });
    await assert.rejects(
      jobs[0],
      (failure) => failure.message === "scheduled_job_failed" && failure.cause === undefined,
    );
    assert.deepEqual(
      rows.map((row) => row.event),
      ["request_failed", "job_failed"],
    );
    assert.ok(!JSON.stringify(rows).includes("canary"));
  } finally {
    console.error = original;
  }
});

test("oversized stack-frame strings are rejected within the event bounds", () => {
  const row = buildEvent("request_failed", "ERROR", {
    error_frames: [`${"-".repeat(100000)}.js:1:2`, "web.py:123"],
  });
  assert.deepEqual(row.error_frames, ["web.py:123"]);
});
