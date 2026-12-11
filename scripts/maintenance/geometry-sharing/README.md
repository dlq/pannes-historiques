# Shared geometry migration (schema generation 1)

This is an operator-driven, staged migration, not a file to pass to the generic
D1 migration runner. It works against an existing database with migrations
0007 and 0013. SQL schema objects and `geometry_sharing_migration` record its
state; historical numbered migrations must not be reapplied to the resulting view.
See ADR 0009 and the storage plan for preservation requirements.

## Preconditions

Explicit authorization for the target database; verified private full checkpoint
and local restore; current Time Travel bookmark; successful disposable D1
compatibility/export/restore/rollback probe; full-checkpoint migration and rollback
rehearsal; sufficient peak space for the original and shared representation.
Record dated sizes, counts and application health. Do not copy private checkpoints
to the raw source bucket or Git. Keep directories 0700 and checkpoint files 0600.

## Forward migration

Use `uv run python -m scripts.maintenance.shared_geometry_migrate` with
`--account ACCOUNT --database UUID ACTION`. It obtains the existing Wrangler token
in memory, never prints credentials, and emits only aggregate progress. Run one
operator at a time. The CLI defaults to 5,000 rowid positions per transaction and
pauses 0.2 seconds; reduce the chunk or increase the pause if database latency rises.

1. `stage`: atomically create payload/observation tables, indexes, state and forward
   mirror triggers; capture the original rowid high-water mark. Existing readers
   and ingestion continue on the original table.
2. `copy`: resumable bounded transactions populate both tables, check exact field
   parity and advance the checkpoint together. New/replaced/updated/deleted rows
   are mirrored by the database. On a network error, stop and inspect state; rerun
   `copy` rather than restarting `stage`. A failed batch changes no progress.
3. `verify`: exact indexed comparisons plus counts. Compare query plans and source,
   cursor and geometry reads. Do not cut over on any unexplained difference.
4. `cutover`: one atomic batch replaces the table name with the compatible view,
   retaining `hydro_polygon_geometries_legacy` and reverse mirror triggers.
5. Verify real reader responses and a successful scheduled ingestion, Archive
   summary parity, health, representative query plans and row-read/runtime costs.
6. `reclaim`: repeats exhaustive parity, then atomically drops reverse mirrors and
   the redundant original table. This is the production storage reduction. Capture
   D1-reported size and a fresh recovery bookmark. D1 has no supported VACUUM here.

A large table drop can return a D1 storage reset/timeout after it has committed.
The command checks tiny state/schema reads before treating that response as failure;
if recovery reads are unavailable, stop and inspect after recovery. The `reclaimed`
phase plus absent legacy table/reverse mirrors establishes completion. Rerunning
`reclaim` in that confirmed state exits without writes. Never retry destructive SQL
solely because a response timed out. Prefer bounded reclamation in future large
compactions; the small synthetic probe did not establish large-drop timing.

Never manually set the progress cursor to skip a failed batch. A validation error
leaves the authoritative representation available. Avoid broad retry loops that
hide a structural SQL failure or continue database overload.

## Rollback

Before cutover, stop copying: the original table still owns reads and writes. Keep
the shadow tables for diagnosis; discard them only through an explicitly reviewed
cleanup that first removes forward triggers.

After cutover, including after reclamation:

1. `rollback-start`: create a new full legacy table with its indexes, capture a
   shared-observation high-water mark and mirror current writes into it.
2. `rollback-copy`: bounded/resumable reconstruction from exact shared payloads.
3. `rollback-finish`: exhaustive exact field/count comparison, then atomic interface
   switch back to the reconstructed physical table; remove shared structures.

This preserves ingestion after the original backup and during rollback. It does
not overwrite current data with the old checkpoint. Rebuilt index names have a
`_rollback` suffix; column/query semantics remain the same. Diagnose a parity
failure before proceeding; do not delete either representation to bypass it.

## Export restoration

D1's native SQL export can emit a view's trigger before the view. Also, triggers
must not fire while restoring already-materialized table rows. Prepare the private
export with the streaming helper:

```sh
uv run python -m scripts.maintenance.d1_restore_order /private/path/database.sql /private/path/restore-ordered.sql
```

It preserves the source, creates output exclusively as 0600, streams table/data
statements and places view definitions before triggers at the end. Use an isolated
database for the first restore; verify integrity, foreign keys, counts, geometry
reads and a legacy INSERT OR REPLACE. The helper does not execute SQL or authorize
uploading sensitive backups. Keep all credential/signed download URLs out of logs.
