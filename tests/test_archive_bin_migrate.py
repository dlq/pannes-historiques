"""Actual staged migration, deployed JS SQL mapping, guards and current-data rollback."""

import json
import sqlite3
import subprocess

import pytest

from scripts.maintenance import archive_bin_migrate as migration
from scripts.maintenance.archive_bin_audit import TABLE, archive_queries, worker_query
from tests.test_archive_bin_storage import bin_row
from tests.test_archive_bin_storage import checkpoint as checkpoint
from tests.test_shared_geometry_migrate import Local


def mapped(sql, generation):
    code = "import {rewriteArchiveBinSql} from './src/archive-bin-storage.js'; let s=''; for await(const c of process.stdin) s+=c; const x=JSON.parse(s); process.stdout.write(JSON.stringify(rewriteArchiveBinSql(x.sql,x.generation)));"
    result = subprocess.run(
        ["node", "--input-type=module", "-e", code],
        input=json.dumps({"sql": sql, "generation": generation}),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(result.stdout)


def write(db, row, generation):
    db.db.execute(mapped(worker_query("upsertMunicipalArchiveAssignment"), generation), row)
    db.db.commit()


def test_full_migration_current_writer_and_post_reclaim_rollback(checkpoint):
    with sqlite3.connect(checkpoint) as connection:
        db = Local(connection)
        migration.stage(db)
        write(db, bin_row("during-copy"), "inline-v1")
        migration.copy(db, chunk=1, pause=0)
        migration.pack_indexes(db, cooldown=0)
        migration.publish(db)
        assert (
            db.rows(
                "SELECT state_value FROM municipal_archive_build_state WHERE state_key='archive_bin_schema'"
            )[0]["state_value"]
            == "shared-v1"
        )
        for name, (sql, params) in archive_queries(connection).items():
            # The new bin changes aggregates, but both indexed table generations
            # have identical values immediately at publication.
            assert [tuple(r) for r in connection.execute(sql, params)] == [
                tuple(r) for r in connection.execute(mapped(sql, "shared-v1"), params)
            ], name
        with pytest.raises(sqlite3.IntegrityError, match="generation_changed"):
            write(db, bin_row("stale"), "inline-v1")
        connection.rollback()
        write(db, bin_row("new-shared", mrc=""), "shared-v1")
        write(db, bin_row("one", name="Incoming renamed name", count=7), "shared-v1")
        assert db.rows(f"SELECT territory_name,event_count FROM {migration.SHARED} WHERE id='one'")[
            0
        ] == {"territory_name": "Québec", "event_count": 7}
        migration.reclaim(db, chunk=1, pause=0)
        assert not db.rows(f"SELECT 1 FROM sqlite_schema WHERE name='{TABLE}'")
        migration.rollback_start(db)
        write(db, bin_row("during-rollback"), "shared-v1")
        migration.rollback_copy(db, chunk=1, pause=0)
        expected = [
            tuple(r) for r in connection.execute(migration.source_select() + " ORDER BY b.id")
        ]
        migration.rollback_publish(db, chunk=1)
        assert [
            tuple(r) for r in connection.execute(f"SELECT * FROM {migration.ROLLBACK} ORDER BY id")
        ] == expected
        with pytest.raises(sqlite3.IntegrityError, match="generation_changed"):
            write(db, bin_row("stale-shared"), "shared-v1")
        connection.rollback()
        write(db, bin_row("new-rollback"), "rollback-v1")
        for sql, params in archive_queries_for_restored(connection):
            connection.execute(mapped(sql, "rollback-v1"), params).fetchall()
        assert not connection.execute("PRAGMA foreign_key_check").fetchall()


def archive_queries_for_restored(connection):
    for fn in [
        "municipalArchiveWindows",
        "municipalArchiveLargest",
        "municipalArchiveLatest",
        "latestMunicipalArchiveHydroPolygonId",
    ]:
        sql = worker_query(fn)
        args = (
            ("2026-01-01",) * 7
            if fn == "municipalArchiveWindows"
            else ()
            if fn == "latestMunicipalArchiveHydroPolygonId"
            else ("2026-01-01",)
        )
        yield sql, args


def test_stage_requires_complete_recovery_index_schema(checkpoint):
    with sqlite3.connect(checkpoint) as connection:
        db = Local(connection)
        db.batch(["DROP INDEX idx_previous_outage_territory_bins_latest_dedupe"])
        with pytest.raises(ValueError, match="indexes missing"):
            migration.stage(db)
        assert not db.rows("SELECT name FROM sqlite_schema WHERE name='archive_bin_metadata'")


def test_cleanup_stops_atomically_if_operator_starts_rollback(checkpoint):
    with sqlite3.connect(checkpoint) as connection:
        db = Local(connection)
        migration.stage(db)
        migration.copy(db, pause=0)
        migration.pack_indexes(db, cooldown=0)
        migration.publish(db)
        native_batch = db.batch
        interrupted = False

        def switch_after_first_delete(queries):
            nonlocal interrupted
            result = native_batch(queries)
            if not interrupted and any(
                query.startswith(f"DELETE FROM {migration.LEGACY} WHERE rowid") for query in queries
            ):
                interrupted = True
                migration.rollback_start(db)
            return result

        db.batch = switch_after_first_delete
        with pytest.raises(sqlite3.IntegrityError):
            migration.reclaim(db, chunk=1, pause=0)
        assert db.rows(f"SELECT phase FROM {migration.CONTROL}")[0]["phase"] == "rollback-copying"
        migration.rollback_copy(db, chunk=1, pause=0)
        migration.rollback_publish(db, chunk=1)
        assert db.rows(f"SELECT COUNT(*) AS n FROM {migration.ROLLBACK}") == [{"n": 3}]


def test_index_packing_resumes_after_interrupted_build(checkpoint):
    with sqlite3.connect(checkpoint) as connection:
        db = Local(connection)
        migration.stage(db)
        migration.copy(db, pause=0)
        with pytest.raises(sqlite3.IntegrityError):
            migration.publish(db)
        native_batch = db.batch
        interrupted = False

        def fail_second_build(queries):
            nonlocal interrupted
            if not interrupted and any("SET index_progress=2" in query for query in queries):
                interrupted = True
                raise RuntimeError("interrupted inactive index build")
            return native_batch(queries)

        db.batch = fail_second_build
        with pytest.raises(RuntimeError, match="interrupted"):
            migration.pack_indexes(db, cooldown=0)
        assert db.rows(f"SELECT phase,index_progress FROM {migration.CONTROL}") == [
            {"phase": "indexing", "index_progress": 1}
        ]
        assert db.rows(
            "SELECT state_value FROM municipal_archive_build_state WHERE state_key='archive_bin_schema'"
        ) == [{"state_value": "inline-v1"}]
        migration.pack_indexes(db, cooldown=0)
        assert len(db.rows(f"PRAGMA index_list({migration.SHARED})")) == 7
        migration.publish(db)
        assert db.rows(f"SELECT phase FROM {migration.CONTROL}") == [{"phase": "shared"}]
