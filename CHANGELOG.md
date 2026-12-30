# Changelog

All notable completed release and implementation history for the Hydro-Quebec Outage History App is recorded here.

Keep active execution state in `PLANS.md` and source/evidence research in `NOTES.md`.

## [Unreleased]

### Fixed

- Archive territory summaries now aggregate and rank retained bins before fetching geometry for the top 50. This avoids the repeated-geometry join that produced recurring D1 internal errors and stale summaries. Exact legacy query parity and current-data rebuild verified; deployed December 26 as Worker `bc63067a`.

- Bounded stack-location validation input and regex work in both logging runtimes; CodeQL alert #15 is resolved.

- Archive refresh now combines time-window aggregates into one scan, selects deduplicated latest rows through the existing index and paces heavy reads across D1 resource windows.
- Scheduled jobs retry transient D1 overload when recording completion and save terminal status before publishing runtime summaries. Hydro ingestion defers full summary rebuilding to maintenance. Summary data and its refresh timestamp publish atomically.

### Changed

- Merged and deployed December 30 PRs #81/#82: pypdf 7.4.2, djlint 1.54.14, MapLibre 6.23.1 with exact matching vendored assets/cache tokens, Biome 2.6.12 and Wrangler 4.177.0. Worker `3c8944ae`, container 143; combined CI, image/database preservation and live desktop/mobile map/search verification pass.

- Merged and deployed PRs #79/#80: pypdf 7.4.1, djlint 1.54.9, Ruff 0.17.8, Biome 2.6.11, Playwright 1.66.1 and Wrangler 4.176.0. Container 142 preserves the embedded database snapshot, app assets and all durable archive data. Combined CI and production verification pass.

- Updated December 14 dependencies: filelock 4.3.0, setup-node 7.2.0, pypdf 7.3.1, djlint 1.54.8, geopandas 1.2.1, Ruff 0.17.7, fflate 0.8.4, MapLibre 6.22.0, Biome 2.6.10, Playwright 1.66.0 and Wrangler 4.173.1. Refreshed matching vendored map assets and browser cache tokens. Deployed December 14 from `0054d17` as Worker `d43e8131`, container 141; built-image, live asset, bilingual map/search and health verification passed.

- Shared exact historical geometry payloads and five-field Archive-bin metadata in D1, preserving every original observation/assignment and raw provenance. Removed two overlapping bin indexes. Added generation-aware Worker/maintenance writers, bounded migration/reclamation and current-data rollback with verified restore/recovery procedures (ADRs 0009/0010).

- Added versioned, bounded structured operational logs for Python/Worker code and safe Gunicorn/framework output. Excluded visitor IPs, arbitrary paths, searches/coordinates, unrestricted timing keys and raw exception messages; preserved safe operation/status/stack-location diagnostics and existing job history. Prepared Cloudflare query-string redaction with full invocation sampling. Deployed on December 4 from `456b4f1` as Worker `0e90bb72-7759-4c20-b674-a03596f15d2b`, container version 140; built-image, live log/privacy, map/search and health checks passed. Full correlation/sampling/rotation remain later slices.

- Merged December 4 dependency PRs #71/#72: djlint 1.54.2, MapLibre 6.20.0 with matching vendored assets/cache tokens, and Wrangler 4.171.0 with patched ws development dependencies (npm audit: zero vulnerabilities). Offline browser checks now verify the service worker's effective network state before navigation. All PR checks and local regression/visual checks passed; deployed with the December 4 logging release in container version 140.

- Merged November 29 dependency maintenance: pypdf 7.2.0, djlint 1.54.0, Ruff 0.17.6, MapLibre 6.19.0, Biome 2.6.9, Playwright 1.65.1 and Wrangler 4.168.0. Refreshed vendored MapLibre assets and browser cache tokens. Deployed on November 29 as container version 138; built-image checks, live map/search and production health verification passed.
- Updated CodeQL initialization and analysis together and added a dedicated Dependabot group to keep future action updates aligned.
- Clarified the French homepage/search title to describe both the outage map and history: `Pannes Hydro-Québec : carte et historique | pannes.ca`. The English title is unchanged.
- Merged and deployed Python tooling, Gunicorn 27.0.1, npm tooling, MapLibre 6.18.0 and paired CodeQL action updates from dependency PRs #61–#65.
- Deployed Worker `05a1b70` and container version 136 on 2026-11-21. Two changed-source ingestion runs and scheduled zero-polygon Archive maintenance completed successfully; the overdue summary refreshed automatically and health warnings cleared. Production map/search checks passed on desktop and mobile.


## [v0.4.9] - 2026-11-13

### Added

- Added a purpose-built 1200 x 630 social preview for shared links, with canonical Open Graph and large Twitter card metadata plus localized alternative text.
- Added bounded first-party usage evidence for `v0.4.9`: allowlisted daily feature/action counts, a collection-status heartbeat, separate human/non-human interaction counts, 90-day expiry, and a token-protected operational readout.
- Added ADR 0007 and migration `0012_usage_evidence.sql` to fix the privacy, retention, access, and schema boundaries before collection begins.

### Changed

- Verified the `5108b5c` rollout: GitHub Quality/CodeQL/Browser checks passed; 24 public response checks and live desktop/mobile map/address/location flows passed. Container version 133 is running with no application errors. Final ingestion/Archive health at 21:24 UTC has no problems or warnings after a guarded summary refresh.

- Deployed `5108b5c` on 2026-11-01 (Worker `248cd41e-d5d1-4fe7-9419-c5e623dfd4b2`, container version 133): consolidated typed/coordinate search orchestration, public durable JSON transport and Worker JSON responses; clarified internal map helper/palette names and documented naming contracts. Public API/storage fields and UI behavior are preserved; the application and exact static bytes are verified in production.

- Audit commit `7369073`, deployed with `5108b5c`: verified Cloudflare automatic RUM with EU exclusion and corrected FR/EN privacy disclosure; repaired language accessible names, date/action contrast, inline-link styling and skip-link focus. Added a repeatable 44-state axe audit and an archive reader/writer/index/replay inventory. Account settings and production data are unchanged.

- Maintenance commit `f6e15a8`, deployed with `5108b5c`: compacted the active plan into linked detailed plans, preserved testing safeguards, simplified address-sheet domain selection/radius formatting without changing sidebar/map scope, added a repeatable browser-module baseline and reconciled current documentation. Included in the explicitly requested 2026-11-01 cleanup rollout.

- Deployed location/offline recovery, shared metric/date/status template macros, long disclosure/detail wrapping and bilingual Archive-freshness wording on 2026-11-01 from `dead987` as Worker `f4559ee1-46af-4ea5-b67a-11e4c6499261`, container version 132, immutable amd64 image `sha256:c8145cc83b096b197a968ea9062e59666d7a31364c53ddf49972373e5f90ef4e`. Recorded the eight-week bounded-usage decision. Quality, CodeQL, 88 browser cases and live desktop/mobile checks passed; ingestion is healthy, with the routine Archive cursor-lag warning.

- Updated locked dependencies for security and maintenance, including pypdf 6.21.4, certifi 2026.10.19, filelock 4.2.1, virtualenv 21.15.1, MapLibre 6.15.0, Biome 2.6.2, Playwright 1.64.1, Wrangler 4.152.0, and setup-python 7.1.0. Refreshed vendored map assets and fixed the new linter’s callback-name false positive while preserving visual-audit text behavior. Deployed on 2026-11-01 from `71df235` as Worker `64b266ed-c679-46a8-9336-3b494d044fc1` with immutable amd64 container digest `sha256:4cc396a6308db3c9601383c5646ae460107392ab0fe1b939f19a3e3c9d7a66d4`. Live desktop/mobile map/search, container and ingestion checks passed; the pre-existing daily Archive summary lag warning remains.

- Updated MapLibre to 6.13.0 with self-contained vendor bundles and byte-for-byte package guards, Playwright to 1.64.0, Wrangler to 4.149.0, setup-node to 7.1.0, and the Python maintenance lockfile. Hardened the browser request-failure test with precise routing and explicit failure observation. Deployed on 2026-10-22 from `8fffcd0` as Worker `2a1e7c99-2afd-438d-bfd8-b59f89148364` with immutable amd64 container digest `sha256:f3a44940cf1542aeeff697aad007718114a3c92c78a709184d580dcbe903c9b6`. Live desktop/mobile map/search and ingestion checks passed; the pre-existing daily Archive summary lag warning remains.

- Patched Wrangler/Miniflare’s transitive Sharp dependency to 0.35.5 with a package override, including the fixed librsvg 2.63.2 prebuilt dependency. npm audit reports zero vulnerabilities.

- Refreshed browser MapLibre assets and imports to 6.11.2 alongside Biome 2.5.15 and Wrangler 4.147.0; updated development tools to djlint 1.46.4 and Ruff 0.16.10. The October 7 maintenance passes pre-commit, 229 Python tests, 106 Node tests, 54 Playwright cases, and focused desktop/mobile map/search checks. Deployed on 2026-10-07 from `8df9c99` as Worker `853effa2-9ed5-4a23-a199-cd91fed02789` with immutable amd64 container digest `sha256:d5183672660f7e1ad807660e98cfd656ed6c7a4b9be46877d707adc7907460b6`; live desktop/mobile map/search and ingestion checks passed.

- Updated npm tooling dependencies and the Python runtime/development lockfile, including pypdf 6.19.0 and virtualenv 21.7.13 security fixes. Browser MapLibre vendor assets are refreshed to 6.10.0 with matching versioned imports, source maps, and the upstream license.
- Container builds now install the exact runtime dependencies from `uv.lock` with pinned uv 0.12.21 and preserve the inherited SQLite snapshot.
- Adapted templates to djlint 1.46.2 with narrow H021 exemptions for data-derived legend colours and histogram heights, preserving rendered behavior.

- Updated the About-page privacy disclosure for the identifier-free daily counters, GPC/DNT behavior, 90-day retention, and continued absence of accounts, advertising, third-party trackers, and application cookies.
- Expanded the active Free-plan rate rule to `autocomplete and usage per IP`, covering `GET /autocomplete` and `POST /api/usage` in the single available rule slot at 10 requests per IP per 10 seconds with a 10-second block.

### Fixed

- Archive backfill now checks the 24-hour refresh interval even when it finds zero new polygons. This fixes the early return that skipped the refresh across 152 hourly maintenance runs after November 7. A manual refresh on November 13 cleared the warning before rollout.

### Verified

- Application commit `40e6266` passed Quality, CodeQL and browser regression and was deployed on 2026-11-13 as Worker `95622681-526c-40eb-a777-bd29711a2a00`. The Worker uses container application version 134, built from `0a8c8dd` with MapLibre 6.16.0. Production health passed. The next due automatic refresh with zero polygons is pending live verification.

- Dependency maintenance passed all pre-commit checks, 229 Python tests, 106 Node tests, 54 desktop/mobile Playwright cases, focused visual checks, and a Worker-only Wrangler dry run. The follow-up MapLibre refresh also passed desktop/mobile interaction checks and an Apple container amd64 build, exact runtime-version validation, and byte-for-byte SQLite preservation checks. Quality, CodeQL, and browser CI passed on `c95db3f`; the prebuilt-image Worker dry run passed. Deployed on 2026-10-01 as Worker `695960be-5069-48a0-b690-acada7f04ced` with verified amd64 image digest `sha256:dfed4c6124b734150b0748ced82ef15fe46db4adc6690ad796e9e1ce048d8d10`. Live desktop/mobile map/search checks passed, all MapLibre runtime bytes match the checkout, and ingestion is fresh with no problems and only the expected archive cursor warning.

- The `v0.4.9` candidate passed pre-commit, 229 Python tests, 96 Node tests, the complete 54-case desktop/mobile Playwright suite, a real-SQLite migration smoke test, and a Wrangler Worker/Container dry-run.
- Applied production D1 migration `0012_usage_evidence.sql` and verified the combined interaction-endpoint rate rule is active before deployment.
- Deployed `main` commit `3a514fb` on 2026-08-21 as Worker version `2b10afde-09d0-4e33-a58a-5f933d09d134` with container digest `sha256:c0294e12aa6203a2713e493fc658d66f877e71b213ddf1488bdcab9ea818e500`. Homepage, ingestion health, and the new browser module returned `200`; ingestion was healthy with no problems. A valid bounded write returned `204`, an invalid pair returned `400`, the private readout returned public `404`, and D1 contained only the intended daily aggregate plus active heartbeat. Ten invalid non-writing probes reached the Worker, probes 11–12 returned edge `429`, and service recovered after 10 seconds.
- Passed pre-commit, 78 focused Python web tests, the complete 52-case desktop/mobile Playwright suite, and a Wrangler Worker/Container dry-run.
- Deployed post-release `main` commit `e212841` on 2026-08-21 as Worker version `6aebc224-ee26-4be4-b7a1-a9add596f98a` with container image digest `sha256:f7e3b21ecabb44ced653c8c5c7ad263cfd8d64ce49495e76a865b4977111e985`. Production serves `summary_large_image` metadata, and the live 1200 x 630 PNG matches the committed asset byte for byte.

## [v0.4.8] - 2026-08-14

### Changed

- Retired the unusable protected container-to-Worker proxy. Flask now uses only the deliberate public materialized reads for map context and the previous archive summary; protected operations use their local-compatible path rather than timing out and falling back.
- Made the archive summary cursor-aware: missing or source-cursor-mismatched summaries rebuild on the next Archive read and make ingestion health fail until they are current.
- Added a concise, localized browser response when edge protection returns `429` for autocomplete.

### Added

- Installed the active Cloudflare Free-plan rate rule `autocomplete per IP`: `GET /autocomplete`, counted by IP, blocks after 10 requests in 10 seconds for 10 seconds. The runbook documents the rule and rollback.
- Recorded the sanitized cost-review decision: retained hybrid rendering pending attributable route/runtime evidence, rather than changing container idling from aggregate billing data.

### Verified

- Passed pre-commit, 227 Python tests, 84 Node unit tests, and the complete 52-case desktop/mobile Playwright suite. A Wrangler deployment dry-run built the Worker and Container.
- Deployed `v0.4.8` on 2026-08-14 as Worker version `e6fe9a87-df8f-4cf4-a82b-b0dcdc07fa4c`. Homepage, Archive, autocomplete, and ingestion-health probes returned `200`; health had zero consecutive failures and no archive-summary problem.

## [v0.4.7] - 2026-08-08

### Changed

- Reframed the proposed Hydro Score as explicit component metrics: Hydro-Quebec's normalized annual continuity index remains regional, while local archive results are labelled as retained observations rather than a stability index or address-level rating.
- Recorded the evidence and reconsideration gates in ADR 0006. A composite score remains deferred until matching customer denominators, complete multi-season coverage, major-event treatment, external validation, and uncertainty disclosures exist.
- Added post-`v0.4.6` production follow-ups: canonical HTTPS and legacy `/search-map` redirects, a semantic main application landmark, and stronger secondary-sheet text contrast.
- Hardened raw-source file handling and upstream parser behavior, including counting expired ingestion runs in the health failure streak.
- Added French/English/`x-default` alternate links for indexable pages, absolute social-image URLs, and clearer English search metadata.
- Deferred non-essential map initialization work, reduced map payload work, and added diagnostics/regression coverage for the loading path.

### Fixed

- Corrected the Archive report windows, which counted municipalities and presented them as outages. The window cell ran `COUNT(DISTINCT territory_id)`, so the `1 an` figure read `1 139` where the year had actually retained `234 187` outages, and because Quebec has roughly 1 100 municipalities the number saturated: `30 j` to `1 an` moved `979` to `1 139` while the customer sum beside it went from 4.6M to 22.3M. The defect survived because the payload field was named `areas` and the other summary path filled that same key with a genuine outage count, so the label was correct for one caller and wrong for the other. Both paths now aggregate `event_count` over primary bin rows — one row per outage polygon, verified in production as 221 786 primary rows across 221 786 distinct polygons — and the field is named `outages`.
- Relabelled the Archive customer figure, which sums peak customers per outage and so reached 22.3M against roughly 4.5M Hydro-Quebec customers. It now reads `(cumul)` / `(cumulative)` with a note that a customer is counted once per outage.
- Grouped thousands in every figure the sheet renders. Counts were emitted ungrouped beside grouped customer figures, so one card showed `2570` above `≈ 287 600 clients`. The separator is a no-break space, because correcting the archive counts took them to six digits and an ordinary space let `234 216` wrap across two lines in the narrow window cells.

### Added

- Added the continuity-index value to regional detail cards so the selected region exposes the same normalized metric used to color the map.
- Added cross-field coherence checks on the archive summary (`archiveSummaryIncoherences`): a shorter window cannot exceed the longer one containing it, no single territory can hold more outages than the whole year, and the largest single outage cannot exceed the year's cumulative total. They compare a summary against itself, so they need no expected values and no thresholds. Run against the payload production was serving, they report 27 violations; against the corrected figures, none.
- Folded those checks into `GET /api/health/ingestion`, evaluated against the materialized summary actually being served. The existing half-hourly probe now alerts on incoherent figures.
- Added a shape guard on the materialized archive summary (`isUsableArchiveSummary`). The stored payload was previously returned verbatim, so a renamed field would have left the old row in place and rendered every window as `0` rather than failing. An unrecognised shape is now treated as a cache miss, which callers already rebuild from.

### Verified

- Passed pre-commit, 227 Python tests, 84 Node unit tests, the complete 50-case desktop/mobile Playwright suite, responsive visual inspection, and a Wrangler deployment dry-run for `v0.4.7`.
- Deployed `v0.4.7` on 2026-08-08 as Worker version `87dc841e-ca99-4adf-952f-4adc9df6baba` with container digest `sha256:e868f2c313acc7bff04152d585c54f1ebaf239b16f67afcf7399c8fa5477f6b8`. Live checks confirmed the `v0.4.7` service-worker marker, regional continuity payload, and healthy ingestion with no consecutive failures.
- Rewrote the CSP regression assertion to compare parsed directives exactly; the follow-up CodeQL run completed successfully with no open code-scanning alerts.
- The Search Console URL consolidation and MapLibre startup/performance follow-ups were deployed on 2026-08-08 as Worker version `f79b2eac-a1f8-4ade-93cf-3bcc08d47420` from `main` commit `9d68829`.

## [v0.4.6] - 2026-07-29

### Fixed

- Fixed scheduled Hydro ingestion, which had failed on every run since 2026-07-15T17:07 while the site continued returning `200` and serving five-day-old outage data. The durable collection path (`_fetch_payload_files`, used by the cron) wrote each payload to disk via `_store_snapshot` but never called `_register_snapshot`, so the `raw_snapshots` row was missing. The Worker fetches those payloads back out by `(source_type, source_version)` through `/internal/raw-snapshot`, which resolves the file through that table, so the lookup returned `snapshot file not found` and every sync aborted. Durable mode still skips the heavy marker/polygon ingestion, but now registers the lightweight row the Worker callback depends on.

### Added

- Added `GET /api/health/ingestion`, an unauthenticated probe that returns `503` when ingestion is unhealthy so any external uptime monitor can alert without a secret or extra infrastructure. It reports snapshot age, last successful run, and the current failure streak, and treats a single failed run as noise while flagging a sustained streak or data older than three hours.
- Added `src/ingestion-health.js` with the pure health-decision logic and direct tests, including the exact five-day-stall scenario, a single transient failure, a failure streak while data is still fresh, and runs that report `ok` while producing no new data.
- The Hydro cron now evaluates the same health after each run and emits a greppable `INGESTION_UNHEALTHY` log line for Cloudflare log filters and Logpush.
- Added a twice-hourly GitHub Actions monitor for the public ingestion-health endpoint.
- Added private municipal archive completeness reporting, a conservative D1 retention/compaction ADR, and D1 indexes for scheduled run cleanup and primary archive-bin queries.

### Changed

- The scheduled Worker now expires `ingestion_runs` stuck in `running` for more than three hours and retains terminal run records for 30 days. Raw R2 inputs, archive bins, geometry, snapshots, and resolved events remain preserved.
- Archive latest rows are de-duplicated by territory and observation time.
- Stabilized the mobile sheet drag regression by waiting for its detent transition before measuring the grabber position in Playwright.

### Verified

- Passed pre-commit, 191 Python tests at 71.9% coverage, 57 Node unit tests, the complete 50-case desktop/mobile Playwright suite, and GitHub Quality, CodeQL, and browser-regression workflows.

## [v0.4.5] - 2026-07-20

### Added

- Added `/.well-known/security.txt` (RFC 9116) with an `Expires` value generated at request time so the record cannot silently lapse, plus `/security.txt` as a `301` alias.
- Added `/humans.txt` and `/llms.txt`. The `llms.txt` leads with the data limits — not Hydro-Quebec, not official history, cannot certify an address — so automated readers cannot quote the archive as authoritative.
- Added `docs/api-posture.md`, documenting every route's stability tier. All JSON routes are explicitly `unstable`; no stable contract is advertised before `v0.5.0`.
- Added security headers to every container response. The CSP is shaped to what the app actually needs rather than copied boilerplate: MapLibre spawns its worker from a `blob:` URL, the Liberty style/tiles/sprites come from OpenFreeMap, and one template sets an inline `style` attribute, so `unsafe-inline` applies to styles only and never to scripts. Geolocation stays enabled for `self` because current-location search depends on it.

### Fixed

- Fixed mobile detail cards re-opening themselves when the map style finished loading after the card was closed. The map's `load` handler replayed `pendingMapFocus() || activeMapFocus` with `remember` defaulting to true, which re-ran the selection side effects and re-opened the card. A *pending* focus was never delivered and still replays in full; an *active* focus was already delivered and now re-applies only the camera, selection, and geometry. This also removes the long-standing Playwright detail-close flake, which rotated between the planned, regional, disclosure, and archive cases because they share that path.

### Changed

- Moved the contact email out of hardcoded template literals into `Settings.contact_email`.
- Bumped `wrangler` to 4.112.0, `djlint` to 1.41.0, and `ruff` to 0.15.22 via Dependabot.

### Verified

- Passed pre-commit, 189 Python tests, 45 Node unit tests, the complete 50-case desktop/mobile Playwright suite, and a Wrangler dry-run.
- Confirmed the detail-close fix against the configuration that reliably reproduced the failure: mobile `--repeat-each 3` returned 63/63 where it had produced two failures, followed by three consecutive clean full suites.
- Deployed on 2026-07-20 as Worker version `ea2adee9-675c-4349-a618-19c249ab4c79` with a rebuilt container image. Live probes returned `200` for `/healthz`, `/`, `/about`, the Archive sheet, `/.well-known/security.txt`, `/llms.txt`, `/humans.txt`, and `/service-worker.js`, which served `pannes-historiques-v0.4.5-machine-readable-surface`. `/security.txt` returned `301` to the well-known path; CSP, Referrer-Policy, X-Content-Type-Options, Permissions-Policy, HSTS, and X-Frame-Options were present; `/collect`, `/cron/hydro`, `/internal/disclosures/export`, and `/debug/timing/search` all returned `404`.

## [v0.4.4] - 2026-07-17

### Added

- Added combined Python line/branch coverage reporting with a 61.9% non-regression floor in GitHub Quality, a full desktop/mobile browser-regression workflow after changes reach `main` or on manual dispatch, and a contributor issue map for bounded test work.
- Added direct coverage for Hydro collection/orchestration, disclosure XLSX/discovery parsing, and service scheduling/cache paths, lifting each risk-prone module to at least 60% combined coverage.

### Fixed

- Kept E2E search fixtures aligned with the requested radius and stopped empty radius values from being serialized as `radius_m=0` in browser URLs.
- Rejected malformed Hydro coordinate/KML records without aborting feed ingestion and normalized empty version payload failures as parser errors.
- Made the mobile disclosure-card close lifecycle capture the gesture before its component re-renders, eliminating the browser-regression race; advanced service-worker and module cache markers with the hotfix.

### Changed

- Replaced private Flask-to-service access with named service methods, centralized browser map/sheet event state, and extracted durable Worker reads into a directly tested module.

### Verified

- The release candidate passed pre-commit, 182 Python tests at 70.5% combined coverage, 44 Node unit tests, the complete 50-case desktop/mobile Playwright suite, and a Wrangler dry-run.
- The release and its mobile close-handler hotfix deployed on 2026-07-17 as Worker version `4cc949c8-566d-411d-bce2-7d6092f640ed` with container image `pannes-historiques-pannescontainer:4cc949c8`. Public homepage, health, Archive sheet, and service-worker probes returned `200`; a no-cache service-worker fetch confirmed `pannes-historiques-v0.4.4-close-handler-fix`.

## [v0.4.3] - 2026-07-17

### Added

- Added contributor foundations: an MIT license, code of conduct, security reporting policy, contribution guide, issue forms, pull-request template, and GitHub Quality workflow.
- GitHub Quality now runs pre-commit, pytest, and Node unit tests for pull requests and pushes to `main`.
- Added regression coverage for durable-runtime behavior, Worker/container proxy boundaries, sheet dialog accessibility, archive-map focus, and default map framing.

### Changed

- Replaced Flask route use of private map-context builders with a small public `AppService` interface, centralized browser map/sheet event names and pending map focus state, and extracted Worker durable-read handlers into a directly tested module.
- Added a top-level contributor entry point and refreshed architecture, code-map, setup, deployment-snapshot, and active-plan documentation to match the current runtime and release direction.
- Applied a behavior-preserving simplification/dedup pass (adversarially reviewed) across the server and client: shared helpers for the empty/error `SearchResult` shape, outage-group finalize tail, and row display keys in `services.py`; merged the duplicate geometry-asset loaders and centroid/distance predicates in `views.py`; single-sourced the month/weekday lang-fallback lookups in `sheet_views.py`; deduped `db.py` migrate SQL, `geocoding.py` row mapping, and `web.py` route/scope helpers; and removed dead constants, duplicated DOM/address/detail logic, and redundant branches across the static JS modules. Net −100 lines, no behavior change.
- Deduped the `disclosure_outage_events` INSERT (shared `_DISCLOSURE_EVENT_INSERT` constant across xlsx/pdf ingest) and the regional-metric province/administrative-region base fields (`_regional_metric_base`), preserving stored key order.
- Removed one-off live UI-audit artifacts from version control; generated audit and test evidence now belongs under ignored `tmp/` paths.
- Kept public documentation, contributor guidance, architecture notes, and the active roadmap aligned with the current public-beta state and community feedback.

### Fixed

- Archived-outage rows now retain their territory identity and focus the map on a valid Quebec location; the initial map view uses a stable southern-Quebec overview rather than following a remote live outage.
- Improved sheet accessibility with stronger secondary-text contrast, reduced-motion handling, live update announcements, dialog labeling, focus trapping, Escape handling, and focus restoration.
- Refreshed the service-worker cache namespace so returning clients replace stale pre-MapLibre/Leaflet app shells on their next visit.
- Made `/sheet` failures diagnosable and recoverable: exception logs now carry request context, and the route returns a localized retry fragment instead of a raw `500`.
- Added no-store Leaflet compatibility tombstones that unregister stale service workers and reload once, a `/favicon.ico` alias, and Worker-edge filtering for common scanner probes.
- Kept address results available when durable address persistence is temporarily unavailable; only persistence-dependent history is omitted.

### Verified

- Current local baseline: 159 Python tests and 41 Node unit tests pass; Playwright lists 48 desktop/mobile cases.
- Deployed the service-worker cache refresh on 2026-07-11 as Worker version `395dd418-e47b-443e-a60c-ecc8c0305b51`; live `/`, `/healthz`, and `/service-worker.js` checks returned `200` and the new cache marker was present.
- On 2026-07-17, deployed the v0.4.3 navigation cleanup as Worker version `9ddad2ec-ea03-4b4a-80d2-7bee40ddfa92` with container image `pannes-historiques-pannescontainer:9ddad2ec`. Homepage and `/sheet` probes returned `200`; favicon and stale-Leaflet compatibility routes returned the expected responses; and a WordPress scanner probe was blocked with a Worker-edge `404`.
- The v0.4.3 release commit passed pre-commit, 159 Python tests, 41 Node tests, Biome checks, and a Wrangler dry-run. It deployed on 2026-07-17 as Worker version `fd05d96f-4dc6-4c24-82b2-08571f390165` with container image `pannes-historiques-pannescontainer:fd05d96f`; public homepage, health, Archive sheet, and service-worker probes returned `200` with the `pannes-historiques-v0.4.3-cost-containment` cache marker.

## [v0.4.2] - 2026-07-10

### Added

- Added a hidden app-level heading for the sheet/map interface so the main application screen has a stable accessible page title.
- Added standing tests for the UI-audit follow-ups: hidden app heading, concise autocomplete accessible names, comparison-tray guidance, local-scope preservation from address overview links, plain context source labels, and English customer/status wording.
- Added a bilingual privacy/data-handling section covering Nominatim geocoding and caches, browser-location coordinates, URL persistence, comparison local storage, static service-worker caching, infrastructure logs, cookies/trackers, retention, and contact. The provenance panel links directly to it.
- Added a French `r/quebec` beta-announcement draft with explicit archive and non-affiliation caveats.
- Added Worker-routing coverage for obvious WordPress, PHP, secret-file, CGI, and PHPUnit scanner probes.
- Added deterministic tests for Hydro version payload variants and changed-feed decisions, plus disclosure boundary stitching, fallback geometry, and attachment content types.

### Changed

- Updated `PLANS.md` so the active roadmap starts from `v0.4.2` public beta readiness instead of a broad unsorted `0.4.x` bucket.
- Split `0.4.x` into concrete slices: `v0.4.2` public beta readiness, `v0.4.3` runtime cost/public-read migration, `v0.4.4` archive health/D1 growth control, `v0.4.5` machine-readable public surface, and `v0.4.6` analytical/saved-area feasibility.
- Added a concrete `0.5.x` train: `v0.5.0` historical data API contract, `v0.5.1` saved areas and notification pilot, `v0.5.2` regional analytics and research views, and `v0.5.3` source expansion and geocoder reliability.
- Added an explicit `Beyond 0.5.x` parking lot; there is no concrete post-`0.5.x` release train yet.
- Replaced stale completed-release narrative in `PLANS.md` with compact completed-train summaries and moved active risks/test strategy onto the new release slices.
- Improved UI wording from the live-site review: English count labels now say "customers", status `R` now reads "Crew on the way", context rows show plain source types, and autocomplete suggestions avoid duplicated accessible names.
- Added a comparison-tray hint explaining the next comparison step and increased the hero info button touch target.
- Kept address overview domain links local by default and bumped static/service-worker cache markers for the UI-audit branch.
- Clarified the visible archive, About, and provenance copy: pannes.ca retains only successfully collected observations, gaps and source anomalies are possible, nearby evidence is not proof for an exact address, and the project is neither official nor affiliated with Hydro-Québec.
- Prepared package version `0.4.2`, service-worker marker `pannes-historiques-v0.4.2-beta-readiness`, and one consistent `20260710a` browser-module token.
- Removed one-off live-audit screenshots from tracked source, standardized temporary test/audit evidence under ignored `tmp/`, and kept the future `r/quebec` working draft local rather than as repository documentation.
- Synchronized the README, architecture, contributor guidance, user stories, roadmap, and test-coverage notes with the deployed `v0.4.2` interface and the first `r/HydroQuebec` beta post.

### Fixed

- Preserved a user's selected `5 km` or `Quebec` scope while switching Current, Planned, Archive, and Context segments; overview doorways still opt into the intended local/province scope explicitly.
- Blocked common scanner probes at the Worker edge instead of waking the Flask container for an application-generated `404`.

### Verified

- UI-audit implementation branch verification before merge: full Python suite, Node static tests, Ruff, djlint, Biome, pre-commit, and desktop/mobile browser QA passed.
- Merged UI-audit result on `main` passed `uv run pytest` (135), `node --test tests/*.test.js` (31), and `uv run pre-commit run --all-files`.
- Roadmap cleanup verification: `git diff --check` passed for `PLANS.md`.
- `v0.4.2` candidate verification passed `uv run pytest -q` (135), `node --test tests/*.test.js` (32), the complete desktop/mobile Playwright suite (46), and `uv run pre-commit run --all-files`.
- `npx wrangler deploy --dry-run` built the `0.4.2` container image and Worker bundle successfully without deploying.
- Production probes on 2026-07-10 returned `200` for public homepage, health, About, service-worker, Archive, and representative Montreal, Quebec City, Saguenay, and Val-d'Or overview routes. Private/debug/collection/runtime routes returned `404`, and no Worker error events appeared during the live tail window.
- GitHub Quality run `29104581707` passed on the release commit.
- Deployed to production with Worker version `da3a0c51-d973-49b9-a9c0-9a2b819dd7e6` and container image `pannes-historiques-pannescontainer:da3a0c51`; the container rollout reported one healthy instance and no errors.
- Post-deploy checks returned `200` for health, homepage, About/privacy, exact service-worker path, and a representative Montreal overview. The overview took `9.36 s` on the fresh container and `1.90 s` warm; browser rendering showed the new caveat and scope behavior with no console errors. Private-status, `.env`, WordPress, and PHP probes returned 9-byte Worker-edge `404` responses.
- Production still showed cold/warm search latency and one stale timestamp supplied by Hydro's current feed; both are recorded in `NOTES.md`. Earlier unclassified `500` analytics moved to `v0.4.3` monitoring after direct probes and a live error tail stayed clean. A logged-in `r/quebec` review confirmed that its anti-spam rule permits original material, but posting remains blocked until the account builds enough community comment karma from its current `0`; Reddit does not disclose the threshold.
- Follow-up UI fixes keep latest archived-outage selections in their matching Quebec territory instead of coercing missing coordinates to null island, show the territory in archive rows/details, and use a stable southern-Quebec homepage overview so one remote live outage cannot pull the default camera off-centre.
- Follow-up verification passed `uv run pytest -q` (138), `node --test tests/*.test.js` (34), all pre-commit hooks, the new archive/default-framing Playwright coverage on desktop and mobile, and a Wrangler dry-run build. Two pre-existing mobile detail-close tests failed only in the six-worker run and passed together immediately in isolation.
- Deployed the follow-up from merge commit `3ecb01a` as Worker version `b2e79756-ce7c-4293-b7ec-28d3b6550b6b` with container image `pannes-historiques-pannescontainer:b2e79756`. The first registry push hit a transient TLS `bad record MAC`; the retry reused accepted layers and completed successfully.
- The container reached `ready` with one live instance. The first health probe during rollout returned `500`; after 10 seconds health returned `200` following an `8.73 s` cold start and the homepage returned `200` in `1.62 s`. The exact service-worker path served `pannes-historiques-v0.4.2-map-framing-fix`, the homepage carried the stable overview bounds, and Archive rows carried municipality labels and centroids.
- Rendered production QA showed the southern-Quebec overview centred in the visible map area and a latest Saint-Mathieu-du-Parc archive row opening the correctly labelled detail over its inland map location.
- The test follow-up passed 147 Python tests and raised measured combined line/branch coverage from 58% to 61%; `hydro.py` rose from 30% to 39% and `disclosures.py` from 34% to 41%.

## [v0.4.1] - 2026-07-08

### Changed

- Pluralized every count-bearing UI string (dropped the literal `(s)`): a shared `(s)`-marker resolver in `t()` fixes singular/plural at `count == 1` across both languages, including the strings a follow-up review flagged (`local_reliability_summary_body`, `history_view_all`, `archive_latest_note`).
- Localized decimals for French: distances and durations now use a comma separator (`1,5 km`, `≈ 5,8 h`) on both the server and the client, while English keeps the period.
- Unified the month abbreviation so client-rendered dates match the server (`juil`, not `juill`); replaced the client `Intl` month formatting with the shared `MONTHS_SHORT` table.
- Labelled address-scoped Current/Planned summaries `à moins de N km` instead of `au Québec`, since the counts are local.
- Dropped planned interruptions whose scheduled window has already ended, so the Planned list leads with upcoming work instead of weeks-old notices.
- Domain-tinted the selected sheet row (red/amber/violet/teal) instead of always violet; faded the address radius fill so street detail stays legible; clamped the province-wide boot view to a Québec envelope.
- Let the desktop floating panel hug its content height instead of always filling the viewport.

### Fixed

- Suppressed the misleading Hydro-code territory names ("Secteur 1000") that appeared on the Archive tab during a container cold start: when the durable D1 archive summary is unavailable, the local fallback now omits the code-named territory breakdown and the degraded result is not cached, so the next request recovers the real municipality names and fresh windows from D1.
- Silenced MapLibre `styleimagemissing` console warnings from the Liberty style.

### Accessibility

- Enlarged the segmented control, scope, and round buttons toward comfortable touch targets and added `:focus-visible` outlines to every sheet control.

### Verified

- `uv run pytest -q`: 132 passed, including new regression tests for pluralization, the French decimal separator, planned staleness, the address-scope label, and the degraded (non-cached) archive fallback.
- `npm run check` and Playwright desktop + mobile: passed. Browser-verified at 375 px and 1380 px.

### Housekeeping

- Removed the stale Claude launch configuration and clarified in `AGENTS.md` that future task branches should not use the `codex/` prefix unless explicitly requested; noted that a `pyproject.toml` version/dependency change must re-run `uv lock` so CI's `uv sync --locked` stays green.
- Cleaned up merged auxiliary worktrees and `codex/*` branches after confirming they had no commits ahead of `main`.

## [v0.4.0] - 2026-07-06

### Added

- Rebuilt the interface around a map-first shell: one full-bleed map plus a single bottom sheet (peek/half/full detents on mobile, floating panel on desktop) with the search field inside the sheet.
- Added a four-way segmented domain control (`En cours`, `Planifiées`, `Archive`, `Contexte`) that drives both sheet content and the visible map layer; each domain has a purpose-built server-rendered view (place-first current rows, date-grouped planned schedule with calendar tiles, archive report with 24 h/7 j/30 j/1 an windows and largest-event callout, disclosure documents as a regional-context list).
- Added the address-mode overview answer stack: current and planned status lines with nearest-distance/next-window wording, a local-history hero card with a 14-month bar chart, doorways into scoped domain views with a `5 km / Québec` scope toggle and back-to-overview navigation, and detail cards (observed start/end/duration, customers, last status, source note) that open at half detent so the highlighted geometry stays visible.
- Added `/sheet` fragment route, `app/sheet_views.py` context builders with unit tests, `app/static/sheet.js` (detents, domain navigation, detail cards), and `app/static/map-utils.js` with node tests.

### Changed

- Replaced Leaflet with vendored MapLibre GL JS 5.24 using the OpenFreeMap Liberty vector base style; domain layers render as GeoJSON sources with semantic colors (red current, amber planned, violet archive, teal published context) plus an address pin and dashed 5 km radius ring.
- Removed the fixed navy header, HTMX/unpkg dependency, accordion sections, eye-icon Show/Hide toggles, and icon-only count pills; language switching moved to a compact control beside the search field and preserves the active search.
- Re-pointed `/search` and `/search-location` to return the new sheet fragment; deleted `_default_context_list.html`, `_results.html`, `_result_cards.html`, `_map_placeholder.html`, `side-panel.js`, and `map-layers.js`; service-worker cache marker moved to `pannes-historiques-v0.4.0-sheet-maplibre`.
- Rewrote Playwright desktop/mobile specs for the sheet shell (28 passing), replaced the side-panel node test with `map-utils.test.js`, and updated web-route tests.

### Fixed (post-review pass)

- Added `map-utils.js` to the service-worker precache (offline module graph was broken without it), labeled the explore current/planned row caps, and sequenced `/sheet` fetches so a slower response can no longer overwrite a newer view; failures now roll back state and show a localized error banner.
- Coherence sweep: one shared version token for internal module imports (guarded by a node test), icon macros consolidated into `_macros.html`, orphaned templates and the `/search-map`/`/search-location-map` routes removed, dead exports pruned, Quebec-local month buckets, per-layer map click registry, and `aria-pressed` semantics on the segmented control.

- Dead-code sweep: removed the orphaned `map-layer-data`/`map-layer-toggle` handlers, unused planned-schedule formatters, five leftover header CSS selectors, and 118 unused i18n keys per language; the map-label payload shipped to the client shrank from ~110 strings to the 35 actually read. Restored the provenance affordance as an in-sheet card (the old info button had been left inert). Added unit tests for archive day-grouping and address-scoped domains (sheet_views to 92%) and e2e coverage for the disclosure detail card, comparison tray, and provenance card; the e2e disclosure fixture now carries a name-shaped area label matching real data.

### Verified

- Release verification on `main` passed `uv run pytest -q` (124), `node --test` suites, `uv run pre-commit run --all-files`, `npx playwright test` (38, desktop + mobile Chromium), and `npx wrangler deploy --dry-run`.
- Deployed to production on 2026-07-06 with Worker version `1f2b6dc1-8f48-4354-be76-e65e339e3711` and container image `pannes-historiques-pannescontainer:1f2b6dc1`; tagged `v0.4.0` and pushed with `main`.
- Post-deploy smoke checks: `/healthz` 200; `/` 200 serving the sheet shell and MapLibre assets; representative French address search 200 (~11 s cold on the fresh container, ~1.9 s warm) containing the overview hero card; `/sheet?domain=archive` 200 (~1.5 s) listing real territory bins (Montréal, Laval, Québec, …); `/about` 200 in the new style; `/service-worker.js` advertising `pannes-historiques-v0.4.0-sheet-maplibre`; `/collect`, `/cron/hydro`, `/debug/timing/search`, `/api/durable/status`, and `/internal/disclosures/export` all 404.

### Known follow-ups

- Explore-mode `Contexte` and `Planifiées` fragments embed large map payloads (up to ~700 KB); slim the match payloads or move them to on-demand endpoints during the public-read architecture slice.
- Place names for current/planned rows need a municipality-code lookup asset; rows currently lead with time/window.
- Language control is only visible in explore mode; the About page keeps the previous header styling.

## [2026-07-05 mobile local-answer follow-up] (deployed)

### Added

- Added a mobile-first local stability answer card for address searches with retained-record count, most recent retained record, nearest retained record, distance-band counts, source/caveat copy, and a local comparison tray.
- Added local Current and Planned summaries that distinguish nearby records within the fixed 5 km address radius from broader Quebec-wide layer counts.

### Changed

- Reworked the mobile search-result sheet so address searches open with the local answer and `Seen Before Here` evidence before broader layer context.
- Improved empty local-history states so zero-result addresses explain what `0` means and do not reserve a large blank list area on mobile.

### Fixed

- Preserved the local comparison controls when lazy-loaded previous-history data refreshes the local answer card.
- Kept comparison-tray counts synchronized with the refreshed local previous-history summary instead of the initial server placeholder.

### Verified

- Local verification passed `uv run pytest tests/test_views.py -q`, `node --test tests/side-panel-archive.test.js`, Ruff, djLint, Biome, `git diff --check`, and Playwright mobile screenshot checks at a 390px viewport.
- Mobile screenshots verified typed-address comparison, local previous-history answer, Current/Planned local-vs-Quebec summaries, zero-history explanation, no horizontal overflow, and the comparison tray.
- Deployed to production on 2026-07-05 with Worker version `3faf2203-ea92-492e-9764-c1b538722716` and container image `pannes-historiques-pannescontainer:3faf2203`.
- Post-deploy smoke checks returned `200` for `/healthz`, `/`, and a representative French address search; deployed HTML contained the local answer card and comparison control.

## [v0.3.1] - 2026-07-02

### Added

- Added canonical URL, description, Open Graph, and Twitter summary metadata for the map and About pages.
- Added public `robots.txt` and `sitemap.xml` routes for discovery.
- Added risk-based parser coverage for Hydro KML payloads, access-disclosure discovery, PDF outage rows, and regional disclosure metrics.

### Changed

- Bumped package metadata to `0.3.1`.
- Replaced the Tailwind CDN script with local CSS coverage for the utility classes currently used by the templates.
- Added version-aware static asset cache headers: immutable for `?v=` assets and short-lived caching for unversioned static assets.
- Updated the service-worker marker to `pannes-historiques-v0.3.1-web-quality-foundation`.
- Refined operational and archive map-focus behavior so current/planned/previous rows recenter and highlight the map without opening the DAI detail panel.
- Made latest archive summary rows compact, focusable map rows and removed the older summary-window/largest rows from the default archive summary display.

### Fixed

- Added geometry keys for operational map items so rows sharing one geometry highlight together.

### Verified

- Local release verification passed `uv run pytest -q`, `node --test tests/*.test.js`, `uv run pre-commit run --all-files`, `npx playwright test tests/e2e/search-flow.spec.ts --config=playwright.config.ts`, and `npx wrangler deploy --dry-run`.
- Deployed `v0.3.1` to production on 2026-07-02 with Worker version `6c95e2bf-9f6a-4bb1-a32a-74fb5526d8fa` and container image `pannes-historiques-pannescontainer:6c95e2bf`.
- Post-deploy smoke checks returned `200` for `/healthz`, `/`, `/service-worker.js`, `/robots.txt`, `/sitemap.xml`, representative `/search-map`, `/api/durable/hydro`, and current/planned/previous/published `/map-layer` routes.

## [v0.3.0] - 2026-06-20

### Added

- Architecture-transition baseline after `v0.2.8`.
- Municipal archive summary materialization.
- Container runtime authentication repair.
- Production timing, cost, and data-health evidence capture.
- Operational follow-up notes for D1 growth, stale ingestion runs, archive summary grouping, and public-read/container cost work.

### Verified

- Public endpoints returned `200` for `/`, `/search-map`, current/archive/planned map layers, archive summary, and Hydro data endpoints.
- Service-worker marker: `pannes-historiques-v0.3.0-architecture-transition`.

## [v0.2.8]

### Added

- Final `0.2.x` checkpoint bundling post-`v0.2.7` municipal archive cursor hardening, the frontend stability slice, production UI audit artifacts, and docs synchronization.
- Package metadata and service-worker marker `pannes-historiques-v0.2.8-post-archive-stability`.

### Notes

- Intended as the stable baseline before `v0.3.0` production measurement and architecture/web-quality planning.

## [v0.2.7] - 2026-06-17

### Added

- Municipal/TNO/Indigenous-territory archive-bin slice.
- D1 tables for `admin_territories`, `previous_outage_territory_bins`, and `municipal_archive_build_state`.
- Pure JavaScript geometry helpers for territory bounding boxes, centroids, point containment, simplification, and outage-polygon-to-territory assignment.
- Worker runtime endpoints for operational territory import, municipal archive backfill, and municipal archive status.
- `scripts/maintenance/municipal-archive-backfill.mjs` for resumable archive binning.

### Changed

- Refined the previous-outage archive sidebar so the no-address state reads as a recent archive and address-context results read as local historical evidence.
- Updated previous archive summaries and map-layer shaping so production can prefer D1-backed municipal/TNO/Indigenous-territory bins when populated, while retaining resolved-event fallbacks.
- Updated the service-worker marker to `pannes-historiques-v0.2.7-versioned-static-network`.

### Fixed

- Fixed durable previous archive summary behavior.
- Fixed the municipal archive binner cursor path at `9875b1a`.

### Verified

- Tagged at commit `24b986e`.
- Public smoke check on 2026-06-17 returned `200` for `/`, `/healthz`, `/service-worker.js`, and representative `/search-map`.
- Production later received the `e25adec` frontend stability-summary branch on 2026-06-17.

## [v0.2.6] - 2026-06-13

### Added

- Four always-visible accordion headers with one expanded sub-panel at a time on desktop and mobile.
- Compact icon-backed pill layouts with stable count columns and subtle map-layer colour linkage for Current, Planned, Previous, and Disclosures rows.
- Focused native ES modules for icons, detail panels, search, side panel, and map orchestration.

### Changed

- Planned sidebar rows now represent individual planned interruption events instead of summed sequential outages for one area.
- Removed redundant operational detail panels when selected Current, Planned, or Previous rows have no extra information beyond the row itself.
- Reworked DAI/disclosure detail panels to distinguish regional summaries from specific FOI/DAI source panels, include Hydro-Quebec PDF links where available, avoid horizontal scrolling, and use card-style source/event rows.
- Updated service-worker caching for the expanded first-party static module set.

### Verified

- Deployed at commit `9939bb8`.
- Worker version `1a9a4c62-e388-404f-ad91-d8a89d8d5c90`; container image `1a9a4c62`.

## [v0.2.5]

### Added

- Production timing and deployment hygiene checks for the Cloudflare Workers + Containers path.
- Production smoke checks for homepage/search/static assets, service worker, health, private-route behaviour, and container image/version verification.

### Changed

- Reduced default/search map payload cost by lazy-loading secondary planned, previous, disclosure, and regional context layers.
- Capped previous-outage context in default/search map responses to keep cold payloads bounded.

### Fixed

- Hardened public operational routes so collection, cron, internal, debug, export/file, and direct durable-status paths are private by default.

## [v0.2.4]

### Changed

- Renamed the current outage section to describe rows as current Hydro-Quebec feed data rather than newly started outages.
- Labelled undocumented Hydro-Quebec status codes explicitly instead of showing bare raw codes such as `N`.
- Gave the desktop side rail slightly more room and added visible focus treatment for collapsible section summaries.

### Added

- Regression coverage for current-feed copy, summary ARIA labels, and keyboard focus state.

## [v0.2.3]

### Added

- Production-shaped browser regression coverage for representative map layers.

### Changed

- Tuned current, planned, previous, disclosure, and regional map-layer hierarchy.
- Removed the floating map legend and kept layer explanation in the side rail headings/counts.
- Made the detail panel hidden by default so it cannot render as an empty overlay over the map.
- Served Leaflet from local static assets and cached it in the service worker to avoid CDN/offline/PWA map initialization failures.

## [v0.2.2]

### Added

- PWA/installability basics: manifest, icons, mobile app metadata, service worker, and offline fallback.
- Reloadable/shareable address and current-location URL state.

### Changed

- Removed obsolete public `radius_m`, `days`, and `include_planned` query controls from the primary URL contract.
- Improved mobile sheet layout and mobile detail overlay behaviour.
- Split frontend helpers into `app/static/ui-format.js` and map styling/rendering helpers into `app/static/map-layers.js`.
- Updated service-worker/static-version handling for the new ES modules.

### Fixed

- Fixed the Cloudflare container deploy configuration so the deployed container image is built from the repo `Dockerfile` instead of staying pinned to an old registry image.

## [v0.2.1]

### Changed

- Improved result/detail interaction.
- Strengthened persistent selected-row state after row clicks, keyboard activation, and map-feature selection.
- Reduced duplicate searched-place summary information.

### Fixed

- Fixed stacked map-context result sections in the side panel.

### Added

- Browser coverage for selected-row behaviour.

## [v0.2.0]

### Added

- Map-first responsive shell.
- Desktop side-panel and mobile bottom-sheet layouts.
- Lazy map-context loading so cards/search feedback can render before heavier geometry.
- Production current/planned/previous map context connected to D1-backed Worker runtime endpoints where durable URLs are configured.

## [v0.1.4]

### Added

- Browser-regression setup for the then-current UI.
- Operational/docs cleanup.
- Verified Hydro status-code decoding for known codes.
- Small UI consistency fixes.

### Changed

- Hardened Nominatim geocoding and autocomplete behaviour.

## [v0.1.3]

### Added

- Formal `pytest` test baseline.
- Deterministic service/geocoding tests.
- Route smoke coverage.

## Implementation Checkpoints

### Status-Code Decoding

- Hydro-Quebec open-data documentation verifies status codes `A`, `L`, and `R`.
- The app decodes those codes in `app/views.py` and `app/i18n.py`.
- Unknown codes such as `N` are intentionally labelled as undocumented source codes until source evidence verifies their meaning.

### Disclosure Ingestion

- The prototype ingests several published access-to-information extracts:
  - `DAI-2022-0386` Cote Saint-Luc XLSX
  - `DAI-2025-0275` Outremont PDF
  - `DAI-2026-0042` Sheenboro, Chichester, L'Isle-aux-Allumettes-Partie-Est, and Waltham PDF
  - `DAI-2025-0333` Saint-Felix-de-Kingsey PDF
- Disclosure records are stored separately from live Info-pannes API records.
- DAI areas render as broad historical context behind more granular live/API outage layers.

### Durable Production Data Path

- Production uses Cloudflare Workers + Containers, D1, and R2.
- D1 stores normalized feed versions, current outage rows, planned-interruption rows, resolved previous events, disclosure mirror metadata, runtime geocode/address/query state, and map-context metadata.
- R2 stores raw Hydro-Quebec feed payloads and raw DAI/access-to-information files.
- The container still renders the Flask/Jinja shell and keeps a baked-in SQLite snapshot for local-compatible fallback paths.
- Runtime container writes are ephemeral and should not be treated as durable production storage.

### Hydro Cron And D1/R2 Handoff

- The 30-minute Worker cron checks Hydro feed versions and coordinates changed-feed ingestion.
- Direct Worker-origin fetches to Hydro produced HTTP 406 in May 2026, while container-origin fetches worked.
- The production handoff uses the container to fetch/parse Hydro payloads and the Worker to archive raw bytes in R2 and mirror normalized rows into D1.
- Hydro polygon KMZ payloads are parsed into D1 `hydro_polygon_geometries` for runtime map-layer attachment.

### Disclosure Mirror Handoff

- The container remains the parser/workspace for disclosure sources.
- Worker-side disclosure jobs mirror parsed disclosure sources, events, annual metrics, and geometry metadata into D1.
- Raw DAI source files are archived in R2.
- Large GeoJSON geometry blobs are not mirrored into D1; D1 stores metadata such as centroid and bounding boxes.
- May 2026 catch-up completed with all 32 known disclosure sources archived and parsed.

### Runtime Map-Layer Fix

- A May 2026 production deployment exposed two map-context regressions:
  - previous-outage context was empty on the default page
  - current/planned sections rendered centroid markers instead of polygons
- The fix added Worker runtime endpoints for operational and previous map layers.
- Flask now prefers those runtime endpoints when `DURABLE_RUNTIME_URL` is configured, then falls back to older durable/local paths.
- Deployment verification should prime `/healthz` and then verify page/map payload geometry counts because a new Cloudflare container can briefly report that it is not running.

### Post-`v0.2.7` Frontend Stability Summary

- The frontend stability slice, originally developed on `codex/frontend-stability-summary` and later merged to `main` at `c7fe3cb`, implements and deploys the 2026-06-17 UI/UX audit follow-up.
- The branch adds an address-level local stability evidence card, defaults address searches to the `Seen Before Here` section, adds local/province scope labels, adds visible row labels, removes the zero-size current-layer toggle, labels optional layer controls as explicit Show/Hide actions, aligns Current header controls with the other subpanels, replaces the `PH` favicon/app icons with an outage-location mark, and lets operational row/polygon selections populate a readable detail panel.
- Verification passed focused Python/JS tests, Ruff, djLint, Biome, commit-time pre-commit hooks, local browser checks at desktop, iPad, and iPhone sizes for the original slice, and desktop/mobile browser checks for the final Show/Hide and favicon refinements.
- Deployment on 2026-06-17 produced a new Cloudflare Worker/container version; post-deploy smoke checks returned `200` for `/`, `/healthz`, `/service-worker.js`, and representative `/search-map`, and the deployed service worker advertises `pannes-historiques-v0.2.7-outage-pin-icon`.
- Full Playwright search-flow verification was not completed in the Codex sandbox because the configured web server could not start without elevated execution, and the elevated retry hit the app approval usage limit.

### Production Performance Optimizations

- Early production search profiling found the largest costs in regional/disclosure map context, archived-outage matching, current matching, and large embedded map payloads.
- Removing global regional/disclosure layers from per-address search responses, short-circuiting far-away geometry matching, and lazy-loading context reduced response size and latency materially.
- Moving current and previous nearby matching to D1 reduced app-side query cost.
- Trimming disclosure popup data and using centroid markers for previous outages reduced `/search-map` payload size substantially.

### Post-`v0.2.2` Structural Cleanup

- Removed stale Worker direct-Hydro ingestion helpers after verifying their branch was superseded by the container-fetch/D1-R2 handoff.
- Removed obsolete address-level disclosure match/metric result fields after disclosure context became map-layer based.
- Gated `/debug/timing/search` behind `ENABLE_DEBUG_ROUTES=1`; production now returns `404` for that route by default.
- Fixed `OutageMap` `ResizeObserver` cleanup for HTMX/custom-element reconnects.
- Updated disclosure source metadata so parsed PDF sources no longer claim row extraction is pending.
- Removed merged remote Codex branches after confirming their tips were contained in `main`.

## Deployment Lessons

- Do not consider a deploy complete just because Wrangler reports a new Worker version.
- Verify that the Cloudflare container image/version actually changed after deploys touching container code.
- A stale container image can continue serving old app code even when D1/R2 data is current.
- Production checks should include `/healthz`, a representative search, private durable status through an authorized check, static app assets, service worker, and container status/image when relevant.
