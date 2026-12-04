# ADR 0008: Use Bounded Structured Operational Logs

- Status: Accepted for implementation; production rollout pending
- Recorded: 2026-12-04

## Context

Worker and Python logs mix strings, objects and JSON, repeat large error summaries and can retain visitor IPs, exception URLs and query-bearing cache keys. Diagnostics need consistent fields without creating another source of visitor or address history. Production uses Cloudflare-managed logs; container files are ephemeral.

## Decision

Keep production stdout/stderr and Cloudflare collection. `app/logging.py` and `src/logging.js` implement internal `log_schema_version: 1` with matching event/field registries tested against a shared fixture. Use UTC timestamps, stable event names, severity, service/environment, `duration_ms`, `status_code`, safe request/run IDs and reviewed operation-specific fields. Retain only known routes, numeric/boolean timing attributes, known error categories and bounded application-module/line stack locations. Do not serialize arbitrary messages, exception text, source lines, locals, URLs, bodies, headers, visitor IPs, searches or coordinates.

Configure Python application, Gunicorn and Werkzeug output through the safe formatter; preserve CLI result JSON on stdout. Unknown third-party messages become minimal classified events rather than raw text. Logging or serialization failure must not fail application work. Events are bounded to 8 KiB; stack locations are limited to 20. Root configuration is idempotent.

Sanitize new Worker error-summary strings while retaining existing job result shapes, terminal statuses and the 30-day D1 ledger. Do not rewrite historical rows or source archives. At platform entrypoints, log safe details and propagate a fixed generic failure so uncaught-error metadata does not receive the original message/cause. Keep the internal D1 retry condition and failure behavior.

Prepare Cloudflare query-string redaction in versioned configuration, with head sampling kept at 1. Automatic invocation logging remains enabled for now. Platform metadata and separate security/CDN logs remain outside the application formatter, so the public hosting-log disclosure stays broad. Existing stored logs are not retroactively sanitized.

## Consequences

- Cross-runtime diagnostic fields are consistent and application events exclude private request data by construction.
- Free-form errors are less descriptive; safe operation/type/status/stack locations provide context. Add a reviewed category when needed rather than restoring raw exception output.
- The safe allowlists require maintenance as operations change. Contract/privacy tests guard against accidental expansion or drift.
- This does not implement complete request/run correlation, routine-success sampling, rotation of optional local captures or a new retention/export service. Those remain separate slices of the [logging plan](../plans/logging.md).
- D1 job retention, public-source archives and ADR 0007's anonymous usage evidence keep their existing purposes and lifecycles.

## Reconsider When

Measured diagnostic gaps require a specific additional field or category, log volume requires sampling, or managed retention no longer covers incident response. Define the minimum data, access and expiry before expanding collection. Never solve a diagnostic gap by dumping request/provider payloads.
