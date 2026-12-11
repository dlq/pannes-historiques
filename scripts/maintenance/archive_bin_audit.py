"""Audit archive-bin indexes on an isolated archive-only SQLite checkpoint copy.

Never connects to production. Reports hashes, plans, sizes and timings, not rows.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sqlite3
import statistics
import time
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TABLE = "previous_outage_territory_bins"
PREFIX = "idx_previous_outage_territory_bins_"
CANDIDATES = (PREFIX + "polygon", PREFIX + "primary_time")
BENCHMARK_DATE = date(2026, 12, 11)


def worker_query(function: str) -> str:
    source = (ROOT / "src/worker.js").read_text()
    body = source[source.index(f"function {function}(") :]
    return re.search(r"`(.*?)`", body, re.S).group(1)


def worker_templates(function: str) -> list[str]:
    source = (ROOT / "src/worker.js").read_text()
    body = source[source.index(f"function {function}(") :]
    end = re.search(r"\n(?:async )?function ", body)
    return re.findall(r"`(.*?)`", body[: end.start()] if end else body, re.S)


def archive_queries(
    db: sqlite3.Connection, *, as_of: date = BENCHMARK_DATE
) -> dict[str, tuple[str, tuple]]:
    dense = db.execute(
        f"SELECT hydro_polygon_id FROM {TABLE} GROUP BY hydro_polygon_id ORDER BY COUNT(*) DESC LIMIT 1"
    ).fetchone()[0]
    sparse = db.execute(f"SELECT hydro_polygon_id FROM {TABLE} ORDER BY id LIMIT 1").fetchone()[0]
    queries = {}
    cutoffs = {
        label: (as_of - timedelta(days=days)).isoformat()
        for label, days in (("day", 1), ("week", 7), ("month", 30), ("year", 365))
    }
    for label in ("year", "month", "week"):
        cutoff = cutoffs[label]
        queries[f"windows_{label}"] = (
            worker_query("municipalArchiveWindows"),
            (
                cutoffs["day"],
                cutoffs["day"],
                cutoffs["week"],
                cutoffs["week"],
                cutoffs["month"],
                cutoffs["month"],
                cutoff,
            ),
        )
        queries[f"largest_{label}"] = (worker_query("municipalArchiveLargest"), (cutoff,))
        queries[f"latest_{label}"] = (worker_query("municipalArchiveLatest"), (cutoff,))
    queries["territory_summary"] = (
        worker_query("buildMunicipalArchiveSummary"),
        (cutoffs["year"],),
    )
    queries["archive_cursor"] = (worker_query("latestMunicipalArchiveHydroPolygonId"), ())
    queries["distinct_polygons"] = (f"SELECT COUNT(DISTINCT hydro_polygon_id) FROM {TABLE}", ())
    queries["primary_count"] = (f"SELECT COUNT(*) FROM {TABLE} WHERE assignment_type='primary'", ())
    for label, identifier in (
        ("dense", dense),
        ("sparse", sparse),
        ("missing", "__audit_missing_polygon__"),
    ):
        queries[f"polygon_exists_{label}"] = (
            f"SELECT 1 FROM {TABLE} WHERE hydro_polygon_id=? LIMIT 1",
            (identifier,),
        )
        queries[f"polygon_assignments_{label}"] = (
            f"SELECT territory_id,assignment_type FROM {TABLE} WHERE hydro_polygon_id=? ORDER BY territory_id,assignment_type",
            (identifier,),
        )
    if any(row[1] == "checkpoint" for row in db.execute("PRAGMA database_list")):
        for label, sql in zip(
            ("any", "primary", "unassigned"),
            worker_templates("municipalArchiveCompleteness"),
            strict=True,
        ):
            sql = sql.replace("hydro_polygon_geometries", "checkpoint.hydro_polygon_geometries")
            sql = sql.replace(
                "h.source_type = 'bispoly'",
                "h.source_type = 'bispoly' AND h.source_version >= '"
                + cutoffs["week"].replace("-", "")
                + "000000'",
            )
            queries[f"completeness_{label}_recent"] = (sql, ())
    return queries


def fingerprint(rows) -> str:
    digest = hashlib.sha256()
    for row in rows:
        encoded = json.dumps(tuple(row), ensure_ascii=False, separators=(",", ":")).encode()
        digest.update(len(encoded).to_bytes(8, "big"))
        digest.update(encoded)
    return digest.hexdigest()


def allocations(db: sqlite3.Connection) -> dict[str, int]:
    return dict(db.execute("SELECT name,SUM(pgsize) FROM dbstat GROUP BY name"))


def private_database(path: Path) -> sqlite3.Connection:
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(descriptor)
    db = sqlite3.connect(path, uri=True)
    db.execute("PRAGMA foreign_keys=ON")
    return db


def clone_archive(checkpoint: Path, target: Path) -> sqlite3.Connection:
    """Copy only public archive bins/territories; never address/query/cache tables."""
    checkpoint = checkpoint.resolve(strict=True)
    db = private_database(target)
    try:
        db.execute("ATTACH DATABASE ? AS checkpoint", (checkpoint.as_uri() + "?mode=ro",))
        for table in ("admin_territories", TABLE):
            schema = db.execute(
                "SELECT sql FROM checkpoint.sqlite_schema WHERE name=? AND type='table'", (table,)
            ).fetchone()
            if not schema:
                raise ValueError(f"Missing required checkpoint table: {table}")
            db.execute(schema[0])
            db.execute(f"INSERT INTO main.{table} SELECT * FROM checkpoint.{table}")
            for (sql,) in db.execute(
                "SELECT sql FROM checkpoint.sqlite_schema WHERE type='index' AND tbl_name=? AND sql IS NOT NULL",
                (table,),
            ).fetchall():
                db.execute(sql)
        db.commit()
        db.execute("DETACH DATABASE checkpoint")
        db.execute(f"ANALYZE {TABLE}")
        db.commit()
        return db
    except BaseException:
        db.close()
        raise


def benchmark(db, queries, *, repetitions: int = 3, expected: dict | None = None) -> dict:
    result = {}
    for label, (sql, params) in queries.items():
        times = []
        for _ in range(repetitions + 1):
            started = time.perf_counter()
            rows = db.execute(sql, params).fetchall()
            times.append((time.perf_counter() - started) * 1000)
        digest = fingerprint(rows)
        if expected and digest != expected[label]["sha256"]:
            raise ValueError(f"Query compatibility failure: {label}")
        result[label] = {
            "rows": len(rows),
            "sha256": digest,
            "first_ms": round(times[0], 3),
            "warm_median_ms": round(statistics.median(times[1:]), 3),
            "plan": [row[3] for row in db.execute("EXPLAIN QUERY PLAN " + sql, params)],
        }
    return result


def audit(
    checkpoint: Path, directory: Path, *, repetitions: int = 3, as_of: date = BENCHMARK_DATE
) -> dict:
    directory.mkdir(mode=0o700, exist_ok=True)
    if directory.stat().st_mode & 0o077:
        raise ValueError("Audit directory must be private (0700)")
    with closing(clone_archive(checkpoint, directory / "index-audit.sqlite")) as db:
        db.execute(
            "ATTACH DATABASE ? AS checkpoint",
            (checkpoint.resolve(strict=True).as_uri() + "?mode=ro",),
        )
        queries = archive_queries(db, as_of=as_of)
        definitions = {
            name: sql
            for name, sql in db.execute(
                "SELECT name,sql FROM sqlite_schema WHERE name IN (?,?)", CANDIDATES
            )
        }
        if len(definitions) != 2:
            raise ValueError("Expected both candidate indexes")
        original_hash = fingerprint(db.execute(f"SELECT * FROM {TABLE} ORDER BY id"))
        report = {
            "generated_at": datetime.now(UTC).isoformat(),
            "benchmark_as_of": as_of.isoformat(),
            "scope": "local archive-only copy; production and source checkpoint unchanged",
            "reader_scope": "actual Worker queries; completeness joins bounded to recent source versions; local SQLite timings are not production D1 latency",
            "baseline_allocations": allocations(db),
            "data_sha256": original_hash,
            "variants": {},
            "baseline": benchmark(db, queries, repetitions=repetitions),
        }
        for label, removed in (
            ("without_polygon", CANDIDATES[:1]),
            ("without_primary_time", CANDIDATES[1:]),
            ("without_both", CANDIDATES),
        ):
            for name in removed:
                db.execute(f"DROP INDEX {name}")
            db.execute(f"ANALYZE {TABLE}")
            db.commit()
            result = benchmark(db, queries, repetitions=repetitions, expected=report["baseline"])
            report["variants"][label] = {"queries": result, "allocations": allocations(db)}
            print(json.dumps({"variant": label, "query_parity": True}), flush=True)
            for name in removed:
                db.execute(definitions[name])
            db.execute(f"ANALYZE {TABLE}")
            db.commit()
        report["restored"] = benchmark(
            db, queries, repetitions=repetitions, expected=report["baseline"]
        )
        if fingerprint(db.execute(f"SELECT * FROM {TABLE} ORDER BY id")) != original_hash:
            raise ValueError("Index audit changed archive data")
        if (
            db.execute("PRAGMA quick_check").fetchall() != [("ok",)]
            or db.execute("PRAGMA foreign_key_check").fetchall()
        ):
            raise ValueError("Audit copy failed integrity checks")
        report["rollback"] = (
            "both exact original index definitions restored; all query/data hashes identical"
        )
        report["row_count"] = db.execute(f"SELECT COUNT(*) FROM {TABLE}").fetchone()[0]
    with (directory / "index-audit.json").open("x") as output:
        json.dump(report, output, indent=2)
        output.write("\n")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--repetitions", type=int, default=3)
    parser.add_argument("--as-of", type=date.fromisoformat, default=BENCHMARK_DATE)
    args = parser.parse_args()
    if args.repetitions < 2:
        parser.error("at least two warm repetitions required")
    report = audit(args.checkpoint, args.directory, repetitions=args.repetitions, as_of=args.as_of)
    print(json.dumps({"rows": report["row_count"], "rollback": report["rollback"]}))


if __name__ == "__main__":
    main()
