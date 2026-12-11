# ADR 0009: Share Exact Hydro Geometry Payloads In D1

- Status: Accepted
- Recorded: 2026-12-11
- Amends: [ADR 0005](0005-d1-archive-retention-and-compaction.md)'s physical compaction mechanism; its source preservation and operational retention rules remain in force.

## Context

Production D1 reached 4.727 GB. A restored private checkpoint attributes 3.423 GB, including indexes, to Hydro geometry observations and 1.004 GB to municipal bins. The 2,799,659 geometry observations contain only 56,521 distinct exact GeoJSON/raw-coordinate pairs, totaling 49.8 MB of unique text. Most geometry text is repeated across source versions. Moving that small unique working set to R2 adds cross-store reads/writes without providing most of the deduplication saving.

The local shared-D1 prototype occupies 2.227 GB for the whole restored database, versus 4.584 GB before sharing, with exact parity across every geometry field. The user selected shared geometry in D1 and authorized compatibility/rollback verification followed by lossless production migration.

## Decision

Store immutable exact `(geometry_geojson, raw_coordinates)` pairs once in `hydro_geometry_payloads`, using BINARY text equality and a database-local integer primary key. Keep every observation, existing ID, source/version/polygon identity, name, bounds, centroid and timestamp in `hydro_polygon_observations`, referencing the payload through an enforced foreign key. Preserve coordinate precision, formatting and both original text representations. The integer reference is not a new public event identity or a portable content hash.

Retain the fourteen-column `hydro_polygon_geometries` interface as a view with INSERT/UPDATE/DELETE triggers. Existing source/version, bounds and archive-cursor indexes move to the observation table. Existing ingestion uses INSERT OR REPLACE and returns feature counts independently of SQL `changes()`; changed trigger counts are not a compatible replacement for that contract. Do not reapply historical table/index migrations to this view.

Use an additive, bounded, resumable migration with database-side forward mirroring and a captured rowid high-water mark. Verify exact fields inside each copy transaction. Atomically replace the reader interface and retain the original table with reverse mirroring until read/write verification passes. Only then reclaim the duplicate physical table. This removes duplicate representation, not archive observations. A rollback after reclamation reconstructs the original table from current shared data, mirroring new writes during reconstruction. It must not restore an older checkpoint over newer ingestion.

Raw R2 objects, provenance, all municipal assignment rows and their derived values, resolved events, snapshot metadata, public lookbacks and counting semantics are unchanged. No automatic payload garbage collection or archive expiry is introduced. Bounded operational/private-state policies remain unchanged.

## Consequences

- Sharing provides substantial headroom without new R2 retrieval or a Worker/container rollout.
- Geometry reads add an indexed integer lookup; expensive completeness/count queries still need measured optimization separately. Local timings are not a production latency guarantee.
- Schema lifecycle and backup tooling must support views and triggers. A disposable D1 round trip demonstrated that the native exporter places view triggers before the view; restore ordering must create tables/data, then views, then triggers. Use the tested streaming restore-order tool, not an unchanged dump replay.
- During migration and rollback there must be room for both representations. Do not run two operators against the same migration state. Keep a private verified checkpoint, recovery bookmark and durable migration evidence.
- Storage growth continues through observation metadata and municipal bins. Measure post-cutover growth and review the 3.5/4 GB thresholds; a one-time reduction does not settle long-term retention.

## Reconsider When

Unique payloads become materially larger, indexed reads regress, metadata/bin growth again threatens the thresholds, or measured cold-query behavior justifies R2 partitioning. Do not simplify geometry or discard observations merely to improve compression.
