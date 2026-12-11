"""Bounded, resumable geometry sharing and lossless rollback for D1.

Credentials stay in memory. Only SQL aggregates/progress are printed. See
geometry-sharing/README.md before use; production requires explicit authorization.
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

SQL_ROOT = Path(__file__).with_name("geometry-sharing")
COLUMNS = (
    "id source_type source_version polygon_id name centroid_lon centroid_lat "
    "bbox_min_lon bbox_min_lat bbox_max_lon bbox_max_lat "
    "geometry_geojson raw_coordinates updated_at"
).split()


def statements(sql: str) -> list[str]:
    """Split complete SQLite statements, retaining trigger bodies as one statement."""
    result, current = [], ""
    for line in sql.splitlines(keepends=True):
        for character in line:
            current += character
            if character == ";" and sqlite3.complete_statement(current):
                result.append(current.strip())
                current = ""
    if current.strip() and not all(
        not line.strip() or line.lstrip().startswith("--") for line in current.splitlines()
    ):
        raise ValueError("Incomplete SQL")
    return result


def sql_file(name: str) -> list[str]:
    return statements((SQL_ROOT / name).read_text())


def restore_statements(dump: str) -> list[str]:
    """Restore tables/data first, views next, triggers last.

    D1's exporter emits view triggers before their views. Do not execute that
    order verbatim. Creating triggers after data also avoids replaying writes
    twice. This helper is for bounded schema/synthetic dumps, not multi-GB data.
    """
    regular, views, triggers = [], [], []
    for statement in statements(dump):
        sql = re.sub(r"(?m)^\s*--[^\n]*", "", statement).lstrip().upper()
        destination = (
            views
            if sql.startswith("CREATE VIEW")
            else triggers
            if sql.startswith("CREATE TRIGGER")
            else regular
        )
        destination.append(statement)
    return regular + views + triggers


class Remote:
    def __init__(self, account: str, database: str):
        credentials = json.loads(
            subprocess.run(
                ["npx", "wrangler", "auth", "token", "--json"],
                capture_output=True,
                text=True,
                check=True,
            ).stdout
        )
        self.token = (
            credentials.get("token")
            or credentials.get("apiToken")
            or credentials.get("oauth_token")
        )
        if not self.token:
            raise RuntimeError("No Wrangler credential available")
        self.url = (
            f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
        )

    def batch(self, queries: list[str]) -> list[dict]:
        request = urllib.request.Request(
            self.url,
            method="POST",
            headers={
                "Authorization": "Bearer " + self.token,
                "Content-Type": "application/json",
            },
            data=json.dumps({"batch": [{"sql": sql, "params": []} for sql in queries]}).encode(),
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                result = json.load(response)
        except urllib.error.HTTPError as error:
            # D1 SQL errors contain no bind values here; never print request headers.
            body = json.loads(error.read())
            raise RuntimeError(f"D1 HTTP {error.code}: {body.get('errors')}") from None
        if not result.get("success") or any(
            not item.get("success") for item in result.get("result", [])
        ):
            raise RuntimeError(f"D1 batch failed: {result.get('errors')}")
        return result["result"]

    def rows(self, sql: str) -> list[dict]:
        return self.batch([sql])[0]["results"]


def mismatch_sql(original: str, candidate: str, where: str = "1") -> str:
    equality = " AND ".join(f"a.{column} IS b.{column}" for column in COLUMNS)
    # A LEFT JOIN to a multi-table view can materialize the ENTIRE view for
    # every batch. A correlated existence check preserves indexed ID seeks.
    return (
        f"SELECT 1 FROM {original} a WHERE ({where}) AND NOT EXISTS ("
        f"SELECT 1 FROM {candidate} b WHERE b.id=a.id AND {equality}) LIMIT 1"
    )


def backfill_batch(low: int, high: int) -> list[str]:
    bounds = f"rowid>{low} AND rowid<={high}"
    fields = ",".join("a." + column for column in COLUMNS[:11])
    return [
        "UPDATE geometry_sharing_migration SET guard=CASE WHEN phase='copying' "
        f"AND copied_through={low} AND high_water>={high} THEN 1 ELSE 0 END WHERE id=1",
        "INSERT OR IGNORE INTO hydro_geometry_payloads(geometry_geojson,raw_coordinates) "
        f"SELECT DISTINCT geometry_geojson,raw_coordinates FROM hydro_polygon_geometries WHERE {bounds}",
        "INSERT OR REPLACE INTO hydro_polygon_observations "
        f"SELECT {fields},p.geometry_id,a.updated_at FROM hydro_polygon_geometries a "
        "JOIN hydro_geometry_payloads p ON p.geometry_geojson=a.geometry_geojson COLLATE BINARY "
        "AND p.raw_coordinates=a.raw_coordinates COLLATE BINARY "
        f"WHERE a.rowid>{low} AND a.rowid<={high}",
        "UPDATE geometry_sharing_migration SET guard=CASE WHEN NOT EXISTS ("
        + mismatch_sql(
            "hydro_polygon_geometries",
            "hydro_polygon_geometries_shared",
            f"a.rowid>{low} AND a.rowid<={high}",
        )
        + ") THEN 1 ELSE 0 END WHERE id=1",
        "UPDATE geometry_sharing_migration "
        f"SET copied_through={high},verified_rows=verified_rows+(SELECT COUNT(*) "
        f"FROM hydro_polygon_geometries WHERE {bounds}) WHERE id=1 AND copied_through={low}",
    ]


def copy(db, *, chunk: int = 5000, pause: float = 0.2) -> None:
    while True:
        state = db.rows("SELECT * FROM geometry_sharing_migration WHERE id=1")[0]
        if state["phase"] != "copying":
            raise ValueError("Migration is not in copying phase")
        low, maximum = state["copied_through"], state["high_water"]
        if low == maximum:
            break
        high = min(low + chunk, maximum)
        result = db.batch(backfill_batch(low, high))
        print(
            json.dumps(
                {
                    "copied_through": high,
                    "high_water": maximum,
                    "size_after": result[-1].get("meta", {}).get("size_after"),
                    "max_query_ms": max(item.get("meta", {}).get("duration", 0) for item in result),
                }
            ),
            flush=True,
        )
        time.sleep(pause)


def reverse_mirror(target: str) -> list[str]:
    """Mirror shared observations into a full legacy table during rollback/hold."""
    projection = ",".join(
        "p." + c if c in ("geometry_geojson", "raw_coordinates") else "o." + c for c in COLUMNS
    )
    result = []
    for action in ("INSERT", "UPDATE", "DELETE"):
        body = ""
        if action in ("UPDATE", "DELETE"):
            body += f"DELETE FROM {target} WHERE id=OLD.id;\n"
        if action != "DELETE":
            body += (
                f"INSERT OR REPLACE INTO {target} SELECT {projection} "
                "FROM hydro_polygon_observations o JOIN hydro_geometry_payloads p "
                "ON p.geometry_id=o.geometry_id WHERE o.id=NEW.id;\n"
            )
        result.append(
            f"CREATE TRIGGER geometry_sharing_reverse_{action.lower()} AFTER {action} "
            f"ON hydro_polygon_observations BEGIN {body} END;"
        )
    return result


def drop_reverse() -> list[str]:
    return [
        f"DROP TRIGGER geometry_sharing_reverse_{action};"
        for action in ("insert", "update", "delete")
    ]


def cutover(db) -> None:
    # The old table remains a fully current rollback copy until explicit reclaim.
    db.batch(sql_file("cutover.sql") + reverse_mirror("hydro_polygon_geometries_legacy"))


def verify(db, original: str, candidate: str, *, chunk: int = 5000) -> dict:
    maximum = db.rows(f"SELECT COALESCE(MAX(rowid),0) AS n FROM {original}")[0]["n"]
    for low in range(0, maximum, chunk):
        if db.rows(mismatch_sql(original, candidate, f"a.rowid>{low} AND a.rowid<={low + chunk}")):
            raise ValueError("Exact row parity failed; leave both representations intact")
    # Point queries are used for full field equality; counts catch extra candidate IDs.
    counts = db.rows(
        f"SELECT (SELECT COUNT(*) FROM {original}) AS original_rows,"
        f"(SELECT COUNT(*) FROM {candidate}) AS candidate_rows"
    )[0]
    if counts["original_rows"] != counts["candidate_rows"]:
        raise ValueError("Row counts differ; leave both representations intact")
    return counts


def reclaim_complete(db) -> bool:
    state = db.rows(
        "SELECT phase, (SELECT COUNT(*) FROM sqlite_schema WHERE "
        "name='hydro_polygon_geometries_legacy' OR "
        "name LIKE 'geometry_sharing_reverse_%') AS retained_objects "
        "FROM geometry_sharing_migration WHERE id=1"
    )[0]
    if state["phase"] == "reclaimed":
        if state["retained_objects"]:
            raise RuntimeError("Inconsistent reclaimed state; inspect before further writes")
        return True
    if state["phase"] != "shared":
        raise ValueError("Reclamation requires a completed shared cutover")
    return False


def reclaim(db) -> None:
    # Must be called only after successful verify and application read/write checks.
    # Rebuilding rollback from the shared representation remains possible afterward.
    if reclaim_complete(db):
        return
    try:
        db.batch(
            drop_reverse()
            + [
                "DROP TABLE hydro_polygon_geometries_legacy",
                "UPDATE geometry_sharing_migration SET phase='reclaimed' WHERE id=1",
            ]
        )
    except (RuntimeError, TimeoutError, urllib.error.URLError):
        # A storage reset/timeout can occur AFTER the transaction commits.
        # Inspect tiny state/schema reads; never blindly retry destructive SQL.
        if not reclaim_complete(db):
            raise
        print(json.dumps({"reclaim": "committed despite ambiguous response"}), flush=True)


def rollback_start(db) -> None:
    phase = db.rows("SELECT phase FROM geometry_sharing_migration WHERE id=1")[0]["phase"]
    if phase not in ("shared", "reclaimed"):
        raise ValueError("Rollback requires a completed shared cutover")
    operations = drop_reverse() if phase == "shared" else []
    # Use independent index names while retained legacy indexes still exist.
    legacy = (
        (SQL_ROOT / "legacy.sql")
        .read_text()
        .replace("hydro_polygon_geometries", "hydro_polygon_geometries_rollback")
    )
    operations += statements(legacy) + reverse_mirror("hydro_polygon_geometries_rollback")
    operations += [
        "UPDATE geometry_sharing_migration SET phase='rollback',copied_through=0,"
        "high_water=(SELECT COALESCE(MAX(rowid),0) FROM hydro_polygon_observations) WHERE id=1"
    ]
    db.batch(operations)


def rollback_copy(db, *, chunk: int = 5000, pause: float = 0.2) -> None:
    while True:
        state = db.rows("SELECT * FROM geometry_sharing_migration WHERE id=1")[0]
        if state["phase"] != "rollback":
            raise ValueError("Not in rollback phase")
        low, maximum = state["copied_through"], state["high_water"]
        if low == maximum:
            return
        high = min(low + chunk, maximum)
        projection = ",".join(
            "p." + c if c in ("geometry_geojson", "raw_coordinates") else "o." + c for c in COLUMNS
        )
        db.batch(
            [
                f"INSERT OR REPLACE INTO hydro_polygon_geometries_rollback SELECT {projection} "
                "FROM hydro_polygon_observations o JOIN hydro_geometry_payloads p "
                "ON p.geometry_id=o.geometry_id "
                f"WHERE o.rowid>{low} AND o.rowid<={high}",
                f"UPDATE geometry_sharing_migration SET copied_through={high} WHERE id=1",
            ]
        )
        print(json.dumps({"rollback_through": high, "high_water": maximum}), flush=True)
        time.sleep(pause)


def rollback_finish(db) -> None:
    verify(db, "hydro_polygon_geometries_rollback", "hydro_polygon_geometries")
    retained = bool(
        db.rows("SELECT 1 FROM sqlite_schema WHERE name='hydro_polygon_geometries_legacy'")
    )
    operations = [
        "UPDATE geometry_sharing_migration SET guard=CASE WHEN phase='rollback' "
        "AND copied_through=high_water THEN 1 ELSE 0 END WHERE id=1"
    ] + drop_reverse()
    operations += ["DROP VIEW hydro_polygon_geometries"]
    if retained:
        operations += ["DROP TABLE hydro_polygon_geometries_legacy"]
    operations += [
        "ALTER TABLE hydro_polygon_geometries_rollback RENAME TO hydro_polygon_geometries",
        "DROP TABLE hydro_polygon_observations",
        "DROP TABLE hydro_geometry_payloads",
        "DROP TABLE geometry_sharing_migration",
    ]
    db.batch(operations)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", required=True)
    parser.add_argument("--database", required=True)
    parser.add_argument("--chunk", type=int, default=5000)
    parser.add_argument("--pause", type=float, default=0.2)
    parser.add_argument(
        "action",
        choices=(
            "stage",
            "copy",
            "cutover",
            "verify",
            "reclaim",
            "rollback-start",
            "rollback-copy",
            "rollback-finish",
        ),
    )
    args = parser.parse_args()
    if not 1 <= args.chunk <= 10000 or args.pause < 0.1:
        parser.error("chunk must be 1..10000 and pause at least 0.1 seconds")
    db = Remote(args.account, args.database)
    if args.action == "stage":
        db.batch(sql_file("stage.sql"))
    elif args.action == "copy":
        copy(db, chunk=args.chunk, pause=args.pause)
    elif args.action == "cutover":
        cutover(db)
    elif args.action == "verify":
        schema = db.rows("SELECT type FROM sqlite_schema WHERE name='hydro_polygon_geometries'")[0]
        if schema["type"] == "table":
            original, candidate = "hydro_polygon_geometries", "hydro_polygon_geometries_shared"
        else:
            original, candidate = "hydro_polygon_geometries_legacy", "hydro_polygon_geometries"
        print(json.dumps(verify(db, original, candidate, chunk=args.chunk)))
    elif args.action == "reclaim":
        if reclaim_complete(db):
            print(json.dumps({"reclaim": "already committed"}))
            return
        # This action re-verifies, rather than trusting a past invocation.
        verify(db, "hydro_polygon_geometries_legacy", "hydro_polygon_geometries", chunk=args.chunk)
        reclaim(db)
    elif args.action == "rollback-start":
        rollback_start(db)
    elif args.action == "rollback-copy":
        rollback_copy(db, chunk=args.chunk, pause=args.pause)
    else:
        rollback_finish(db)


if __name__ == "__main__":
    main()
