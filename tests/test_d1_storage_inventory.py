import importlib.util
import json
import sqlite3
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/maintenance/d1_storage_inventory.py"
spec = importlib.util.spec_from_file_location("d1_storage_inventory", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def restored_fixture(path):
    with sqlite3.connect(path) as db:
        db.executescript("""
            CREATE TABLE hydro_polygon_geometries(
                id TEXT PRIMARY KEY, geometry_geojson TEXT NOT NULL, raw_coordinates TEXT NOT NULL
            );
            CREATE TABLE private_queries(id INTEGER PRIMARY KEY, query TEXT NOT NULL);
            INSERT INTO private_queries VALUES(1,'private-query-canary');
        """)
        db.executemany(
            "INSERT INTO hydro_polygon_geometries VALUES(?,?,?)",
            [
                ("first", '{"coordinates":[[1,2]]}', "1,2"),
                ("second", '{"coordinates":[[1,2]]}', "1,2"),
                ("different_raw", '{"coordinates":[[1,2]]}', "1,2 "),
                ("different_json", '{"coordinates": [[1,2]]}', "1,2"),
            ],
        )


def test_read_only_inventory_preserves_every_byte_and_emits_only_aggregates(tmp_path):
    path = tmp_path / "checkpoint.sqlite"
    restored_fixture(path)
    before = path.read_bytes()
    result = module.inventory(path)
    assert path.read_bytes() == before
    assert result["row_counts"] == {"hydro_polygon_geometries": 4, "private_queries": 1}
    geometry = result["geometry_payloads"]
    assert geometry["rows"] == 4
    assert geometry["unique_exact_payload_pairs"] == 3
    assert geometry["duplicate_rows"] == 1
    assert geometry["duplicate_text_bytes"] == len('{"coordinates":[[1,2]]}') + len("1,2")
    assert "private-query-canary" not in json.dumps(result)
    assert '"coordinates"' not in json.dumps(result)
    assert sum(row["bytes"] for row in result["allocations"]) <= result["page_bytes"]


def test_inventory_fails_explicitly_instead_of_returning_partial_dedup_estimate(tmp_path):
    path = tmp_path / "checkpoint.sqlite"
    restored_fixture(path)
    with pytest.raises(ValueError, match="memory budget exceeded"):
        module.inventory(path, max_unique=1)


def test_missing_database_is_not_created(tmp_path):
    path = tmp_path / "missing.sqlite"
    with pytest.raises(FileNotFoundError):
        module.inventory(path)
    assert not path.exists()


def test_shared_view_inventory_labels_logical_bytes_separately_from_physical_storage(tmp_path):
    path = tmp_path / "shared.sqlite"
    restored_fixture(path)
    with sqlite3.connect(path) as db:
        db.executescript("""
            ALTER TABLE hydro_polygon_geometries RENAME TO observation_fixture;
            CREATE VIEW hydro_polygon_geometries AS SELECT * FROM observation_fixture;
        """)
    result = module.inventory(path)
    assert result["geometry_payloads"]["rows"] == 4
    assert result["geometry_payloads"]["logical_observation_text_bytes"] > 0
    assert "hydro_polygon_geometries" not in result["row_counts"]
    assert result["row_counts"]["observation_fixture"] == 4
