# Operations

This document keeps production and release-check details out of `PLANS.md`.

## Local Runtime

Run the local app:

```bash
uv run python server.py serve
```

The default local URL is `http://127.0.0.1:8000`.

This standalone Flask path does not emulate the Worker's D1-backed `POST /api/usage` route. A local
`404` for that optional write is expected and does not block interface actions. Exercise the route's
validation, aggregation, retention, and authorization behavior through the Node tests and a Wrangler
dry run before deployment.

## Deployment

Production deploy command:

```bash
npx wrangler deploy
```

Do not deploy unless explicitly requested. For deployment-related changes, run a dry run first:

```bash
npx wrangler deploy --dry-run
```

For a release that changes `app/`, `pyproject.toml`, or other container image inputs, verify that
the container image/version changed as well as the Worker version, and roll out the container
immediately:

```bash
npx wrangler deploy --containers-rollout immediate
```

`--containers-rollout=none` is appropriate only for Worker-only changes. It leaves Flask-rendered
pages and assets, including `/service-worker.js`, on the prior container image.

## Production Smoke Checks

Include these after a deploy:

- `/healthz`
- `/api/health/ingestion` returns `200` with an empty `problems` array, covering both ingestion freshness and archive-summary coherence
- homepage in English and French
- representative address search
- private durable status through an authorized operational check, not a public unauthenticated URL
- static app assets and service worker
- container status/image if the deploy touched container code

## Ingestion Monitoring And Archive Health

`GET /api/health/ingestion` is public, exposes ingestion freshness facts, and returns `503` when the latest Hydro snapshot is stale or the recent failure streak is sustained. Hydro ingestion follows Hydro-Quebec's documented 15-minute source cadence. A separate Worker maintenance cron runs hourly, and the `Ingestion health monitor` GitHub Actions workflow polls the public health endpoint at minute 17 of every hour; either failing signal is actionable.

It also returns `503` when the materialized archive summary is missing for a non-empty archive or contradicts itself. A source-cursor mismatch during the bounded refresh interval appears in `warnings`, while the public Archive response marks that stored summary stale; it does not make otherwise fresh ingestion unhealthy. Public Archive requests must not rebuild the summary from the large archive-bin tables. Coherence checks cover a shorter window exceeding the longer one containing it, a territory holding more outages than the whole year, or a largest single outage above the year's cumulative total. Those checks run against the summary actually being served, not a freshly built one. A problem here is a data-plane fault: ingestion may be perfectly current while the Archive report is missing or shows impossible figures. Read both `problems` and `warnings` to distinguish those conditions.

`GET /api/durable/runtime/map-context` serves the `map_context` runtime summary when it exists. Disclosure sync refreshes that summary after D1 disclosure writes; the relational map-context builder is a fallback and explicit refresh path, not the normal public request path.

For the private archive audit, use an operation token to query:

```bash
curl -fsS -H "X-Pannes-Operation-Token: $PANNES_OPERATION_TOKEN" \
  https://pannes.ca/api/durable/runtime/municipal-archive/completeness
```

The response distinguishes polygons with a municipal assignment, overlap-only polygons, polygons outside all administrative-territory bounding boxes, and polygons that intersect a territory bounding box but have no assignment. The latter require backfill or geometry review.

The hourly Worker maintenance schedule expires `ingestion_runs` left in `running` for more than three hours and purges terminal run records older than 30 days. It also prunes old derived current/planned marker rows after they have been superseded by a newer source version; raw Hydro API payloads remain in R2 and `hydro_snapshots` keeps their provenance. It checks municipal archive backfill progress hourly. Usage-evidence and geocode-cache retention cleanup are gated to run at most once per day. Maintenance does not delete raw R2 inputs, D1 geometry, municipal archive bins, or resolved-event history. See [ADR 0005](adr/0005-d1-archive-retention-and-compaction.md).

Before deploying a Worker release that includes a D1 migration, apply only the reviewed migration file or files introduced by that release, then run the Worker deployment. Record the migration identifiers in the release evidence. Do not re-run an already-applied historical migration such as `0011_archive_health_indexes.sql`:

```bash
npx wrangler d1 execute pannes-historiques --remote --file migrations/NNNN_descriptive_name.sql
```

## Private Usage Evidence

The browser sends only allowlisted `feature` and `action` pairs to `POST /api/usage`. The Worker aggregates them directly into UTC daily rows and never persists raw events, addresses, queries, coordinates, IP addresses, user agents, identifiers, or fingerprints. Rows older than 90 days are deleted by the daily-gated Worker maintenance cleanup.

Read the private operational report with the operation token:

```bash
curl -fsS -H "X-Pannes-Operation-Token: $PANNES_OPERATION_TOKEN" \
  https://pannes.ca/api/ops/usage-evidence
```

Treat every value as an interaction count, never a person, session, or unique visitor. Check `collection_status`, the human/non-human split, and the retention cutoff before using the figures. Migration `0012_usage_evidence.sql` is already applied in production; do not reapply it. The eight-week usage review is complete (see NOTES.md); continue the existing 90-day aggregates and coverage checks.

The Cloudflare Free plan exposes one rate-limiting-rule slot, so usage writes share the active rule
`autocomplete and usage per IP` with autocomplete:

- expression: `(http.request.method eq "GET" and http.request.uri.path eq "/autocomplete") or (http.request.method eq "POST" and http.request.uri.path eq "/api/usage")`
- counting characteristic: IP, used only by Cloudflare's edge rule and never written to the usage tables
- threshold: 10 combined matching requests per 10 seconds
- action: Block, status `429`, mitigation timeout 10 seconds

The threshold permits ordinary interface actions while bounding autocomplete abuse, D1 write
amplification, and obvious counter flooding. Roll back by disabling the named rule; disabling usage
collection also requires removing or pausing the browser calls so a missing endpoint is not mistaken
for an active zero-use day.

## Autocomplete Rate Limit

Cloudflare, not Flask, enforces the public abuse boundary for `GET /autocomplete` through the same
`autocomplete and usage per IP` rule above. This is the Free-plan-compatible equivalent of the
intended per-minute boundary: that plan exposes only a 10-second counting period and mitigation
duration and one rule slot. Do not apply it to cached assets. The browser shows a concise retry
message for `429`; non-browser callers receive Cloudflare's block response. Roll back by disabling
the named rule. Do not weaken the live threshold without first documenting the abuse and D1-write
tradeoff.

Verify after deployment from an operator-controlled test IP: confirm a normal request returns `200`, then exceed the threshold within 10 seconds and confirm the next request returns `429`; wait 10 seconds and confirm the same request returns `200` again. Record only the date, rule name, and outcome in `NOTES.md`; do not commit dashboard exports or account data.

## Static Asset Performance Checks

The repeatable [browser module baseline](browser-module-baseline.md) uses
`node scripts/maintenance/browser-module-baseline.mjs` for three isolated cold/warm pairs
at desktop/mobile viewport sizes. It records document-level JS/CSS timings and sizes, with
GPC enabled; it excludes worker-context and cross-origin traffic and does not emulate phone performance.

For complementary Cloudflare static-asset HTTP performance work, use cold and warm `curl -fsS -w` probes for:

- `/static/app.css`
- `/static/app.js`
- each first-party ES module
- `/static/icons.svg`
- `/service-worker.js`
- `/static/manifest.webmanifest`
- Noto Sans font files
- vendored MapLibre assets

Record HTTP status, `cf-cache-status`, `cache-control`, `etag`, `content-encoding`, transfer size, TTFB, and total time. Repeat with a cache-busting query and without one. Compare browser DevTools waterfalls and Cloudflare Observatory/Lighthouse results before deciding whether a bundler or different asset strategy is justified.

## Edge-Injected HTML And Analytics Configuration

Verified in the authenticated Cloudflare dashboard on 2026-11-01: pannes.ca uses automatic
Web Analytics setup, with **Enable, excluding visitor data in the EU** selected under Real User
Measurements (RUM). The UI states that the JS snippet is not injected for EU visitors. Production
HTML outside that exclusion was observed with the injected `static.cloudflareinsights.com` beacon;
`app/web.py` explicitly permits that host in CSP. No setting was changed during this review.
The existing Wrangler credential received HTTP 403 on the account-level RUM API; authenticated
dashboard inspection supplied the configuration evidence instead, without expanding token scope.

This Cloudflare browser measurement is separate from the repository's allowlisted `POST /api/usage`
counters and their GPC/DNT handling. Do not claim that all Cloudflare browser telemetry is disabled
or infer that application opt-outs control the injected script. FR/EN About privacy wording deployed in `5108b5c`
now discloses the performance script, its separate destination and the current EU exclusion;
live checks confirmed both languages after rollout. The prior blanket “no third-party trackers” wording was inaccurate
for the observed served page. Changing or disabling RUM would be a separate operational decision.

References: [RUM beacon](https://developers.cloudflare.com/speed/observatory/rum-beacon/) and
[automatic-injection API field](https://developers.cloudflare.com/api/resources/rum/subresources/site_info/methods/list/).
For HTML parity checks, identify the exact edge injection explicitly; do not silently weaken
JS/CSS byte checks or strip arbitrary scripts.

## Generated Evidence

Playwright screenshots, JSON snapshots, live UI audit output, and other temporary test or audit outputs belong under the ignored repository-local `tmp/` directory. Commit durable conclusions to `NOTES.md`, `PLANS.md`, `CHANGELOG.md`, or focused docs rather than committing raw generated artifacts.

## Logging And Diagnostic History

Implementation status, December 4: safe structured logging deployed from `456b4f1`, Worker `0e90bb72-7759-4c20-b674-a03596f15d2b`, actual container version 140 in ord10. The pre-deployment production inspection found Worker logs persisted at head sampling 1, invocation logs enabled, query-string redaction disabled, traces disabled, Worker Logpush disabled and zero tail consumers. Container version 138 has logging enabled. GitHub's repository log/artifact retention is 90 days (maximum 90). Stored-log query access returned 403 with the current credentials; exact dataset retention, billable usage, account export destinations and inherited production Gunicorn environment remain unverified. A bounded live-tail session returned five invocation records/three console records, including one query-bearing URL; only counts were retained and the session was removed.

The deployed image emits one-line JSON Python records and structured Worker objects with `log_schema_version`, UTC `timestamp`, `level`, `event`, `service` and `environment`. Filter by stable `event`, `operation`, safe `request_id`/`run_id`, `error_code`, `error_type`, `status_code` and `duration_ms`. Python `steps`/`attrs` have fixed names and safe types. `error_frames` contains only known application filenames and line numbers, never a raw traceback/message/local variable. Unknown text logs are classified without their text; Gunicorn lifecycle events retain a safe operation label. CLI result data stays on stdout and logging goes to stderr.

Useful events include `request_timing`, `sheet_request_failed`, `container_fetch_completed`, `container_fetch_failed`, `dependency_retry`, `dependency_failed`, `job_failed`, `maintenance_step_failed`, `summary_publication_failed`, `ingestion_unhealthy` and `archive_refresh_started`/`archive_refresh_completed`. First identify the failed operation and its safe category/status/location; check the D1 job outcome and public ingestion health before inferring a sustained incident. The initial slice preserves existing event volume and the terminal-job lifecycle; it does not yet provide end-to-end correlation or transition-based health alerts.

Production settings now confirm `observability.redact_query_string: true` and head sampling 1. A bounded live-tail check verified schema-v1 events and excluded benign query canaries from custom events and invocation URLs. No raw visitor records were saved. This does not retroactively redact old records or establish every hosting/security product's behavior; keep the existing broad About-page disclosure.

Production has no application file to rotate. Cloudflare documents seven-day managed expiry and December 1's shared ingestion/storage pricing; actual account retention/cost verification is still pending. D1's existing job cleanup remains 30 days, with three-hour stranded-run expiry. Do not add runtime logs to the raw-source R2 bucket. Optional local file rotation, capture cleanup, success sampling and GitHub retention changes remain pending under the [logging plan](plans/logging.md). Ignore rules alone do not clean up captures.

For an incident, use the account dashboard or a short, scoped live tail, inspect only required fields, and retain a sanitized excerpt with explicit purpose/expiry when necessary. Never paste credentials, full URLs/searches, coordinates, headers or raw error/provider bodies into notes or public artifacts. Do not export all request logs as a default diagnostic step. Existing stored records retain their existing expiry; this change performs no retrospective deletion.

## Shared Hydro geometry migration and recovery

The December 11 shared-D1 physical model is documented in [ADR 0009](adr/0009-shared-hydro-geometry-in-d1.md). Use the [bounded migration/rollback runbook](../scripts/maintenance/geometry-sharing/README.md); its stage/copy/cutover/reclaim actions are separate from the numbered migration runner. Never reapply geometry table/index migrations 0007/0013 to the compatibility view. Capture the target ID, private verified checkpoint, recovery bookmark, parity evidence and dated D1 size before/after.

The tested D1 export emits view triggers before their dependent view. Prepare private restores with `uv run python -m scripts.maintenance.d1_restore_order INPUT OUTPUT` before executing them on an isolated target; it streams data and creates views before triggers. Do not replay materialized rows through active mirror/write triggers. This does not change backup privacy or production authorization requirements. Post-reclaim rollback reconstructs from current shared observations/payloads and mirrors new writes; restoring an older checkpoint over ongoing ingestion would lose the tail.

## Versioned archive-bin storage

See [ADR 0010](adr/0010-share-cold-archive-bin-metadata.md) and the [bin rollout specification](plans/archive-bin-storage.md). Prepared Worker and maintenance CLI code must support the active `archive_bin_schema` generation before publication. Do not run an older CLI after switching. Hot reads use physical tables and their own index namespaces; the shared write view accepts INSERT, not an outer UPSERT. Stale-generation rejections reload/retry the original bound operation, not a reconstructed or truncated payload.

Use the bounded migrator's explicit phase actions; capture a current affected-table backup, full schema and recovery bookmark. Filtered D1 exports observed here omit explicit indexes: supplement the export with captured index/trigger DDL and verify a complete restore before rehearsal. Run `indexes` after copying to bulk-pack the inactive nonunique reader indexes before publication; it retains uniqueness and resumes with durable progress. Reclaim legacy duplicates in small transactions after live verification; never use the offline prototype's large DROP/rebuild sequence on production. A 401 administrative-token failure stops the tool; refresh Wrangler authentication, inspect the durable phase and resume the same bounded action. Do not reset its cursor or replay staging. Rollback reconstructs the current data including the ingestion tail and publishes `rollback-v1`; keep recovery representations until separately reviewed bounded cleanup.
