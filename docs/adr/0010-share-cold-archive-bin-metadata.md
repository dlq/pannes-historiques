# ADR 0010: Share Cold Archive Bin Metadata

- Status: Accepted
- Recorded: 2026-12-11
- Amends: ADR 0005's physical storage strategy; source preservation and operational retention stay unchanged.

## Context

The verified bin audit identifies two overlapping indexes (about 86 MB) and repeated historical territory/MRC/region metadata. Five-field sharing plus index cleanup saves about 141 MB on the dated local checkpoint while retaining hot territory names/designation inline. The user selected this model and authorized coordinated deployment, rollback verification and lossless production migration.

## Decision

Store exact immutable `(territory_code, mrc_code, mrc_name, region_code, region_name)` tuples in `archive_bin_metadata`. Keep every bin identity, polygon/source/version link, territory assignment, hot name/designation, centroid, metric and timestamp in physical indexed `archive_bin_assignments_v1`. Version-1 keys use SQLite `json_array`; null, empty text and Unicode spellings stay distinct. Retain six explicit indexes, including the unique constraint index; omit the polygon-only and primary-time indexes covered by existing leading keys.

Publish the active backend through the existing build-state key `archive_bin_schema`: `inline-v1`, `shared-v1`, or `rollback-v1`. `src/archive-bin-storage.js` maps known SQL table/index identifiers outside literals/comments and preserves original statements and bound values. Both Worker and maintenance CLI support these generations before publication. Shared writes use a dedicated 23-column INSERT view whose trigger inserts/finds metadata and performs the exact original six-field metric/time UPSERT in one SQLite statement. Readers stay on physical indexed tables; the original UPSERT is not sent to a view.

A database-side guard aborts stale-generation writes. The prepared runtime reloads the generation and retries only that rejected operation with its original parameters. Ordinary failures are not broadly retried by this adapter. This closes the in-flight writer race at publication without losing assignment inputs.

Use additive tables, forward mirroring and bounded rowid batches with exact field checks. Bulk-build inactive nonunique reader indexes before publication to avoid insertion packing overhead, retaining uniqueness throughout. After full parity, atomically publish the shared generation. Validate actual scheduled ingestion and reader products before removing forward mirrors and draining only the redundant old physical representation in bounded transactions. Keep stale-writer guards until the empty old table is removed. Raw R2 inputs, geometry observations/payloads, resolved events, snapshots, existing bin semantics and public summary/history windows are unchanged.

Rollback reconstructs the complete current 23-field representation in `archive_bin_rollback_v1`, with reverse mirrors during copying and its own prebuilt index namespace. Publish `rollback-v1` atomically after parity; stale shared writers then reload and retry. Do not restore an old checkpoint over newer ingestion or perform giant production DROP/rebuild transactions. Retain recovery representations until separately reviewed bounded cleanup.

## Consequences

- Only five cold fields require catalog references; normal reader projections need no extra metadata join.
- The backend/index namespace can switch atomically without renaming or rebuilding live indexes at cutover.
- The stored generation is part of runtime compatibility. Older Worker/CLI code must not be used after migration.
- Backup restores must include explicit index/trigger definitions: the filtered D1 export observed during this work omitted explicit indexes, so the affected-table checkpoint is supplemented with separately captured schema and a verified restore.
- This modest saving does not establish the broader plan's proposed 90-day headroom; live growth remains an operational follow-up.

## Reconsider When

Measured growth again threatens storage thresholds, metadata cardinality changes materially, query/write amplification regresses, or a versioned cold partition model provides a larger verified gain.
