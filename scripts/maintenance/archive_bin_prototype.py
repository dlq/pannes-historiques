"""Local-only archive-bin metadata prototypes; not a production migration runner.

Compare all-label sharing with cold-field sharing, preserving exact historical
labels and existing UPSERT semantics. Rehearse rollback with concurrent writes.
"""

from __future__ import annotations

import argparse
import json
import re
from contextlib import closing
from datetime import UTC, date, datetime
from pathlib import Path

from scripts.maintenance.archive_bin_audit import (
    BENCHMARK_DATE,
    CANDIDATES,
    TABLE,
    allocations,
    archive_queries,
    benchmark,
    fingerprint,
    private_database,
)

COLUMNS = (
    "id hydro_polygon_id source_type source_version polygon_id territory_id assignment_type "
    "territory_code territory_name designation mrc_code mrc_name region_code region_name "
    "centroid_lon centroid_lat first_seen_at last_seen_at event_count max_customers "
    "latest_start_time latest_end_time updated_at"
).split()
VARIANTS = {
    "all_labels": "territory_code territory_name designation mrc_code mrc_name region_code region_name".split(),
    "cold_fields": "territory_code mrc_code mrc_name region_code region_name".split(),
}
CATALOG = "archive_bin_metadata"
METRICS = (
    "last_seen_at event_count max_customers latest_start_time latest_end_time updated_at".split()
)


def projection(fields: list[str], *, bin_alias: str = "b", metadata_alias: str = "m") -> str:
    return ",".join(
        f"{metadata_alias if column in fields else bin_alias}.{column}" for column in COLUMNS
    )


def joined(fields: list[str], table: str = TABLE) -> str:
    return f"{table} b JOIN {CATALOG} m ON m.metadata_id=b.metadata_id"


def column_sql(info) -> str:
    _position, name, kind, required, default, primary = info
    sql = name + " " + kind
    if primary:
        sql += " PRIMARY KEY"
    if required:
        sql += " NOT NULL"
    if default is not None:
        sql += " DEFAULT " + default
    return sql


def create_prototype(db, source: str, fields: list[str], removed=()) -> dict:
    """source must be the attached read-only checkpoint schema."""
    columns = db.execute(f"PRAGMA {source}.table_info({TABLE})").fetchall()
    if [row[1] for row in columns] != COLUMNS:
        raise ValueError("Unexpected legacy bin columns; do not infer a conversion")
    admin = db.execute(
        f"SELECT sql FROM {source}.sqlite_schema WHERE name='admin_territories'"
    ).fetchone()[0]
    db.execute(admin)
    db.execute(f"INSERT INTO admin_territories SELECT * FROM {source}.admin_territories")
    for (sql,) in db.execute(
        f"SELECT sql FROM {source}.sqlite_schema WHERE type='index' AND tbl_name='admin_territories' AND sql IS NOT NULL"
    ).fetchall():
        db.execute(sql)
    metadata_columns = [column_sql(row) for row in columns if row[1] in fields]
    key = "json_array(" + ",".join(fields) + ")"
    db.execute(
        f"CREATE TABLE {CATALOG}(metadata_id INTEGER PRIMARY KEY,metadata_key TEXT NOT NULL UNIQUE,format_version INTEGER NOT NULL DEFAULT 1 CHECK(format_version=1),"
        + ",".join(metadata_columns)
        + f",CHECK(metadata_key={key}))"
    )
    db.execute(
        f"CREATE TRIGGER archive_bin_metadata_immutable BEFORE UPDATE ON {CATALOG} BEGIN SELECT RAISE(ABORT,'immutable bin metadata'); END"
    )
    core = [column_sql(row) for row in columns if row[1] not in fields]
    db.execute(
        f"CREATE TABLE {TABLE}("
        + ",".join(core)
        + f",metadata_id INTEGER NOT NULL REFERENCES {CATALOG}(metadata_id),FOREIGN KEY(territory_id) REFERENCES admin_territories(territory_id),CHECK(assignment_type IN ('primary','overlap')))"
    )
    indexes = dict(
        db.execute(
            f"SELECT name,sql FROM {source}.sqlite_schema WHERE type='index' AND tbl_name='{TABLE}' AND sql IS NOT NULL"
        )
    )
    return {name: sql for name, sql in indexes.items() if name not in removed}


def upsert_statements(row: tuple, fields: list[str]) -> list[tuple[str, tuple]]:
    values = dict(zip(COLUMNS, row, strict=True))
    metadata = tuple(values[field] for field in fields)
    if any(value is not None and not isinstance(value, str) for value in metadata):
        raise ValueError("Historical metadata must retain exact strings/nulls")
    marks = ",".join("?" for _ in fields)
    core = [column for column in COLUMNS if column not in fields]
    return [
        (
            f"INSERT OR IGNORE INTO {CATALOG}(metadata_key,{','.join(fields)}) VALUES(json_array({marks}),{marks})",
            metadata + metadata,
        ),
        (
            f"INSERT INTO {TABLE}({','.join(core)},metadata_id) VALUES("
            + ",".join("?" for _ in core)
            + f",(SELECT metadata_id FROM {CATALOG} WHERE metadata_key=json_array({marks}))) ON CONFLICT(id) DO UPDATE SET "
            + ",".join(f"{column}=excluded.{column}" for column in METRICS),
            tuple(values[column] for column in core) + metadata,
        ),
    ]


def upsert(db, row: tuple, fields: list[str]) -> None:
    with db:
        for sql, params in upsert_statements(row, fields):
            db.execute(sql, params)


def adapt_read(sql: str, fields: list[str]) -> str:
    referenced = [field for field in fields if re.search(rf"\b{field}\b", sql)]
    if not referenced:
        return sql
    # Ranked territory readers now aggregate before joining display geometry.
    # Adapt only that inner bin reader; outer b labels are already projected.
    ranked = re.search(r"FROM \((.*?)\n\s*\) b\s+LEFT JOIN admin_territories", sql, re.S)
    if ranked:
        inner = adapt_read(ranked.group(1), fields)
        return sql[: ranked.start(1)] + inner + sql[ranked.end(1) :]
    # Only the outer b row needs labels; keep the correlated newer lookup and
    # explicit latest_dedupe hint on their physical indexed assignment table.
    pattern = rf"\bFROM\s+{TABLE}\s+(?:AS\s+)?b\b(?:\s+INDEXED\s+BY\s+\w+)?"
    if re.search(pattern, sql):
        sql = re.sub(
            pattern,
            lambda match: match.group() + f" JOIN {CATALOG} m ON m.metadata_id=b.metadata_id",
            sql,
            count=1,
        )
    else:
        sql = sql.replace(
            f"FROM {TABLE}", f"FROM {TABLE} b JOIN {CATALOG} m ON m.metadata_id=b.metadata_id", 1
        )
    for field in referenced:
        sql = re.sub(rf"\bb\.{field}\b", f"m.{field}", sql)
        sql = re.sub(rf"(?<![.\w]){field}\b", f"m.{field}", sql)
    return sql


def copy_rows(db, fields: list[str], *, chunk: int = 5000) -> int:
    positions = [COLUMNS.index(field) for field in fields]
    core_positions = [i for i, column in enumerate(COLUMNS) if column not in fields]
    metadata_ids, batch = {}, []
    count = 0
    for row in db.execute(f"SELECT * FROM checkpoint.{TABLE} ORDER BY rowid"):
        metadata = tuple(row[i] for i in positions)
        if metadata not in metadata_ids:
            if len(metadata_ids) >= 100_000:
                raise ValueError("Metadata memory budget exceeded")
            marks = ",".join("?" for _ in fields)
            identifier = db.execute(
                f"INSERT INTO {CATALOG}(metadata_key,{','.join(fields)}) VALUES(json_array({marks}),{marks})",
                metadata + metadata,
            ).lastrowid
            metadata_ids[metadata] = identifier
        batch.append(tuple(row[i] for i in core_positions) + (metadata_ids[metadata],))
        count += 1
        if len(batch) >= chunk:
            db.executemany(
                f"INSERT INTO {TABLE} VALUES(" + ",".join("?" for _ in batch[0]) + ")", batch
            )
            batch.clear()
            db.commit()
    if batch:
        db.executemany(
            f"INSERT INTO {TABLE} VALUES(" + ",".join("?" for _ in batch[0]) + ")", batch
        )
    db.commit()
    return count


def verify_source(db, fields: list[str]) -> int:
    equality = " AND ".join(
        f"{'m' if column in fields else 'b'}.{column} IS a.{column}" for column in COLUMNS
    )
    if db.execute(
        f"SELECT 1 FROM checkpoint.{TABLE} a WHERE NOT EXISTS (SELECT 1 FROM {joined(fields)} WHERE b.id=a.id AND {equality}) LIMIT 1"
    ).fetchone():
        raise ValueError("Exact legacy-field parity failed")
    original = db.execute(f"SELECT COUNT(*) FROM checkpoint.{TABLE}").fetchone()[0]
    current = db.execute(f"SELECT COUNT(*) FROM {TABLE}").fetchone()[0]
    if original != current or db.execute("PRAGMA foreign_key_check").fetchall():
        raise ValueError("Prototype count/reference parity failed")
    return current


def rollback_rehearsal(db, fields: list[str], *, chunk=5000, during_copy=None) -> dict:
    """Reconstruct from CURRENT shared rows, mirroring writes during the copy.

    Local-only schema switch. Production would require a separately reviewed
    rollout and bounded cleanup, not this offline DROP/rebuild sequence.
    """
    target = TABLE + "_rollback"
    legacy_sql = db.execute(
        f"SELECT sql FROM checkpoint.sqlite_schema WHERE name='{TABLE}'"
    ).fetchone()[0]
    definitions = list(
        db.execute(
            f"SELECT name,sql FROM checkpoint.sqlite_schema WHERE type='index' AND tbl_name='{TABLE}' AND sql IS NOT NULL"
        )
    )
    db.execute(legacy_sql.replace(TABLE, target, 1))
    select = f"SELECT {projection(fields)} FROM {joined(fields)} WHERE b.id=NEW.id"
    for action in ("INSERT", "UPDATE", "DELETE"):
        body = f"DELETE FROM {target} WHERE id=OLD.id;" if action != "INSERT" else ""
        if action != "DELETE":
            body += f"INSERT OR REPLACE INTO {target} {select};"
        db.execute(
            f"CREATE TRIGGER bin_rollback_{action.lower()} AFTER {action} ON {TABLE} BEGIN {body} END"
        )
    maximum = db.execute(f"SELECT COALESCE(MAX(rowid),0) FROM {TABLE}").fetchone()[0]
    db.commit()
    for low in range(0, maximum, chunk):
        db.execute(
            f"INSERT OR REPLACE INTO {target} SELECT {projection(fields)} FROM {joined(fields)} WHERE b.rowid>? AND b.rowid<=?",
            (low, low + chunk),
        )
        db.commit()
        if low == 0 and during_copy:
            during_copy(db)
    expected_hash = fingerprint(
        db.execute(f"SELECT {projection(fields)} FROM {joined(fields)} ORDER BY b.id")
    )
    reconstructed_hash = fingerprint(db.execute(f"SELECT * FROM {target} ORDER BY id"))
    if expected_hash != reconstructed_hash:
        raise ValueError("Rollback failed to retain current observations/writes")
    db.execute("BEGIN")
    for action in ("insert", "update", "delete"):
        db.execute(f"DROP TRIGGER bin_rollback_{action}")
    db.execute(f"DROP TABLE {TABLE}")
    db.execute(f"ALTER TABLE {target} RENAME TO {TABLE}")
    for _name, sql in definitions:
        db.execute(sql)
    db.execute(f"DROP TABLE {CATALOG}")
    db.commit()
    if (
        db.execute("PRAGMA quick_check").fetchall() != [("ok",)]
        or db.execute("PRAGMA foreign_key_check").fetchall()
    ):
        raise ValueError("Rollback integrity check failed")
    return {
        "rows": db.execute(f"SELECT COUNT(*) FROM {TABLE}").fetchone()[0],
        "current_data_sha256": expected_hash,
        "exact_reconstruction": True,
    }


def prototype(
    checkpoint: Path, directory: Path, variant: str, *, repetitions=3, as_of: date = BENCHMARK_DATE
) -> dict:
    fields = VARIANTS[variant]
    directory.mkdir(mode=0o700, exist_ok=True)
    if directory.stat().st_mode & 0o077:
        raise ValueError("Prototype directory must be private (0700)")
    db = private_database(directory / f"{variant}-rehearsal.sqlite")
    try:
        db.execute(
            "ATTACH DATABASE ? AS checkpoint",
            (checkpoint.resolve(strict=True).as_uri() + "?mode=ro",),
        )
        indexes = create_prototype(db, "checkpoint", fields, removed=CANDIDATES)
        count = copy_rows(db, fields)
        for sql in indexes.values():
            db.execute(sql)
        db.execute(f"ANALYZE {TABLE}")
        db.commit()
        if verify_source(db, fields) != count:
            raise ValueError("Copied row count differs from verified source")
        db.execute("VACUUM")
        queries = archive_queries(db, as_of=as_of)
        adapted = {
            label: (adapt_read(sql, fields), params) for label, (sql, params) in queries.items()
        }
        # Compare against the read-only checkpoint with original Worker SQL.
        baseline = {}
        for label, (sql, params) in queries.items():
            original = sql.replace(f"FROM {TABLE}", f"FROM checkpoint.{TABLE}")
            original = original.replace(
                "JOIN admin_territories", "JOIN checkpoint.admin_territories"
            )
            rows = db.execute(original, params).fetchall()
            baseline[label] = {"sha256": fingerprint(rows)}
        measurements = benchmark(db, adapted, repetitions=repetitions, expected=baseline)
        initial_hash = fingerprint(
            db.execute(f"SELECT {projection(fields)} FROM {joined(fields)} ORDER BY b.id")
        )
        allocation = allocations(db)
        report = {
            "generated_at": datetime.now(UTC).isoformat(),
            "benchmark_as_of": as_of.isoformat(),
            "scope": "local-only prototype; no production writes",
            "variant": variant,
            "shared_fields": fields,
            "removed_indexes": CANDIDATES,
            "rows": count,
            "unique_metadata_versions": db.execute(f"SELECT COUNT(*) FROM {CATALOG}").fetchone()[0],
            "initial_data_sha256": initial_hash,
            "allocations": allocation,
            "allocated_bytes": sum(allocation.values()),
            "queries": measurements,
            "requires_reader_changes": [
                label for label in queries if adapted[label][0] != queries[label][0]
            ],
            "requires_writer_change": True,
        }
        # Preserve the measured candidate before synthetic writes/rollback.
        with closing(private_database(directory / f"{variant}-shared.sqlite")) as snapshot:
            db.backup(snapshot)
        sample = tuple(
            db.execute(
                f"SELECT {projection(fields)} FROM {joined(fields)} ORDER BY b.id LIMIT 1"
            ).fetchone()
        )

        def new_writes(connection):
            replacement = list(sample)
            replacement[COLUMNS.index("event_count")] += 2
            replacement[COLUMNS.index("updated_at")] = "2026-12-11T23:00:00Z"
            # Incoming renamed labels must NOT rewrite the initial snapshot on conflict.
            replacement[COLUMNS.index("territory_name")] = "Synthetic incoming renamed label"
            upsert(connection, tuple(replacement), fields)
            fresh = list(sample)
            fresh[0] = "prototype-new-during-rollback"
            fresh[1] = "prototype-polygon-during-rollback"
            fresh[COLUMNS.index("territory_name")] = "Synthetic historical label"
            upsert(connection, tuple(fresh), fields)

        report["rollback"] = rollback_rehearsal(db, fields, during_copy=new_writes)
        if report["rollback"]["rows"] != count + 1:
            raise ValueError("Rollback did not retain the new observation")
        if (
            db.execute(f"SELECT territory_name FROM {TABLE} WHERE id=?", (sample[0],)).fetchone()[0]
            != sample[COLUMNS.index("territory_name")]
        ):
            raise ValueError("UPSERT changed the original historical label")
        report["historical_label_preserved_on_conflict"] = True
        report["restored_reader_queries"] = benchmark(db, queries, repetitions=repetitions)
        with (directory / f"{variant}.json").open("x") as output:
            json.dump(report, output, indent=2)
            output.write("\n")
        return report
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--variant", choices=VARIANTS, required=True)
    parser.add_argument("--as-of", type=date.fromisoformat, default=BENCHMARK_DATE)
    args = parser.parse_args()
    report = prototype(args.checkpoint, args.directory, args.variant, as_of=args.as_of)
    print(
        json.dumps(
            {
                key: report[key]
                for key in (
                    "variant",
                    "rows",
                    "unique_metadata_versions",
                    "allocated_bytes",
                    "requires_reader_changes",
                    "rollback",
                )
            }
        )
    )


if __name__ == "__main__":
    main()
