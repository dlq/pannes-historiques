"""Real bin schema/SQL: index rollback, exact metadata and UPSERT compatibility."""

import re
import sqlite3
import zlib
from pathlib import Path

import pytest

from scripts.maintenance import archive_bin_audit as audit
from scripts.maintenance import archive_bin_prototype as prototype


def bin_row(identifier, *, name="Québec", mrc=None, count=1):
    polygon_id = str(zlib.crc32(identifier.encode()))
    values = {
        "id": identifier,
        "hydro_polygon_id": "bispoly:20261210120000:" + polygon_id,
        "source_type": "bispoly",
        "source_version": "20261210120000",
        "polygon_id": polygon_id,
        "territory_id": "town",
        "assignment_type": "primary",
        "territory_code": "001",
        "territory_name": name,
        "designation": None,
        "mrc_code": None,
        "mrc_name": mrc,
        "region_code": "01",
        "region_name": "Region",
        "centroid_lon": 1.0,
        "centroid_lat": 2.0,
        "first_seen_at": "2026-12-10T12:00:00Z",
        "last_seen_at": "2026-12-10T12:00:00Z",
        "event_count": count,
        "max_customers": 10,
        "latest_start_time": "2026-12-10 12:00:00",
        "latest_end_time": None,
        "updated_at": "2026-12-10T12:00:00Z",
    }
    return tuple(values[column] for column in prototype.COLUMNS)


def legacy_insert(db, row):
    db.execute(audit.worker_query("upsertMunicipalArchiveAssignment"), row)
    db.commit()


@pytest.fixture
def checkpoint(tmp_path):
    path = tmp_path / "checkpoint.sqlite"
    with sqlite3.connect(path) as db:
        db.executescript(Path("migrations/0009_municipal_archive_bins.sql").read_text())
        db.executescript(Path("migrations/0007_hydro_polygon_geometries.sql").read_text())
        for migration in ("0011_archive_health_indexes.sql", "0013_d1_row_read_indexes.sql"):
            for sql in re.findall(
                r"CREATE (?:UNIQUE )?INDEX.*?;", Path("migrations", migration).read_text(), re.S
            ):
                if re.search(
                    r"ON\s+(previous_outage_territory_bins|hydro_polygon_geometries)\s*\(", sql
                ):
                    db.execute(sql)
        db.execute(
            "INSERT INTO admin_territories(territory_id,source_layer,code,name,geometry_geojson,display_geometry_geojson,imported_at,updated_at,bbox_min_lon,bbox_max_lon,bbox_min_lat,bbox_max_lat) VALUES('town','test','001','Current name','{}','{}','2026-12-11','2026-12-11',0,3,0,3)"
        )
        for row in (bin_row("one"), bin_row("two", mrc=""), bin_row("three", name="Que\u0301bec")):
            legacy_insert(db, row)
            db.execute(
                "INSERT INTO hydro_polygon_geometries(id,source_type,source_version,polygon_id,geometry_geojson,raw_coordinates,updated_at,bbox_min_lon,bbox_max_lon,bbox_min_lat,bbox_max_lat) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (row[1], row[2], row[3], row[4], "{}", "1,2", row[-1], 0, 3, 0, 3),
            )
        db.commit()
    return path


def test_index_audit_preserves_checkpoint_rows_and_restores_original_definitions(
    checkpoint, tmp_path
):
    before = checkpoint.read_bytes()
    report = audit.audit(checkpoint, tmp_path / "audit", repetitions=2)
    assert checkpoint.read_bytes() == before
    assert report["row_count"] == 3
    assert len(report["baseline"]) == 22
    for variant in report["variants"].values():
        assert {name: query["sha256"] for name, query in variant["queries"].items()} == {
            name: query["sha256"] for name, query in report["baseline"].items()
        }
    assert report["rollback"]
    with pytest.raises(FileExistsError):
        audit.audit(checkpoint, tmp_path / "audit", repetitions=2)


@pytest.mark.parametrize("variant", prototype.VARIANTS)
def test_prototype_exact_parity_real_readers_and_rollback_with_new_writes(
    checkpoint, tmp_path, variant
):
    before = checkpoint.read_bytes()
    report = prototype.prototype(checkpoint, tmp_path / variant, variant, repetitions=2)
    assert checkpoint.read_bytes() == before
    assert report["rows"] == 3
    assert report["historical_label_preserved_on_conflict"]
    assert report["rollback"]["rows"] == 4
    assert report["rollback"]["exact_reconstruction"]
    assert report["requires_writer_change"]
    if variant == "cold_fields":
        assert report["requires_reader_changes"] == []
    else:
        assert set(report["requires_reader_changes"]) == {
            "territory_summary",
            "largest_year",
            "largest_month",
            "largest_week",
            "latest_year",
            "latest_month",
            "latest_week",
        }
    with sqlite3.connect(tmp_path / variant / f"{variant}-shared.sqlite") as db:
        # Null and empty MRC labels remain distinct; Unicode is not normalized.
        values = db.execute(f"SELECT mrc_name FROM {prototype.CATALOG}").fetchall()
        assert (None,) in values and ("",) in values
        if variant == "all_labels":
            names = {
                row[0] for row in db.execute(f"SELECT territory_name FROM {prototype.CATALOG}")
            }
            assert {"Québec", "Que\u0301bec"} <= names
        # The current writer is NOT drop-in compatible; report this before production.
        with pytest.raises(sqlite3.OperationalError, match="no column"):
            db.execute(audit.worker_query("upsertMunicipalArchiveAssignment"), bin_row("new"))
        with pytest.raises(sqlite3.IntegrityError, match="immutable"):
            db.execute(f"UPDATE {prototype.CATALOG} SET metadata_key='changed'")


def test_adapted_upsert_has_original_conflict_semantics_and_is_atomic(checkpoint, tmp_path):
    with prototype.private_database(tmp_path / "prototype.sqlite") as db:
        db.execute("ATTACH DATABASE ? AS checkpoint", (checkpoint.as_uri() + "?mode=ro",))
        fields = prototype.VARIANTS["all_labels"]
        indexes = prototype.create_prototype(db, "checkpoint", fields)
        prototype.copy_rows(db, fields)
        for sql in indexes.values():
            db.execute(sql)
        db.commit()
        changed = bin_row("one", name="Renamed incoming", count=7)
        prototype.upsert(db, changed, fields)
        row = db.execute(
            f"SELECT {prototype.projection(fields)} FROM {prototype.joined(fields)} WHERE b.id='one'"
        ).fetchone()
        assert row[prototype.COLUMNS.index("territory_name")] == "Québec"
        assert row[prototype.COLUMNS.index("event_count")] == 7
        before = db.execute(f"SELECT COUNT(*) FROM {prototype.CATALOG}").fetchone()[0]
        invalid = list(bin_row("invalid", name="New label"))
        invalid[prototype.COLUMNS.index("territory_id")] = "missing-territory"
        with pytest.raises(sqlite3.IntegrityError):
            prototype.upsert(db, tuple(invalid), fields)
        assert db.execute(f"SELECT COUNT(*) FROM {prototype.CATALOG}").fetchone()[0] == before
        assert not db.execute(f"SELECT 1 FROM {prototype.TABLE} WHERE id='invalid'").fetchone()


def test_legacy_view_cannot_preserve_forced_index_or_upsert_contract(checkpoint):
    with sqlite3.connect(checkpoint) as db:
        db.execute(f"ALTER TABLE {audit.TABLE} RENAME TO bin_source")
        db.execute(f"CREATE VIEW {audit.TABLE} AS SELECT * FROM bin_source")
        with pytest.raises(sqlite3.OperationalError):
            db.execute(audit.worker_query("municipalArchiveLatest"), ("2025-12-11",))
        with pytest.raises(sqlite3.OperationalError):
            db.execute(audit.worker_query("upsertMunicipalArchiveAssignment"), bin_row("new"))


def test_benchmark_date_is_explicit_and_all_cutoffs_move_together(checkpoint):
    from datetime import date

    with sqlite3.connect(checkpoint) as db:
        db.execute("ATTACH DATABASE ? AS checkpoint", (str(checkpoint),))
        queries = audit.archive_queries(db, as_of=date(2026, 12, 18))
        assert queries["windows_year"][1] == (
            "2026-12-17",
            "2026-12-17",
            "2026-12-11",
            "2026-12-11",
            "2026-11-18",
            "2026-11-18",
            "2025-12-18",
        )
        assert "20261211000000" in queries["completeness_any_recent"][0]
