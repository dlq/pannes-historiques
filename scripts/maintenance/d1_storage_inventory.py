"""Read-only sizing and exact geometry dedup estimates for a local D1 restore.

Never point this at the live service. Reports contain aggregates, not row values.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path


def quote_identifier(value: str) -> str:
    return '"' + value.replace('"', '""') + '"'


def geometry_inventory(db: sqlite3.Connection, *, max_unique: int = 1_000_000) -> dict:
    groups: dict[bytes, tuple[int, int]] = {}
    rows = 0
    total_bytes = 0
    cursor = db.execute("SELECT geometry_geojson, raw_coordinates FROM hydro_polygon_geometries")
    for geometry, coordinates in cursor:
        if not isinstance(geometry, str) or not isinstance(coordinates, str):
            raise ValueError("Geometry payloads must retain their original text values")
        geometry_bytes = geometry.encode("utf-8")
        coordinate_bytes = coordinates.encode("utf-8")
        size = len(geometry_bytes) + len(coordinate_bytes)
        digest = hashlib.sha256()
        for value in (geometry_bytes, coordinate_bytes):
            digest.update(len(value).to_bytes(8, "big"))
            digest.update(value)
        key = digest.digest()
        if key not in groups and len(groups) >= max_unique:
            raise ValueError("Unique-geometry memory budget exceeded; use a disk-backed inventory")
        copies, previous_size = groups.get(key, (0, size))
        if previous_size != size:
            raise ValueError("Inconsistent geometry digest group")
        groups[key] = (copies + 1, size)
        rows += 1
        total_bytes += size
    unique_bytes = sum(size for _copies, size in groups.values())
    return {
        "rows": rows,
        "unique_exact_payload_pairs": len(groups),
        "duplicate_rows": rows - len(groups),
        "logical_observation_text_bytes": total_bytes,
        "unique_text_bytes": unique_bytes,
        "duplicate_text_bytes": total_bytes - unique_bytes,
        "identity": "sha256(length-prefixed UTF-8 geometry_geojson and raw_coordinates)",
        "estimate_excludes": "physical sharing, metadata, references, indexes and page overhead; use allocations for physical storage and verify exact equality before merging",
    }


def inventory(
    database: Path, *, max_unique: int = 1_000_000, include_geometry: bool = True
) -> dict:
    database = database.resolve(strict=True)
    if not database.is_file():
        raise ValueError("A local restored database file is required")
    with sqlite3.connect(database.as_uri() + "?mode=ro", uri=True) as db:
        db.execute("PRAGMA query_only=ON")
        check = [row[0] for row in db.execute("PRAGMA quick_check")]
        if check != ["ok"]:
            raise ValueError("The restored SQLite database did not pass quick_check")
        page_count = db.execute("PRAGMA page_count").fetchone()[0]
        page_size = db.execute("PRAGMA page_size").fetchone()[0]
        free_pages = db.execute("PRAGMA freelist_count").fetchone()[0]
        names = [
            row[0]
            for row in db.execute(
                "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            )
            if row[0] != "_cf_KV"
        ]
        allocations = [
            {"name": name, "bytes": size, "pages": pages, "payload_bytes": payload}
            for name, size, pages, payload in db.execute(
                "SELECT name, SUM(pgsize), COUNT(*), SUM(payload) FROM dbstat GROUP BY name ORDER BY SUM(pgsize) DESC"
            )
        ]
        row_counts = {
            name: db.execute(f"SELECT COUNT(*) FROM {quote_identifier(name)}").fetchone()[0]
            for name in sorted(names)
        }
        result = {
            "generated_at": datetime.now(UTC).isoformat(),
            "scope": "local restored checkpoint only; no production scan or mutation",
            "sqlite_version": sqlite3.sqlite_version,
            "file_bytes": database.stat().st_size,
            "page_bytes": page_count * page_size,
            "free_page_bytes": free_pages * page_size,
            "allocations": allocations,
            "row_counts": row_counts,
        }
        geometry_interface = db.execute(
            "SELECT 1 FROM sqlite_schema WHERE name='hydro_polygon_geometries' "
            "AND type IN ('table','view')"
        ).fetchone()
        if include_geometry and geometry_interface:
            result["geometry_payloads"] = geometry_inventory(db, max_unique=max_unique)
        return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--max-unique", type=int, default=1_000_000)
    parser.add_argument(
        "--skip-geometry",
        action="store_true",
        help="Produce the allocation/count breakdown before the longer dedup scan",
    )
    args = parser.parse_args()
    if args.max_unique < 1:
        parser.error("--max-unique must be positive")
    # Never overwrite a prior report or accidentally target the database itself.
    if args.output.resolve() == args.database.resolve():
        parser.error("the report output must differ from the database")
    report = inventory(
        args.database, max_unique=args.max_unique, include_geometry=not args.skip_geometry
    )
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(report, output, indent=2)
        output.write("\n")
    print(json.dumps({"report": str(args.output), "page_bytes": report["page_bytes"]}))


if __name__ == "__main__":
    main()
