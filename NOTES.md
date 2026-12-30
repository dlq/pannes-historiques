# Research: Hydro-Québec Historic Outage Data

Date: 2026-04-25
Last updated: 2026-12-30

## December 30 dependency deployment

- Authorized merge/repair/deploy: #81 updates pypdf to 7.4.2 and djlint to 1.54.14; #82 updates MapLibre to 6.23.1, Biome to 2.6.12 and Wrangler to 4.177.0. #82's only failing check was the package/vendor mismatch. Copied all five exact locked-package map assets, retained its matching license and regenerated shared browser cache tokens. Repair `06dc724` passed all PR checks; both PRs merged into `71dd45b`, whose Quality/CodeQL/Browser checks also passed before rollout. The merged runtime tree exactly matches the image build source.
- Local validation: 280 Python tests, 133 Node tests, all 94 desktop/mobile browser cases, npm format/check and all pre-commit checks pass. npm audit reports zero vulnerabilities. No open PRs, CodeQL alerts or Dependabot security alerts remain at verification.
- Local image cache had been cleared. Restored the exact existing production image from its private registry using temporary credentials only in process memory; verified every config/layer digest before importing into Apple container CLI. Built Linux amd64 from that verified base. Verified all 64 tracked app/input hashes, every one of the ten Linux runtime dependencies against the lock (pypdf 7.4.2), fresh-image SQLite integrity, image startup and both language titles. Baked SQLite remains 119,226,368 bytes, SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`.
- Registry upload reused 42 existing layers and uploaded four small configuration/layer blobs through bounded digest-verified HTTP/2 requests. Immutable amd64 manifest `sha256:1ec47934a35a141b97807eaecf95a37be8a16a839ed8f31efe9fe7b8bb12e963`; OCI index `sha256:79939251a5cef9845f7e219ccac03869b866625cf0b1c13ab7747012e29051e3`. Image/verification evidence remains private under `/private/tmp/pannes-deploy-dec30/`.
- Wrangler immutable-image dry run passed before authorized immediate rollout. Worker `3c8944ae-6553-4a0f-8069-9fe918cda0d8` serves 100%, and container 143 selects the verified digest with one active instance, no failed/starting/scheduling instances and no reported errors. Warmup probes stayed 200 while two initial asset reads still matched the outgoing image; the third matched the new source. Storage bindings, instance name and schedules are unchanged; no D1 migration or raw archive deletion.
- Production verification: all eleven changed static assets match committed source byte for byte; FR/EN pages and liveness return 200. Public Archive JSON exactly matches the pre-deploy materialization generated December 29 at 19:44:18Z. Recent 24-hour maintenance has 24 successful runs, including automatic daily refresh; the Archive repair remains deployed. Fresh ingestion reports zero consecutive failures/empty problems with the normal within-interval cursor advisory.
- Live inspection at 1440×1000 and 390×844 verifies MapLibre rendering, all four domains, address-search reframing and bilingual titles, with no page/console/HTTP errors or horizontal overflow. Operator usage telemetry was blocked. Screenshots and reports are in the private release directory. The known nonblocking legacy scheduling deprecation remains a separate migration task.
- First post-deploy scheduled ingestion, run 19672, completed `ok` from `2026-12-30T15:07:26.986Z` to `15:08:38.273Z`: 277 polygons, 582 assignments, no errors and no remaining backfill. A first mobile screenshot captured overlays before basemap tiles finished painting; the final capture waits for loaded style/tiles and completed rendering, and passes without errors. No UI/code repair was needed beyond the vendored-asset update.

## December 26 dependencies and Archive refresh investigation

- User authorized merging #79/#80, committing/pushing, deploying and verifying health. Both PRs were fully green and merged as `c174f74`; combined main Quality/CodeQL/Browser CI passed. Updates: pypdf 7.4.1, djlint 1.54.9, Ruff 0.17.8, Biome 2.6.11, Playwright 1.66.1 and Wrangler 4.176.0. No MapLibre or application-container source/asset change.
- Apple container CLI built from the verified December 14 image. Verified all 64 tracked app/input hashes, all ten Linux runtime dependencies, SQLite integrity and identical 119,226,368-byte baked snapshot (same SHA-256 as December 14), plus actual image startup and bilingual titles. Registry upload reused 39 layers, uploaded three small new config/layer blobs and verified digests. Immutable manifest `sha256:2c756bd503f95ea08628a59eb7ad46b7e376104250449b06f4c0f024124154f5`, index `sha256:aed8dd4ef4308154e919836a3e82f00cb7d568fa46ed6c69e6896781dccce11e`. Evidence: `/private/tmp/pannes-deploy-dec26/`.
- Dry run passed before the authorized dependency rollout: Worker `6adc20b3-2454-4496-b1dd-ac1785e164db`, container 142, one active instance/no failed or scheduling instances. Storage/bindings/schedules remain unchanged. A separate pre-existing Archive fault was discovered before rollout: 15 of 24 maintenance runs failed, all recent failures at `municipal_archive`; summary generated December 25 at 01:43:53Z while source ingestion remained fresh. This prevents treating the cursor warning as merely normal within-interval lag.
- Read-only execution of the actual summary builder isolated a reproducible D1 HTTP 500/code 7500 in the territory-ranking SQL. Windows, largest and latest reads succeeded. The old plan joins administrative geometry per retained bin before grouping in temporary storage. A metadata-only candidate first aggregates/ranks the compact bin values, then joins geometry for 50 results; D1 completed it in 1,526 ms, reporting 50 ranked territories and 29,776 geometry bytes. The plan proves the join is outside the grouped coroutine; the exact D1 internal-error mechanism is not exposed. Do not claim confirmed disk exhaustion or corrupted data.
- Automatic review rejected saving candidate production rows/geometry to a temporary file. Used the permitted safer diagnostic instead: only plans, timings, aggregate counts and byte lengths leave D1. No rejected export was performed. Private evidence contains no candidate row/geometry dump.
- The scoped Worker query repair preserves aggregation, primary-only filtering, year cutoff, ranking, nullable labels and LEFT JOIN behavior. Synthetic SQLite comparison against the exact legacy query covers 65 territories, repeated historical names, null/fallback timestamps, missing geometry, old/overlap exclusions, top-50 ordering and empty future windows. Updated the local all-label prototype adapter for the nested query and the existing ranking guard; no storage migration or archive deletion.

- Final repair source `c1f6556` passed Quality, CodeQL and Browser CI, all 280 Python / 133 Node / 94 browser tests and pre-commit. Worker-only dry run and deployment passed; final Worker `bc63067a-2d5a-4b34-bc77-0582d31208ad` serves 100%, reusing container 142 without another replacement. The current image had already completed real scheduled ingestion run 19202 at `17:22:26Z`–`17:22:34Z`, no errors.
- Ran the exact tested Worker summary builder through authenticated D1 operations and atomically published only the existing summary/state rows at `2026-12-26T17:29:00.026Z`. The source cursor stayed unchanged throughout the build, consistency checks passed, and output contains all four windows, 20 latest rows and 50 territories. No raw archive records were changed or exported. The public endpoint serves that fresh generation; health at 17:29 reports zero consecutive failures, empty problems and no warnings. This is an operator rebuild of the deployed SQL, not evidence of a subsequent scheduled maintenance run.
- Live FR/EN pages, map/domain navigation and address reframing pass at 1440×1000 and 390×844. One initial mobile QA pass observed an unclassified resource HTTP 500 during the active rebuild; repeat inspection afterward recorded no HTTP, page or console errors and no overflow. Do not assign that first error to D1 without request-level evidence. Operator usage telemetry was blocked. Final screenshots and aggregate-only verification reports are in the private release directory.
- Retain the ordinary next-ingestion cursor advisory behavior; this repair addresses a sustained failed refresh, not the expected difference between 15-minute ingestion and daily summary publication. The remaining legacy container-scheduling deprecation is unchanged and nonblocking. Follow up on full summary read cost (the diagnostic windows scan read 626,705 rows and took 12,248 ms) and detection of prolonged refresh failures; no further index/schema change was included.

## Dependency deployment verified, 2026-12-14

- Application source `0054d17` includes merged PRs #73/#76/#77/#78. Quality, CodeQL and all 94 browser cases passed on the exact merged main before deployment; 279 Python tests, 133 Node tests and pre-commit also pass locally. Zero open PRs, Dependabot alerts and CodeQL alerts were verified after merging.
- Apple container CLI built Linux amd64 from the verified production image. Changed image inputs (13 file hashes), all ten Linux runtime dependencies against `uv.lock`, fresh-image SQLite integrity and both language titles pass. The embedded snapshot remains exactly 119,226,368 bytes, SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`. Startup changes only the disposable container copy; verify baked snapshot bytes in a fresh image before application startup. The verification helper initially included Windows-only colorama and an unnecessary host verification import inside the container; corrected those checks before upload. No image defect was established.
- Private registry upload reused 35 existing layers; new configuration/layers were sent with bounded HTTP/2 chunks and digest checks. Immutable amd64 manifest `sha256:118e468a439fc1e8ffd510edb7065eb1c00dd830d6aee8e7d4866966882c5526`; OCI index `sha256:6d2484c87533722151d932bb56a2d5b0cc03a324231946fdebb57c9043324c71`. Temporary registry credentials stayed in process memory. Image evidence and screenshots: `/private/tmp/pannes-deploy-dec14/`.
- Immutable-image Wrangler dry run passed, then the explicitly authorized immediate rollout deployed Worker `d43e8131-1805-4022-9d93-daf320bebad4` at 100%. Container application version 141 selects the verified manifest, with one active instance, no failed/scheduling/starting instances and no reported errors. D1/R2/DO bindings, instance name and schedules are preserved; no database migration or archive deletion. Legacy container scheduling remains a nonblocking deprecation requiring a separately planned code/application migration; no CLI or scheduling migration was attempted.
- Initial liveness/FR/EN probes failed during single-instance replacement; retries by 16:12 UTC return 200 and exact new map assets. At `16:13:22Z`, all eleven changed static assets match source byte for byte, public Archive JSON matches the pre-deploy baseline and ingestion is healthy: snapshot `16:07:32.317Z`, zero consecutive failures and empty problems, with the ordinary Archive cursor-lag advisory. This source poll preceded deployment; no claim of a post-deployment scheduled run is made by these immediate checks.
- Live browser inspection at 1440×1000 and 390×844 verifies French/English titles, all four domains, MapLibre rendering, typed-address search/reframing, no page/console errors and no horizontal overflow. Operator usage telemetry was blocked during inspection. The deployment documentation follow-up changes no runtime inputs and requires no additional image/Worker rollout.

## Dependency maintenance, 2026-12-14

- Authorized scope: merge all open dependency PRs (#73, #76, #77 and #78); no production deployment requested. Updates include filelock 4.3.0, actions/setup-node 7.2.0, pypdf 7.3.1, djlint 1.54.8, geopandas 1.2.1, Ruff 0.17.7, fflate 0.8.4, MapLibre 6.22.0, Biome 2.6.10, Playwright 1.66.0 and Wrangler 4.173.1. Existing override policy and archive storage are unchanged.
- #77 initially failed only the mobile regional-detail browser case: panel stayed hidden. That scenario passed 24 repeated local runs; the full 94-case suite and fresh PR CI passed after merging current main. No underlying cause was established and no speculative UI change was made. Keep the original failure as a possible intermittent interaction to investigate if it recurs.
- #78 failed the vendored MapLibre parity guard: the dependency was 6.22.0 but the browser entry, worker, source maps, stylesheet and version references were 6.20.0. Copied the five exact locked-package assets, retained its matching license and regenerated shared asset cache tokens. Node parity tests pass; do not weaken the guard when future Dependabot updates require this synchronization.
- GitHub security verification after the filelock merge: zero open Dependabot alerts (previously 30 filelock findings) and zero open CodeQL alerts.
- Validation before the final combined check: 279 Python tests, 133 Node tests, all 94 desktop/mobile browser cases, Ruff/djlint/Biome checks and no npm audit vulnerabilities. Additional local inspection at 1440×1000 and 390×844 passed map initialization, all four domains and address-search reframing with no page errors or horizontal overflow; screenshots/logs are under `/private/tmp/pannes-deps-dec14-visual/`. The subsequently authorized deployment is recorded above.

## Coordinated five-field bin rollout, 2026-12-11

- User selected five-field sharing/index cleanup and explicitly authorized the coordinated production rollout after checking the container sync failure. Run 17420 received a 200 container result with one BIS collection error (`app/hydro.py` deliberately stores only `collection failed`), so synchronization stopped before D1 writes. Exact underlying exception is not retained in that summary. The next poll, run 17421 at `21:22:26.890Z`, completed `ok` at `21:22:38.725Z`; no recurrent container fault was established.
- ADR 0010 records the accepted five-field model. Prepared Worker/CLI adapters map known table/index names outside SQL literals/comments using a strict generation enum. Shared writes use a 23-column INSERT-only view; its trigger inserts metadata and applies the original six-field UPSERT in one atomic statement. Stale-generation guards plus a reload/retry preserve in-flight assignment inputs. Publication and rollback switch only a small build-state key; hot physical tables/indexes are prebuilt under separate namespaces.
- Fresh archive-only backup: 952,055,618 SQL bytes, SHA-256 `61f2ab2f9c07f41049d0d41b484346c50e8017bf3966907568acbf1ad9225178`, bookmark `0000880c-00000000-0000513e-401cb440843e8664e671b1e82ceb72fe`; original full private backup is untouched. The filtered D1 export omitted explicit indexes, so captured live index/trigger schema separately and restored all eight bin indexes before verification. A failed incomplete local restore/rehearsal was discarded; the final complete-schema rehearsal is the accepted evidence.
- Full current checkpoint proof: 1,221,055 bins, source/shared ordered-row SHA-256 `928cf6bc86494e2483b505655baa313250173bd69e3ac46a5b2fb069b9622b96`. The actual staged migration, JS reader mapping, bounded reclamation and current-data rollback completed locally in 82 seconds, retaining two new writes across publication/rollback; reconstructed 1,221,057 rows, SHA-256 `7216892c8205bf19741906ca52b26f661e0f5a41902267d04767ad5d635c9fe0`. Integrity/foreign keys pass. Artifacts: `/private/tmp/pannes-bin-rollout-dec11/`.
- Automatic review initially rejected a D1 probe because it interpreted the fixture as private production-derived data. Replaced it with explicit in-memory `SYNTHETIC` literals dated 2000, verified origin before network use, and reran safely. The actual migration, write-view UPSERT, stale old/shared guards, bounded cleanup and rollback with new writes passed on disposable D1; database deleted. No archive checkpoint was uploaded to the probe.
- Prepared source checks: 277 Python tests, 133 Node tests, 94 desktop/mobile browser cases, Ruff and npm format/check pass. Final tool refinements add interrupted cleanup/rollback and index-packing recovery checks; all 279 Python and 133 Node tests pass. Immutable-existing-image Wrangler dry-run passes. It reports a non-blocking legacy container scheduling deprecation requiring a separate code/application migration; no scheduling-policy change is included here. Worker source `dadc5af` passed Quality, CodeQL and Browser CI before deployment as `74739493-cb51-4d9d-ba8c-b9895db08e88`; container version 140/image and schedules are unchanged.

- Production additive copy preserved all 23 fields across 1,221,167 bins. Peak coexistence was 3,448,516,608 bytes. Incremental shadow-index insertion packed less efficiently than the local prototype; bulk-rebuilt the five inactive nonunique reader indexes with durable progress and 11-second cooldowns, retaining uniqueness throughout. Coexistence fell to 3,310,284,800 bytes before publication. The new `indexes` action is a prerequisite to publication and resumes safely after interruption.
- Exact field/count parity preceded atomic publication at `2026-12-11T22:06:45.413390Z`. First scheduled shared-generation run 17425 (`22:07:26.931Z`–`22:07:38.803Z`) processed 24 polygons/54 assignments without errors. Maintenance CLI status uses the shared mapping; public Archive JSON matches the pre-rollout baseline. Pre-migration recovery bookmark: `00008811-00000000-0000513e-70b3e38a7690e3b9bc4934ed365ef0d7`.
- Pre-reclamation immutable-field parity covered all 1,221,167 originals while shared storage had 1,221,221 rows, including the live ingestion tail. Administrative authentication returned HTTP 401 during bounded duplicate cleanup twice; refreshed through Wrangler and resumed from durable reclamation state. The API response does not establish why those credentials stopped working. No shared data was deleted. Every delete and final empty-table drop checks the reclamation phase, preventing cleanup from interfering with a later rollback.

- Completed bounded reclamation with no D1 overload/reset; final phase `reclaimed`, generation `shared-v1`, old table/forward mirrors absent. Final production verification at `2026-12-11T22:21:11.110398+00:00`: 1,221,221 bins referencing 1,259 exact metadata tuples, zero missing references, all six explicit retained indexes and the dedicated write view present. Both candidate indexes are omitted. Whole-D1 size `2,200,326,144` bytes versus `2,429,693,952` before this rollout: `229,367,808` bytes saved (9.4%). This is the measured live outcome, not the 141 MB local prototype estimate; physical packing differs.
- Public Archive JSON remains exactly unchanged; French/English homepages return 200 with expected titles; maintenance CLI status succeeds after old-table removal. Ingestion is healthy, zero consecutive failures, empty problems and the existing within-interval cursor advisory. Post-migration recovery bookmark: `00008817-000013c9-0000513e-71e7149a905c00a6334003d6f9de3b0d`. Private checkpoints, restore/rehearsal artifacts and final report remain under `/private/tmp/pannes-bin-rollout-dec11/`; the original full sensitive checkpoint is untouched. Final source validation: 279 Python, 133 Node, 94 browser cases for deployed runtime, Ruff/npm checks and pre-commit; prepared-source CI passed all three workflows before deployment.

## Archive bin index audit and metadata prototypes, 2026-12-11

- Branch `bin-storage-audit`, base `bccdcb7`. Production schema/indexes/runtime were not changed. New local-only tools clone public archive bins/territories, attach the existing checkpoint read-only for geometry joins and emit aggregate hashes/plans/timings; no new address/query/cache export. Details and commands are in [the prototype plan](docs/plans/archive-bin-storage.md).
- Expanded index audit on 1,220,337 bins: dropping polygon and primary-time indexes separately and together preserves all 22 actual Worker query cases, with completeness joins bounded to the prior seven source days. Allocated savings 41,656,320 + 44,257,280 = 85,913,600 bytes. Unique, assignment/polygon, territory, source, largest and forced latest-dedup indexes remain. Restoring both exact original definitions restores query/data hashes; local warm substantial-query deltas were roughly 0–12%, not a D1 latency guarantee.
- Seven repeated metadata fields contain 73,973,779 text bytes versus 85,579 across 1,259 exact tuples. Archive-only benchmark allocation 1,004,560,384 bytes. All-label sharing plus index cleanup allocates 824,139,776 (180,420,608 saved); cold-field sharing plus index cleanup allocates 863,420,416 (141,139,968 saved). Cold sharing keeps territory names/designation inline and passes all existing reader SQL unchanged in isolation; full sharing adapts largest/latest/territory readers. Both need Worker and maintenance writer changes: existing UPSERT/hard INDEXED BY contracts prevent a transparent view replacement.
- All 23 fields in both full-data candidate projections match the original ordered-row SHA-256 `f9c78993a4f130b455922360e9ef1e3e8162fed19a9e876359b94bd13f146bd1`. Full rollback reconstructs 1,220,338 current rows after a copied-row update and new write beyond the cursor; both yield SHA-256 `016748c64f8d24cdf0438bb571ac1138cac8ac7a92dc399ac5a60e1a30406149`. Original metadata survives conflicting incoming renames; metrics update exactly as before. Integrity and foreign keys pass.
- Two disposable D1 probes using synthetic data pass all 22 query cases, index removal/restoration, both adapted reader/writer models, immutable metadata, null/empty/Unicode distinctions, atomic failed foreign-key writes and rollback with new writes. Both databases deleted. Evidence: `/private/tmp/pannes-bin-audit-dec11/d1-compatibility.json`; full local evidence and probe harness in the same private directory. At the prototype stage, cold-field sharing remained a recommendation. The subsequent authorized implementation is recorded in ADR 0010 and the rollout section above.
- Additional plan finding: local and production read-only EXPLAIN select the time-range index plus sort for largest-outage lookup. The existing largest index gives about 0.006 ms versus 247 ms for the populated local year window, but the empty-future case worsens from 0.010 to 28.077 ms. Do not add an unconditional hint from these samples; test sparse/empty/old-event cases and live D1 cost first.

- Validation for the bin prototype: `uv run ruff check . --fix`, `uv run ruff format .`, all 275 Python tests (six focused bin audit/prototype cases), pre-commit and `git diff --check` pass. No service, route, template, browser JS, Worker or maintenance-CLI runtime implementation changed; Node/browser suites were not rerun for this Python-only prototype. This prototype verification preceded the coordinated implementation.
- Read-only production check at `2026-12-11T21:08:20.750Z` confirms both candidate indexes and all 23 legacy bin columns still exist, with no metadata catalog deployed. D1 reported 2,429,206,528 bytes; health remained healthy with empty problems and the existing Archive cursor advisory. It reported one consecutive failure: Hydro run 17420 at `21:07:27.160Z` finished `error` with `container_hydro_sync` / `operation_failed:Error`; the prior Hydro and maintenance runs succeeded. This sanitized error does not establish a cause. Recheck ingestion/recovery before any production rollout; do not attribute it to the isolated probes without evidence. Evidence: `production-read-only-check.json` and `production-job-check.json` in the private audit directory.

## Storage/retention investigation and security check, 2026-12-11

- Pre-migration D1 metadata reported `4,727,275,520` bytes (4.727 GB decimal), above ADR 0005's 3.5 GB review/4 GB migration-action thresholds. `d1 info` reports 23 application tables, ENAM primary, read replication disabled; dated 24-hour totals are 4,477 read queries, 68,332 write queries, 3,856,972 rows read and 309,683 rows written. These are bounded metadata reads, not per-table size attribution or a billing forecast.
- Production remains Worker `0e90bb72-7759-4c20-b674-a03596f15d2b`, container 140, healthy with a fresh snapshot, zero consecutive failures and empty problems. The previous 24-hour job window had 93 successful Hydro runs and three errors, each followed by success on the next 15-minute poll, and 24 successful maintenance runs. Archive generated automatically at `2026-12-11T12:43:52.098Z`; subsequent source cursor lag remains advisory.
- Captured D1 Time Travel bookmark `000087d9-00000000-0000513e-5fa9977a051f19968584d1be5e302282` and a schema-only export. Schema inventory confirms no virtual tables and no geometry reader uses `INDEXED BY`; the forced-index readers concern Archive bins. Remote sizing PRAGMAs (`page_count`, `page_size`, `freelist_count`) returned SQLITE_AUTH; local SQLite supports dbstat. Do not retry blocked PRAGMAs through alternate forms.
- A disposable synthetic D1 database, separate from production and removed afterward, measured 4,345,856 bytes after inserting 256 × 16 KiB blobs, 20,480 after deleting those synthetic rows and 12,288 after dropping its test table. `VACUUM` returned HTTP 400. Evidence supports automatic reported-space reclamation without assuming remote VACUUM support; it does not measure production candidate savings. Evidence: `/private/tmp/pannes-storage-dec11/reclaim-probe.json`.
- Added a read-only local inventory tool and tests: `scripts/maintenance/d1_storage_inventory.py` reports page/index allocation, aggregate row counts and exact UTF-8 geometry/raw-coordinate payload duplicate bytes. It does not emit row contents, change the restored database, or treat formatting differences as duplicates. The tool also supports the compatibility view and labels logical repeated text separately from physical allocation. Checkpoint restore, compatibility and migration rollback are complete; measured live growth remains open.
- Full production checkpoint export to access-restricted `/private/tmp/pannes-storage-dec11/checkpoint/` was rejected by automatic approval review because the complete database includes sensitive address/query/cache data and that local destination lacked explicit authorization. The user subsequently explicitly approved exporting the complete production database to that exact private path for backup/restore and continuing the lossless reduction. The approved export and restore completed before the subsequently verified lossless migration described below. Official [export documentation](https://developers.cloudflare.com/d1/best-practices/import-export-data/) says a running export blocks other database requests, so schedule generation after a successful ingestion and keep signed download URLs/credentials out of logs. Do not bypass the export rejection with partial/indirect data extraction.
- Approved private checkpoint: SQL 4,437,634,375 bytes, SHA-256 `895e8888d3382f5250cf62991c618b2a92d9e76d3e7a83019c5e7ea191347429`; restored SQLite 4,583,845,888 bytes, quick check OK and no foreign-key violations. Export generation took 115 seconds; generation/download/hash together 542 seconds. Private evidence remains under `/private/tmp/pannes-storage-dec11/checkpoint/`; never commit the SQL or private row data.
- Restored table-plus-index allocation: geometry observations 3,422,633,984 bytes; municipal bins 1,004,384,256; resolved events 94,883,840; snapshots 43,663,360. Physical packing differs from the 4.727 GB live database; this is not evidence of deleted information.
- Exact geometry sharing: 2,799,659 observations contain 56,521 distinct exact `(geometry_geojson, raw_coordinates)` pairs. Text totals 2,120,349,781 bytes repeated versus 49,786,137 unique. Local prototype using a payload table, observation references and a legacy-name compatibility view compacts to 2,226,966,528 bytes (2,356,879,360 bytes saved versus restore). Exhaustive comparison verified all rows/all 14 fields, foreign keys and quick check. Original checkpoint remains unchanged. Source/cursor/ID query plans retain indexed seeks, with local warm medians within 0.012 ms of baseline; no production latency claim. Repeated legacy inserts, geometry replacement and transaction rollback passed locally. Evidence: `shared-d1-result.json`, `shared-d1-benchmark.json` and `shared-d1.sqlite` under the private checkpoint directory. This established shared D1 as the selected alternative to R2: only about 50 MB of unique geometry text would move to R2. Remote compatibility and migration/rollback subsequently passed; the long-term growth budget remains open.
- Shared D1 selected/authorized by the user. Added ADR 0009, staged SQL and `shared_geometry_migrate.py`, streaming private restore-order helper and regression cases. Disposable D1 proves atomic failed-batch rollback, indexed view reads, legacy writes, native export with reordered restore and post-reclaim rollback including new writes; all disposable databases removed. Exporter emits view triggers before the view: restore tables/data first, views next, triggers last. Do not replay that dump unchanged.
- Full-checkpoint rehearsal with the actual bounded migration/rollback completed in 132 seconds. Geometry rows increased only through three synthetic test observations: 2,799,660 before cutover; 2,799,661 after cutover; rollback exactly matches all 2,799,662 rows after a further new write, SHA-256 `b9efeb46e9d4dd63a771b78b89f162bd2580ad1dcfb7a3f487675ca43cc285ca`. Unrelated table counts, quick check and foreign keys pass. An initial slow LEFT JOIN-to-view parity query was replaced before production with correlated indexed ID probes, avoiding whole-view materialization per batch.
- Production migration complete: additive rowid high-water 2,800,877 (positions, not row count); 280 throttled batches after the first 5,000-row probe, largest statement 523.3838 ms; peak coexistence 5,870,112,768 bytes. Exact parity before cutover covered 2,800,342 rows/all 14 fields; cutover completed `2026-12-11T19:51:03.436924Z`. Live source/cursor reads match the retained original and remain indexed. Additional payload lookups increase measured row reads (500→1,000 for a 500-row cursor); sampled SQL durations remained about 0.5–3 ms. An exact same-value INSERT OR REPLACE passed in production.
- First real post-cutover ingestion, run 17414, completed `ok` from `19:52:26.904Z` to `19:52:32.923Z`: 43 new bis polygons, 179 aip polygons and 96 municipal assignments, no errors. Full parity immediately before reclamation covered 2,800,564 rows, including these 222 new observations. No bin, summary, snapshot, resolved-event or raw R2 deletion occurred.
- Large legacy-table removal began `19:55:03.948365Z`, returned HTTP 429/code 7429 (`D1 DB storage operation exceeded timeout which caused object to be reset`), and a first inspection read timed out. Subsequent cheap metadata/state checks proved the entire atomic cleanup had committed: phase `reclaimed`, original table/reverse mirrors absent, D1 2,428,571,648 bytes and 25 application tables. No destructive retry was issued. Added/tested timeout-after-commit reconciliation and already-committed handling; a small synthetic reclamation probe does not predict large-operation timeout behavior. Future large compactions should use bounded reclamation to avoid this operational stall.
- Final verification at `2026-12-11T19:59:45.868Z`: healthy, snapshot `19:52:30.258Z`, zero consecutive failures and empty problems. Public Archive JSON exactly matches the baseline; the existing cursor-lag advisory remains. French/English pages return 200 with expected titles; live feed has 43 current/255 planned records. Final geometry count 2,800,564 observations / 56,528 payloads; reported D1 saving 2,298,703,872 bytes (48.6%). No Worker/container deployment was needed; runtime source/version unchanged. Final evidence and executed-artifact hashes: `/private/tmp/pannes-storage-dec11/production-final.json`.
- Recovery bookmarks: pre-migration `000087f0-00000000-0000513e-e8650a60de1266263400cadb0cc9a7aa`; post-migration `000087f2-00000002-0000513e-6f8acc3809b531f066e5d4b4f41ae972`. Private full SQL and verified restore remain at the approved checkpoint path. Validation: 269 Python tests (10 focused storage/migration cases), 129 Node tests, 94 desktop/mobile browser cases, project Ruff checks/format and pre-commit pass. Maintenance tools, regression coverage and operating docs accompany the production schema change on `storage-retention-dec11`; runtime code is unchanged.
- Remaining optimization: local allocation-based seven-/fourteen-day estimates imply 24.0/18.9 MB/day from shared observations/payloads and bins, with bins contributing 14.0/9.85 MB/day. These imply 53–67 days to 3.5 GB from the smaller compact local 2.227 GB baseline, before other tables/live fragmentation. Do not claim the proposed 90-day headroom budget; prioritize bin metadata/index analysis and measured post-cutover growth.
- Security check: four open Dependabot PRs; [#73](https://github.com/dlq/pannes-historiques/pull/73), [#74](https://github.com/dlq/pannes-historiques/pull/74) and [#76](https://github.com/dlq/pannes-historiques/pull/76) have green checks. [#75](https://github.com/dlq/pannes-historiques/pull/75) fails the Node vendored-MapLibre check (locked 6.21.0 vs vendored/imported 6.20.0); its other checks pass. There are zero open CodeQL alerts and recent main checks pass. Dependabot's open advisories total 30 for filelock: five medium, 25 low, patched versions 4.2.12/4.3.0; #73 proposes 4.3.0. No dependency PR was merged during this read-only check.

## Logging stack-validator CodeQL follow-up, 2026-12-04

- Final follow-up deployment: Worker `0e90bb72-7759-4c20-b674-a03596f15d2b`, actual container version 140 running in ord10 with no failed/starting instances or reported errors. Immutable image `sha256:80a29f0649c43d363bf1eeb623f21cdde3d8c6651d2bdaf819d69e88ec60bed5` adds only a 3,835-byte logging layer to the previously tested image; all 33 base/application/database layers were reused. Image startup, all 21 changed-file hashes, both titles, private-canary-safe JSON logs and unchanged baked SQLite SHA-256 passed again. Image evidence: `/private/tmp/pannes-logging-release/followup/`.
- Final verification: all 259 Python tests (81.22% coverage), 129 Node tests, pre-commit and final source CI passed; CI includes all 94 browser cases. The immutable-image dry-run passed before rollout. Repeated live desktop/mobile checks passed both titles, MapLibre 6.20.0, four domains, address search/reframing, no browser errors and no overflow; live assets match. Deployed query redaction/head sampling verified again, with benign canaries absent from structured events and invocation URLs, and temporary tail removed. External health monitor [47424276125](https://github.com/dlq/pannes-historiques/actions/runs/47424276125) passed on the final source. Routine Archive cursor lag remains advisory. No further application change, migration, forced refresh or retention change was made.

- Final main CodeQL analysis opened alert #15 (`py/polynomial-redos`) on the stack-location validator. Added an 80-character pre-match bound and a finite module-name quantifier in both runtimes, including the JavaScript stack extractor. Regression checks include 100,000-character adversarial names/line strings. The fix committed/pushed as `456b4f1`; all Quality/CodeQL/Browser checks passed. CodeQL marked alert #15 `fixed` and the open-alert count returned to zero.

## Logging and dependency deployment verified, 2026-12-04

- Committed/pushed code and docs as `9097b3b`; GitHub Quality, both CodeQL languages and all browser checks passed before rollout. The image also includes the already-merged December 4 dependency updates (#71/#72), including MapLibre 6.20.0.
- Apple container CLI built Linux amd64 from the verified `pannes-release:deps-nov29` image. Verified all 21 changed image inputs by SHA-256, Gunicorn startup, both language titles, safe schema-v1 JSON logs/private canary exclusion, Gunicorn 27.0.1/Flask 3.1.3/pypdf 7.2.0 and unchanged baked SQLite SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`. The title-check harness needed HTML entity decoding for the English ampersand; no application change was necessary.
- Registry publication reused all 30 base/database layers and uploaded three database-free application layers plus config; verified hashes and the published manifest/tag. Immutable manifest `sha256:648b056cbc5275c37497165221b618af6598cd6cac470fb5dab6e63b7494a7a2`. Credentials remained in memory. The immutable-image Wrangler dry-run passed before the explicitly authorized immediate rollout.
- Worker `b5c08203-5c4f-420a-87fd-7abc76647ba2` deployed at 100%; actual container instance version 139 is running in ord10 with the intended image, zero failed instances and no management-reported errors. One browser probe received `Container suddenly disconnected, try again` during verification; subsequent liveness and the complete repeated desktop/mobile check passed. Do not interpret a successful Worker upload alone as container convergence.
- Live checks passed liveness, FR/EN pages/titles, Archive sheet, service worker, all four domains, address overview/map reframing, MapLibre 6.20.0, no browser errors and no horizontal overflow at 1440×1000 and 390×844. Desktop/mobile screenshots were inspected. Served outage-map, MapLibre entry and worker hashes match the tested image. Browser plugin unavailable; regular Playwright supplied the UI checks. The default Python urllib user agent received edge 403; an identified release-check user agent and the independent curl-based GitHub monitor succeeded.
- Verified deployed observability: logging/persistence/invocation logs enabled, head sampling 1 and `redact_query_string: true`. A temporary live-tail check returned three schema-v1 events with benign query canaries absent from both custom records and invocation URLs, then deleted the session (HTTP 200); no raw visitor records were saved. Historical-query access remains 403, so account retention/billing and historical-record sanitation are not claimed. Existing retained records were not deleted.
- Post-rollout scheduled Hydro run `16579` started at `2026-12-04T20:52:26.790Z` and completed `ok` at `20:52:49.100Z` using the new deployment. Public ingestion health returns 200/healthy, zero consecutive failures and empty problems. The stored Archive summary remains coherent; its cursor mismatch after newer ingestion is the existing within-interval advisory. The explicit external ingestion-health workflow [47421994273](https://github.com/dlq/pannes-historiques/actions/runs/47421994273) passed. No migration, manual Archive refresh or retention change was performed. Release evidence: `/private/tmp/pannes-logging-release/`.

## Logging implementation: production baseline and format/privacy slice, 2026-12-04

- Read actual Worker settings with existing Wrangler credentials: observability/log persistence enabled, head sampling 1 at both levels, invocation logs enabled, query-string redaction false, traces disabled, Worker Logpush false and zero tail consumers. Container application version 138 has `observability.logs.enabled: true`. GitHub repository log/artifact retention API returns 90 days and maximum 90. No settings changed.
- Historical telemetry query returned 403. A direct temporary live tail succeeded and was deleted (create/delete HTTP 200): five invocation events, three console records, five URL-bearing records, one query-bearing record and three old-format container timing records. It included our benign probes; it is not a traffic sample or proof of retained address/coordinate presence. No raw visitor records or credentials were saved. Exact dataset retention, billing/export configuration and inherited production Gunicorn environment remain unverified.
- Implemented `app/logging.py` / `src/logging.js`: common internal schema v1, UTC timestamps, consistent duration/status fields, fixed event/value allowlists and size bounds. Removed IP/country capture, arbitrary timer values, literal paths and query-bearing cache-key timing names. Python/framework/Gunicorn output is safe JSON; CLI results remain stdout. Worker console errors now emit safe categories/HTTP status and bounded known-module/line locations rather than arbitrary messages/stacks/summaries. New D1 error strings are sanitized without rewriting historical rows or changing retention, result shape or terminal status. Platform entrypoint failures use fixed messages without raw causes.
- Verification: all 258 Python tests pass with 81.22% branch-aware coverage; all 128 Node tests and 94 desktop/mobile Playwright cases pass. The tests include shared cross-runtime field fixtures, negative private-data canaries, logger/serialization failures, actual Gunicorn startup/access/error output with inherited access logging, sanitized Worker fetch/scheduled entrypoint failures, and preserved D1 job completion/retry behavior. Ruff format/check, npm format/check, pre-commit and immutable-existing-image Worker dry-run passed. The dry-run validates Worker/config bundling, not a newly built/deployed container. CodeQL covers both languages on PR/main/weekly triggers; the latest GitHub main run passed with zero open alerts. These changes were subsequently committed as `9097b3b`; Quality, CodeQL and Browser regression all passed before deployment, recorded above.
- Prepared `observability.redact_query_string: true` with sampling 1 in repository configuration; existing invocation logging stays enabled. This is not live until deployed and does not remove old logs or sanitize other platform/security products. No migration, source-archive deletion, production rollout, alert destination or retention change was performed. Public hosting-log disclosure remains broad. See ADR 0008, the logging plan and operations guide.

## Logging inventory and proposed standardization, 2026-12-04

- Repository review found no configured runtime log files/rotation: Flask/performance and Python errors use stderr; Worker events use console/Cloudflare observability. The request timer records visitor IPs and labels `cf-ipcountry` as `cf_colo`; fallback attributes/exception strings are unrestricted. Container proxy timing only logs after a successful fetch, and Worker-native responses lack equivalent custom completion coverage. Event formats/duration/status names differ across runtimes. Local Werkzeug access output can contain full search URLs. These are observed code paths, not a new live-log/privacy or account-configuration audit.
- D1 `ingestion_runs` remains a separate bounded ledger: three-hour running expiry and 30-day terminal history through hourly maintenance. Local SQLite `job_runs` has no cleanup found. The reviewed checkout has no `.log` files in `tmp/`, and no `output/` or `.wrangler/logs/`; external temporary/tool-global files were not inventoried or deleted.
- Official docs checked: [Workers logging](https://developers.cloudflare.com/workers/observability/logs/workers-logs/), [container logging](https://developers.cloudflare.com/containers/faq/#how-do-container-logs-work), and [Observability pricing effective December 1](https://developers.cloudflare.com/observability/pricing/). Managed retention defaults to seven days; invocation sampling can omit errors and automatic invocation metadata includes URLs. Current pricing uses shared account ingestion/storage allowances. Actual account usage, retention/exports and inherited process configuration remain to verify.
- Proposed [logging plan](docs/plans/logging.md) keeps production stdout/stderr and managed expiry, adds shared safe structured fields/correlation, keeps all job/failure/slow outcomes while sampling ordinary request successes, and specifies opt-in bounded local rotation/capture cleanup. No runtime implementation, production mutation, alert destination or deletion was performed.

## Dependency PR repairs and merges, 2026-12-04

- PR #71 merged as `cdb1d12` after all checks passed; it updates djlint to 1.54.2. Its original mobile English offline-recovery failure retained the online title after offline emulation was requested. Forty baseline focused runs did not reproduce it, so the exact original cause remains unproven. The test now probes `/healthz` from the controlling service worker until its actual network state matches the requested offline/online state, then navigates; it also verifies the offline navigation response came from the worker. Existing offline, URL-preservation and recovery assertions remain intact. No runtime service-worker change was needed. Controller readiness alone does not establish the worker's network-emulation state; see [Playwright service workers](https://playwright.dev/docs/service-workers).
- PR #72 merged as `2c37325` after all checks passed. Its failed Node check exposed locked MapLibre 6.20.0 versus vendored 6.19.0 assets. Copied the locked entry/worker modules and source maps, checked CSS/license parity, updated runtime version references and regenerated browser asset tokens. The branch included #71's repair for combined validation.
- npm audit also found the development-tool `ws` automatic-pong memory-exhaustion advisory [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), propagated through Miniflare/Wrangler. Updated Wrangler to 4.171.0, selecting Miniflare 5.20261201.0-beta and ws 8.23.1 through supported upstream dependencies. The final npm audit reports zero vulnerabilities. These npm development packages are not installed in the production Python container.
- Validation: 40 focused post-repair offline cases, full 94-case desktop/mobile browser suites on both repairs, 244 Python tests, 116 Node tests, npm format/check, explicit recovery-test Biome check and all pre-commit checks passed. Wrangler immutable-existing-image dry-run passed; this checks Worker bundling, not a newly built container. Browser plugin unavailable; regular Playwright additionally checked both titles, MapLibre 6.20.0, four domains, typed-address search/reframing, no browser errors and no horizontal overflow at 1440×1000 and 390×844. All four screenshots were inspected. Logs and screenshots are under `/private/tmp/pannes-dec4-*`.
- The PR-maintenance step itself made repository changes only. The user subsequently authorized deployment; these updates are included in December 4's `9097b3b` release/container version 139, with completed deployment evidence above.

## Dependency updates deployed and verified, 2026-11-29

- User explicitly requested commit, push and deployment. Source `a5ad900` was already pushed to main with green Quality, CodeQL and Browser regression workflows. All five dependency PRs (#66–#70) were merged, with no open PRs or CodeQL security alerts at inspection. The deployment-record follow-up is documentation only.
- Apple container CLI built Linux amd64 from the verified production base `pannes-release:french-title-nov21`. Only the ten changed static files and `uv.lock` were copied; `uv sync --locked --no-dev --no-editable --no-cache --no-python-downloads` replaced pypdf 7.1.0 with 7.2.0. Built-image Gunicorn startup/liveness passed; pypdf 7.2.0, Gunicorn 27.0.1 and Flask 3.1.3 were verified. Both translations and image file hashes match the checkout. The baked SQLite SHA-256 remains `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c` before startup.
- Private registry publication reused all 27 base layers, including the database; uploaded only three database-free application/dependency layers plus config/manifest. Digests were verified after upload. Immutable amd64 manifest `sha256:de853b6f0a46e84b8eade2d17e8a6dc2714cf5e5a5fba42142ecfbb465c25c29`; OCI index `sha256:1ab10f1d150dbea747edca297ca453a5c758b1654d0f6d8f4ca8649bfa1ecab4`. Wrangler immutable-image dry-run passed before deployment.
- Waited for the 18:07 scheduled Hydro run to finish `ok` at `18:07:48.546Z` before starting the immediate rollout. Worker `709b8c51-6fba-49e5-a51a-6542ca9483d1` serves 100%; actual container version 138 is running in ord10 with the intended image, no reported errors and no failed instances. One liveness probe failed at 18:09:14 during replacement; the next succeeded at 18:09:35 and management state converged by 18:09:51. No VM startup error was reported during this rollout.
- Live desktop/mobile Playwright checks at 1440×1000 and 390×844 passed both titles, MapLibre 6.19.0, four domains, typed-address search/map reframing, meaningful visible overview, no browser errors and no horizontal overflow. Screenshots were inspected. Exact served outage-map, MapLibre entry and worker SHA-256 values match the tested image. Existing OpenFreeMap null-filter and screenshot GPU warnings remain nonblocking. Browser plugin was unavailable; regular Playwright provided these checks.
- Health at `18:11:31.673Z` returned 200/healthy, newest snapshot `18:07:35.684Z`, four-minute age, zero consecutive failures and empty problems. Stored Archive summary remains coherent, generated `2026-11-29T00:43:54.574Z`; the cursor-lag warning reflects subsequent source changes within the daily refresh interval. External GitHub health probe [46293843169](https://github.com/dlq/pannes-historiques/actions/runs/46293843169) passed. No manual summary refresh, retention change or migration was performed. Release evidence is under `/private/tmp/pannes-release-nov29/`.

## Dependency PR repairs and merges, 2026-11-29

- Original PRs #66–#69 merged after green checks. #66 updated Python dependencies (`d4c6703`); #68/#69 were combined at `b9465a1` and merged together via `ceef670`, preserving both original commits. Dependabot opened the related pypdf follow-up #70 during the batch; it also passed and merged as `07db049`. Repaired npm PR #67 merged as `cd1417b`. No open PRs or open CodeQL security alerts remained at final inspection.
- CodeQL failures were action-version mismatches: initialization loaded configuration from 4.39.5 while analysis ran 4.39.4. Both steps now pin `38112626f97ac1fd7acf3df7ebca51f4677c1b38`. A first-priority `codeql-actions` Dependabot group matches `github/codeql-action/*` without minor/patch classification restrictions, intended to keep SHA-pinned updates together. The dedicated Dependabot configuration validation and both language analyses passed.
- npm failure was the locked MapLibre 6.19.0 package versus vendored 6.18.0 assets/references. Copied the locked entry/worker modules and source maps, checked unchanged CSS/license parity, updated both runtime version references and regenerated asset tokens (`69e9715dec2e`). Dependabot refreshed #67 while the repair was underway; the repair was replayed onto that new branch without a force push. Final tooling: Biome 2.6.9, Playwright 1.65.1 and Wrangler 4.168.0. Python lock: pypdf 7.2.0, djlint 1.54.0 and Ruff 0.17.6.
- Validation: all PR Quality, CodeQL and Browser regression checks passed before merge. Local npm format/check, 244 Python tests, 116 Node tests, 94 desktop/mobile Playwright cases and an immutable-existing-image Wrangler dry-run passed. The updated Playwright required its matching Chromium revision, installed with `npx playwright install chromium`. Browser plugin not available; regular Playwright inspected fixture pages at 1440×1000 and 390×844, confirming MapLibre 6.19.0, both titles, four domains, address search/map reframing, no browser errors and no horizontal overflow. Existing OpenFreeMap null-filter and screenshot GPU warnings are nonblocking. Logs and screenshots: `/private/tmp/pannes-nov29-dependencies/`.
- The user subsequently authorized production deployment; completed deployment evidence is recorded above. The PR-maintenance step itself made repository changes only.

## French homepage title deployment, 2026-11-21

- Authorized scope: French title changed to `Pannes Hydro-Québec : carte et historique | pannes.ca`; English remains `Quebec Power Outage Map & History | pannes.ca`. Committed/pushed implementation and prior Search Console notes as `b496345`. Quality, CodeQL and Browser regression all passed. Local validation: pre-commit, 84 Python web tests and all 94 desktop/mobile Playwright cases. Browser plugin not available; regular Playwright additionally verified both titles, all four domains, typed-address search, no browser errors and no horizontal overflow at 1440×1000 and 390×844.
- Apple container build adds only `/app/app/i18n.py` to the verified November 21 production image. The private registry reused 26 existing layers and uploaded one translation layer plus metadata; no database layer or credentials were uploaded. Immutable amd64 manifest: `sha256:d46bed6de71d72ca457667f94da7e883c53b6403a30590728598ce451a59faf5`. Built-image translation checks passed, and Wrangler immutable-image dry-run passed.
- Worker `c9cc8b96-38cf-4500-b7db-05d4a98c750b` deployed at 18:19 UTC and serves 100%. Immediate single-instance replacement caused liveness failures from approximately 18:20 until recovery at 18:27 UTC. Cloudflare reported `VMFailedToStart` / `couldn't start VM due to an internal error` at 18:26:06.733Z; its recovery retry then started successfully. Actual container version 137 and desired image converged by 18:27:56 UTC, with one active instance, zero failed/scheduling instances and no reported errors. Live French/English document, Open Graph and Twitter titles are correct; production desktop/mobile map/navigation/address-search checks also passed with screenshots, no browser errors and no horizontal overflow. The 18:22 scheduled ingestion recorded a terminal container-503 error during the outage. Post-recovery ingestion at `18:37:27.257Z` completed `ok` at `18:37:41.316Z`, both feeds changed to version `20261121132019`, 11 outage polygons / 23 municipal assignments processed, no errors. Health at `18:38:03.357Z` is healthy with a fresh snapshot, zero consecutive failures, empty problems and the expected daily-summary cursor-lag warning. External GitHub health probe [44935917734](https://github.com/dlq/pannes-historiques/actions/runs/44935917734) passed. No additional application changes followed the verified image; the deployment record is a documentation-only follow-up.
- Release evidence and screenshots: `/private/tmp/pannes-french-title/`. The previous Archive summary refreshed automatically at 17:43 UTC; subsequent new source polygons can raise the existing cursor-lag warning until the daily summary rebuild. This warning is separate from the resolved title rollout and the earlier D1 scheduling repair.

## Search Console impression-drop diagnosis, 2026-11-21

- Source: authenticated Google Search Console, domain property `sc-domain:pannes.ca`, Web (text-based), exact query `panne hydro québec`. Compared November 10–16 with November 3–9, 2026, using the report's dates (Search Console reporting timezone, not the UTC Cloudflare traffic window). [Comparison](https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Apannes.ca&query=%21panne%20hydro%20qu%C3%A9bec&breakdown=page&start_date=20261110&end_date=20261116&compare_start_date=20261103&compare_end_date=20261109&metrics=CLICKS%2CIMPRESSIONS%2CCTR%2CPOSITION). CSV exports and calculations are retained under `/private/tmp/pannes-traffic-nov21/`; the investigation itself changed no Google/Bing account settings or production code. The subsequently authorized title deployment is recorded below.
- Observed: impressions 2,086 → 1,029 (−50.67%), clicks 7 → 0, average position 7.1 → 6.2. Lower position is better. Position improved separately on mobile (7.1 → 6.1), desktop (7.5 → 6.4) and tablet (7.0 → 5.8). The homepage is the only reported landing page for the exact query.
- Daily decomposition: November 3 had 1,051 impressions versus 158 on November 10. That matched-weekday difference of 893 accounts for 84.48% of the total 1,057-impression decline. All seven baseline clicks occurred November 3–4; none occurred November 5–16. The seven-click base is too small to establish a persistent CTR change or a snippet defect.
- Wider context: all-site impressions 16,886 → 13,024, clicks 168 → 57, average position 7.3 → 6.5. November 3–4 contributed 118 of the baseline week's 168 clicks. Exact-query variants moved differently: `hydro quebec panne` gained impressions (3,221 → 3,872), as did `panne hydro` (1,467 → 2,104); unaccented `panne hydro quebec` fell (1,454 → 771). Query exports expose only 57/13 of the baseline/current 168/57 total clicks, so undisclosed queries prevent a complete query-level click-loss attribution.
- Technical evidence: URL Inspection reports the homepage on Google and indexed, with successful Googlebot-smartphone crawl on November 21, crawling/indexing allowed, and declared/Google-selected canonical both `https://pannes.ca/`. Live FR/EN pages return 200, have no noindex header or robots meta, and have correct self-canonicals and reciprocal language alternates. The sitemap succeeds with four discovered pages; the four indexed pages and eight excluded redirect/canonical URLs were reviewed separately. No manual actions or security issues were reported.
- Inference: the alert largely compares against a November 3 visibility spike; device rankings and alternate-query gains argue against a simple general ranking/indexing regression. Changing demand/query mix is plausible, but Search Console measures this site's visibility, not total market query volume, so demand, outage/weather causes and historical SERP changes remain unproven. No urgent technical fix is established. [Google's traffic-drop guidance](https://developers.google.com/search/docs/monitor-debug/debugging-search-traffic-drops) likewise distinguishes ranking, demand and click-through changes.
- Follow-up authorized and implemented: changed the French title from `Historique des pannes Hydro-Québec` to `Pannes Hydro-Québec : carte et historique | pannes.ca`; preserved the English title `Quebec Power Outage Map & History | pannes.ca`. Deployed and production-verified; see the title deployment evidence above. The existing description already mentions current/planned outages. This is a relevance/clarity opportunity, not a demonstrated cause or a promise to recover impressions. Retain the established canonicals, redirects and personalized-page indexing policy. Compare subsequent complete periods before changing SEO structure.

## D1 overload repair, 2026-11-21

- Implementation reduces Archive windows to one conditional-aggregate scan, replaces the full-history ROW_NUMBER sort with indexed duplicate exclusion, and spaces four heavy reads by 11 seconds. A production read-only comparison at an unchanged cursor returned identical 20-row results: 1,936,921 versus 497 rows read, 3,225 ms versus 1.4 ms SQL time. The new EXPLAIN plan has no temporary B-tree.
- Hydro ingestion still advances the polygon backfill on changed-source runs, while only maintenance or explicit backfill requests rebuild due summaries. Core source and Archive errors are attributed separately. Both scheduled jobs persist their completion before publishing the runtime-summary cache. Completion and scheduled-job cache writes retry transient D1 overload up to three times after 11/22/33 seconds. Permanent errors propagate through the existing handlers. These retries apply to idempotent writes.
- Summary payload and refreshed-at timestamp publish in one atomic D1 batch. Generated totals pass the existing coherence check before publication. Stage logs record refresh start/completion for live diagnosis.
- Regression coverage exercises retry bounds/permanent failures, identical completion updates across retries, failed runtime publication after completion, maintenance error recording, serial rebuild pacing, atomic summary publication, window boundaries/nullable fields/overlap exclusion, duplicate winner selection and indexed ordering.
- Deployment: fixes `15ee13a` and `05a1b70` pushed to main; Quality, CodeQL and Browser regression all passed for both. Worker `4e1b3333-dd99-41c4-ba41-ceb3dc4e7e07` serves 100% with container version 136, immutable amd64 image `sha256:d9802096b547311df10c40350deeb4a277f89602df8b672e33bb9bf04350201a`. Local validation passed pre-commit, 244 Python, 116 Node and 94 browser tests, plus Wrangler dry-runs.
- Apple container CLI built and exercised the image through Gunicorn startup; dependency versions include Gunicorn 27.0.1, pypdf 7.1.0 and Flask 3.1.3. Registry upload reused all 21 base layers, including the unchanged baked SQLite snapshot (SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`); only five application/dependency layers and image metadata were uploaded. Exact deployed MapLibre/outage-map bytes match the checkout. Production desktop/mobile checks passed all four domains and address search, with screenshots, no browser errors or horizontal overflow. Browser plugin was unavailable, so existing Playwright tooling supplied these checks. Evidence: `/private/tmp/pannes-release-nov21/`.
- Immediate single-instance replacement caused liveness timeouts/503s from roughly 17:06 until recovery by 17:11 UTC. The 17:07 Hydro run recorded a terminal `error` with the container 503, validating failure bookkeeping rather than remaining `running`. The scheduled Hydro run at `17:22:27.189Z` completed `ok` at `17:22:37.250Z`: both feeds changed to version `20261121121020`, six current-outage polygons / 13 municipal assignments processed, `summary_refreshed:false`, no errors. The scheduled maintenance run at `17:43:05.910Z` completed `ok` at `17:43:56.271Z`, with zero polygons, `summary_refreshed:true`, and no errors. Summary generation advanced automatically from November 17 to `2026-11-21T17:43:55.278Z`; stored/current cursors both equal `bispoly:20261121122003:5`. Daily geocode/usage cleanup and derived-feed cleanup completed. Public health after maintenance is healthy, zero consecutive failures, empty problems and no warnings. No manual refresh or timestamp manipulation was used. The second changed-source Hydro run at 17:37 also completed `ok` in four seconds. GitHub production health probe [44929509986](https://github.com/dlq/pannes-historiques/actions/runs/44929509986) passed; open PRs and open CodeQL alerts are both zero. Source-check timestamps and snapshot-age alert semantics remain a separate follow-up.

## Scheduled-job D1 overload investigation, 2026-11-21

- Dependency maintenance: PRs #61 (Python tooling), #62 (Gunicorn), #64/#65 (CodeQL actions) and #63 (npm) merged. #63 required refreshing the vendored MapLibre assets and browser version references to 6.18.0. Local npm checks, 108 Node tests and 94 Playwright cases passed. All PR checks passed before #63 merged as `0e78d22`; Quality, CodeQL and Browser regression also passed on that main commit. Open PR count is zero. These dependency changes were subsequently deployed in container version 136; see the repair evidence above.
- Observed production failure: live Wrangler tail captured the Hydro cron at `2026-11-21T16:52:27.811Z` ending with an exception at `16:52:40.998Z`. Exact error: `D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.` Stack points to `runHydroSchedule` writing its runtime summary outside the ingestion try/catch. D1 state shows the same run already advanced the municipal cursor to `bispoly:20261121114012:6` and persisted its backfill timestamp at `16:52:34.510Z`. The ingestion-run row then retained status `running` and empty summary. Thus the source/data writes can succeed before completion bookkeeping fails.
- Observed maintenance pattern: the last completed hourly maintenance run was `2026-11-18T07:43:04.216Z`, immediately before the Archive summary from `2026-11-17T07:43:09.623Z` reached its 24-hour refresh interval. Subsequent jobs expire or remain running. At inspection, daily geocode/usage cleanup timestamps were still November 18. Maintenance also performs its final runtime-summary and ingestion-run writes outside the step error handlers. A live maintenance exception was not captured, so its exact failing query remains an inference from this pattern and the shared completion path.
- Measured read-only query: `municipalArchiveLatest` returned 20 rows while reading 1,936,893 rows, using 2,731 ms SQL time. EXPLAIN shows temporary B-trees for the window-function order and final order. `buildMunicipalArchiveSummary` submits four window aggregates, largest/latest queries and territory aggregation concurrently. Inference: this burst, combined with ingestion/backfill work, exhausts the D1 short-window resource allowance. The isolated latest query succeeds. Parallel rebuild load and failed final status writes require separate treatment.
- Stale-snapshot monitor alerts have a distinct interpretation. Runs around the November 21 alert completed successfully and reported unchanged versions for both feeds (`20261120203019` / `20261120203020`). The health endpoint uses the last stored snapshot timestamp, while unchanged polls update `feed_versions.checked_at` without storing another snapshot. The logs establish successful unchanged polls, but cannot prove producer freshness or rule out intermediary caching. Monitor design should expose successful-check time and source-change time separately while retaining real failure detection.
- Investigation used read-only D1 queries, EXPLAIN, aggregate Cloudflare analytics and live Wrangler tail. Historical observability API returned 403 with the existing credential, and the dashboard required sign-in. No broader credential access was granted. Evidence is in `/tmp/pannes-nov21-*`. Only one isolated latest-query probe was run after its plan was checked. No manual summary refresh or production deployment was performed for this investigation.
- Next work: pace or reduce the seven-query summary rebuild and prevent optional Archive work from obscuring ingestion completion. Preserve stage/error evidence when completion writes face temporary D1 overload, with bounded retry/backoff and idempotent updates. Optimize the latest-row query against its exact deduplication semantics and real query plan. Then verify a changed-source ingestion and an overdue zero-polygon maintenance run complete in production. Deployment requires an explicit user request.

## Cleanup deployed and verified, 2026-11-01

- User explicitly requested commit, push, deployment and verification. Application commit `5108b5c252bc4650ced024cde5123938942fe43b` is pushed to main together with prior maintenance commits `f6e15a8` and `7369073`. GitHub Quality [41351242057](https://github.com/dlq/pannes-historiques/actions/runs/41351242057), CodeQL [41351242061](https://github.com/dlq/pannes-historiques/actions/runs/41351242061), and Browser regression [41351242069](https://github.com/dlq/pannes-historiques/actions/runs/41351242069) all passed before rollout. Local validation: all pre-commit checks, 242 Python, 107 Node and 94 desktop/mobile browser cases, plus the 640-case search parity comparison.
- Apple container CLI built and executed Linux amd64. Changed application/static hashes, localized error handling and ten runtime dependencies were checked. The baked SQLite snapshot remains 119,226,368 bytes with SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`. Bounded registry upload completed with digest verification and no upload recovery failures. Immutable amd64 manifest `sha256:81f0a512521854bc5cfc7a3ab325985ac4047d7015cb617b9f9ff10a126b2036`, OCI index `sha256:8933922ec82e64b08cdcb14c9cc4400724eee434cacde235063e7b16ed0c771d`.
- Immutable-image Wrangler dry-run passed, followed by the authorized immediate rollout. Worker `248cd41e-d5d1-4fe7-9419-c5e623dfd4b2` is active at 100%; container application version 133 uses the manifest above. Instance inspection reports running in mia04 at version 133, one healthy instance, zero failed instances and no application errors. Early probes saw the previous image during replacement; later container state and exact served bytes confirmed convergence without a second deployment. No schema, binding, schedule, runtime dependency or RUM account-setting change.
- Twenty-four live response checks passed: FR/EN home/About/privacy, liveness, ingestion health, stored Archive/map context, Archive sheet, current JS/CSS/service-worker bytes, offline assets, branded errors and headers, missing test route and personalized noindex. Offline HTML parity explicitly accounts for Cloudflare's injected beacon; script/style bytes match exactly.
- Browser plugin not available; regular Playwright checked production at desktop 1440×1000 and mobile 390×844 with GPC enabled to suppress operator usage writes. All four domains, typed-address search/map reframing and device-location search passed, with screenshots and no JavaScript errors, map-error state or horizontal overflow. The first attempt timed out waiting for the map style; a diagnostic confirmed style/tiles/map loaded without application exceptions and the complete retry passed. The timeout's cause is unproven. Existing OpenFreeMap null-filter and screenshot GPU warnings remain nonblocking.
- The pre-existing Archive cursor warning was cleared by a guarded derived-summary refresh. Scheduled ingestion at `2026-11-01T21:22:27.429Z` then completed with latest snapshot `21:22:33.771Z`, advancing the cursor, so a second guarded refresh at `21:24:00.793Z` brought the summary current. Final health at `21:24:26.130Z` is healthy, two-minute snapshot age, zero consecutive failures, empty problems and no warnings. Later ingestion can raise routine cursor lag again. Only the existing derived summary and refresh timestamp were updated; raw data and retention were untouched.
- Evidence is under `/private/tmp/pannes-codebase-deploy-nov1/`. The following documentation-only commit records this verified rollout and does not require rebuilding the application. The next substantive work remains the planned storage measurements/recovery rehearsal and full-day D1 comparison.

## Naming and simplicity audit, 2026-11-01

- Observed: typed-address and coordinate searches duplicated the evidence reads, archive exclusion, history persistence, grouping and result assembly. Three public durable-data reads duplicated urllib transport; three Worker modules contained identical JSON-response helpers. Browser `contextLayerForKind` classified all map data and `DOMAIN_COLORS` also contained address markers, making those names misleading.
- Implemented locally on `codebase-cleanup`, based on `7369073`: `_search_at_location`, `_fetch_public_durable_json`, `src/http-response.js`, `mapLayerForKind` and `MAP_COLORS`. No API/storage field, authentication, source identifier, count unit, retention or container identity changes. Location search gains the same detailed stage timing as typed search. Raw typed query recording and each entry point's collector/refresh order are preserved.
- Verification: controlled pre-refactor versus current service comparison passed 640 combinations of typed/coordinate search, history on/off, map layers on/off, five scope selections, persistence available/unavailable, auto-refresh on/off, empty versus nonempty current/planned/archive evidence, and planned inclusion on/off. Compared full result dataclasses and per-dependency calls; permanent tests also cover persistence degradation and archive exclusions. Temporary baseline/harness and logs are under `/private/tmp/pannes-codebase-audit/` and are not repository artifacts.
- Scope reviewed: Python runtime/service and shaping helpers, browser modules excluding vendor, Worker handlers, and relevant maintenance/tests. No claim of exhaustive duplication detection. Validation passed: `uv run pytest -q` (242), `node --test tests/*.test.js` (107), `APP_PORT=4192 PLAYWRIGHT_SKIP_WEBSERVER=1 npm run test:e2e` (94), `uv run pre-commit run --all-files`, and `npx wrangler deploy --config .wrangler/apple-deploy.jsonc --dry-run`. The dry-run compiles the Worker using the existing immutable container image; it does not rebuild/deploy the container.
- Deliberate exclusions: UI domain, layer-scope and record-kind names describe different concepts (glossary in `docs/code-map.md`). Keep `resolved_events`/source contracts until a versioned identity migration. Keep current versus historical map shapers explicit because optional fields and semantics differ. Keep Python/JS fallback implementations and calendar tables across runtime boundaries with parity tests. Keep cacheability versus endpoint access policies separate. Authorization guards, container POST/bytes helpers and database batch scaffolds warrant separate reviews; a flag-heavy abstraction would not simplify them safely.
- Browser QA: Browser plugin not available; regular Playwright inspected location-search overview at 1440×1000 and 390×844 with screenshots, correct page identity and no horizontal overflow. The fixture lacks the Worker-only `/api/usage` route, so a default browser reports its expected 404; with GPC enabled the same flow has no console/page errors. Fixture/browser checks do not verify live D1/R2 or production health.
- Next step: review/commit the local cleanup when requested, then push/deploy only on instruction. Existing local commits `f6e15a8` and `7369073` remain unpushed/undeployed; production remains `dead987`. No production/account/data operations were performed for this audit.

## Three bounded audits and local fixes, 2026-11-01

- Current branch `bounded-audits` starts at local maintenance commit `f6e15a8`. Audit fixes/docs are committed locally, unpushed and undeployed. Production remains application `dead987`, Worker `f4559ee1-46af-4ea5-b67a-11e4c6499261`, container version 132. No account setting, production dataset/schema, retention policy or schedule was changed.
- Cloudflare configuration: the official read-only `GET /accounts/{account_id}/rum/site_info/list` rejected the existing Wrangler credential with HTTP 403 / code 10000. Credentials stayed in subprocess memory; no token was printed, saved or granted additional scope. After user sign-in, authenticated dashboard inspection of pannes.ca → Manage site confirmed automatic setup with **Enable, excluding visitor data in the EU** selected. This is RUM/Web Analytics, separate from the application's aggregate counters. No Update button was pressed. Settings screenshot is `/private/tmp/pannes-bounded-audits/cloudflare-settings.jpg`; sanitized failed API result is `cloudflare-rum.json` in the same temporary directory.
- Reconciliation: local French/English About copy removes the unsupported blanket no-third-party-tracker assertion, explicitly discloses the Cloudflare browser performance script/destination and current EU exclusion, and keeps it separate from first-party GPC/DNT-aware interaction counters. Both rendered languages have regression checks. Production copy awaits deployment. Operations, CSP/API posture, current snapshot, plans and measurement caveats now reflect the verified configuration. References: https://developers.cloudflare.com/speed/observatory/rum-beacon/ and https://developers.cloudflare.com/api/resources/rum/subresources/site_info/methods/list/ . No legal-compliance or provider-wide opt-out guarantee is inferred.
- Accessibility: official axe-core 4.14.0 was installed under `/private/tmp/pannes-a11y-tools` with scripts disabled, without changing project dependencies/lockfiles. The reusable `scripts/maintenance/accessibility-audit.mjs` permits only loopback fixture roots and records rule/node/incomplete evidence. Initial scan: 42 rule occurrences over 44 FR/EN desktop/mobile states. Observed defects were language-label/visible-text mismatch, low-contrast small calendar months and blue action text, and color-only inline contact links. Local fixes include visible language codes in accessible names, existing deep calendar colors, darker accent and persistent link underline. No axe rules or nodes were suppressed.
- Manual follow-up reproduced an axe-review gap: activating the native skip fragment fired the global popstate reload, returning focus to BODY. The sheet click handler now prevents that fragment navigation, expands a mobile peek panel and focuses `sheet-body`; the next Tab reaches address input. A localized “Skip to content” label replaces the generic Address label. Desktop/mobile keyboard verification and a permanent browser regression prove focus and unchanged URL; the existing global history/back/forward behavior is not refactored.
- Final scanner run: all 44 states have zero violations. It still reports manual-review items for contrast in 19 states and skip links in 12; these are not automatic passes. Root skip-link focus was manually verified at desktop/mobile sizes. Assistive-technology speech, all live data, other engines, high-contrast/zoom and real-device OS behavior remain unproven. Audit scope, reproducible pinned installation and commands are in `docs/accessibility-audit.md`; generated before/after/final JSON/screenshots remain under `/private/tmp/pannes-bounded-audits/`.
- Archive task: `docs/archive-storage-dependencies.md` maps D1/R2 and local SQLite readers/writers, source/public/protected boundaries, maintenance import/backfill/status tools, relevant migrations/index expressions, materialized summary/cursor health, and disclosure/context dependencies. It is code-only evidence, not a sizing/profile/recovery exercise. It confirms the already-recorded replay gap: `outageStatsForPolygon` depends on same-version current markers; after pruning, its one-event/null-customer fallback can change derived bin values. Preserve original materializations and demonstrate raw/parser/territory-version replay before any compaction. Storage phase S0 remains open for sizes, indexed query plans/costs, R2 coverage and isolated recovery.
- Validation: required pre-commit formatting/lint/module-boundary/asset checks; 241 Python tests, 106 Node tests, 94 desktop/mobile Playwright cases; final 44-state axe run with zero violations; local Markdown links/anchors and repository source paths; desktop/mobile screenshots and keyboard interaction proof. Browser plugin not available; existing Playwright supplied automated instrumentation, with in-app inspection for manual focus/layout and authenticated account review. Test logs and redacted/generated audit evidence are in `/private/tmp/pannes-bounded-audits/`. Shared browser import version tokens were regenerated; no runtime dependency or D1 migration was introduced.

## Plan, address-sheet and documentation maintenance candidate, 2026-11-01

- Local branch `plan-sheet-cleanup`, based on the clean deployment-record checkout `dca4324`. This slice is committed locally; it has not been pushed or deployed. No resource migration or account-setting change was made. Production application remains `dead987`, Worker `f4559ee1-46af-4ea5-b67a-11e4c6499261`, container 132.
- Moved the four detailed proposed plans into `docs/plans/storage-retention.md`, `event-identity-api.md`, `westmount.md` and `saved-area-notifications.md`; all 142 unchecked detailed items were compared as multisets and preserved verbatim. Moved testing strategy/regression safeguards intact into the maintenance backlog. `PLANS.md` is now 119 lines (previously 618), with active priorities, linked detailed plans, current risks and this local slice. Cross-document references no longer rely on “above/below” for another plan.
- Simplified `address_domain_sheet_context`: each branch establishes its own map matches, the second domain dispatch is removed, and radius formatting is reused. Local sidebar radius filtering remains distinct from wider map matches; planned expiry filtering and separate Archive sidebar inputs remain. A temporary old/new module comparison with fixed time and adversarial payloads confirmed identical full contexts in 60 combinations (FR/EN, current/planned/archive, five radii, local/province). Six new permanent Python cases guard those source/scope distinctions and expired/unknown planned endings.
- Added `scripts/maintenance/browser-module-baseline.mjs` and `docs/browser-module-baseline.md`. Twelve production observations at 20:29 UTC (three fresh-context cold/warm pairs per desktop/mobile viewport) recorded 13 document JS resources, about 486 KB cold JS transfer and zero reported JS transfer on warm reloads. MapLibre accounts for about 94% of encoded JS bytes. Retain native modules pending a controlled comparison; this is a developer measurement, not real-user latency, a phone benchmark, total map traffic or container-cost attribution. Raw JSON/screenshots remain ignored under `tmp/module-baseline/`. GPC suppresses application usage writes; the tool rejects searched/private query URLs before launching Chromium. Browser plugin not available; the in-app inspection API did not expose `performance`, so existing Playwright tooling supplied isolated instrumentation.
- Reconciled current implementation descriptions across README, current snapshot, architecture, code map, API/CSP posture, user stories, cost guidance, operations, contribution docs and maintenance backlog. Removed stale usage-activation/eight-week-review gates, already-shipped radius/SEO tasks, the private-client description and unsafe suggestions that protected runtime reads are container dependencies. Updated the dated storage baseline to the last verified `3,359,739,904` bytes. Accepted ADRs, source research and historical release/incident evidence retain their original dates and meaning.
- GitHub issue-state read on November 1 confirmed all five formerly advertised starter tasks (#1, #2, #10, #11, #12) are closed; the contributor map now labels them completed and points to live open issues rather than assigning or opening new work. No messages or issue mutations were sent.
- Documented an actual unresolved boundary: CSP permits `static.cloudflareinsights.com`, and deployed HTML contains an edge-injected Cloudflare beacon. The previous blanket no-third-party-script/disabled-analytics wording was not evidence of the account setting. Application GPC/DNT/identifier-free usage semantics are unchanged. Reconcile account configuration and public privacy wording separately; do not assume all Cloudflare telemetry is disabled. No account setting or public privacy UI was changed here.
- Recorded the user-requested Archive refresh separately: the exact production builder published at `2026-11-01T20:22:12.217Z`; health at `20:22:27.393Z` was healthy with zero failures and no problems/warnings, and the public summary was not stale. This is dated evidence; later ingestion can legitimately advance the cursor again. It was a derived-data operation, not a code deployment.
- Validation: all pre-commit checks; 241 Python tests; 106 Node tests; 88 desktop/mobile browser cases; 60 full-context parity comparisons; all relative Markdown paths/heading anchors across 33 documents; exact preservation of 142 plan items; benchmark syntax and rejection of address-query URLs; inspected production desktop/mobile baseline screenshots without overflow or page JavaScript exceptions. Evidence logs and comparison scripts are in `/private/tmp/pannes-plan-cleanup-*` and `/private/tmp/pannes-*parity.py`. The document sweep checks local code/contracts and dated evidence; historical external research URLs were not recrawled or promoted to fresh verification.

## Recovery/readability cleanup deployed, 2026-11-01

- Application commit `dead9873945671ad8894ba2490bc3de947e4da91` is pushed to main. GitHub Quality, CodeQL (Python and JavaScript/TypeScript), and Browser regression all passed before rollout. Final local validation remains all pre-commit checks, 235 Python, 106 Node and 88 desktop/mobile browser cases.
- Apple container CLI built and ran the Linux amd64 image; changed source/static/template bytes, localized error pages, all ten exact runtime dependencies and the unchanged 119,226,368-byte SQLite snapshot were verified. Private registry upload used bounded chunks and verified digests; immutable amd64 manifest `sha256:c8145cc83b096b197a968ea9062e59666d7a31364c53ddf49972373e5f90ef4e`, OCI index `sha256:8cb3fcab4e39c9add6a84b5ac992714eeb31f3760d224e4bd2370e7b371f5869`. Wrangler dry-run passed before the requested production rollout. No schema, schedule, binding or runtime-dependency change.
- Worker `f4559ee1-46af-4ea5-b67a-11e4c6499261` is deployed at 100%; container application version 132 uses the immutable image above. Final instance inspection reports running in mia04 at version 132, no application errors. Early probes observed the previous container during replacement; management state and served bytes subsequently confirmed the new version without another deployment.
- Twenty-one live response checks pass: FR/EN pages, About, liveness, ingestion, stored Archive/map context, Archive sheet, exact JS/CSS/service-worker bytes, offline fallback assets, localized recovery pages and error headers, absent test-only error route, and personalized noindex. Cloudflare injects an external beacon into served HTML; offline HTML parity explicitly removes that injection and normalizes inter-tag whitespace, while JS/CSS remain byte-for-byte checks. No analytics setting was changed. The observed edge injection should not be confused with repository usage-event fields or proof of the account's Browser Insights setting.
- In-app browser QA at desktop 1280×720 and mobile 390×844 verified the loaded map, all four completed domain transitions, the representative Jeanne-Mance address answer/map focus, French data explanation and Escape recovery, without horizontal overflow or browser errors. One initial post-rollout browser document had unloaded CSS/JS despite correct network bytes; a reload completed loading, and subsequent desktop/mobile checks passed. Local tests cover offline retry and mocked location errors; no real-device permission certification is claimed.
- At `2026-11-01T20:16:48.041Z`, ingestion was healthy: latest snapshot `20:07:33.802Z` (nine minutes old), last successful run `20:07:28.367Z`, zero consecutive failures, problems empty. The coherent Archive summary generated at `19:30:22.061Z` has the expected cursor-lag warning after subsequent ingestion. No forced Archive rebuild was performed in this deployment.
- Constant D1 health read passed with zero rows scanned/written; reported size `3,359,739,904` bytes (~3.360 GB), below the internal 3.5 GB action trigger. Evidence and screenshots: `/private/tmp/pannes-recovery-deploy-nov1/`. The following candidate findings are retained as implementation history; this deployment supersedes their local-only state.

## Accessibility, disclosure density, freshness and usage review, 2026-11-01

- Local candidate follows the existing location/offline/template cleanup on `location-offline-cleanup`; production was not deployed or changed. In-app browser inspection checked the normal disclosure card and provenance dialog at desktop and 320×740 mobile. Keyboard checks confirmed entry focus, forward/reverse Tab wrapping, Escape dismissal and focus restoration. Existing skip-link, live-region and visible-focus semantics remain in place. This is practical browser evidence, not a full screen-reader/WCAG certification; real assistive-technology speech and OS location permission recovery remain unverified.
- Observed density defect: an adversarial disclosure with a long source identifier overflowed horizontally, and a long detail title was ellipsized. Scoped CSS lets detail titles, facts and disclosure row text wrap. FR/EN regression cases reproduce the overflow before the fix and pass afterward at 320 px; no source data was modified. This does not establish exhaustive coverage of every live disclosure.
- Provenance wording in both languages now explains that Archive summaries refresh separately and can lag behind collection even while Live/Planned are current. It makes no promise that the source feed is fresh and does not reinterpret a missing/incoherent summary as harmless. Operational warning/problem distinctions remain documented in `docs/operations.md`.
- Final validation: `uv run pre-commit run --all-files` (Ruff, djlint, module boundaries, Biome and asset-version checks); `uv run pytest -q` (235 passed); `node --test tests/*.test.js` (106 passed); `APP_PORT=4186 PLAYWRIGHT_SKIP_WEBSERVER=1 npm run test:e2e` (88 passed). New keyboard/density cases also passed separately after stabilizing the isolated renderer test against asynchronous map selection. Desktop/mobile screenshots were inspected; the long value no longer crowds its label. In-app browser error logs were empty. Temporary evidence is in `/private/tmp/pannes-audit-*.log`, `/private/tmp/pannes-audit-freshness-*.jpg` and ignored Playwright test-results. Test fixtures do not establish live-data freshness or real screen-reader speech.

### Usage decision: continue the bounded aggregates; retain the current feature set

Observed production evidence, read 2026-11-01 from D1 `usage_daily_aggregates` and `usage_collection_days`, using two SELECTs with `usage_date >= '2026-08-03'`, ordered by date/feature/action and date respectively. The read scanned 599 aggregate rows and 72 heartbeat rows, wrote zero rows, and retrieved no identifiers. Reproducible query shapes:

```sql
SELECT usage_date, feature, action, human_interaction_count, non_human_count, collection_status
FROM usage_daily_aggregates WHERE usage_date >= '2026-08-03'
ORDER BY usage_date, feature, action;
SELECT usage_date, collection_status, updated_at
FROM usage_collection_days WHERE usage_date >= '2026-08-03' ORDER BY usage_date;
```

- Coverage: 72 active UTC daily heartbeats from August 21 through November 1; September 4 is absent. Daily active status cannot rule out shorter interruptions. November 1 is partial and excluded from decision totals (58 human-classified interactions at retrieval).
- Complete observation window: September 5–October 30 inclusive, 56 days with 56 active daily heartbeats. These are eight Saturday–Friday windows, not Friday–Thursday as the old plan said. October 23 was only the end of the seventh such window. Eight weekly totals reconcile to 5,280: 648, 757, 583, 428, 400, 702, 593 and 1,169.
- Feature totals in those 56 days reconcile to 5,280 human-classified interactions: Archive 2,270; address answers 1,095; current 1,033; planned 535; Context 316; comparison additions 31. Full completed dates August 21–October 31 contain 6,491 interactions, but include the September 4 coverage gap and launch day; they are not the eight-week decision denominator.
- Non-human-classified increments are zero in the retrieved window. This does not mean automation is absent: classification is heuristic, repeated/operator actions cannot be separated, GPC/DNT reporting is intentionally omitted, and this dataset has no audience/session/retention or task-success denominator. Feature opens/details and address answers/comparison additions are different actions, not comparable adoption rates. Do not infer visitors, individual journeys, conversion, causal value or a traffic trend.

Decision: continue the existing identifier-free 90-day rolling aggregates under ADR 0007, with no collection expansion, Browser Insights, new identifiers or retention extension. Prioritize Archive correctness/storage and address/current usability: they have substantial observed interaction counts as well as existing operational needs. Keep planned and Context available. Keep comparison lightweight; its 31 additions alone cannot establish low usefulness or justify removal without exposure/task-success evidence. The final week's larger count is not attributed to acquisition, outages or a product change without corroboration. Review again by December 1 using complete periods and the same coverage/classification caveats; no automation was created. The eight-week decision is complete, while routine retention and future reviews continue.

## Location/offline/template cleanup candidate, 2026-11-01

- Implemented on a dedicated branch in this chat's worktree: geolocation denied/unavailable/timeout and absent-API failures now use the existing localized button labels in the alert region. The spinner/button restore and typed-address recovery are exercised in FR/EN desktop/mobile cases. Source-service, ingestion and notification behavior are unchanged.
- Offline fallback keeps the failed navigation URL, selects French/default or English from its lang parameter, and offers a retry that reloads that same URL. A small same-origin offline script is cached alongside the existing fallback HTML; installation requests fresh bytes, the offline cache advances to v3, and no map/search/address result is cached. Retry works while still disconnected and restores the address overview on reconnection. This adds no saved-area or push-notification feature.
- Shared ph_metric/ph_date_tile/ph_status_line Jinja macros replace duplicate markup in current/planned/archive/context and overview templates. A temporary before/after parser comparison confirmed exact semantic HTML for ten FR/EN domain/overview fragments after normalizing asset-version tokens; existing behavior/style/classes and escaping are preserved. An obsolete source-template assertion was removed because rendered current-doorway/local-scope behavior is covered by browser regression; the root-scope test no longer pins an old service-worker cache name.
- Verification: all pre-commit checks; 235 Python tests; 106 Node tests; 82 desktop/mobile Playwright cases, including 20 new location/offline recovery cases. Asset version imports were regenerated and checked. Responsive local visual QA at 1440×1000 and 390×844 checks denial copy, button recovery, English offline layout, exact-URL reconnection and four domains, with no horizontal overflow or page JavaScript errors. Browser plugin not available; used regular Playwright under the already-applied frontend-testing-debugging skill. Geolocation failure tests are mocked; actual device permission/OS behavior remains a separate proof gap. Temporary screenshots and reports are under `/private/tmp/pannes-location-qa/`.
- No commit/push or production deployment is part of this implementation request. Existing production remains cleanup commit 01b2a87; the archive-summary refresh was an independent derived-data operation.

## SEO/error-page cleanup deployed, 2026-11-01

- Cleanup commit `01b2a87b8cbd88f161c4bf90ee6d2130e21aac22` is pushed to main. GitHub Quality, CodeQL and desktop/mobile Browser regression all passed before rollout; local validation was all pre-commit checks, 235 Python, 106 Node and 62 Playwright cases.
- Apple container CLI built and ran the `linux/amd64` image. Direct OCI export encountered a local file-export issue; normal image import/save succeeded. Container checks verified the changed source/template bytes, both localized 404s, a controlled local 500 response, all ten exact runtime dependency versions, and the inherited 119,226,368-byte SQLite snapshot with unchanged SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`. Inherited application-distribution metadata reports 0.1.0; this is separate from the verified runtime dependency list and checkout source bytes, not a new app-code/version change.
- Verified private-registry upload: immutable amd64 manifest `sha256:36e7c4335a7cd6112b6c2c84856f48476581b74bafe08491f556a76ad459674a`; OCI index `sha256:618a990709258d41f7e04234d6c32131d9d2837daa2ba372feee556543b03c0e`. Temporary registry credentials stayed in process memory; all blobs/manifests were digest-verified. Wrangler immutable-image dry-run passed before the explicitly authorized immediate production rollout. No D1 migration, schedule or binding change.
- Worker `220b83ae-ecc3-4d3b-ac9b-168b171b728c` is deployed at 100%. Container application version 131 uses that amd64 image, with one running/active instance, zero failed instances and no reported application errors. Early probes observed the old container and one transient disconnect during replacement; final probes confirmed the new branded pages and version/image.
- Public verification passed: FR/EN landing pages, About, liveness, service worker, current static bytes, Archive/context reads, personalized noindex metadata, branded localized 404 headers/content and API JSON errors. The test-only 500 route is absent in production; 500 behavior was exercised in the exact local image instead of inducing a real production failure. Live desktop 1440×1000 and mobile 390×844 checks confirmed all four domains, MapLibre 6.15.0, address search/map focus and 404 recovery, without page JavaScript errors, overflow or map failures. Existing upstream style/GPU warnings remain nonblocking.
- At `2026-11-01T19:23:36.766Z`, ingestion was healthy with latest snapshot `19:22:35.175Z`, last successful run `19:22:27.788Z`, zero consecutive failures and no problems. The coherent stored Archive summary was generated `2026-11-01T17:22:54.463Z`; its normal daily cursor-lag warning remains. No forced summary refresh was performed.
- Constant read-only D1 health probe succeeded with zero rows scanned/written and size `3,358,433,280` bytes (3.358 GB), approximately 142 MB below the 3.5 GB internal action trigger. Storage/retention planning remains the near-term follow-up; this is not a platform failure limit. Temporary deployment/QA evidence is under `/private/tmp/pannes-cleanup-deploy-nov1/`.

## SEO and error-page cleanup candidate, 2026-11-01

- Observed: address/location/panel-state robots metadata was already implemented and covered in `tests/test_web.py`; no new indexing policy was necessary. Marked the stale roadmap follow-up complete without changing canonicals, alternates or existing map/search behavior.
- Implemented in the chat's clean worktree on dedicated branch `seo-error-pages`: one small localized error template reusing existing About-page/action styles; real 404/500 responses, `no-store` and noindex/nofollow headers/meta, generic JSON for unhandled API/internal/cron errors, and language-preserving return-to-map links. The template reads no source service and loads no map/application JavaScript. Error pages do not reflect failed URL/query text or exception details; Flask retains its server-side exception logging.
- Regression exposed and fixed: after_request resets the request timer after rendering a handled 500, but teardown attempted to log through the resulting NullTimer. Teardown now logs/reset only while its timer token is still active. Missing versioned static assets also must not acquire immutable success-cache headers.
- Verification: all pre-commit checks; 235 Python tests; 106 Node tests; full 62-case desktop/mobile Playwright suite. Local rendered QA at 1440×1000 and 390×844 confirms correct titles/statuses, visible recovery controls, zero horizontal overflow and successful return to the map. No page JavaScript errors; console resource failures for the intentionally requested 404/500 documents are expected. Browser plugin not available; used regular Playwright per frontend-testing-debugging skill. Temporary screenshots/QA scripts are under /private/tmp, not committed.
- A follow-up browser run collided with an unrelated app on port 4173; final browser verification uses this task's dedicated fixture server on port 4174. The simulated 500 route exists only in `tests/e2e_server.py`, never in production routes. This is a local candidate; no production deployment was performed.

## Storage and identity planning observations, 2026-11-01

- Code review, not a new production scan: migration `0007` stores GeoJSON and raw coordinate text per polygon/source version; `0009` stores per-polygon territory assignments. These are candidate storage savings; no table/index attribution or reclaim percentage was measured during planning. Last recorded production size remains 3,355,394,048 bytes on November 1. Existing derived marker pruning, 30-day terminal ingestion retention, 30-day geocode cache and 90-day usage retention must not be advertised as new savings.
- Replay dependency: `src/worker.js::outageStatsForPolygon` joins marker rows at the polygon source version, falling back to eventCount 1 and an observation timestamp if no markers remain. Since superseded markers are pruned, raw R2 retention alone does not establish exact legacy derived-bin replay. Preserve exported original rows/build versions and verify raw reconstruction before any eligible derived-data deletion. No production metric regression was established by this code inspection.
- Identity characterization: Worker current row IDs include version/index. Both Python `app/hydro.py::_upsert_resolved_event` and Worker `upsertResolvedEvents` aggregate current sightings into `resolved_events`; table naming is not proof of actual resolution. Legacy record_count increments on each upsert, so replay idempotency needs explicit verification before public event-count guarantees. The key serialization differs (`round()`/default float strings versus JS `toFixed(3)`); Python's initial generic end_time reads column 2 even for planned records, while the Worker planned branch reads column 3. These are implementation differences to characterize with shared fixtures; no fix or production impact claim is made here.
- Platform references checked November 1: https://developers.cloudflare.com/d1/platform/limits/ documents a paid-plan 10 GB maximum per database; https://developers.cloudflare.com/d1/platform/pricing/ lists first 5 GB included storage. The project's 3.5/4 GB thresholds are internal action thresholds, not hard platform limits. Recovery and object consistency references: https://developers.cloudflare.com/d1/reference/time-travel/ and https://developers.cloudflare.com/r2/reference/consistency/ . Cross-store publication still needs immutable manifests and a D1 pointer; R2 consistency is not an atomic D1/R2 transaction.
- Detailed proposed storage/retention and event identity/API execution plans are in PLANS.md. No new production query/export, migration, deletion, schedule, schema, API stability promise or deployment was performed. Existing uncommitted saved-area notification planning was preserved. Documentation verification: git diff --check.

## Municipal distributor source-discovery pass, 2026-11-01

Scope: bounded, read-only inspection of official pages, linked map configuration/assets, public metadata, count queries and one Westmount network-area sample. No collector, automated watch, UI change, archive ingestion or production change. Public access is an observed property, not a supported API contract or a reuse/retention licence. No historical outage API was verified for any of these distributors.

The [Régie lists nine municipal networks and the Saint-Jean-Baptiste cooperative](https://www.regie-energie.qc.ca/fr/foire-aux-questions/electricite/general). These are service territories; do not infer a distributor solely from a municipality name. A Hydro-Québec regional/city outage page does not establish municipal-network coverage.

### Structured outage-data candidates

**Hydro-Westmount**

- Provenance: the current [official outage page](https://westmount.org/en/services/hydro-westmount/power-outages) links Experience Builder application `f40546b764a841ebbe5e070b02f830e3`. The search engine's cached page still linked older application `0d1ad56922fa40669628e53b7a7dbe62`; current HTML was used instead.
- Public app configuration: `https://www.arcgis.com/sharing/rest/content/items/f40546b764a841ebbe5e070b02f830e3/data?f=json`. Its web map is `bd9cf36d12ba4b6ca85967594b7afb99`; map data at `https://www.arcgis.com/sharing/rest/content/items/bd9cf36d12ba4b6ca85967594b7afb99/data?f=json` supplies the displayed status semantics.
- Actual layer: `https://cartes.westmount.org/server/rest/services/InfoPanneCitoyen/FeatureServer/0`. GET metadata with `?f=pjson` returned HTTP 200, polygon geometry, Query capability, maxRecordCount 2000, and fields `ID`, `CITOY`, `NbClients`, `LastUpdate`, `DtEtat`, `DebutPanne`, `STATUT`, `HRETOURPLAN`, `Message`, among others. No authentication token was supplied.
- Actual query: `https://cartes.westmount.org/server/rest/services/InfoPanneCitoyen/FeatureServer/0/query?where=CITOY%20IN%20%282%2C3%29&outFields=ID%2CCITOY%2CNbClients%2CLastUpdate%2CDtEtat%2CSTATUT%2CHRETOURPLAN&returnGeometry=false&f=json`. Returned HTTP 200 and `features: []`. This is a successful empty query, not a missing feed.
- The official web-map popup maps `CITOY=1` to in service, `2` to ongoing outage, and `3` to planned interruption. Unfiltered count returned **234 network areas**, all in status 1 in an aggregate query. Do not report 234 as an outage count. One limited sample with `outSR=4326&returnGeometry=true&resultRecordCount=1` returned a polygon ring and the selected fields.
- Timestamp verification issue identified while planning: the aggregate maximum `LastUpdate` was `1793441528887`, while the limited raw-feature query returned `1793455925000` for block ID 137 (about four hours later). A maximum should not be below a member value for a consistent dataset/query interpretation. The cause is unverified; compare raw feature dates, aggregation behavior, source timezone metadata and map display before using these fields for freshness or event chronology. Do not silently apply an extra Eastern offset.
- Status-domain metadata maps `AUC`, `EVAL`, `EQUIP`, `TRAV` to none, assessment, assigned crew and work underway. The map has a refresh setting, but backend update cadence is not established by that setting. Date metadata specifies Eastern time with DST; timestamp interpretation, nulls, and an actual outage transition still need checking.
- Item `95487c7b07b9473c9f792031fe1f0ae9` is public; description/licence text and layer copyright were empty. This does not establish permission for archival redistribution. Area `ID` identifies a network block; a stable outage-event identity is unverified.

**Hydro-Sherbrooke — conditional map-internal feed, not an openly accessible API**

- Provenance: [official outage page](https://www.sherbrooke.ca/fr/hydro-sherbrooke/pannes) → `https://cartes.ville.sherbrooke.qc.ca/Pannes/` → current public JS asset `https://cartes.ville.sherbrooke.qc.ca/Pannes/assets/index-DvIqjcKj.js`.
- Actual resource, as referenced by that asset: `https://cartes.ville.sherbrooke.qc.ca/arcgis/rest/directories/arcgisoutput/Panne/f8f674024df049d091626fc75eef6374`.
- Rechecked after the direct-link failure was reported: a bare GET again returned **403**, while the normal map Referer again returned **200** and the same decodable empty snapshot/ETag. This verifies conditional retrieval only; it does not establish a generally accessible API, current data freshness or stable external access.
- A bare GET returned **403**. A GET with `Referer: https://cartes.ville.sherbrooke.qc.ca/Pannes/`, matching ordinary map traffic, returned **200 application/octet-stream** with gzip-compressed JSON. No credentials or token were supplied. Decoder: gzip decompress the response bytes, then parse JSON; HTTP decompression alone is not necessarily sufficient.
- Decoded keys: `creationDate`, `count`, `origins`, `scales`, `xs`, `ys`, `fields`, `values`. The verified response had `count: 0`, empty observation arrays, and `creationDate: 1793539098269` (`2026-11-01T13:18:18.269Z`). An empty observation list does not verify nonempty-record semantics, freshness guarantees or historical completeness.
- Fields: `cause_panne`, `debut_panne`, `statut_panne`, `retablissement_panne`, `adresse`, `datemiseajour`. Source decoder calculates x/y as `origins[axis] + coordinate[axis] * scales[axis]`, then supplies point features to a layer declaring WKID 3857. This is a custom packed format, not a normal GeoJSON endpoint.
- The app labels its total as subscribers without service; it generates local feature IDs from array indexes. Do not equate the point count with independent outage incidents or use array indexes as persistent event IDs. The source defines cause codes and status 0/1/2 as upcoming/crew en route/crew working; it schedules fetches at approximately 60/120/180 seconds depending on point count. Those client settings are not a backend SLA.
- The hash-like resource path and schema are undocumented browser implementation details and could change. No supported API contract or reuse/retention permission was verified.
- Further freshness investigation at approximately `2026-11-01T18:27–18:29Z`: opened the actual official map in the in-app browser without manually supplied request headers. Its asset inventory records a fetch of exactly the resource above. The rendered panel displayed zero affected subscribers and `2026/11/01 à 08:18 AM` as its last update; reloading the map reproduced both, with no warning/error console messages captured. This verifies that the resource is used by the working map, not that it is current.
- Two bounded GETs requesting cache revalidation at `18:28:08Z` and `18:29:19Z` returned 200 with identical 152-byte gzip bodies, SHA-256 `152e68b1b86532a80891d68632ec1dbb7fc97b6571ae10ce5477ab505ac790d9`, unchanged `creationDate` and ETag `"1a19742c6a7"`. An intervening `If-None-Match` request returned 304. Response Date headers were current; `X-Cache: CONFIG_NOCACHE` was present. The 200 responses advertised `Cache-Control: public, max-age=86400`, while the 304 advertised `public, must-revalidate, max-age=0`. These headers/revalidation do not establish whether the source generator itself is checking for changes successfully.
- Observed source behavior: the client requests `cache: no-cache`, supplies the cached ETag, and decodes/replaces displayed features only when `creationDate` changes. Its zero-count polling interval is 60 seconds. No separate source-success heartbeat was found in the payload. Inference: a last-change-only publication process could legitimately retain an empty snapshot for hours, but a stalled producer could look identical. No nonempty snapshot or actual incident transition was observed, so freshness and completeness remain **unverified**, not proven broken. A new HTTP response timestamp is not evidence of a new outage observation.
- Access conclusion: normal browser navigation successfully uses this resource, but a server collector would rely on manually asserting the map Referer; no supported external access route was established. Do not promote this to production ingestion based on that workaround. Next useful verification is operator confirmation of publication cadence/heartbeat and external access, or a separately authorized observation of a real incident transition. No monitoring automation or outreach was created. The official site links Données Québec as its open-data portal; the portal lookup encountered a robot-verification page, so no catalog-absence conclusion was drawn from that lookup.

- Separate **coverage-only** metadata: `https://cartes.ville.sherbrooke.qc.ca/arcgis/rest/services/Basemaps/TerritoireHydroSherbrooke/MapServer?f=pjson` returned public Map/Query/Data capabilities; actual boundary geometry quality remains unverified. The public `Panne` REST directory listed only the customer geocoder, not an outage FeatureServer. The geocoder and error-logging GPServer are not outage feeds; no logging/write endpoint was invoked.

### Rejected outage-API candidates: HTML notices wrapped in JSON

**Baie-Comeau**

- [Official current-notices page](https://www.ville.baie-comeau.qc.ca/services/services-essentiels/avis-debullition-et-pannes/) explicitly describes municipal service in the Marquette sector. Its HTML advertises this WordPress REST page resource:
  `https://www.ville.baie-comeau.qc.ca/wp-json/wp/v2/pages/21146?_fields=id,link,modified_gmt,content`.
- GET returned HTTP 200 JSON with `id`, `link`, `modified_gmt`, `content.rendered`. Observed `modified_gmt: 2026-10-28T15:17:42`; the page also retained a notice dated September 28. A page modification time is not the start/end or resolution time of an outage. Notices require free-text/HTML interpretation and can remain after an event; no normalized live-event API was found.

**Hydro-Magog**

- [Official notices page](https://www.ville.magog.qc.ca/informations-services/avis-important/) advertises:
  `https://www.ville.magog.qc.ca/wp-json/wp/v2/pages/18144?_fields=id,link,modified_gmt,content`.
- GET returned HTTP 200 JSON with the same WordPress content shape; observed `modified_gmt: 2026-11-01T14:30:40`. The content mixes water/electricity notices, planned interruptions, PDFs and longer-lived status information. No normalized live-outage API was found.
- Additional **coverage-only** endpoint discovered through [official interactive maps](https://www.ville.magog.qc.ca/informations-services/cartes-interactives/): `https://cartographie.ville.magog.qc.ca/server/rest/services/Fournisseur_%C3%A9lectrique/FeatureServer/0`. Official app `f1d27ed2ae1641709668866c348c0a0c` references web map `5cef1427c83343519cccbb0dd78d5ee2`, whose renderer distinguishes Hydro-Magog, Hydro-Sherbrooke and Hydro-Québec using `DESCRIPTIO`. Metadata and a count-only query returned 200; there are three polygon features. Geometry contents, boundary currency and reuse permission remain unverified. This is not outage data.

### Remaining distributors: no public outage-data endpoint found in this pass

| Distributor | Official source inspected | Observed access / next lead |
| --- | --- | --- |
| Alma | https://www.ville.alma.qc.ca/hydro-alma/ and https://www.ville.alma.qc.ca/panne-et-urgence/ | Telephone reporting. The electricity-network map is a static 2021 PDF (`https://www.ville.alma.qc.ca/wp-content/uploads/2021/11/Reseau-Electrique_Alma_2021-1.pdf`). The separately linked general JMap at https://geo.ville.alma.qc.ca/carte_publique/ was inspected at bootstrap/library level; no live outage layer was verified. |
| Amos | https://amos.quebec/services/services-aux-citoyens/service-de-lelectricite | Telephone reporting and alert subscription. The linked https://amos.quebec/carte-interactive is a general facilities map; inspected categories concern winter/sports installations, parks and services. No live outage layer was verified. |
| Coaticook | https://www.coaticook.ca/fr/services/hydro-coaticook.php and https://www.coaticook.ca/fr/ville/cartes.php | Hydro service/contact information and general Google maps, not a verified outage feed. |
| Joliette | https://www.joliette.ca/services/hydro-joliette and https://www.joliette.ca/services/hydro-joliette/signalez-une-panne-de-courant | Reporting page gives a telephone number. https://www.joliette.ca/carte-interactive has culture, leisure, services and sports categories; no live outage layer was verified. |
| Jonquière / Saguenay | https://ville.saguenay.ca/la-ville-et-vie-democratique/services-municipaux/hydro-jonqui%C3%A8re | Service page lists telephone reporting, including outside office hours, and links a Google My Maps service-territory map. No live outage feed was verified. |
| Saint-Jean-Baptiste cooperative | https://www.coopsjb.com/pannes/ | Explicitly directs callers to telephone reporting and says Facebook is the principal information channel for major outages. WordPress page JSON/oEmbed describes that informational page, not a live outage dataset. |

Search cross-check: public ArcGIS catalog searches for outage/electricity terms with these distributor names yielded no additional authoritative outage resource. Unrelated Alma telecom outage layers and other name collisions were rejected. This bounded discovery does **not** prove that unpublished, unindexed or partner APIs do not exist. The next step for these six is to ask each operator about a supported export/API and reuse terms; no outreach has been sent.

### Integration implications and remaining verification

- Corrected practical inventory: one openly queryable structured outage source (Westmount), one conditional map-internal feed (Sherbrooke), and no useful structured outage API found for the other eight distributors. Baie-Comeau/Magog WordPress endpoints merely wrap HTML page content in JSON and are rejected as outage-ingestion candidates. Sherbrooke direct-link access is blocked; decoding, freshness, identity and supported-access questions remain unresolved.
- Before implementing collection: establish supported access/reuse/retention terms, actual nonempty-record semantics, timestamp handling, event identity, source freshness and boundary currency. Distinguish unavailable/not covered from zero reported outages. Preserve raw provenance and provider-qualified identities; historical coverage starts with retained observations unless an authoritative historical dataset is obtained.
- Durable evidence is the exact source/metadata/query URLs and observations above. Temporary HTML, public configurations and probe results were saved under `/private/tmp/pannes-municipal-api/`; discovery scripts used Python urllib GET requests, gzip/json decoding, ArcGIS count/group queries and one limited network-area sample. No individual customer records were collected. Docs validation: `git diff --check`.

## Official-channel watchlist decision, 2026-11-01

- Decision: leave the current map-and-sheet UI unchanged. Use Hydro-Québec's official channels as background reference sources during operational reviews. No feed, public updates panel, automated collection, or scheduled monitoring is part of this decision.
- Watchlist: [Bluesky](https://bsky.app/profile/hydroquebec.com), [Facebook](https://www.facebook.com/hydroquebec1944/), and the [official newsroom](https://nouvelles.hydroquebec.com/). Account provenance was checked against [Hydro-Québec's social-media directory](https://www.hydroquebec.com/a/medias-sociaux.html).
- Use these sources for dated service notices, source changes and official explanations. Keep quantitative outage data sourced from the existing feed. Revisit a narrowly scoped, attributed public notice only if a concrete event reveals an information gap in the current flow.

## November 1 production deployment

- Deployed merged code commit `71df235` after its Quality, CodeQL and browser CI passed. The image contains pypdf 6.21.4 and MapLibre 6.15.0. No new D1 migration was introduced.
- Apple container CLI built and ran the `linux/amd64` candidate. The tested image manifest is `sha256:4cc396a6308db3c9601383c5646ae460107392ab0fe1b939f19a3e3c9d7a66d4`; the uploaded OCI index is `sha256:cf76bcffc078820dbadd8efbe3fc02bc62ed0be1fd017836a8cb67f55d34c10f`. Verified all ten installed runtime dependencies against `uv.lock`. The inherited SQLite snapshot remains 119,226,368 bytes with unchanged SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`.
- Registry transfer used HTTP/2, 5-MiB PATCHes, an empty closing PUT, verified blobs/manifests/tag, and bounded recovery. Temporary credentials stayed in process memory. An immutable-image Wrangler dry run passed before the authorized immediate rollout.
- Worker `64b266ed-c679-46a8-9336-3b494d044fc1` is at 100%. Container application version 130 uses immutable image digest `sha256:4cc396a6308db3c9601383c5646ae460107392ab0fe1b939f19a3e3c9d7a66d4`; the instance is running, with one active instance, zero failed instances and no reported errors. Existing D1/R2/DO bindings and cron schedules remain configured.
- Public checks: French/English homepages, Archive sheet, liveness, service worker, ingestion health, and Archive summary returned 200. Live app/map modules plus vendor entry/worker/CSS bytes match the checkout. Desktop/mobile Playwright checks confirmed actual MapLibre 6.15.0, all four domains, typed-address results and map reframing, without JavaScript errors, map-load failures or overflow. Browser plugin not available; used GPC to suppress optional operator usage writes. Existing upstream OpenFreeMap style-filter and screenshot GPU warnings remain nonblocking.
- At `2026-11-01T17:01:56Z`, ingestion was healthy, nine minutes fresh, with zero consecutive failures and no problems. The pre-existing daily Archive cursor warning remains; its coherent stored summary was generated `2026-10-31T17:07:52.629Z`. No forced summary refresh was part of this deployment. GitHub reported zero open Dependabot security alerts and zero CodeQL findings.
- Storage probe metadata reports `3,355,394,048` bytes (3.355 GB), leaving about 145 MB before the 3.5 GB internal review trigger. Storage planning remains a near-term follow-up; no source data or derived archive rows were deleted.

## November 1 dependency maintenance

- Merged reviewed green PRs 47 (certifi 2026.10.19), 48 (djlint 1.47.0, Ruff 0.17.2 and intermediate pypdf update), 50 (setup-python 7.1.0), and 51 (filelock 4.2.1 and virtualenv 21.15.1). Closed PR 46 as superseded: PR 51 includes newer virtualenv plus the same distlib/packaging upgrades.
- PR 52 originally passed all checks but conflicted with PR 48's overlapping pypdf lock update. Merged current main into that branch, regenerated only the pypdf resolution at 6.21.4, and retained all newer tooling versions. The repaired branch passed all CI/CodeQL/browser checks and was merged as `7a15f89`.
- PR 49 updates MapLibre 6.15.0, Biome 2.6.2, Playwright 1.64.1, and Wrangler 4.152.0. Its Node guard caught stale MapLibre 6.13.0 assets; refreshed the exact upstream entry/worker/CSS/maps/license, browser version pins, and asset token. The byte-for-byte vendor guard remains intact.
- The new Biome correctness rule mistook a callback named `describe` in production archive validation for a test-suite declaration. Renamed it to `describeComparison`, preserving behavior and validation coverage. Migrated biome.json to the installed schema. Two narrow audit-only lint explanations preserve intentionally rendered `innerText` reads rather than changing the visual audit to hidden DOM text.
- Validation: all pre-commit checks; 229 Python tests; 106 Node tests; 54 desktop/mobile Playwright cases; zero npm audit vulnerabilities. Focused desktop/mobile screenshots verify runtime 6.15.0, all four domains and address search without JavaScript errors, map-load failures, or overflow. Browser plugin not available; used Playwright with GPC to suppress optional usage writes. Existing OpenFreeMap null-filter and screenshot GPU warnings remain nonblocking.
- Scope: dependency/security merges only. Production remains the verified October 22 deployment until another deployment is explicitly requested.

## Maintenance pause readiness, 2026-10-22

- Read-only D1 probe `SELECT 1 AS health_probe` returned database size `3,105,034,240` bytes (3.11 GB), with zero rows scanned. The October 7 refresh preflight measured `2,704,949,248` bytes: approximately 400 MB growth in 15 days. About 395 MB remains before ADR 0005's 3.5 GB internal review/compaction trigger; that is a planning trigger, not a failure limit. If the short observed growth pace continues, it is roughly two weeks away, so recheck storage around October 29 before extending a maintenance pause.
- Live ingestion at `2026-10-22T17:38:17Z` was healthy, one minute fresh, with zero consecutive failures and no problems. The daily Archive cursor warning had returned after newer batches, as expected after the earlier manual refresh. No open Dependabot security or CodeQL alerts were reported.
- The October 23 usage-evidence date is the earliest planned eight-week review point, not an operational deadline. Feature/API work and the written usage decision can wait a week or two; storage review and operational/security alerts remain the exceptions.

## Forced Archive summary refresh, 2026-10-22

- User requested a one-off refresh after the October 22 deployment. Preserved the prior summary generated `2026-10-21T20:37:37.532Z`, ran the exact production summary builder through the authenticated D1 query interface, validated its shape/coherence, and guarded publication against the source cursor changing during the build.
- Refreshed summary generated `2026-10-22T14:40:21.878Z` matches cursor `bispoly:20261022102010:107`. Changed only the derived summary and its refresh timestamp; no source data, code, deployment, or schedule changed.
- Public verification at `2026-10-22T14:40:59.309Z`: summary not stale; ingestion healthy, four-minute freshness, zero consecutive failures, no problems, and no warnings. This clears the daily cursor warning observed during rollout; later archive batches may reintroduce it before the next summary refresh.

## October 22 production deployment

- Deployed merged commit `8fffcd0` after its Quality, CodeQL, and browser CI passed. The runtime includes MapLibre 6.13.0 and pypdf 6.21.0; Werkzeug remains patched at 3.1.9. No D1 migration was introduced.
- Apple container CLI built `linux/amd64`; verified manifest `sha256:f3a44940cf1542aeeff697aad007718114a3c92c78a709184d580dcbe903c9b6` and OCI index `sha256:b84a8caf51a7e0f0dcf1119b98b1283079d2cb5e02808da1a6ae88a17f6b6186`. All ten runtime dependencies exactly match `uv.lock`. The inherited SQLite snapshot remains 119,226,368 bytes with unchanged SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`.
- Registry upload verified every blob and published tag, using HTTP/2, 5-MiB PATCHes, an empty closing PUT, and bounded recovery. Temporary credentials were removed after upload. The immutable-image Wrangler dry run passed before deployment.
- `wrangler deploy --config .wrangler/apple-deploy.jsonc --containers-rollout immediate` deployed Worker `2a1e7c99-2afd-438d-bfd8-b59f89148364` at 100%, with unchanged D1/R2/DO bindings and cron schedules. Container application version 129 selects `sha256:f3a44940cf1542aeeff697aad007718114a3c92c78a709184d580dcbe903c9b6`; its instance is running, with one active instance, no failed instances, and no reported errors.
- Public probes: French and English homepages, Archive sheet, liveness, service worker, ingestion health, and Archive summary returned 200. The browser entry/map modules and entry/worker/CSS vendor assets match the checkout byte for byte. The first probe during rollover still saw the old image; fresh probes verified the new bytes after container replacement.
- Live desktop/mobile QA confirmed actual MapLibre 6.13.0, all four domains, typed-address results and map reframing, without JavaScript errors, map failures, or overflow. Browser plugin not available; used Playwright with GPC to suppress operator usage writes. Existing OpenFreeMap null-filter and screenshot GPU warnings remain nonblocking.
- Post-rollout ingestion also succeeded on schedule at `2026-10-22T14:37:04.136Z`, with a new snapshot at `14:37:12.270Z`. The `14:37:50Z` health probe reported one-minute freshness, zero consecutive failures, and no problems.
- At `2026-10-22T14:36:50Z`, ingestion was healthy with zero consecutive failures and no problems. The pre-existing daily Archive summary cursor warning remains: the summary generated `2026-10-21T20:37:37.532Z` is coherent but behind newer archive batches. No summary refresh or cadence change was part of this deployment.

## October 22 dependency maintenance

- Merged green Dependabot PRs [43](https://github.com/dlq/pannes-historiques/pull/43) (actions/setup-node 7.1.0) and [44](https://github.com/dlq/pannes-historiques/pull/44) (djlint 1.46.6, pre-commit 4.7.0, pypdf 6.21.0, Ruff 0.17.1).
- [PR 42](https://github.com/dlq/pannes-historiques/pull/42) updates MapLibre 6.13.0, Playwright 1.64.0, and Wrangler 4.149.0. Its Node guard correctly caught stale 6.11.2 browser assets. Upstream 6.13.0 distributes self-contained entry/worker bundles and an empty shared placeholder, with no shared source map. Refreshed upstream ESM/CSS/maps/license bytes, removed obsolete shared assets, updated browser versions/cache tokens, and strengthened the vendor guard to compare all shipped runtime assets directly with the locked npm package. The Flask source-map check now covers the actual entry/worker maps.
- CI's mobile error-recovery assertion failed to observe an error, but the unmodified test passed 16 local repeats and a controlled-service-worker diagnostic also passed. The CI-specific root cause remains unconfirmed. Hardened only that fault-injection test: install its route before navigation, match `/sheet?` precisely instead of also matching `sheet.js`, block service workers in that describe block, and wait explicitly for the planned request's failure before asserting error display/recovery. The separate PWA-registration test retains service workers. [Playwright documents the routing/service-worker caveat](https://playwright.dev/docs/network#missing-network-events-and-service-workers).
- Validation: all pre-commit checks, 229 Python tests, 106 Node tests, and 54 desktop/mobile Playwright cases pass. Focused desktop/mobile checks confirm actual MapLibre 6.13.0, all four domains, and typed-address search without JavaScript errors, map failures, or overflow. Browser plugin not available; used Playwright with GPC to suppress optional usage writes. Existing OpenFreeMap style-filter and screenshot GPU warnings remain nonblocking.
- Scope: merge dependency updates; production is unchanged from the verified October 7 deployment until another deployment is requested.

## Forced Archive summary refresh, 2026-10-07

- User requested a one-off refresh after the daily summary lag warning. Before refresh, the stored summary was generated at `2026-10-07T11:37:58.720Z` with cursor `bispoly:20261007072008:10`, while the municipal archive cursor had advanced to `bispoly:20261007125002:87`.
- No dedicated force-refresh endpoint exists. Executed the exact production `buildMunicipalArchiveSummary` implementation once through the authenticated D1 query interface, preserved the prior stored summary locally, validated its shape and coherence, and guarded publication against a changing source cursor. Updated only `municipal_archive_summaries.previous_archive_summary` and the summary-refresh timestamp in `municipal_archive_build_state`; no source data or deployment changed.
- Result: summary generated at `2026-10-07T17:12:59.302Z` matches cursor `bispoly:20261007125002:87`. At `17:13:18 UTC`, the public summary was not stale and ingestion health was healthy with zero consecutive failures, no problems, and no warnings.
- Cadence remains daily: later archive batches can reintroduce the cursor warning until the next summary refresh. The warning is not evidence of failed ingestion or lost raw inputs.

## October 7 dependency deployment, 2026-10-07

- Deployed code commit `8df9c99` after its Quality, CodeQL, and browser CI passed. The production candidate contains MapLibre 6.11.2, Werkzeug 3.1.9, and the merged npm/development security updates. No D1 migration was introduced.
- Apple container CLI built `linux/amd64`; the tested manifest is `sha256:d5183672660f7e1ad807660e98cfd656ed6c7a4b9be46877d707adc7907460b6` and its OCI index is `sha256:7a32f6ad761e720d3933958df0277287eb0db635724e82060b7a4d88995648fb`. All ten runtime dependencies exactly match `uv.lock`; the embedded SQLite snapshot remains 119,226,368 bytes with SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`.
- Registry upload succeeded using HTTP/2, 5-MiB PATCHes, and an empty closing PUT. Verified every blob/manifest and the published image tag before deployment. Temporary registry credential files were removed.
- A prebuilt-image Wrangler dry run passed. `wrangler deploy --config .wrangler/apple-deploy.jsonc --containers-rollout immediate` deployed Worker `853effa2-9ed5-4a23-a199-cd91fed02789` at 100%. Container application version 128 reports active with one instance on immutable image digest `sha256:d5183672660f7e1ad807660e98cfd656ed6c7a4b9be46877d707adc7907460b6`. The 15-minute ingestion schedule and existing D1/R2/DO bindings remain configured.
- Production probes: French/English homepages, Archive sheet, liveness, service worker, and ingestion health returned 200. The browser map module plus all four MapLibre runtime assets match the checkout byte for byte. At 17:01 UTC, ingestion was nine minutes fresh with zero consecutive failures, `healthy: true`, `problems: []`, and the expected archive cursor warning.
- Live desktop/mobile checks verified MapLibre 6.11.2, all four domains, typed-address search and map reframing, without JavaScript errors, map-load failures, or overflow. Browser plugin not available; used Playwright with GPC to suppress operator usage writes. The initial map readiness check timed out during rollover; fresh retries passed after the container became active. Existing OpenFreeMap null-filter and screenshot GPU warnings remain nonblocking.

## Sharp tooling security patch, 2026-10-07

- Observed: Dependabot alert 23 reports vulnerable Sharp `<0.35.5` through Wrangler 4.147.0 / Miniflare. No security PR existed; the latest Wrangler 4.148.0 still pins Sharp 0.35.4 through Miniflare.
- Fix: an `overrides.sharp` pin to 0.35.5 updates Sharp and its prebuilt libvips packages without changing Wrangler or application assets. Regenerated the lockfile with npm 11 to preserve platform libc metadata. Remove the override once upstream Miniflare pins a patched Sharp version. A nested Miniflare override installed under npm 11 but caused npm 10 CI to request the original vulnerable version; the package-level override works with both.
- Validation: clean npm 10 and npm 11 locked installs, zero npm audit vulnerabilities, `npm run check`, and all 106 Node tests passed. Native SVG-to-PNG conversion confirmed Sharp 0.35.5 and librsvg 2.63.2. Wrangler's deployment dry run passed using a temporary config referencing the existing immutable container image; no production deployment occurred.
- Source: [Dependabot alert 23](https://github.com/dlq/pannes-historiques/security/dependabot/23).

## Dependency maintenance, 2026-10-07

- Observed: [PR 37](https://github.com/dlq/pannes-historiques/pull/37) updates djlint to 1.46.4 and Ruff to 0.16.10; all checks passed and it was merged as `9e17e88`.
- Observed: [PR 38](https://github.com/dlq/pannes-historiques/pull/38) updates MapLibre to 6.11.2, Biome to 2.5.15, and Wrangler to 4.147.0. Its Node vendor-version guard failed because checked-in MapLibre assets and browser imports still pinned 6.10.0. Refreshed upstream ESM/CSS/source maps, matching local shared-module imports, and first-party cache tokens; retained the guard.
- Validation: all pre-commit checks, 229 Python tests, 106 Node tests, and 54 desktop/mobile Playwright cases passed. Focused local desktop/mobile checks confirmed runtime 6.11.2, all four domains, and address search without JavaScript errors, overflow, or map-load failures. Browser plugin not available; used regular Playwright. Disabled usage writes with GPC because the local fixture omits the Worker usage endpoint. Nonblocking OpenFreeMap null-filter and screenshot GPU warnings persist.
- Scope: dependency merges only; these merges were subsequently deployed on October 7 as recorded above.

## MapLibre runtime refresh and locked container build, 2026-10-01

- Observed: the npm lockfile resolved MapLibre 6.10.0 while browser entry/shared/worker files and their URL versions remained at 6.9.0. Refreshed the checked-in 6.10.0 ESM assets, source maps, and upstream license; retained local relative imports and regenerated the first-party cache token to `6e60de84d998`. The existing vendor regression test now compares runtime pins against `package-lock.json`.
- Observed: the Dockerfile installed the project with `pip install .` without using `uv.lock`, allowing satisfying older dependencies from its base image to remain. It now copies the lockfile, installs pinned uv 0.12.21, and runs `uv sync --locked --no-dev --no-editable --no-cache --no-python-downloads`; Gunicorn uses `/app/.venv/bin`.
- Validation: all pre-commit checks, 229 Python tests, 106 Node tests, and 54 desktop/mobile Playwright cases passed. Focused desktop/mobile checks verified all four domains, address search, pan/zoom, five context legend colours, and the 14-bar histogram without JavaScript errors, overflow, or WebGL failure. OpenFreeMap emits nonblocking null-filter warnings.
- Apple container CLI 1.5.0 built the production candidate for `linux/amd64`. A disposable image check confirmed all ten runtime dependencies exactly match `uv.lock`, including gunicorn 26.2.0 and pypdf 6.19.0. The inherited SQLite snapshot remains 119,226,368 bytes with SHA-256 `3c95797eeb037c043e1e77196d809da03155bb883486b4a7a7be16bc5711bb2c`, identical to the base image; no source data was changed.
- Deployment preparation: Apple container built the candidate image; a temporary Wrangler config selects the prebuilt registry reference, and `wrangler deploy --dry-run` passed with the expected D1/R2/DO bindings. Wrangler's Dockerfile build flags and inspection formats are incompatible with Apple's CLI. The committed config continues to support the standard Docker deployment path.
- Commit `c95db3f` is pushed to `main`; [Quality](https://github.com/dlq/pannes-historiques/actions/runs/36904260500), [CodeQL](https://github.com/dlq/pannes-historiques/actions/runs/36904259536), and [Browser regression](https://github.com/dlq/pannes-historiques/actions/runs/36904259504) all passed on that exact commit.
- Registry findings: initial Apple/ORAS/crane/curl attempts failed with HTTP 500 or connection/TLS failures. Fresh sessions advertise `OCI-Chunk-Min-Length: 5242880` and `OCI-Chunk-Max-Length: 200000000`; the diagnostic helper's second 64-KiB PATCH returned `416 RANGE_ERROR`, `invalid chunk size 65536 for current upload state`. Non-final chunks must be at least 5 MiB. A closing PUT carrying the last bytes still returned `DIGEST_INVALID` after four correctly acknowledged 5-MiB chunks, including a run with the required final Content-Range and no transport failures. The successful sequence used HTTP/2, rate-limited 5-MiB PATCHes, the final smaller PATCH, and an empty closing PUT, with bounded recovery from the registry's acknowledged offset. [OCI Distribution 1.1](https://raw.githubusercontent.com/opencontainers/distribution-spec/v1.1.0/spec.md) permits both finish sequences. [Cloudflare serverless-registry PR 138](https://github.com/cloudflare/serverless-registry/pull/138) describes a similar final-PUT handling defect, but the managed registry's implementation is unconfirmed; this is supporting evidence, not an established backend root cause. The intermittent connection-loss cause remains unknown.
- Image verification: the complete uploaded OCI index is `sha256:a8f29d7d6e5d3e2210edd1e2ba1c6b9b435343d961104a1de26bc051c9f7ec6c`; the tested linux/amd64 manifest is `sha256:dfed4c6124b734150b0748ced82ef15fe46db4adc6690ad796e9e1ce048d8d10`. All blobs and manifests were verified before publishing `pannes-historiques-pannescontainer:maplibre-c95db3f`; an independent crane digest check confirmed the immutable amd64 reference.
- Deployment: `wrangler deploy --config .wrangler/apple-deploy.jsonc --containers-rollout immediate` selected that amd64 digest and deployed Worker `695960be-5069-48a0-b690-acada7f04ced` on 2026-10-01. The active Worker is at 100%; the container application changed from `de248ec9` to `dfed4c61`, reports one active instance, no errors, and no failed instances. No D1 migration was required.
- Live verification: canonical French and English homepages, Archive, liveness, service worker, and application assets returned `200`. All four MapLibre runtime files match the checkout byte for byte. At 19:14 UTC, ingestion was six minutes fresh with zero consecutive failures, `healthy: true`, `problems: []`, and only the expected archive cursor warning. Desktop/mobile retries at 19:15 UTC confirmed actual MapLibre 6.10.0, all four domains, pan/zoom, typed-address search/reframing, five legend colours, and the 14-bar histogram, without JavaScript errors, HTTP errors, WebGL failure, or overflow. The first desktop request briefly served the old 6.9.0 image and returned a search `500` during rollout; fresh retries succeeded. Operator usage writes were disabled during browser checks.
- References: [Cloudflare prebuilt image deployment](https://developers.cloudflare.com/containers/guides/image-management/), [uv Docker integration](https://docs.astral.sh/uv/guides/integration/docker/).

## Dependency maintenance, 2026-10-01

- Observed: Dependabot's original [PR 29](https://github.com/dlq/pannes-historiques/pull/29) failed on one `djlint` attribute-wrapping change and H021 findings for the existing metric legend colour and histogram bar height. Dependabot closed it and created [replacement PR 36](https://github.com/dlq/pannes-historiques/pull/36), which updates `djlint` to 1.46.2 and has the same lint failure.
- Decision: preserve those data-derived values and exempt only the two affected spans with rule-specific Jinja comments; retain H021 elsewhere. This changes source formatting/lint compatibility without changing rendered styles.
- Merged [npm PR 33](https://github.com/dlq/pannes-historiques/pull/33), [pypdf security PR 34](https://github.com/dlq/pannes-historiques/pull/34), and [virtualenv security PR 35](https://github.com/dlq/pannes-historiques/pull/35) after their checks passed. The grouped Python lockfile retains `pypdf` 6.19.0, `virtualenv` 21.7.13, and `python-discovery` 1.6.1. GitHub reported zero open Dependabot alerts after those security merges.
- Local validation passed: `uv run --locked pre-commit run --all-files`, `uv run --locked pytest -q` (229), `node --test tests/*.test.js` (106), and `APP_PORT=4184 npm run test:e2e` (54 desktop/mobile cases). Focused screenshots and computed-style checks confirmed five legend colours and histogram bar heights at desktop/mobile sizes. Port 4173 belonged to another project's server; Playwright's reuse setting initially tested that app, so a separate port was required.
- Updated Wrangler's Worker-only `deploy --dry-run --containers-rollout=none` passed. A complete container dry run could not start because the Docker CLI is unavailable; no production deployment was requested or performed.
- Follow-up: PR 33 updates the npm MapLibre dependency to 6.10.0, but browser imports still serve checked-in 6.9.0 assets. A separate vendor refresh needs asset-version updates and browser verification before claiming a runtime upgrade.

## Cost, health, and usage evidence checkpoint, 2026-09-11

- Production deployment `4fd7f94` is active as Worker version `fc638e25-b0c3-4ee3-bbb4-f12833ad7095`. The homepage, durable Hydro API, and public ingestion-health endpoint returned `200`; the newest snapshot was four minutes old, the recent failure count was zero, and the latest 12 GitHub ingestion-monitor runs succeeded. The only health warning was the expected bounded archive-summary cursor lag.
- D1 reported `1,944,109,056` bytes, `37,035,178` rows read, and `396,087` rows written over the rolling 24-hour window. At a simple 30-day projection, that is about `1.11 billion` reads and `11.88 million` writes, well inside Workers Paid's included 25 billion reads and 50 million writes per month. Cloudflare currently documents 5 GB of included paid storage and a 10 GB per-database paid limit. Account-wide Container, Durable Objects, and R2 usage was not refreshed because the dashboard required a new interactive sign-in.
- D1 grew `164,507,648` bytes from the post-migration 2026-09-06 measurement, about 9.2% in five days. A linear projection is not a forecast, but at roughly 32.9 MB/day it would reach the project's 3.5 GB action trigger in seven to eight weeks. The archive cursor was current through source version `20260911152010`, so the measured growth is not explained solely by unfinished archive backfill. Remeasure after at least seven more days before selecting compaction, rollup, or R2 offload work.
- Query Insights identifies one dominant read-amplification problem: the `hydro_polygon_geometries` archive cursor query read `23,959,596` rows across 83 runs in 24 hours, averaging `288,669` rows per run despite the expression index added in migration `0013`. Over seven days it read `147,420,197` rows across 531 runs. The `OR` cursor predicate and numeric cast/order access path need redesign; do not use routine full-table counts to monitor progress.
- Commit `d8ed6af` replaces the bound-parameter `OR` cursor with independently indexed same-version and newer-version queries, preserving keyset order and the existing batch limit. It selects only fields used by municipal assignment, excluding the bulky `raw_coordinates` value, and aligns the recent-ingestion status order with the existing `(job_name, started_at DESC, id DESC)` index. It deployed as Worker version `b218a776-8312-4b05-9eed-c68350538b5e` without a container rollout or D1 migration. Post-deploy homepage, Hydro API, ingestion-health, and Archive-summary probes returned `200`; ingestion was seven minutes fresh with zero consecutive failures, and the expected cursor lag remained a warning. Production closure still requires a full rolling-day Query Insights comparison; no retained data was deleted.
- Other 24-hour read consumers were the bounded Archive materialization queries: about `2.42 million` rows for the latest-row window, `1.72 million` for territory summaries, and `548,904` for window totals. Current-nearby public reads averaged about 70 rows per call and are not a cost concern. One-off investigative scans are included in some seven-day insights and must not be treated as scheduled production load.
- Repeated public `map-context` calls returned identical `worker-d1` payloads. Repeated public `previous-archive-summary` calls returned the same stored `generatedAt` value and cursor-warning state. This, together with the no-on-demand-rebuild tests, verifies that public reads serve stored materializations instead of rebuilding the archive relationally per request.
- Usage evidence spans 2026-08-21 through 2026-09-11: 21 active collection days, 170 daily aggregate rows, `1,824` human-classified interactions, and no recorded non-human interactions. September 4 is missing, and September 11 was partial at query time. The only fully complete seven-day window recorded `672` interactions; the other weekly groupings are partial or incident-affected.
- Feature totals are Archive `843` (46.2%), current `393` (21.5%), address answer `333` (18.3%), planned `128` (7.0%), Context `116` (6.4%), and comparison `11` (0.6%). These counts indicate relative feature activity only. They do not measure people, sessions, audience reach, or conversion; operator/testing activity is mixed in and cannot be separated by design, and a zero non-human count does not prove perfect bot classification.
- Conclusion: cost headroom, healthy ingestion, and materialized public reads are sufficiently evidenced. D1 storage growth and the archive cursor read pattern remain active engineering work. The usage evidence is directionally useful but insufficient for the planned eight-week decision; continue through 2026-10-23, the earliest end of eight complete Friday-through-Thursday windows if September 5-11 completes normally.

- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/)

## D1 compaction and 15-minute ingestion activation, 2026-09-06

- Production migrations `0011`, `0012`, and `0013` are recorded as applied. The first `0013` attempt failed on its million-row derived-feed deletes; rebuilding the two tables from their latest versions completed successfully, retained the raw R2 archive and snapshot provenance, and reduced D1 from `2.33 GB` to `1,779,601,408` bytes.
- Worker version `12e35309-5d46-4313-892d-5a12e3051a6d` activated the indexed access paths and configured 15-minute Hydro, hourly maintenance, and biweekly disclosure schedules. Wrangler waited indefinitely on a byte-identical container image after activating the Worker, so deployment state was verified separately and the local wait was stopped.
- Cloudflare subsequently delivered the previously configured `7,37 * * * *` event even though trigger deployment reported `7,22,37,52 * * * *`; the strict cron dispatcher rejected that queued legacy expression. Commit `83a6465` added compatibility for both expressions and deployed as Worker `b0f70c69-43ba-49c3-abb2-3f9a2ca7a9b9`.
- The intended `7,22,37,52 * * * *` event fired at `2026-09-06T04:22:51Z`. It fetched all six Hydro resources, completed successfully, and advanced the newest snapshot to `2026-09-06T04:22:58.129Z`. The public ingestion health endpoint then returned `200`, `healthy: true`, zero consecutive failures, and no problems.
- GitHub's hourly probe at `:17` subsequently produced false alarms: a successful `:07` ingestion could advance the municipal archive cursor before the bounded summary refresh, so fresh snapshots with zero failed runs returned `503` only for a cursor mismatch. The health contract now reports that expected lag in `warnings`; missing or internally contradictory summaries remain unhealthy. The public Archive payload still marks the lagging summary stale.
- Two consecutive Browser regression runs failed the mobile sheet-fetch recovery test before its server-rendered control had a reliable signal that JavaScript handlers were attached. The app now exposes `body[data-app-ready="true"]` immediately after `initSheet()`, and the test waits for it before intercepting and clicking.

## v0.4.9 usage-evidence release gates, 2026-08-21

- Production D1 migration `0012_usage_evidence.sql` completed successfully before deployment.
- Cloudflare Free exposes one rate-limiting-rule slot for the zone. The existing `autocomplete per IP` rule was expanded and renamed `autocomplete and usage per IP`; it is active for `GET /autocomplete` or `POST /api/usage`, counts by IP at the edge, and blocks after 10 combined matching requests in 10 seconds for 10 seconds. The application does not persist that IP in usage evidence.
- The stricter shared threshold preserves the shipped autocomplete boundary and bounds D1 usage writes without a paid-plan upgrade. The current runbook and release documents describe the combined rule; the older note below records its original autocomplete-only state.
- Deployment: `main` commit `3a514fb` deployed as Worker version `2b10afde-09d0-4e33-a58a-5f933d09d134` with container digest `sha256:c0294e12aa6203a2713e493fc658d66f877e71b213ddf1488bdcab9ea818e500`. Homepage, ingestion health, and `usage-evidence.js` returned `200`; health was clean. The bounded write returned `204`, an invalid pair returned `400`, and the private report returned unauthenticated `404`.
- The production D1 check showed one `2026-08-21 archive/open` human interaction and no non-human count, plus the active daily collection heartbeat; no raw event or request context exists. A non-writing rate probe produced ten Worker `415` responses, edge `429` on requests 11–12, and Worker `415` again after the 10-second mitigation window.

## v0.4.8 private cost review, 2026-08-14

- A private Cloudflare billing review confirmed that the project's container and Durable Objects investigation thresholds have been crossed. The invoice and its account-specific amounts, quantities, dates, and tax details are intentionally excluded from the repository.
- The billing document does not attribute container time to scheduled ingestion, public shell/search wakeups, uptime monitoring, or a particular route. Its resource dimensions also do not establish one reliable instance-uptime estimate. Do not change `sleepAfter` from billing arithmetic alone.
- Authenticated dashboard review completed on 2026-08-14. It confirmed active container and Durable Object usage, a healthy Worker error rate, current D1 storage/operation posture, and the existing R2 review surface. Dashboard values and the billing artifact remain private and are not committed. Aggregate views do not attribute container activity to a particular route or wakeup.
- Decision: retain the hybrid shell temporarily. Do not change `sleepAfter` from aggregate billing or dashboard figures. Use route/runtime markers and representative public-read timings to identify one named Worker/static migration only when it is justified by attributable container exposure.
- Release deployment: tagged commit `f6df621` deployed as Worker version `e6fe9a87-df8f-4cf4-a82b-b0dcdc07fa4c` with the `pannes-historiques-pannescontainer:e6fe9a87` image. Public `/`, Archive sheet, `/autocomplete?q=x&lang=en`, and `/api/health/ingestion` probes returned `200`. The health payload was healthy with zero consecutive failures and no archive-summary problem; the public materialized summary was served by `worker-d1`.

## v0.4.8 container runtime boundary, 2026-08-14

- Decision: retire the attempted authenticated container-to-Worker runtime path. Cloudflare Container `envVars` did not provide the operation token and the internal hop did not carry a usable Worker identity, so protected calls failed in production and then fell back, sometimes after a timeout.
- The Flask container now calls only the two intentional public materialized reads: `map-context` and `previous-archive-summary`. Address, query-history, geocode-cache, status, private map-layer, and match persistence work use the baked SQLite local-compatible path directly. Protected Worker endpoints remain operation-token gated for real operational callers.
- The generic proxy trust predicate, token injection, and trusted Worker-host deployment variable were removed. Node and Python tests assert that no protected runtime endpoint is called by the container, and that local storage is used when the public runtime URL is configured.
- The zone rule `autocomplete per IP` was installed through the authenticated dashboard on 2026-08-14. It is active for `GET /autocomplete`, counts by IP, and blocks after 10 matching requests in 10 seconds for 10 seconds. This is the only period and mitigation duration available to the Free plan. A controlled empty-query probe returned ten `200` responses, then `429` responses, then `200` after the 10-second window. Browser behavior for `429` is covered by Playwright; follow `docs/operations.md` for the repeatable procedure.

## v0.4.7 reliability-metric evidence, 2026-08-08

- Release deployment: tagged merge commit `32ce9f6` deployed as Worker version `87dc841e-ca99-4adf-952f-4adc9df6baba` with container image digest `sha256:e868f2c313acc7bff04152d585c54f1ebaf239b16f67afcf7399c8fa5477f6b8`. The first registry push failed with transient TLS `bad record MAC`; the immediate retry reused the built layers and completed. Live checks returned `200` for `/`, `/service-worker.js`, `/sheet?lang=en&domain=context&scope=province`, and `/api/health/ingestion`; the service worker identified `pannes-historiques-v0.4.7-runtime-static-2`, the regional payload named the continuity index, and ingestion was healthy with zero consecutive failures.
- Production archive coverage: 238,493 retained primary events across 225,523 distinct outage polygons, observed from 2026-05-12 09:00:06 through 2026-08-08 14:30:03. This is about 88 days, not a complete annual or multi-season sample.
- Territorial coverage: 1,143 of 1,341 administrative territories had at least one primary archive bin (85.2%). Coverage by administrative region ranged from 20.6% in Nord-du-Québec to 100% in Laval. A zero or pale municipal count cannot distinguish few observed outages from missing capture.
- Denominator: `admin_territories` has area and geometry but no customers or service points. `max_customers` is the peak affected by an individual outage, not the population at risk. Raw event counts cannot become a per-customer reliability measure.
- Hydro-Quebec's disclosed gross continuity index is already normalized as interruption minutes per customer. Full-year values exist for all 17 administrative regions for 2019-2025, but only at regional granularity.
- Annual volatility: adjacent-year Spearman rank correlations for the regional continuity index were 0.088, 0.449, 0.657, 0.083, 0.615, and 0.478 from 2019-2025. The 2025 ranking correlated 0.701 with each region's seven-year median rank. A single year's permanent-looking score would hide substantial event and weather sensitivity.
- Conclusion: preserve the published continuity index and related source metrics as named regional components. Present local archive evidence only as retained observations with coverage caveats. Do not publish a composite numeric or categorical Hydro Score under current evidence. ADR 0006 records the decision and reconsideration gates.
- Production state measured alongside this review: D1 size `1,806,331,904` bytes; archive summary cursor `bispoly:20260808143003:55`, generated 2026-08-08T18:38:32Z.

## Why package.json pins undici, 2026-08-05

- Five Dependabot alerts (one high, four medium, all fixed in `undici` 7.29.0) resolved against `undici` 7.28.0, reached only as a transitive development dependency: `wrangler` -> `miniflare` -> `undici`. Nothing ships it. The Worker runs on Cloudflare's runtime and the container is Python, so the exposure is local development and CI.
- `npm audit fix --force` resolves it by downgrading `wrangler` from 4.117.0 to 4.35.0, which is the tool the project deploys with. That trade is not worth taking for a dev-only advisory.
- The lockfile is pinned instead, with `"overrides": { "undici": "^7.29.0" }` in `package.json`. It stays within the same major, so miniflare's own range is still satisfied. Verified afterwards: `npm audit` reports 0 vulnerabilities, `wrangler --version` still reports 4.117.0, `wrangler deploy --dry-run` still builds the container, and all three suites pass.
- Remove the override once `wrangler` ships a release whose `miniflare` depends on `undici` >= 7.29.0. It exists only because JSON cannot carry the comment.

## What the Archive report figures actually measure, 2026-08-05

- Measured in production D1: the municipal archive bins hold exactly one `primary` row per outage polygon — 221 786 primary rows across 221 786 distinct `hydro_polygon_id` values — plus 269 513 `overlap` rows that repeat a polygon once per additional municipality it touches. Every archive query filters `assignment_type = 'primary'`, so aggregating over those rows counts each outage once even when its footprint crosses municipal boundaries. Any future aggregate that drops that filter will silently inflate wide outages.
- The Archive window number was `COUNT(DISTINCT territory_id)`, a count of municipalities, displayed under a heading that says outages. Measured for the same cutoffs on 2026-08-05: 24 h 130 territories against 1 714 outages, 7 j 593 against 14 104, 30 j 979 against 55 277, 1 an 1 139 against 234 187. Because Quebec has roughly 1 100 municipalities the territory count saturates, which is why `30 j` to `1 an` moved only 979 to 1 139 while the customer sum beside it went from 4.6M to 22.3M. Two different denominators on one card.
- The defect was invisible for months because the payload field was named `areas` and the non-municipal summary path (`previousArchiveWindow` in `src/worker.js`, and the equivalent in `app/services.py`) filled that same key with a genuine outage count. The label was correct for one caller and wrong for the other, and local development runs the correct path — so local figures looked plausible while production did not. Same key, two incompatible quantities.
- The Archive customer figure sums peak customers per outage polygon, so it counts a customer once per outage that hit them. Over one year that reached 22 290 686 against roughly 4.5 million Hydro-Québec customers. The arithmetic was never wrong; the label claimed distinct people. It is a cumulative customer-interruption measure and is now labelled as such.
- Checked and found sound at the same time: the Contexte row counts are Hydro-Québec's own published `regional_metrics.outage_count`, not derived from our event data; the territory rows' "jusqu'à N clients" is a per-territory peak; and "La plus importante" is a maximum over primary rows, so it is not split across municipalities.

## Coherence as a correctness check, 2026-08-05

- Every test in place asserted that a number equalled what its query returned, and each query returned exactly what it was asked for, so a window counting municipalities passed all of them. The property never checked was whether the numbers on one card agree with each other: Montréal's row read 16 785 outages beside a `1 an` window reading 1 139 total — a part larger than the whole, on screen.
- `archiveSummaryIncoherences` in `src/archive-summary.js` compares a summary against itself, so it needs no expected values and no thresholds: a shorter window cannot exceed the longer one containing it, no single territory can hold more outages than the whole year, and the largest single outage cannot exceed the year's cumulative total.
- These cannot false-positive on real data. The window row sets nest structurally — a row passing the 24 h cutoff also passes the 7 d cutoff — and the annual total is a sum over all primary rows while a territory is a sum over a subset of them.
- Run against the payload production was serving, the checks reported 27 violations, one per territory claiming more outages than the supposed annual total. Run against the corrected figures, zero. Both are pinned as tests, and the same check now runs against the materialized summary inside `GET /api/health/ingestion`, so incoherent figures fail the existing half-hourly probe instead of staying invisible.

## Post-v0.4.6 implementation and deployment boundary, 2026-08-01 to 2026-08-03

- Observed: the last recorded production follow-up deployed on 2026-08-01 as Worker version `8c80bf8a-f6f9-4bd3-8e71-2f0c51927dad`, covering the security, accessibility, and legacy-URL changes. The `v0.4.6` deployment evidence and container digest remain the release baseline above.
- Observed: `main` subsequently received SEO and map-startup improvements. They are implementation history, not deployment evidence, until a production rollout and smoke checks are recorded.
- Verified: CodeQL reanalyzed the exact-CSP-assertion follow-up successfully; the GitHub code-scanning alert list was empty after the run.

## Risk-based coverage uplift, 2026-07-29

- Focused fixture tests raised combined Python line/branch coverage from 71.9% (191 tests) to 78.0% (199 tests). Every measured `app/` module is now at least 70%: `services.py` 70.1%, `hydro.py` 71.4%, `disclosures.py` 73.1%, and `geocoding.py` 78.7%; the remaining modules are above those levels.
- The added tests cover the package app factory, durable geocoding-cache requests and failure handling, local and durable address/query persistence, disclosure export and pending-source ingestion, collection-job failure recording, and Nominatim/Overpass geometry fallbacks. No production behavior changed.

## v0.4.6 release verification, 2026-07-29

- Applied `migrations/0011_archive_health_indexes.sql` to remote D1 before rollout. The index build completed successfully; D1 reported 933,618 rows read, 462,102 rows written, and a resulting database size of 1,631,522,816 bytes. No archival data was deleted by that migration.
- Released `v0.4.6` as Worker version `184be6cc-8a00-49cf-81ad-acddceaec1c3` with container image digest `sha256:522384da1eefe4ef3630b1cb3aa615d3da77eeb8e305a0270f54822e99b7d0b3`. The initial Worker-only rollout intentionally left the Flask-served service worker at v0.4.5; an immediate container rollout replaced it successfully.
- Public smoke checks returned `200` for `/` and `/api/health/ingestion`. The ingestion endpoint was healthy, six minutes fresh, with no consecutive failures. A no-cache `/service-worker.js` request confirmed `pannes-historiques-v0.4.6-archive-health`.

## Live WCAG regression pass, 2026-07-29

- The live English and French home screens rendered meaningful page headings, named map and sheet regions, labeled search/language/source controls, and descriptive outage-row button names. Browser console output had no warnings or errors.
- Keyboard interaction changed the Archive source, exposed the selected `aria-pressed` state and archive report content, then opened the provenance dialog. Focus moved to its Close button; Escape closed the dialog and returned focus to the `About this data` trigger. A keyboard-focused control rendered a `2px` blue outline.
- Core text/control contrast meets WCAG AA for normal text: secondary ink on white `5.14:1`, interactive blue on white `4.69:1`, and the deep current/planned/archive/context text on their tinted backgrounds `6.13:1`, `5.87:1`, `7.60:1`, and `5.46:1` respectively. The static accessibility regression test and all 58 Node unit tests passed, as did Biome.
- This is a focused live regression pass, not a conformance certification. The project still has no axe dependency or automated axe-style audit, no manual screen-reader pass, and no real phone validation. The in-app browser's requested `390 x 844` override remained at `1280 x 720`, so it could not prove the phone layout in this run.

## Archive health baseline, 2026-07-27

- Read-only remote D1 inspection measured `1,578,500,096` bytes of storage. `ingestion_runs` had 3,957 rows: 3,685 `ok`, 268 `error`, and four stale `running` rows dating from 2026-06-19 through 2026-07-23.
- The first conservative cleanup policy expires `running` records older than three hours and deletes terminal run records older than 30 days. It does not delete raw R2 objects, snapshot metadata, geometry, archive bins, or resolved outage rows.
- Municipal archive baseline: 203,298 `bispoly` geometries; 203,084 have at least one archive bin; 202,351 have a primary bin. Of 947 unbinned polygons, 214 intersect an administrative territory candidate (assignment gaps); the remaining 733 are overlap-only rather than missing entirely.
- The public `GET /api/health/ingestion` endpoint was healthy and 23 minutes fresh at inspection. GitHub Actions now probes it twice hourly. The private `GET /api/durable/runtime/municipal-archive/completeness` endpoint exposes the completeness classification for operators.

## Historical v0.4.4 verification and deployment baseline, 2026-07-17

- Release `v0.4.4` passed pre-commit, 182 Python tests at 70.5% combined line/branch coverage, 44 Node unit tests, the complete 50-case desktop/mobile Playwright suite, and a Wrangler dry-run. Its post-release mobile disclosure-close hotfix also passed the affected 58 Python tests, pre-commit, and the 50-case Playwright suite. The hotfix deployed on 2026-07-17 as Worker version `4cc949c8-566d-411d-bce2-7d6092f640ed` with container image `pannes-historiques-pannescontainer:4cc949c8`; public `/`, `/healthz`, `/sheet?lang=en&domain=archive&scope=province`, and `/service-worker.js` probes returned `200`. A no-cache service-worker fetch confirmed `pannes-historiques-v0.4.4-close-handler-fix`.
- GitHub Quality enforces a 61.9% combined coverage floor. The v0.4.4 risk-based suite raised `hydro.py` to 63.3%, `disclosures.py` to 59.9% (rounded 60%), and `services.py` to 61.9% (rounded 62%).

Measured locally at that v0.4.4 release checkpoint, after the earlier map, accessibility,
contributor-foundation, and cache-refresh follow-ups:

- The release checkpoint had 182 Python tests and 44 Node unit tests, with 70.5% combined coverage; strongest coverage was in `addressing.py`, `config.py`, `db.py`, `i18n.py`, `perf.py`, `views.py`, `sheet_views.py`, and `web.py`.
- Playwright lists 50 cases across desktop and mobile Chromium. The full six-worker release run passed after the disclosure-detail close path was fixed to preserve its pointer target through the close gesture.
- GitHub Quality runs pre-commit formatting/linting/module-boundary checks, coverage-gated pytest, and Node unit tests on pull requests and pushes to `main`. Full Playwright runs after pushes to `main` and on manual dispatch.
- The v0.4.4 production Worker was `4cc949c8-566d-411d-bce2-7d6092f640ed`, deployed on 2026-07-17 with container image `pannes-historiques-pannescontainer:4cc949c8`. Live `/`, `/healthz`, `/sheet?lang=en&domain=archive&scope=province`, and `/service-worker.js` checks returned `200`; a no-cache service-worker probe advertised `pannes-historiques-v0.4.4-close-handler-fix`.
- Highest-value next coverage work: record and ratchet a realistic coverage floor; test Worker/container orchestration; deepen Hydro/disclosure/service-path fixtures; and make the Playwright gating and flaky-test policy explicit.

## v0.4.2 public-beta readiness evidence, 2026-07-10

Observed production facts:

- Browser QA at `1440 x 1000` and `390 x 844` loaded the English/French map, a representative Montreal address overview, the provenance panel, and the mobile answer state without application console warnings/errors or a framework error overlay.
- A cold interactive Montreal search took roughly 20 seconds before the overview appeared. A later direct `/sheet` overview request took `4.14 s`; additional overview probes returned `200` for Quebec City (`2.02 s`), Saguenay (`1.74 s`), and Val-d'Or (`3.25 s`), and each rendered the overview hero card. This is a latency/cold-container follow-up for `v0.4.3`, not a reproduced `500`.
- Public smoke probes returned `200` for `/` (`1.01 s`), `/healthz` (`0.44 s`), `/about?lang=en` (`0.24 s`), `/sheet?domain=archive&lang=en` (`1.35 s`), the representative Montreal overview (`4.14 s`), and `/service-worker.js` (`1.56 s`).
- `/debug/timing/search`, `/collect`, `/cron/hydro`, `/internal/raw-snapshot`, `/api/durable/status`, `/api/durable/runtime/status`, and `/api/durable/runtime/geocode-cache` returned `404` without credentials.
- `/.env` and `/wp-login.php` also returned `404`, but their 207-byte responses and timings showed that the deployed Worker still forwarded these obvious probes to the container. The `v0.4.2` candidate blocks common PHP, WordPress, secret-file, CGI, and PHPUnit probes at the Worker edge.
- A live `wrangler tail --status error` session stayed empty throughout the production QA and probe window. Wrangler tail is live-only, so it did not provide the historical route/user-agent/country breakdown needed to fully attribute earlier `500` analytics.
- The public Hydro payload at source version `20260710103008` contained 67 current-outage rows. One source row was dated `2025-04-08 09:26:21` with 19 customers and status `L`, which explains the `458 d ago` current row seen in production. The row is present in Hydro's current feed; it is a source anomaly, not a pannes.ca archive record.
- The public `r/quebec` rules URL redirected to Reddit's verification screen during the automated pass. A later logged-in review confirmed that the self-promotion rule prohibits polluposting/spam but explicitly allows original material. The planned single transparent beta-feedback post fits that distinction; avoid repeated promotion. The posting account is not yet eligible to contribute because it has `0` r/Quebec comment karma; Reddit requires more community activity but does not disclose the threshold.
- A first low-key beta feedback request was posted to `r/HydroQuebec` on 2026-07-10. The separate `r/quebec` post remains deferred until normal community participation satisfies its account-activity requirement.

Implementation and deployment facts:

- The About page now discloses Nominatim geocoding/cache behavior, browser-location coordinates and URL persistence, comparison local storage, static-only service-worker caching, infrastructure logs, the absence of accounts/ads/analytics/application cookies, and the lack of automatic address-cache expiry.
- The overview caveat now says retained observations can have collection gaps and are not Hydro-Quebec's official history for the address.
- Address overview doorways explicitly open local scope, while segmented navigation preserves a user's selected `5 km` or `Quebec` scope.
- The package version is `0.4.2`; the deployed service-worker marker is `pannes-historiques-v0.4.2-beta-readiness` and browser-module token is `20260710a`.
- Release commit `2fc094e` passed GitHub Quality run `29104581707` and was deployed on 2026-07-10 as Worker version `da3a0c51-d973-49b9-a9c0-9a2b819dd7e6` with container image `pannes-historiques-pannescontainer:da3a0c51`.
- The container rollout reached one healthy instance with no reported errors. The exact `/service-worker.js` path then served the `v0.4.2` marker.
- Post-deploy probes returned `200` for `/healthz` (`0.25 s`), `/` (`0.92 s`), `/about` (`0.45 s`), `/service-worker.js` (`0.21 s`), and the representative Montreal overview (`9.36 s` fresh, `1.90 s` warm).
- The post-deploy rendered browser check showed the new retained-observation caveat, explicit local/province scope links, privacy copy, no horizontal overflow, and no console errors.
- `/api/durable/status`, `/.env`, `/wp-login.php`, and `/phpinfo.php` returned 9-byte Worker-edge `404` responses in roughly `0.20-0.22 s`, confirming the scanner-blocking change avoids a container-generated response.
- Earlier unclassified production `500` analytics are now a `v0.4.3` monitoring issue rather than an announcement blocker. Direct checks and the live error tail did not reproduce them; persistent request/error logs should capture route, user-agent, and country if they recur.
- Follow-up merge commit `3ecb01a` was deployed as Worker version `b2e79756-ce7c-4293-b7ec-28d3b6550b6b` with container image `pannes-historiques-pannescontainer:b2e79756`. The first container-registry push failed with a transient TLS `bad record MAC`; the immediate retry completed and the container reached `ready` with one live instance.
- The first `/healthz` request during rollout returned `500`. Ten seconds later health returned `200` after an `8.73 s` cold start, followed by a `1.62 s` homepage response; `/service-worker.js` and the Archive sheet also returned `200`.
- Production served service-worker marker `pannes-historiques-v0.4.2-map-framing-fix`, overview bounds `[[-76.6, 45.0], [-67.0, 49.5]]`, and latest archive focus payloads with real municipality labels/centroids. Rendered QA confirmed a balanced southern-Quebec default view and a Saint-Mathieu-du-Parc latest row focused on the correct inland area rather than null island.

## Historical repository and release state, 2026-07-06

Observed facts:

- `v0.4.0` was the latest tagged release at that time and marks the sheet/MapLibre interface redesign.
- Production was deployed on 2026-07-06 with Worker version `1f2b6dc1-8f48-4354-be76-e65e339e3711` and container image `pannes-historiques-pannescontainer:1f2b6dc1`.
- The 2026-07-06 `main` deployment baseline was `7ae28f1` (`Remove Claude config and clarify branch names`).
- The merged auxiliary `codex/*` worktrees/branches were cleaned up after confirming they had no commits ahead of `main`; only `main` remains locally and on `origin`.
- The current browser interface is MapLibre plus a single sheet. Older Leaflet/sidebar/accordion/HTMX notes below are retained as historical evidence, not as the current UI state.

Follow-up evidence recorded at that time:

- `PLANS.md` then treated `v0.4.0` as the current released baseline and current `main` as the next implementation starting point.
- The remaining product-proof gaps are current-location behavior on a real phone or controlled mobile simulation, mobile source/detail readability for dense archive/disclosure states, saved-URL freshness/change indicators, and a practical keyboard/screen-reader pass for the sheet UI.

## Local mobile verification: deployed mobile answer slice, 2026-07-05

Local app checked on a 390 x 844 mobile viewport with Playwright/Chromium.

Screenshots saved under `/tmp` during the run:

- `/tmp/pannes-mobile-ux-20260705f/01-after-fix.png`
- `/tmp/pannes-mobile-ux-20260705g/compare-fixed.png`
- `/tmp/pannes-mobile-ux-20260705h/gaspe-zero-fixed.png`

Verified locally:

- Typed address searches open with a local stability answer card and `Déjà vues ici` / `Seen Before Here` before broader layer context.
- The local answer card shows retained-record count, 5 km radius, most recent retained record, nearest retained record, distance-band counts, and restrained source/caveat language.
- Current and Planned sections show nearby-within-5-km summaries separately from Quebec-wide layer counts.
- Zero-history locations explain the `0` result and no longer reserve a large blank previous-history panel on mobile.
- The comparison tray stores searched addresses in browser local storage and displays refreshed retained-record counts for compared addresses.
- Captured mobile states had no horizontal overflow.

Verification commands from the implementation pass:

- `uv run pytest tests/test_views.py -q`
- `node --test tests/side-panel-archive.test.js`
- `uv run ruff check . --fix`
- `uv run ruff format .`
- `uv run djlint app/templates --lint`
- `npm run format`
- `npm run check`
- `git diff --check`

Still not fully proven:

- current-location search on a real or simulated phone;
- mobile source/detail-panel inspection for researcher workflows;
- saved-URL freshness/change detection;
- practical keyboard/screen-reader behavior for panel state, row selection, and detail-panel announcements.

## Production UI/UX audit: pannes.ca, 2026-06-17

Live site checked: `https://pannes.ca/`.

Browsers/viewports checked:

- desktop: 1280 x 720
- iPad portrait-sized: 834 x 1112
- iPhone portrait-sized: 390 x 844

Browser checks run:

- page identity: title `Historique des pannes Hydro-Québec`
- non-blank map and sidebar rendering
- desktop, iPad-sized, and iPhone-sized screenshots
- console warning/error pass
- address search, layer help, layer toggle, row selection, map polygon click, and English-language toggle

Console result:

- no application errors observed
- repeated production warning from `cdn.tailwindcss.com`: Tailwind CDN should not be used in production

Addresses sampled:

- `500 Boulevard René-Lévesque Ouest, Montréal, QC` on desktop
- `835 Avenue Wilfrid-Laurier, Québec, QC` on iPad-sized viewport
- `172 Rue de la Reine, Gaspé, QC` on iPad-sized viewport
- `100 Rue Perreault Est, Rouyn-Noranda, QC` on iPhone-sized viewport

Observed address-result evidence:

- Montréal: `Déjà vues ici` / `Seen before here` showed `12/24 plus proches · 5 km`
- Québec: `Déjà vues ici` showed `12/24 plus proches · 5 km`
- Gaspé: `Déjà vues ici` showed `3/24 plus proches · 5 km`
- Rouyn-Noranda: `Déjà vues ici` showed `12/24 plus proches · 5 km`

Interpretation:

- The app can support a relative stability comparison from retained outage evidence: in this sample, Gaspé appears to have fewer retained nearby historical records than Montréal, Québec, and Rouyn-Noranda.
- At audit time, the deployed `v0.2.7` app did not yet answer the user question in plain language. Users had to infer the conclusion from `12/24 plus proches · 5 km`, row dates, times, and customer-count pills.
- The current outage section remains province-wide and visually dominant after an address search. That can make the local stability answer feel secondary even though `Déjà vues ici` is the more relevant section for the question.
- Layer help copy is useful and credible for provenance, but it explains the layer rather than the local answer.

UI findings:

- Desktop map-first layout is coherent. The search bar, language switcher, map, and left result panel are visually restrained and usable.
- iPad-sized layout remains usable. The panel and map both have enough room, but the current-outage list consumes most of the result panel height.
- iPhone-sized layout is functional. The bottom sheet pattern works and expanding `Déjà vues ici` collapses `Actuelles`, but the long address is clipped in the input and the stability evidence is still a small secondary line in the sheet.
- Icons are visually consistent and many icon-only buttons have useful accessible labels, such as `Expliquer Déjà vues ici` and `Afficher Déjà vues ici`.
- Some button nodes observed in the DOM had zero-size boxes, including current-layer toggle and resize controls in some states. This should be reviewed for keyboard and screen-reader reliability.
- Row icon language is compact and consistent, but the rows lack always-visible column labels. A new user has to infer time/status/customers from icon meaning and repetition.
- Search result row clicks zoom the map to outage polygons, which is useful. Clicking a polygon did not reveal a readable popup or populated detail panel in this pass, so the map movement is the only feedback.
- English localization works for main labels and section names. Lower layer counts briefly showed `Loading` after switching language and then resolved after several seconds.

Most useful product improvements suggested by the audit, with implementation status:

1. Add an address-level answer card above the layer accordions, such as retained nearby outage count within 5 km, with archive-coverage caveats.
2. Make `Déjà vues ici` / `Seen Before Here` the default expanded section after an address search.
3. Add clearer local-vs-province labels: current outages across Quebec versus previous outages near this address.
4. Add visible row column labels in expanded sections: date/time/status/customers as appropriate for the layer.
5. Add map/detail feedback on row and polygon selection.
6. Remove the zero-size current-layer toggle from the visible controls.

These items were implemented in the merged frontend-stability slice and later superseded by the `v0.4.0` sheet/MapLibre redesign.

Remaining follow-up:

- Replace Tailwind CDN with a production build path during the planned frontend/tooling work.
- Keep monitoring long-address clipping and mobile hit targets during the next deployed frontend pass.

## UI comparable notes for 0.2.0

Observed references and interpretation:

- Transit app is the strongest product comparable for the 0.2.0 interaction model. Its support docs describe the main screen as a map with the user's location plus nearby transit lines and next departures, and its product site emphasizes showing nearby options immediately with no required search. For pannes.ca, the analogous goal is: show the last/current local outage context immediately, keep the map present, and let live data refresh into place.
- Apple Maps is the strongest visual and interaction comparable for restraint: search and details are overlays on a persistent map, with focused panels rather than dashboard sections.
- Google Maps is useful for map/search/result/detail layering, selected marker/card behavior, and preserving spatial context while moving between search, browsing, and detail states. It should not be copied as a full feature model because pannes.ca should stay narrower and calmer.
- Citymapper is useful for dense but readable status cards and a "what should I do now?" bias.
- Waze is useful only for incident semantics such as reported-nearby language, freshness, and confidence/status treatment; its visual tone is not a fit.
- Zillow/Redfin/Airbnb-style map search is a useful reference for map/list synchronization, selected card-to-marker behavior, and mobile bottom-sheet browsing.
- Weather/radar apps are useful references for map layer toggles, legends, feed freshness, and making current-vs-historical overlays legible.
- PowerOutage.us and traditional utility outage maps are useful domain references for density, regional summaries, legends, and outage-count/status conventions. PowerOutage.us is not strongly mobile-first, but it is still a credible domain comparable rather than only a negative example. pannes.ca should borrow the useful outage-map conventions without becoming a GIS dashboard compressed into a phone viewport.

Sources checked:

- Transit support: https://help.transitapp.com/article/93-how-to-use-transit
- Transit product site: https://transitapp.com/
- Apple Maps: https://www.apple.com/maps/
- Google Maps overview: https://www.google.com/maps/about/
- Citymapper: https://citymapper.com/

Performance conclusion for 0.2.0:

- The map-first redesign should be built around stale-first startup with background refresh. A returning user should see the previous useful location, cards, selected state, and map viewport immediately from local browser cache while current outage/planned-interruption overlays refresh asynchronously.
- Cached state must be visibly labeled with age and refresh status so stale-first behavior feels intentional and honest.
- Current overlays should be separated from slow/static context geometry. Static DAI/regional geometry should use long-lived cache headers or static assets; current nearby/status data should use short TTLs; previous outage/history context can tolerate longer cache windows.
- The cheap container/VM path should not sit on the critical first-paint path when Cloudflare Worker, D1, R2, browser storage, or static assets can answer the startup need.

## Status-code source checkpoint

Status-code decoding checkpoint:

- Hydro-Quebec's open-data catalogue for `pannes-interruptions` documents outage and planned-interruption status codes `A`, `L`, and `R`.
- English labels from the catalogue: `A` = `work assigned`, `L` = `crew at work`, `R` = `crew en route`.
- French labels from the catalogue: `A` = `travaux assignes`, `L` = `equipe au travail`, `R` = `equipe en route`.
- The same page lists a default/blank status, but it does not document the `N` status observed in current live payloads.
- Conclusion: decode `A`, `L`, and `R`; preserve unknown codes such as `N` as raw source codes until their meaning is verified.
- Source: https://donnees.hydroquebec.com/explore/dataset/pannes-interruptions/

## Short answer

Yes, Hydro-Québec exposes machine-readable outage data, but it appears to be designed for **current / near-real-time** outages and **upcoming planned interruptions**, not a published long-term historical archive.

The strongest findings are:

1. Hydro-Québec has a documented open-data API for current outages and planned interruptions.
2. The API is live today and returns JSON plus KMZ/KML geometry.
3. I did **not** find a public bulk dataset for multi-year historical outages across Quebec.
4. Hydro-Québec clearly has some internal history, because it offers a form to request outage history for a **specific address** for the **past five years**.
5. If we want province-scale historical hotspot analysis, the most reliable path is probably:
   - start archiving the live API now, and
   - separately ask Hydro-Québec for bulk historical data through the open-data team and/or a formal access request.

## What exists publicly

### 1. Official Hydro-Québec outage API

Hydro-Québec publishes an open-data page for **ongoing outages and planned service interruptions**:

- [Hydro-Québec open-data page for outages](https://donnees.hydroquebec.com/explore/dataset/pannes-interruptions/)
- [French API description](https://donnees.hydroquebec.com/explore/dataset/pannes-interruptions/information/?flg=fr-fr)

That page documents these endpoints:

- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/bisversion.json`
- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/bismarkers{BIS_VERSION}.json`
- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/bispoly{BIS_VERSION}.kmz`
- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/aipversion.json`
- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/aipmarkers{AIP_VERSION}.json`
- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/aippoly{AIP_VERSION}.kmz`

Hydro-Québec says this dataset is:

- updated every 15 minutes
- available since 2018-04-23
- daily temporal coverage
- licensed under CC BY-NC 4.0 on the Hydro open-data pages

Relevant sources:

- [Ongoing outages and planned service interruptions](https://donnees.hydroquebec.com/explore/dataset/pannes-interruptions/?flg=en-us)
- [Open data overview](https://www.hydroquebec.com/documents-donnees/donnees-ouvertes/)
- [French dataset page mentioning outages](https://www.hydroquebec.com/documents-donnees/donnees-ouvertes/pannes-interruptions.html)

### 2. Live verification performed today

I verified the live endpoints on 2026-04-25.

Current versions returned:

- `bisversion.json` -> `"20260425130004"`
- `aipversion.json` -> `"20260425130005"`

Observed payload shape today:

- `bismarkers...json`
  - top-level object with keys `messages` and `pannes`
  - `pannes` is an array of 10-element arrays
  - current sample size at fetch time: `18`
- `aipmarkers...json`
  - top-level array
  - each element is a 16-element array
  - current sample size at fetch time: `153`

Observed outage sample:

```json
[
  1,
  "2026-04-25 12:53:55",
  "",
  "P",
  "[-71.55149385984295, 46.628426225317064]",
  "N",
  "",
  "",
  "6051",
  ""
]
```

Observed planned interruption sample:

```json
[
  1,
  "126977",
  "2026-05-12 17:30:00",
  "2026-05-12 23:59:59",
  "2026-05-12 17:30:00",
  "2026-05-12 23:59:59",
  "",
  "",
  "",
  "",
  "67",
  "85",
  "",
  "38010",
  "N",
  "[-72.36269506393316, 46.380284498884436]"
]
```

I also verified that the polygon file is real and usable. The live `bispoly...kmz` currently contains a `doc.kml` file with polygon geometries and centroid metadata for outage areas.

Important nuance:

- the documentation explains many fields, but the current live payload includes some values not fully described in the docs, such as status `"N"`.
- that means we should archive the raw payloads exactly as received and only normalize them in a second step.

### 3. “Archive mode” is not a real historical archive we can rely on

The Hydro-Québec open-data page mentions a **Current outages - Archive mode** and links to:

- `https://pannes.hydroquebec.com/pannes/donnees/v3_0/open_data/`

But when checked on 2026-04-25, that URL redirected to a Hydro-Québec 404 page.

So although the docs mention an archive mode, I did **not** find a working public day-by-day archive index that we can rely on for bulk historical recovery.

## What does not seem to exist publicly

### 1. No obvious bulk historical outage dataset

I checked Hydro-Québec’s open-data materials and Données Québec listings. Hydro-Québec’s public data catalog clearly exposes power-related datasets, but I did not find a dataset that looks like:

- multi-year outage history
- outage durations by municipality
- repeated outage hotspot summaries
- feeder-level SAIDI/SAIFI-style public reliability metrics

Useful references:

- [Hydro-Québec organization on Données Québec](https://donneesquebec.ca/recherche/organization/about/hydro-quebec)
- [Hydro-Québec open datasets listing on Données Québec](https://www.donneesquebec.ca/recherche/dataset/?inv_access_level=open&organization=hydro-quebec)

That organization listing showed open Hydro-Québec datasets, but nothing I found looked like a province-wide historical outage archive.

### 2. Brownout data is probably not available in this feed

The public outage materials consistently talk about:

- outages (`pannes`)
- planned interruptions
- emergency interruptions

I did **not** find evidence that the public API exposes true **brownout / undervoltage** events as a separate class.

So if the product goal is specifically “blackouts and brownouts,” the likely situation is:

- **blackouts / interruptions:** yes, the public feed supports them
- **brownouts / low-voltage events:** probably not, at least not in the public outage API I found

If brownouts matter, that becomes a separate data-acquisition problem and likely requires Hydro-Québec cooperation.

Relevant source:

- [Hydro-Québec outages FAQ](https://www.hydroquebec.com/poweroutages/understand-and-prevent/faq.html)

## Evidence Hydro-Québec has historical data internally

This is the strongest signal that history exists behind the scenes:

- [Past power failure or scheduled outage information form](https://www.hydroquebec.com/sefco2016/contact-us/past-outage.html)

That form says users can request information about outages that occurred in the **past five years** for a **particular address**.

This does not give us bulk machine-readable access, but it shows Hydro-Québec likely stores outage history with address-level lookup capability.

## Published access-to-information outage extracts

Hydro-Québec also publishes responses to access-to-information requests:

- [Responses to access-to-information requests](https://www.hydroquebec.com/documents-donnees/loi-sur-acces/diffusion-informations/reponses-acces-information.html)

On 2026-05-01, I reviewed the published entries whose titles contain `pannes`. This is an important new data source because it shows Hydro-Québec has already disclosed outage history in several forms:

1. regional annual aggregates
2. municipality or borough-level event lists
3. at least one machine-readable XLSX extract
4. event/storm summaries

These documents are not a complete province-wide historical archive, but they are useful evidence and can be partially ingested.

### Most useful row-level extracts

The most useful documents are row-level extracts with start time, end time, duration, cause, and sometimes municipality:

- [DAI-2025-0275 document: Pannes dans l'arrondissement Outremont - 2023-2025](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2025-0275-document.pdf)
  - PDF table
  - area: Outremont
  - fields observed: start datetime, end datetime, duration in seconds, cause
  - the letter says the request asked for outage records for the Outremont area for the last 24 months, including date, length, and cause
- [DAI-2026-0042 document: Pannes 2024-2025 - Municipalités de Sheenboro, Chichester, Allumettes et Waltham](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2026-0042-document.pdf)
  - PDF table
  - areas: Sheenboro, Chichester, L'Isle-aux-Allumettes-Partie-Est, Waltham
  - fields observed: start datetime, end datetime, duration in seconds, cause, Hydro-Québec municipality name
- [DAI-2025-0333 document: Pannes à Saint-Félix-de-Kingsey - 2022-2024](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2025-0333-document.pdf)
  - PDF table
  - area: Saint-Félix-de-Kingsey
  - fields observed: start datetime, end datetime, duration in seconds, cause, municipality
- [DAI-2024-0460 annexe: Pannes du 22 et 23 mai 2024 de la ville de Montréal](https://www.hydroquebec.com/data/loi-sur-acces/pdf/dai-2024-0460-annexe.pdf)
  - PDF table with an XLSX-origin title
  - area: Montreal and nearby island municipalities/boroughs
  - fields observed: start datetime, end datetime, duration in seconds, cause, municipality/borough

These row-level PDFs do not appear to provide exact outage polygons. They should be treated as area-level historical records, not precise building-level events.

### Machine-readable XLSX extract

The strongest machine-readable example is:

- [DAI-2022-0386 document: Côte Saint-Luc XLSX](https://www.hydroquebec.com/data/loi-sur-acces/xls/dai-2022-0386-document.xlsx)

The workbook has sheets including:

- `Sources`
- `Détails_Année_2020`
- `Détails_Année_2021`
- `Détails_Année_2022`
- `Sommaire`

Observed row-level columns include:

- `INT_COD_CED`
- `CLIENTS` / `NOMBRE_CLIENTS`
- `DATE_DEBUT_INTERRUPTION`
- `INT_DATE_FIN_INTERRUPTION`
- `DUREE (SEC)`
- `DUREE (HEURE)`
- `TYPE D'INTERRUPTION`
- `DESCRIPTION CAUSE DETAILLEE`
- `DESCRIPTION EQUIPEMENT`
- `GROUPECAUSE` / `GROUPE CAUSE`
- `CATEGORIE`

This workbook is useful for implementation because it proves that Hydro-Québec can disclose native electronic extracts with customer counts, interruption type, equipment, cause group, and category.

### Regional aggregate extracts

Several published documents provide annual metrics by administrative region:

- [DAI-2026-0077 document: Pannes par région administrative - 2025](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2026-0077-document.pdf)
- [DAI-2025-0479 document 1: Pannes par région administrative - 1er janvier au 30 septembre 2025](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2025-0479-document-1.pdf)
- [DAI-2025-0479 document 2: Pannes par région administrative - 2024](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2025-0479-document-2.pdf)
- [DAI-2025-0305 document: Pannes par région administrative - 2024](https://www.hydroquebec.com/data/loi-sur-acces/pdf/dai-2025-0305-document.pdf)
- [DAI-2024-0012 document 1: Informations sur les pannes par régions administratives pour les années 2019 à 2023](https://www.hydroquebec.com/data/loi-sur-acces/pdf/dai-2024-0012-document-1.pdf)
- [DAI-2024-0237 document: Nombre de pannes de plus de 8 heures par région administrative, 2019 à 2023](https://www.hydroquebec.com/data/loi-sur-acces/pdf/dai-2024-0237-document.pdf)

Observed regional metrics include:

- number of raw outages of 5 minutes or more
- average raw outage duration in minutes
- gross continuity index in minutes
- count of raw outages over 8 continuous hours

These are useful for regional choropleth maps and trend charts, but not for address-level matching.

### Important limitation from sector-specific requests

The Joliette response is a useful warning:

- [DAI-2026-0033 letter: Indicateurs en lien avec les pannes (Joliette)](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2026-0033-lettre-reponse.pdf)

The requester asked for specific neighborhoods defined by street lists. Hydro-Québec replied that it did not hold a compiled document for those sectors and invoked article 15 because producing the requested sector-level compilation would require calculations or comparisons in its information systems. Hydro-Québec still provided municipal-level annual indicators for Joliette.

Planning implication:

- requests are more likely to succeed when they ask for existing extracts or records, not newly computed custom sectors
- the Outremont precedent is especially useful because a broad borough/area request was granted with row-level records
- the Côte Saint-Luc XLSX precedent is especially useful because native electronic data was disclosed

### Ingestion implication

These access-to-information records should be stored separately from live Info-pannes snapshots because they have different provenance, precision, and geometry assumptions.

Recommended data classes:

- `disclosure_sources`: one row per DAI document or attachment
- `disclosure_outage_events`: row-level historical events extracted from PDFs/XLSX
- `disclosure_annual_metrics`: regional or municipal aggregate metrics from PDF tables

For map display, disclosed records should carry a precision label such as:

- exact or approximate point
- municipality-level record
- borough-level record
- administrative-region aggregate

They should not be mixed visually with live API polygons without a clear legend.

## Paths to get older data

### Option A. Ask the Hydro-Québec open-data team for a bulk historical export

Hydro-Québec has a contact form specifically for open-data requests:

- [Contact the Open Data team](https://www.hydroquebec.com/sefco2016/en/open-data-contact-us.html)

This is probably the best first move if the request is framed precisely:

- desired geography: all Quebec
- desired period: from 2018-04-23 onward, or the longest available
- desired granularity: outage event records and polygons if possible
- desired fields: start time, estimated restoration time, final restoration time if available, affected customers, municipality code, outage cause, geometry/polygon or centroid
- desired format: NDJSON, GeoJSON, CSV + geometry, or parquet
- usage: non-commercial public-interest visualization / research

### Option B. File a formal access-to-information request

Hydro-Québec has a formal access request process:

- [Access to information section](https://www.hydroquebec.com/documents-donnees/loi-sur-acces/)
- [Request access to documents](https://www.hydroquebec.com/documents-donnees/loi-sur-acces/demande-acces-document.html)
- [Access request form](https://www.hydroquebec.com/sefco2016/nous-joindre/acces-document.html)

Important limitation from Hydro-Québec’s own page:

- they only have to provide **existing documents**
- they do **not** have to create a new document for the request

So the request should be framed around an existing dataset or export, not “please compute hotspot scores for me.”

Best framing:

- request copies of existing historical outage datasets, extracts, or logs used by Info-pannes
- ask for existing documentation/data dictionary for BIS/AIP formats and any historical retention policy
- ask whether there is an existing archived export for `bismarkers`, `bispoly`, `aipmarkers`, `aippoly`

### Option C. Recover partial history from public web archives

I checked the Internet Archive / Wayback Machine index for Hydro-Québec outage endpoints.

Findings:

- `bisversion.json` has archived captures.
- `bismarkers...json` also has archived captures, but they appear sparse.
- I successfully recovered an archived outage payload from 2018-02-01 via Wayback.
- A quick prefix count suggested only **3** archived `bismarkers` captures were easily discoverable this way in the CDX index query I ran.

That means Wayback is potentially useful for:

- proving the feed existed earlier
- recovering a handful of historical examples

But it does **not** look like a dependable path for a complete province-wide historical dataset.

## Implemented conclusions from the first research pass

The initial product and data-strategy questions are now answered well enough for the current implementation:

- Do not claim complete public 5-year outage history. The public Hydro-Québec feed is useful for current/near-real-time outages and planned interruptions, while multi-year address history appears to require Hydro-Québec internal lookup, disclosure records, or our own archive over time.
- Preserve raw source payloads. Parser behaviour and field meanings can change, so raw Hydro and DAI payloads should remain durable evidence.
- Treat snapshot-derived outage history conservatively. Prefer wording such as "observed in this archive" or "previously seen" over definitive claims of complete outage duration/history.
- Keep disclosure records separate from live/archive feed rows. Disclosure data is valuable but partial, geography-specific, and different in precision.
- Use a hybrid durable architecture. D1 fits normalized relational metadata and indexed lookup rows; R2 fits raw files and bulky payloads.
- Keep map payloads lazy and bounded. Large global/disclosure geometry or popup payloads should not be embedded in the initial address-search response.

Open research/product questions that remain:

- whether Hydro-Québec can provide a bulk historical export through open-data outreach or formal access request
- how precise future public wording should be around "nearby", "observed", "area context", and "address-level attribution"
- whether a future regional dashboard should use Leaflet, MapLibre, deck.gl, or a separate analytical map stack
- whether brownout/undervoltage history is obtainable at all, since it does not appear to be represented in the public outage feed

## 2026-05-04: D1 and deployment performance research

This section records the first storage/deployment research pass after putting the prototype on Cloudflare Workers + Containers at `pannes.ca`. It is intentionally not a migration plan yet.

### Current production/storage shape

The deployed app is currently:

- a Python Flask app running in Cloudflare Containers behind a Worker route
- using a baked-in SQLite snapshot inside the container image
- configured with production search refresh disabled, so a user search should not synchronously refresh Hydro-Quebec feeds
- using in-process caching for static search context such as coverage stats and map layers

The current local SQLite snapshot is small enough for D1 storage limits, but its contents are unevenly distributed:

- `data/app.db`: about 128 MB on disk locally
- `data/app.db.gz`: about 28 MB
- `data/raw`: about 20 MB
- largest SQLite tables by page size:
  - `disclosure_geometries`: about 104.7 MB
  - `outage_geometries`: about 6.8 MB
  - `planned_interruptions`: about 3.6 MB
  - `disclosure_outage_events`: about 1.8 MB
- important row counts:
  - `disclosure_geometries`: 126
  - `outage_geometries`: 7,008
  - `disclosure_outage_events`: 2,680
  - `raw_snapshots`: 470
  - `geocode_cache`: 21
  - `query_history`: 293

The key observation is that database size is dominated by a small number of large geometry rows, especially `disclosure_geometries`. That makes a pure "move the whole SQLite file to D1" migration less attractive than splitting relational/queryable data from bulky geometry payloads.

### Performance bottlenecks observed so far

Observed or inferred bottlenecks:

- container cold start and/or container wake can make the first request feel slow
- first address query does more work than a repeated query because app context and map layers may need to be loaded
- local service profiling after caching showed roughly 1.6 seconds for the first warm query and roughly 0.6 seconds for the repeated same-address query in the same process
- in production, the user still observed slow first and repeated same-address searches, so the remaining delay may include container wake, network/geocoding, map payload transfer, or browser-side rendering
- earlier container deployment attempts with large database/image layers saw local registry push instability; later code-only image-layer deploys were much faster and more reliable
- shell-level DNS/curl timing from this workstation was unreliable after launch even while the user's browser resolved `pannes.ca`, so production timings still need a browser-based or Cloudflare-log measurement pass

Production profiling update from 2026-05-04:

- Added structured request timing logs, `Server-Timing` headers, and `/debug/timing/search`.
- Simple production home page baseline is fast: about 0.28 seconds total for `GET /`.
- The first profiled production search before optimization took about 112 seconds inside Flask, with Worker-to-container time matching app time. That ruled out DNS and Worker routing as the primary bottleneck.
- The worst pre-optimization app steps were:
  - `search.regional_metric_layers`: about 58 seconds
  - `search.find_archived_outage_matches`: about 17 seconds
  - `search.find_current_matches`: about 13 seconds
  - `search.find_disclosure_matches`: about 11 seconds
  - `search.disclosure_layers`: about 10 seconds
- The real HTMX search response before optimization was about 14.4 MB, because the app embedded global regional/disclosure map layers and large geometry/event payloads directly in the HTML.
- After removing global regional/disclosure map layers from the per-address response, short-circuiting far-away geometry matching, and lazy-loading disclosure geometry only for matched disclosure rows:
  - local debug search dropped to about 0.39-0.49 seconds
  - production debug search samples were about 0.64 seconds on a fresh app-context build and about 4.5 seconds on a later warm sample
  - production real HTML search response dropped to about 562 KB
  - production real HTML search took about 6.1 seconds total in the measured sample

Interpretation:

- The container runtime itself is not the main issue for simple requests.
- The lite container's 0.0625 vCPU makes Python geospatial loops much more expensive than local execution.
- Payload size was a major user-visible issue and has been reduced substantially.
- Remaining production search latency is mostly CPU-bound matching work: current outage matching, archived outage matching, and disclosure matching.
- D1 may help once relational filters and indexes replace some Python-side scanning, but the immediate lesson is not "move all data to D1"; it is "avoid full-map/full-geometry work in an address search."

Follow-up performance ideas to evaluate later:

- Render the text/result-card response first, then lazy-load map overlays. Users should see useful outage results before the map finishes.
- Replace inline `data-map` JSON with separate JSON endpoints, so HTML remains small and map payloads can be cached, measured, and fetched independently.
- Precompute or index geometry relationships so address searches do not repeatedly scan large geometry sets in Python.
- Move raw and large geometry payloads out of the hot path. A likely Cloudflare-native shape is R2 for bulky GeoJSON/KML-derived payloads plus D1 for metadata, lookup tables, and indexes.
- Keep larger container instances as a later lever, not the first fix. More CPU would help, but it should come after removing avoidable full-scan and full-payload work.

Measurements still needed before changing architecture:

- home page response after idle
- first query after idle
- repeated same-address query
- different-address query
- deploy with unchanged database layer: recent code-only container deploys were roughly 12-18 seconds end to end after the Worker upload, Docker build, layer push, and Cloudflare container app update
- deploy with changed database layer
- Cloudflare dashboard observations for container status, cold starts, and request duration where available

### Cloudflare D1 fit

D1 is promising for the app's durable, queryable data because it is SQLite-based and the current schema is already SQLite. It fits especially well for:

- `geocode_cache`
- `query_history`
- normalized outage records
- planned-interruption metadata
- disclosure source metadata
- disclosure outage events
- annual/regional metrics
- raw snapshot metadata and version tracking

D1 is less obviously right for large GeoJSON payloads:

- D1 has a maximum string/BLOB/row size of 2 MB.
- Even when individual rows fit, D1 bills reads by rows scanned, not bytes transferred, so large geometry rows can look cheap in row-count terms while still being expensive in latency, serialization, and Worker CPU/memory.
- The current largest table, `disclosure_geometries`, is about 104.7 MB across only 126 rows. That is a signal to avoid treating D1 as the primary object store for geometry blobs.

The better Cloudflare-native shape is probably hybrid:

- D1 for indexed relational data and small derived geometry metadata
- R2 for raw snapshots, large GeoJSON/KML/KMZ-derived payloads, and possibly precomputed map-layer artifacts
- a Worker or container route that returns only the geometry needed for the current address/query viewport

### D1 access from the current Python container

D1 is exposed most naturally as a Worker binding. Cloudflare's Worker Binding API examples use `env.MY_DB.prepare(...).run()` from Worker code, not a normal SQLite file path. That means the current Flask container cannot simply replace `sqlite3.connect("data/app.db")` with a D1 connection string.

There are practical options, each with a tradeoff:

1. Keep Flask + baked SQLite short term.
   - lowest migration risk
   - keeps the current app intact
   - does not solve durable production writes or image-layer churn

2. Put a Worker API boundary in front of D1.
   - Worker owns D1 bindings and exposes narrow query endpoints
   - Flask container calls those endpoints or the edge Worker serves some JSON directly
   - requires careful API design and authentication/secrets handling

3. Use Cloudflare's D1 REST API from Python.
   - technically possible through the account/database query endpoint
   - adds network/API-token handling and is less attractive for hot user-path queries than Worker bindings
   - better suited to admin/import jobs than every production search

4. Move the relevant read/query path into Worker-native code.
   - probably best long-term Cloudflare fit if D1 becomes central
   - larger rewrite because the current Python search/service layer is already functional

Given those options, D1 should be prototyped behind a very small Worker endpoint first, not adopted as a full storage migration in one step.

### Pricing and expected cost

Cloudflare's current D1 pricing documentation says D1 bills by rows read, rows written, and storage. On Workers Paid, the first 25 billion rows read per month, first 50 million rows written per month, and first 5 GB of storage are included; overages are priced at $0.001 per million rows read, $1.00 per million rows written, and $0.75 per GB-month of extra storage.

For this app's current scale:

- the current SQLite snapshot is far below the 5 GB included D1 storage on Workers Paid
- current write volume is tiny unless we start frequent production snapshot ingestion into D1
- read volume should be comfortably inside included allowances if queries stay indexed and avoid repeated full-table scans
- geometry payload handling is the main cost/performance concern, not D1's headline storage price

Cost conclusion: D1 is likely cost-effective for relational app data on the current Workers Paid plan. The bigger question is latency and architecture, especially because the current app runs in Python inside a container rather than directly in Worker JavaScript/TypeScript.

### D1 limits relevant to this app

Current Cloudflare D1 limits to keep in mind:

- 10 GB maximum database size on Workers Paid
- 1 TB maximum storage per account on Workers Paid
- 2 MB maximum string, BLOB, or row size
- 30 second maximum SQL query duration
- each individual D1 database processes queries one at a time
- indexed point reads can be very fast, but full scans or large migrations need batching

Those limits support using D1 for normalized events, metrics, cache entries, and source metadata. They argue against storing large raw files or large pre-rendered map layers directly in D1.

### Docker Desktop and deployment risk

Docker Desktop does not appear to require a paid subscription for this project if it remains personal, educational, non-commercial open source, or within Docker's small-business limits. Docker's current license page says Docker Desktop is free for personal use, education, non-commercial open source projects, and small businesses with fewer than 250 employees and less than $10 million in annual revenue.

That licensing point is separate from deployment reliability. We have already seen local image push instability when large layers were involved. Even if Docker Desktop remains free to use, the deployment workflow may still justify:

- Cloudflare Workers Builds connected to GitHub
- a CI-based `npx wrangler deploy`
- avoiding frequent database-layer image rebuilds
- storing bulky mutable data in R2/D1 instead of baking it into the image

### Recommendation

Stay with baked SQLite in the container for the immediate short term, but do not make it the long-term durable storage story.

Next research/prototype step:

1. measure production timings from browser and Cloudflare logs
2. prototype a D1 import for the relational tables only
3. keep large geometry/raw payloads in SQLite for the prototype or move them to R2 in a focused experiment
4. test one Worker endpoint that reads from D1 and returns a small result for an address/search support query
5. compare that result with the current Flask/SQLite path before touching the main app

Expected target architecture if the prototype confirms D1 performance:

- D1: durable metadata, normalized events, geocode cache, query history, indexes, metrics
- R2: raw snapshots, source files, large GeoJSON/KML-derived artifacts, optional precomputed map payloads
- Container or Worker: app/search orchestration
- Worker binding: preferred D1 access path for production user requests

The migration should be driven by measured latency and deploy reliability, not by the fact that D1 is available.

## 2026-05-16: PowerOutage benchmark and map-stack comparison (pre-MapLibre)

Added comparison targets:

- `https://poweroutage.com/ca/`
- `https://poweroutage.us/`

Observed PowerOutage product shape:

- PowerOutage is not primarily an exact-address service-status product like Hydro-Québec Info-pannes. It is a multi-utility, regional/national outage intelligence dashboard.
- PowerOutage Canada presents national/province outage totals, province drilldown, provider tables, untracked providers, and an approximately 10-minute site-wide data update cycle.
- The Quebec page exposes tracked customers, customers out, provider-level rows such as Hydro-Québec/Hydro-Sherbrooke/New Brunswick Power, and untracked providers such as Hydro Westmount.
- The Hydro-Québec utility page exposes provider totals plus county/MRC-level rows with customers tracked and customers out.
- PowerOutage US has a stronger commercial platform around the public map: national totals, state and utility rankings, alert/reporting affordances, products for REST API, embeddable maps, smart alerts, precision reporting, historical intelligence, and enterprise dashboards.
- PowerOutage's own About/use-data pages state that they aggregate utility outage data, store collected historical information, support heavy traffic during major events, and sell/use enterprise products. Their public pages emphasize broad coverage, not local cause/restoration detail for one customer premise.
- PowerOutage reports coverage figures on its public pages: 96% US, 95% Canadian, and 89% UK coverage.
- PowerOutage's public changelog says the 2025 rewrite rebuilt maps using D3.js and MapLibre GL, switched to TopoJSON for faster map loading, added 3D extrusion maps, and added historical/timeline visualization controls.

Product implications for pannes.ca:

- Hydro-Québec remains the closest benchmark for exact customer-facing service status, outage reporting, planned interruption workflows, and mobile/followed-address notifications.
- PowerOutage is the better benchmark for the proposed `Bilan par région` direction: province/national status first, region/provider rows, percentage/severity scales, provider drilldown, outage rankings, and dashboard/alert productization.
- pannes.ca should not try to become a generic multi-utility dashboard immediately. The stronger niche remains Hydro-Québec + Quebec-specific address/history/disclosure context.
- A useful hybrid direction is:
  - Hydro-like exact/current status framing where the data supports it.
  - PowerOutage-like province/region/MRC summary views for situational awareness.
  - pannes.ca-specific historical and access-to-information context where Hydro and PowerOutage public pages do not expose detail.
- For a regional dashboard, consider showing:
  - current customers/addresses out
  - active interruption count
  - affected percentage where denominator is available
  - latest Hydro source version and collection timestamp
  - region/MRC/provider rows
  - links to map and address search
  - historical/disclosure context as secondary expandable detail

Map stack comparison:

- At the time of this research, pannes.ca used Leaflet with raster/base tiles and GeoJSON overlays. That pre-`v0.4.0` implementation has since been replaced by MapLibre GL and the sheet interface.
- Leaflet is less ideal if pannes.ca evolves toward PowerOutage-style dashboard maps with many features, smooth choropleths, animated timelapse, vector-tile filtering, 3D extrusion, or GPU-rendered large datasets. Leaflet can be extended, but large overlay payloads and DOM/SVG/canvas layer management become the performance bottleneck.
- MapLibre GL JS is the strongest open-source candidate for the next major map iteration. It is WebGL/GPU-accelerated, renders vector tiles and MapLibre styles client-side, supports data-driven styling, and matches the direction PowerOutage publicly says it took for its rewrite. The tradeoff is higher implementation complexity: vector tile generation/serving, style JSON, feature-state handling, WebGL testing, and migration of current Leaflet UI glue.
- Apple MapKit JS is attractive for high-quality Apple Maps basemaps and a generous free daily limit, but it is a proprietary hosted map service with token setup, service-call quotas, less ecosystem flexibility for custom outage data workflows, and less obvious fit for open-source/provenance-oriented pannes.ca. It should not be the default for this project unless the product specifically needs Apple basemaps/look-and-feel.
- Google Maps JavaScript API is the strongest proprietary choice for consumer-grade basemaps, places/geocoding/autocomplete ecosystem, Street View, and broad user familiarity. The downside is pay-as-you-go billing, API key/billing dependency, license restrictions, and weaker alignment with an open-data/outage-research product that wants control over derived data, caching, and custom overlays.
- Recommended sequencing:
  1. Keep Leaflet while the main performance issue is payload size/context assembly rather than renderer capability.
  2. Build the `Bilan par région` and MRC/region aggregates in D1 first; renderer choice should follow the data model.
  3. If region/MRC maps, choropleths, or timelapse become central, prototype MapLibre with precomputed vector tiles or PMTiles/MBTiles-derived static tiles.
  4. Avoid Apple/Google as the primary outage overlay renderer unless a specific proprietary capability is worth the dependency and usage terms.

Sources checked:

- PowerOutage Canada: https://poweroutage.com/ca/
- PowerOutage Quebec: https://poweroutage.com/ca/province/quebec
- PowerOutage Hydro-Québec utility page: https://poweroutage.com/ca/utility/1297
- PowerOutage US: https://poweroutage.us/
- PowerOutage About: https://poweroutage.us/about
- PowerOutage Use Our Data: https://poweroutage.us/use-our-data
- Leaflet: https://leafletjs.com/
- MapLibre GL JS: https://maplibre.org/projects/gl-js/
- Apple MapKit JS: https://developer.apple.com/documentation/mapkitjs
- Apple Maps on the Web: https://developer.apple.com/maps/web/
- Google Maps JavaScript API usage and billing: https://developers.google.com/maps/documentation/javascript/usage-and-billing
- Google Maps Platform pricing: https://developers.google.com/maps/billing-and-pricing/pricing

## 2026-05-25: Leaflet versus deck.gl for pannes.ca maps

Question:

- Is deck.gl likely to be faster than Leaflet for pannes.ca's outage, planned-interruption, regional, and disclosure maps?

Findings:

- Leaflet is still the better default map shell for the current app shape. The official Leaflet site describes it as a small open-source library for mobile-friendly interactive maps, about 42 KB gzipped, with built-in tile layers, markers, popups, vector layers, GeoJSON, controls, and simple event handling. That matches pannes.ca's current HTMX/server-rendered model.
- deck.gl is not exactly a Leaflet replacement. Its docs describe it as a high-performance WebGPU/WebGL2 visualization framework for large datasets, mapping arrays or binary columns into layers such as icons, polygons, and text. It can run standalone or integrate with basemap providers including MapLibre, Google Maps, Mapbox, and ArcGIS.
- deck.gl is likely faster when the bottleneck is client-side rendering of many features: tens or hundreds of thousands of points, dense paths, animated trips/timelines, heatmaps, H3/quadbin aggregations, 3D extrusions, GPU filtering, or interactive picking/highlighting across large layers.
- deck.gl is not likely to fix the current pannes.ca bottlenecks by itself if the main cost is still:
  - generating/querying map payloads
  - transferring large GeoJSON/HTML payloads
  - parsing too much disclosure/context JSON
  - geocoding or D1/API round trips
  - rendering a modest number of polygons/markers
- For the then-current production map scale recorded earlier, a trimmed `/search-map` response had roughly 56 map items and about 155 KB of HTML. Leaflet was fine at that scale; switching to deck.gl would have added integration complexity without a clear speed win.
- deck.gl becomes more interesting for the planned regional dashboard if we move from a handful of address/search overlays to province-wide analytical layers:
  - choropleths by region/MRC/municipality
  - dense current + historical outage point clouds
  - timeline playback across many snapshots
  - heatmaps or H3/quadbin outage density
  - smooth hover/pick interactions over many geometries
  - visual comparisons between current, planned, previous, and disclosure layers
- The cleanest open-source stack for that future is probably MapLibre + deck.gl, not Leaflet + deck.gl. deck.gl can be used with Leaflet through `@deck.gl-community/leaflet`, but that module is community maintained and explicitly warns that it may not have timely maintainers. For a core production renderer, MapLibre + deck.gl is a better-supported path.
- A middle path is possible:
  - keep Leaflet for the address-first search map at that stage
  - build a separate experimental analytical/regional map route with MapLibre + deck.gl
  - feed that route precomputed D1/R2-backed region/MRC aggregates or vector/PMTiles-style payloads
  - compare browser render time, payload size, mobile behavior, and interaction quality before replacing the existing Leaflet map

Recommendation:

- Do not replace Leaflet with deck.gl now.
- First build the regional/MRC aggregate data model and compact endpoints.
- If the regional dashboard needs dense analytical visualization, prototype a separate MapLibre + deck.gl route.
- Treat deck.gl as a high-scale visualization layer for future analytical maps, not as a general cure for current page/search performance.

Sources checked:

- Leaflet: https://leafletjs.com/
- deck.gl introduction: https://deck.gl/docs
- deck.gl home: https://deck.gl/
- deck.gl standalone usage: https://deck.gl/docs/get-started/using-standalone
- deck.gl with MapLibre: https://deck.gl/docs/developer-guide/base-maps/using-with-maplibre
- deck.gl community Leaflet module: https://visgl.github.io/deck.gl-community/docs/modules/leaflet

## Sources

- 2026-05-19 production data correctness check:
  - Hydro `bisversion` advanced from `20260519193013` to `20260519200020` during the check window.
  - D1 contained the reported Saint-Léonard outage as current in `current_outage_records` at `bis:20260519193013:11`: 32 customers, start `2026-05-19 17:15:50`, centroid `45.58103774498223,-73.58801191553057`.
  - The next Hydro/D1 version removed that record from current outages, and D1 retained it in `resolved_events` with first seen `2026-05-19T21:37:58.083Z`, last seen `2026-05-19T23:37:57.043Z`, and source versions `20260519173004,20260519180011,20260519183018,20260519190006,20260519193013`.
  - Root cause for the stale pannes.ca home/sidebar current feed: the Flask container cached `_current_operational_map_layers` for the container lifetime. Production D1 was current, but the long-lived container could keep serving old context until restart/sleep. Fix: bypass this cache when production durable URLs are configured.
  - Operational caveat: changing the Cloudflare Container Durable Object name from `web` to force a fresh instance caused the new container to fail readiness checks and return HTTP 500. The route was rolled back to the known-good `web` instance. Future deploy work should include a safer container restart/rollout procedure before relying on forced instance-name changes.
  - 2026-07-02 `v0.3.1` deployment caveat: `npx wrangler deploy` registered new Worker versions but initially left production serving the stale `d6abddee` container image because Docker/Wrangler reused a cached image digest and then treated the container app as having no changes. The successful rollout used an isolated Docker config under `/tmp/pannes-docker-config`, symlinked the normal Docker `cli-plugins` and `buildx` directories into it, removed the temp config's `credsStore` setting to avoid the macOS credential-helper hang, cleared Docker buildx cache, then reran `env DOCKER_CONFIG=/tmp/pannes-docker-config npx wrangler deploy --containers-rollout immediate --tag v0.3.1 --message "Release v0.3.1"`. The successful Worker version was `6c95e2bf-9f6a-4bb1-a32a-74fb5526d8fa`; the deployed container image was `pannes-historiques-pannescontainer:6c95e2bf`; `/service-worker.js` then served `pannes-historiques-v0.3.1-web-quality-foundation` and `/sitemap.xml` returned `200`.

- [Hydro-Québec open data overview](https://www.hydroquebec.com/documents-donnees/donnees-ouvertes/)
- [Ongoing outages and planned service interruptions dataset](https://donnees.hydroquebec.com/explore/dataset/pannes-interruptions/?flg=en-us)
- [French API description for outages dataset](https://donnees.hydroquebec.com/explore/dataset/pannes-interruptions/information/?flg=fr-fr)
- [French page for outages/interruption open data](https://www.hydroquebec.com/documents-donnees/donnees-ouvertes/pannes-interruptions.html)
- [Hydro-Québec organization page on Données Québec](https://donneesquebec.ca/recherche/organization/about/hydro-quebec)
- [Hydro-Québec open datasets listing on Données Québec](https://www.donneesquebec.ca/recherche/dataset/?inv_access_level=open&organization=hydro-quebec)
- [Past outage information form](https://www.hydroquebec.com/sefco2016/contact-us/past-outage.html)
- [Open data contact form](https://www.hydroquebec.com/sefco2016/en/open-data-contact-us.html)
- [Access to information section](https://www.hydroquebec.com/documents-donnees/loi-sur-acces/)
- [Access request guidance](https://www.hydroquebec.com/documents-donnees/loi-sur-acces/demande-acces-document.html)
- [Access request form](https://www.hydroquebec.com/sefco2016/nous-joindre/acces-document.html)
- [Outages FAQ](https://www.hydroquebec.com/poweroutages/understand-and-prevent/faq.html)
- [Hydro-Québec responses to access-to-information requests](https://www.hydroquebec.com/documents-donnees/loi-sur-acces/diffusion-informations/reponses-acces-information.html)
- [DAI-2025-0275 Outremont row-level outage document](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2025-0275-document.pdf)
- [DAI-2026-0042 row-level outage document for Sheenboro, Chichester, Allumettes, and Waltham](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2026-0042-document.pdf)
- [DAI-2025-0333 Saint-Félix-de-Kingsey row-level outage document](https://www.hydroquebec.com/data/loi-sur-acces/pdf/DAI-2025-0333-document.pdf)
- [DAI-2022-0386 Côte Saint-Luc XLSX outage extract](https://www.hydroquebec.com/data/loi-sur-acces/xls/dai-2022-0386-document.xlsx)
- [DAI-2024-0012 regional outage metrics, 2019-2023](https://www.hydroquebec.com/data/loi-sur-acces/pdf/dai-2024-0012-document-1.pdf)
- [DAI-2024-0237 long outages over 8 hours by administrative region](https://www.hydroquebec.com/data/loi-sur-acces/pdf/dai-2024-0237-document.pdf)
- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [Cloudflare D1 Workers Binding API](https://developers.cloudflare.com/d1/worker-api/)
- [Cloudflare D1 REST query API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/)
- [Docker Desktop license agreement](https://docs.docker.com/subscription/desktop-license/)
# v0.4.3 Runtime And Cost Decision (2026-07-15)

- Observed: current public durable APIs already read D1/R2 in the Worker, while the Flask/Jinja shell, `/sheet`, autocomplete, and static assets still pass through the container.
- Decision: retain the hybrid renderer for now. Runtime headers distinguish `worker-d1` from `container`, and the next production smoke/analytics window should identify whether shell wakeups justify a static or Worker-rendered migration.
- Guardrail: `PANNES_LOW_COST_MODE=1` prevents container wakeups and leaves durable APIs available. Browser-shell routes return `503`; this is an operational kill switch, not a claim of an equivalent static UI.
- Operations: `/api/ops/cost-health` is private and reports the container's live state, latest ingestion, archive materialization, D1 table counts, and optional dashboard-refreshed D1/R2 size estimates.

## v0.4.3 Navigation Cleanup Deployment (2026-07-17)

- Deployed Worker version `9ddad2ec-ea03-4b4a-80d2-7bee40ddfa92` and container image `pannes-historiques-pannescontainer:9ddad2ec`.
- Production probes returned `200` for `/healthz`, `/?lang=fr`, `/sheet?lang=en&domain=archive`, and both stale Leaflet compatibility URLs. The CSS and JS tombstones used `Cache-Control: no-store`; the JS body unregisters service workers and reloads once.
- `/favicon.ico` returned `302` to `/static/favicon.svg`; `/wp-login.php` returned a plain Worker-edge `404`, without container runtime headers.
- Focused regression checks passed: 88 Python tests across `tests/test_web.py` and `tests/test_services.py`, plus 41 Node unit tests and Biome checks. Follow up after 24 hours with Cloudflare analytics for `/sheet` errors and stale-asset/scanner traffic.
