"""Versioned, bounded D1 bin migration and rollback; requires operator authorization.

Runtime must support src/archive-bin-storage.js before publishing a generation.
Original checkpoints and all source/archive information must remain recoverable.
"""

from __future__ import annotations

import argparse
import json
import time

from scripts.maintenance.archive_bin_prototype import COLUMNS, METRICS, VARIANTS
from scripts.maintenance.shared_geometry_migrate import Remote

LEGACY = "previous_outage_territory_bins"
SHARED = "archive_bin_assignments_v1"
ROLLBACK = "archive_bin_rollback_v1"
CATALOG = "archive_bin_metadata"
KEY = "archive_bin_schema"
FIELDS = VARIANTS["cold_fields"]
CORE = [column for column in COLUMNS if column not in FIELDS]
CONTROL = "archive_bin_migration"


def literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def generation_sql(generation: str) -> str:
    return f"INSERT INTO municipal_archive_build_state(state_key,state_value,updated_at) VALUES('{KEY}','{generation}',strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(state_key) DO UPDATE SET state_value=excluded.state_value,updated_at=excluded.updated_at"


def projection(bin_alias="b", meta_alias="m") -> str:
    return ",".join(f"{meta_alias if c in FIELDS else bin_alias}.{c}" for c in COLUMNS)


def source_select(table=SHARED) -> str:
    return f"SELECT {projection()} FROM {table} b JOIN {CATALOG} m ON m.metadata_id=b.metadata_id"


def metadata_key(prefix: str) -> str:
    return "json_array(" + ",".join(prefix + "." + c for c in FIELDS) + ")"


def mirror_body(prefix: str, *, upsert=False) -> str:
    key = metadata_key(prefix)
    insert = f"INSERT INTO {CATALOG}(metadata_key,{','.join(FIELDS)}) SELECT {key},{','.join(prefix + '.' + c for c in FIELDS)} WHERE NOT EXISTS(SELECT 1 FROM {CATALOG} WHERE metadata_key={key});"
    values = ",".join(prefix + "." + c for c in CORE)
    insert += f"INSERT {'OR REPLACE ' if not upsert else ''}INTO {SHARED}({','.join(CORE)},metadata_id) VALUES({values},(SELECT metadata_id FROM {CATALOG} WHERE metadata_key={key}))"
    if upsert:
        insert += " ON CONFLICT(id) DO UPDATE SET " + ",".join(
            c + "=excluded." + c for c in METRICS
        )
    return insert + ";"


def schema_guard(table, expected_generation):
    return [
        f"CREATE TRIGGER bin_generation_{table}_{action.lower()} BEFORE {action} ON {table} WHEN (SELECT state_value FROM municipal_archive_build_state WHERE state_key='{KEY}')!='{expected_generation}' BEGIN SELECT RAISE(ABORT,'archive_bin_generation_changed'); END"
        for action in ("INSERT", "UPDATE")
    ]


def stage(db) -> None:
    columns = db.rows(f"PRAGMA table_info({LEGACY})")
    if [row["name"] for row in columns] != COLUMNS:
        raise ValueError("Unexpected legacy schema; stop rather than infer conversion")
    legacy_schema = db.rows(f"SELECT sql FROM sqlite_schema WHERE name='{LEGACY}'")[0]["sql"]
    indexes = db.rows(
        f"SELECT name,sql FROM sqlite_schema WHERE type='index' AND tbl_name='{LEGACY}' AND sql IS NOT NULL"
    )
    required = {
        "idx_previous_outage_territory_bins_" + suffix
        for suffix in (
            "unique",
            "territory",
            "assignment_polygon",
            "source_cursor",
            "largest",
            "latest_dedupe",
        )
    }
    if not required.issubset({index["name"] for index in indexes}):
        raise ValueError(
            "Required legacy bin indexes missing; restore the complete schema before staging"
        )
    field_info = {row["name"]: row for row in columns}

    def definition(column):
        row = field_info[column]
        return (
            column
            + " "
            + row["type"]
            + (" PRIMARY KEY" if row["pk"] else "")
            + (" NOT NULL" if row["notnull"] else "")
            + (" DEFAULT " + row["dflt_value"] if row["dflt_value"] is not None else "")
        )

    key = "json_array(" + ",".join(FIELDS) + ")"
    sql = [
        f"CREATE TABLE {CATALOG}(metadata_id INTEGER PRIMARY KEY,metadata_key TEXT NOT NULL UNIQUE,format_version INTEGER NOT NULL DEFAULT 1 CHECK(format_version=1),"
        + ",".join(definition(c) for c in FIELDS)
        + f",CHECK(metadata_key={key}))",
        f"CREATE TRIGGER archive_bin_metadata_immutable BEFORE UPDATE ON {CATALOG} BEGIN SELECT RAISE(ABORT,'immutable bin metadata'); END",
        f"CREATE TABLE {SHARED}("
        + ",".join(definition(c) for c in CORE)
        + f",metadata_id INTEGER NOT NULL REFERENCES {CATALOG}(metadata_id),FOREIGN KEY(territory_id) REFERENCES admin_territories(territory_id),CHECK(assignment_type IN ('primary','overlap')))",
    ]
    for index in indexes:
        if (
            index["name"].endswith(("_polygon", "_primary_time"))
            and index["name"] != "idx_previous_outage_territory_bins_assignment_polygon"
        ):
            continue
        sql.append(index["sql"].replace(LEGACY, SHARED))
    sql += [
        f"CREATE TABLE {CONTROL}(id INTEGER PRIMARY KEY CHECK(id=1),phase TEXT NOT NULL,high_water INTEGER NOT NULL,copied_through INTEGER NOT NULL DEFAULT 0,verified_rows INTEGER NOT NULL DEFAULT 0,legacy_schema TEXT NOT NULL,legacy_indexes TEXT NOT NULL,guard INTEGER NOT NULL DEFAULT 1 CHECK(guard=1))",
        f"INSERT INTO {CONTROL}(id,phase,high_water,legacy_schema,legacy_indexes) SELECT 1,'copying',COALESCE(MAX(rowid),0),{literal(legacy_schema)},{literal(json.dumps(indexes))} FROM {LEGACY}",
        generation_sql("inline-v1"),
        f"CREATE VIEW archive_bin_write_v1 AS {source_select()}",
        f"CREATE TRIGGER archive_bin_write_v1_insert INSTEAD OF INSERT ON archive_bin_write_v1 BEGIN SELECT CASE WHEN (SELECT state_value FROM municipal_archive_build_state WHERE state_key='{KEY}')!='shared-v1' THEN RAISE(ABORT,'archive_bin_generation_changed') END; {mirror_body('NEW', upsert=True)} END",
    ]
    for action in ("INSERT", "UPDATE", "DELETE"):
        body = f"DELETE FROM {SHARED} WHERE id=OLD.id;" if action != "INSERT" else ""
        if action != "DELETE":
            body += mirror_body("NEW")
        sql.append(
            f"CREATE TRIGGER bin_forward_{action.lower()} AFTER {action} ON {LEGACY} BEGIN {body} END"
        )
    sql += schema_guard(LEGACY, "inline-v1")
    # Guard stale shared writers after rollback; staged mirror/copy writes are allowed.
    for action in ("INSERT", "UPDATE"):
        sql.append(
            f"CREATE TRIGGER bin_shared_guard_{action.lower()} BEFORE {action} ON {SHARED} WHEN (SELECT state_value FROM municipal_archive_build_state WHERE state_key='{KEY}')='rollback-v1' BEGIN SELECT RAISE(ABORT,'archive_bin_generation_changed'); END"
        )
    db.batch(sql)


def verify_query(original: str, *, where="1", immutable_only=False, target=SHARED) -> str:
    fields = [c for c in COLUMNS if not immutable_only or c not in METRICS]
    equality = " AND ".join(f"a.{c} IS {'m' if c in FIELDS else 'b'}.{c}" for c in fields)
    return f"SELECT 1 FROM {original} a WHERE {where} AND NOT EXISTS(SELECT 1 FROM {target} b JOIN {CATALOG} m ON m.metadata_id=b.metadata_id WHERE b.id=a.id AND {equality}) LIMIT 1"


def copy(db, *, chunk=5000, pause=0.2):
    while True:
        state = db.rows(f"SELECT * FROM {CONTROL}")[0]
        if state["phase"] != "copying":
            raise ValueError("Not in copying phase")
        low, maximum = state["copied_through"], state["high_water"]
        if low == maximum:
            return
        high = min(low + chunk, maximum)
        bounds = f"rowid>{low} AND rowid<={high}"
        fields = ",".join("a." + c for c in CORE)
        key = metadata_key("a")
        sql = [
            f"UPDATE {CONTROL} SET guard=CASE WHEN phase='copying' AND copied_through={low} THEN 1 ELSE 0 END",
            f"INSERT OR IGNORE INTO {CATALOG}(metadata_key,{','.join(FIELDS)}) SELECT DISTINCT {key},{','.join('a.' + c for c in FIELDS)} FROM {LEGACY} a WHERE {bounds}",
            f"INSERT OR REPLACE INTO {SHARED} SELECT {fields},m.metadata_id FROM {LEGACY} a JOIN {CATALOG} m ON m.metadata_key={key} WHERE a.rowid>{low} AND a.rowid<={high}",
            f"UPDATE {CONTROL} SET guard=CASE WHEN NOT EXISTS("
            + verify_query(LEGACY, where=f"a.rowid>{low} AND a.rowid<={high}")
            + ") THEN 1 ELSE 0 END",
            f"UPDATE {CONTROL} SET copied_through={high},verified_rows=verified_rows+(SELECT COUNT(*) FROM {LEGACY} WHERE {bounds})",
        ]
        result = db.batch(sql)
        print(
            json.dumps(
                {
                    "copy_through": high,
                    "high_water": maximum,
                    "max_query_ms": max(r.get("meta", {}).get("duration", 0) for r in result),
                    "size_after": result[-1].get("meta", {}).get("size_after"),
                }
            ),
            flush=True,
        )
        time.sleep(pause)


def verify(db, *, immutable_only=False, chunk=10000):
    maximum = db.rows(f"SELECT COALESCE(MAX(rowid),0) AS n FROM {LEGACY}")[0]["n"]
    for low in range(0, maximum, chunk):
        if db.rows(
            verify_query(
                LEGACY,
                where=f"a.rowid>{low} AND a.rowid<={low + chunk}",
                immutable_only=immutable_only,
            )
        ):
            raise ValueError("Bin field parity failed; do not switch or reclaim")
    counts = db.rows(
        f"SELECT (SELECT COUNT(*) FROM {LEGACY}) AS legacy_rows,(SELECT COUNT(*) FROM {SHARED}) AS shared_rows"
    )[0]
    if counts["shared_rows"] < counts["legacy_rows"] or (
        not immutable_only and counts["shared_rows"] != counts["legacy_rows"]
    ):
        raise ValueError("Bin count parity failed")
    print(json.dumps({"verified": counts, "immutable_only": immutable_only}), flush=True)
    return counts


def pack_indexes(db, *, cooldown=11):
    """Bulk-build shadow reader indexes before publication to avoid insertion bloat."""
    state = db.rows(f"SELECT * FROM {CONTROL}")[0]
    if state["phase"] == "ready":
        return
    if (
        state["phase"] not in ("copying", "indexing")
        or state["copied_through"] != state["high_water"]
    ):
        raise ValueError("Complete the shadow copy before building reader indexes")
    columns = db.rows(f"PRAGMA table_info({CONTROL})")
    if not any(row["name"] == "index_progress" for row in columns):
        db.batch([f"ALTER TABLE {CONTROL} ADD COLUMN index_progress INTEGER NOT NULL DEFAULT 0"])
    db.batch([f"UPDATE {CONTROL} SET phase='indexing'"])
    definitions = [
        item
        for item in json.loads(state["legacy_indexes"])
        if item["name"].endswith(
            ("_territory", "_assignment_polygon", "_source_cursor", "_largest", "_latest_dedupe")
        )
    ]
    for position, item in enumerate(definitions, 1):
        current = db.rows(f"SELECT index_progress FROM {CONTROL}")[0]["index_progress"]
        if current >= position:
            continue
        name = item["name"].replace(LEGACY, SHARED)
        db.batch([f"DROP INDEX IF EXISTS {name}"])
        try:
            result = db.batch(
                [
                    item["sql"].replace(LEGACY, SHARED),
                    f"UPDATE {CONTROL} SET index_progress={position}",
                ]
            )
        except (RuntimeError, TimeoutError):
            if db.rows(f"SELECT index_progress FROM {CONTROL}")[0]["index_progress"] < position:
                raise
            result = []
        print(
            json.dumps(
                {
                    "bulk_index": name,
                    "completed": position,
                    "size_after": result[-1].get("meta", {}).get("size_after") if result else None,
                }
            ),
            flush=True,
        )
        time.sleep(cooldown)
    db.batch([f"UPDATE {CONTROL} SET phase='ready'"])


def publish(db):
    verify(db)
    db.batch(
        [
            f"UPDATE {CONTROL} SET guard=CASE WHEN phase='ready' AND copied_through=high_water THEN 1 ELSE 0 END",
            generation_sql("shared-v1"),
            f"UPDATE {CONTROL} SET phase='shared'",
        ]
    )


def drain(db, table: str, *, chunk=1000, pause=0.2):
    while True:
        # One bounded delete transaction, followed by a tiny emptiness check.
        result = db.batch(
            [
                f"UPDATE {CONTROL} SET guard=CASE WHEN phase='reclaiming' THEN 1 ELSE 0 END",
                f"DELETE FROM {table} WHERE rowid IN (SELECT rowid FROM {table} ORDER BY rowid LIMIT {chunk})",
                f"SELECT EXISTS(SELECT 1 FROM {table}) AS remaining",
            ]
        )
        print(
            json.dumps(
                {
                    "draining": table,
                    "remaining": result[-1]["results"][0]["remaining"],
                    "size_after": result[-1].get("meta", {}).get("size_after"),
                }
            ),
            flush=True,
        )
        if not result[-1]["results"][0]["remaining"]:
            return
        time.sleep(pause)


def reclaim(db, *, chunk=1000, pause=0.2):
    phase = db.rows(f"SELECT phase FROM {CONTROL}")[0]["phase"]
    if phase == "reclaimed":
        return
    if phase == "shared":
        verify(db, immutable_only=True)
        db.batch(
            [f"DROP TRIGGER bin_forward_{action}" for action in ("insert", "update", "delete")]
            + [f"UPDATE {CONTROL} SET phase='reclaiming'"]
        )
    elif phase != "reclaiming":
        raise ValueError("Cannot reclaim in this phase")
    drain(db, LEGACY, chunk=chunk, pause=pause)
    db.batch(
        [
            f"UPDATE {CONTROL} SET guard=CASE WHEN phase='reclaiming' THEN 1 ELSE 0 END",
            f"DROP TABLE {LEGACY}",
            f"UPDATE {CONTROL} SET phase='reclaimed'",
        ]
    )


def rollback_start(db):
    state = db.rows(f"SELECT * FROM {CONTROL}")[0]
    if state["phase"] not in ("shared", "reclaimed", "reclaiming"):
        raise ValueError("Shared generation required")
    sql = [state["legacy_schema"].replace(LEGACY, ROLLBACK)]
    sql += [index["sql"].replace(LEGACY, ROLLBACK) for index in json.loads(state["legacy_indexes"])]
    for action in ("INSERT", "UPDATE", "DELETE"):
        body = f"DELETE FROM {ROLLBACK} WHERE id=OLD.id;" if action != "INSERT" else ""
        if action != "DELETE":
            body += f"INSERT OR REPLACE INTO {ROLLBACK} {source_select()} WHERE b.id=NEW.id;"
        sql.append(
            f"CREATE TRIGGER bin_reverse_{action.lower()} AFTER {action} ON {SHARED} BEGIN {body} END"
        )
    sql.append(
        f"UPDATE {CONTROL} SET phase='rollback-copying',copied_through=0,high_water=(SELECT COALESCE(MAX(rowid),0) FROM {SHARED})"
    )
    db.batch(sql)


def rollback_copy(db, *, chunk=5000, pause=0.2):
    while True:
        state = db.rows(f"SELECT * FROM {CONTROL}")[0]
        if state["phase"] != "rollback-copying":
            raise ValueError("Not in rollback-copying phase")
        low, maximum = state["copied_through"], state["high_water"]
        if low == maximum:
            return
        high = min(low + chunk, maximum)
        db.batch(
            [
                f"INSERT OR REPLACE INTO {ROLLBACK} {source_select()} WHERE b.rowid>{low} AND b.rowid<={high}",
                f"UPDATE {CONTROL} SET copied_through={high}",
            ]
        )
        print(json.dumps({"rollback_through": high, "high_water": maximum}), flush=True)
        time.sleep(pause)


def rollback_publish(db, *, chunk=10000):
    maximum = db.rows(f"SELECT COALESCE(MAX(rowid),0) AS n FROM {ROLLBACK}")[0]["n"]
    for low in range(0, maximum, chunk):
        if db.rows(verify_query(ROLLBACK, where=f"a.rowid>{low} AND a.rowid<={low + chunk}")):
            raise ValueError("Rollback field parity failed")
    counts = db.rows(
        f"SELECT (SELECT COUNT(*) FROM {SHARED}) AS a,(SELECT COUNT(*) FROM {ROLLBACK}) AS b"
    )[0]
    if counts["a"] != counts["b"]:
        raise ValueError("Rollback counts differ")
    db.batch(
        [
            f"UPDATE {CONTROL} SET guard=CASE WHEN phase='rollback-copying' AND copied_through=high_water THEN 1 ELSE 0 END",
            generation_sql("rollback-v1"),
            f"UPDATE {CONTROL} SET phase='rolled-back'",
        ]
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", required=True)
    parser.add_argument("--database", required=True)
    parser.add_argument("--chunk", type=int, default=5000)
    parser.add_argument("--pause", type=float, default=0.2)
    parser.add_argument(
        "action",
        choices=[
            "stage",
            "copy",
            "indexes",
            "verify",
            "publish",
            "reclaim",
            "rollback-start",
            "rollback-copy",
            "rollback-publish",
        ],
    )
    args = parser.parse_args()
    if not 1 <= args.chunk <= 10000 or args.pause < 0.1:
        parser.error("chunk 1..10000, pause >=0.1 required")
    db = Remote(args.account, args.database)
    if args.action == "stage":
        stage(db)
    elif args.action == "copy":
        copy(db, chunk=args.chunk, pause=args.pause)
    elif args.action == "indexes":
        pack_indexes(db)
    elif args.action == "verify":
        verify(db, chunk=args.chunk)
    elif args.action == "publish":
        publish(db)
    elif args.action == "reclaim":
        reclaim(db, chunk=min(args.chunk, 2000), pause=args.pause)
    elif args.action == "rollback-start":
        rollback_start(db)
    elif args.action == "rollback-copy":
        rollback_copy(db, chunk=args.chunk, pause=args.pause)
    else:
        rollback_publish(db, chunk=args.chunk)


if __name__ == "__main__":
    main()
