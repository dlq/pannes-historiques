"""Exercise the actual staged SQL with concurrent writes and post-reclaim rollback."""

import sqlite3

import pytest

from scripts.maintenance import shared_geometry_migrate as migration


class Local:
    def __init__(self, db):
        self.db = db
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")

    def batch(self, queries):
        results = []
        with self.db:
            # Python's context manager does not BEGIN for SELECT/DDL automatically.
            self.db.execute("BEGIN")
            for sql in queries:
                cursor = self.db.execute(sql)
                rows = [dict(row) for row in cursor.fetchall()] if cursor.description else []
                results.append({"success": True, "results": rows})
        return results

    def rows(self, sql):
        return self.batch([sql])[0]["results"]


def polygon(identifier, geometry='{"type":"Polygon","coordinates":[]}', raw="1,2 3,4"):
    return (
        identifier,
        "bispoly",
        "20261211190000",
        identifier,
        "Name",
        1.0,
        2.0,
        0.0,
        1.0,
        2.0,
        3.0,
        geometry,
        raw,
        "2026-12-11T19:00:00Z",
    )


def insert(db, row):
    # Synthetic values only; no production content is part of the fixtures.
    db.db.execute(
        "INSERT OR REPLACE INTO hydro_polygon_geometries VALUES("
        + ",".join("?" for _ in row)
        + ")",
        row,
    )
    db.db.commit()


@pytest.fixture
def db():
    with sqlite3.connect(":memory:") as connection:
        adapter = Local(connection)
        adapter.batch(migration.sql_file("legacy.sql"))
        for identifier in ("one", "two", "three"):
            insert(adapter, polygon(identifier))
        yield adapter


def assert_rows(db, expected):
    actual = {
        row["id"]: tuple(row[c] for c in migration.COLUMNS)
        for row in db.rows("SELECT * FROM hydro_polygon_geometries")
    }
    assert actual == {row[0]: row for row in expected}
    assert not db.rows("PRAGMA foreign_key_check")


def test_concurrent_copy_cutover_legacy_contract_and_post_reclaim_rollback(db):
    db.batch(migration.sql_file("stage.sql"))
    db.batch(migration.backfill_batch(0, 1))
    insert(db, polygon("four"))  # Beyond original high-water mark: mirror must capture it.
    insert(db, polygon("one", raw="changed raw coordinates"))  # Replaced, already-copied row.
    db.batch(["DELETE FROM hydro_polygon_geometries WHERE id='two'"])
    migration.copy(db, chunk=1, pause=0)
    assert (
        migration.verify(db, "hydro_polygon_geometries", "hydro_polygon_geometries_shared")[
            "original_rows"
        ]
        == 3
    )
    migration.cutover(db)
    insert(db, polygon("five", geometry="different exact geometry"))
    insert(db, polygon("five", geometry="different exact geometry"))
    assert len(db.rows("SELECT * FROM hydro_geometry_payloads")) == 3
    with pytest.raises(sqlite3.IntegrityError):
        db.batch(
            [
                "INSERT INTO hydro_polygon_geometries SELECT * FROM hydro_polygon_geometries WHERE id='five'"
            ]
        )
    migration.verify(db, "hydro_polygon_geometries_legacy", "hydro_polygon_geometries")
    migration.reclaim(db)
    migration.rollback_start(db)
    # New and changed writes during rollback must also be retained.
    insert(db, polygon("six"))
    db.batch(["UPDATE hydro_polygon_geometries SET name='updated' WHERE id='three'"])
    db.batch(["DELETE FROM hydro_polygon_geometries WHERE id='four'"])
    migration.rollback_copy(db, chunk=1, pause=0)
    before = [
        tuple(row[c] for c in migration.COLUMNS)
        for row in db.rows("SELECT * FROM hydro_polygon_geometries")
    ]
    migration.rollback_finish(db)
    assert_rows(db, before)
    assert db.rows("SELECT type FROM sqlite_schema WHERE name='hydro_polygon_geometries'") == [
        {"type": "table"}
    ]


def test_guard_failure_rolls_back_entire_batch_and_cutover_requires_complete_copy(db):
    db.batch(migration.sql_file("stage.sql"))
    with pytest.raises(sqlite3.IntegrityError):
        db.batch(
            [
                "INSERT INTO hydro_geometry_payloads(geometry_geojson,raw_coordinates) VALUES('x','y')",
                "UPDATE geometry_sharing_migration SET guard=0 WHERE id=1",
            ]
        )
    assert db.rows("SELECT COUNT(*) AS n FROM hydro_geometry_payloads")[0]["n"] == 0
    with pytest.raises(sqlite3.IntegrityError):
        migration.cutover(db)
    assert (
        db.rows("SELECT type FROM sqlite_schema WHERE name='hydro_polygon_geometries'")[0]["type"]
        == "table"
    )


def test_parity_rejects_corrupted_geometry_and_preserves_original(db):
    db.batch(migration.sql_file("stage.sql"))
    migration.copy(db, chunk=2, pause=0)
    db.batch(["UPDATE hydro_geometry_payloads SET raw_coordinates='corrupt'"])
    with pytest.raises(ValueError, match="parity"):
        migration.verify(db, "hydro_polygon_geometries", "hydro_polygon_geometries_shared")
    assert_rows(db, [polygon(i) for i in ("one", "two", "three")])


def test_rollback_while_legacy_copy_is_still_retained(db):
    db.batch(migration.sql_file("stage.sql"))
    migration.copy(db, pause=0)
    migration.cutover(db)
    insert(db, polygon("after-cutover"))
    migration.rollback_start(db)
    migration.rollback_copy(db, pause=0)
    migration.rollback_finish(db)
    assert_rows(db, [polygon(i) for i in ("one", "two", "three", "after-cutover")])


def test_d1_export_view_trigger_order_restores_data_without_replaying_triggers():
    import io

    from scripts.maintenance.d1_restore_order import ordered_restore

    dump = """CREATE TABLE payloads(id INTEGER PRIMARY KEY, value TEXT);
CREATE TABLE observations(id TEXT PRIMARY KEY, payload_id INTEGER);
CREATE TRIGGER add_observation INSTEAD OF INSERT ON legacy BEGIN
 INSERT INTO payloads(value) VALUES(NEW.value);
 INSERT INTO observations VALUES(NEW.id,last_insert_rowid());
END;
INSERT INTO payloads VALUES(1,'semi;colon'); INSERT INTO observations VALUES('one',1);
CREATE VIEW legacy AS SELECT o.id,p.value FROM observations o JOIN payloads p ON p.id=o.payload_id;
"""
    output = io.StringIO()
    ordered_restore(io.StringIO(dump), output)
    assert migration.restore_statements(dump)  # Same bounded schema helper used by D1 probe.
    with sqlite3.connect(":memory:") as connection:
        connection.executescript(output.getvalue())
        assert connection.execute("SELECT * FROM legacy").fetchall() == [("one", "semi;colon")]
        connection.execute("INSERT INTO legacy VALUES('two','new')")
        assert connection.execute("SELECT COUNT(*) FROM payloads").fetchone()[0] == 2
    with pytest.raises(ValueError, match="Incomplete"):
        ordered_restore(io.StringIO("INSERT INTO missing VALUES('unfinished"), io.StringIO())


def test_reclaim_timeout_after_commit_is_reconciled_without_retrying_destructive_sql(db):
    db.batch(migration.sql_file("stage.sql"))
    migration.copy(db, pause=0)
    migration.cutover(db)
    original_batch = db.batch
    attempted = []

    def ambiguous_batch(queries):
        result = original_batch(queries)
        if "DROP TABLE hydro_polygon_geometries_legacy" in queries:
            attempted.append("drop")
            raise TimeoutError("response lost after commit")
        return result

    db.batch = ambiguous_batch
    migration.reclaim(db)
    migration.reclaim(db)
    assert attempted == ["drop"]
    assert migration.reclaim_complete(db)
    assert_rows(db, [polygon(i) for i in ("one", "two", "three")])
