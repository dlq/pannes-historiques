import assert from "node:assert/strict";
import test from "node:test";
import {
  archiveBinDatabase,
  rewriteArchiveBinFile,
  rewriteArchiveBinSql,
} from "../src/archive-bin-storage.js";

test("storage mapping preserves literal SQL data and explicit index hints", () => {
  const sql = `SELECT 'previous_outage_territory_bins', b.id FROM previous_outage_territory_bins b INDEXED BY idx_previous_outage_territory_bins_latest_dedupe`;
  const result = rewriteArchiveBinSql(sql, "shared-v1");
  assert.match(result, /SELECT 'previous_outage_territory_bins'/);
  assert.match(result, /FROM archive_bin_assignments_v1 b INDEXED BY idx_archive_bin_assignments_v1_latest_dedupe/);
  assert.match(rewriteArchiveBinSql(sql, "rollback-v1"), /FROM archive_bin_rollback_v1/);
  assert.throws(() => rewriteArchiveBinSql(sql, "unknown"), /unsupported/);
});

test("maintenance SQL keeps quoted semicolons, comments and conflict-like labels intact", () => {
  const sql = `INSERT INTO previous_outage_territory_bins(id,territory_name) VALUES('a','x; INSERT INTO previous_outage_territory_bins ON CONFLICT(id) DO UPDATE z') ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at;
-- previous_outage_territory_bins;
INSERT INTO previous_outage_territory_bins(id,territory_name) VALUES('b','l''été') ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at;`;
  const mapped = rewriteArchiveBinFile(sql, "shared-v1");
  assert.equal((mapped.match(/INSERT INTO archive_bin_write_v1/g) || []).length, 2);
  assert.ok(mapped.includes("'x; INSERT INTO previous_outage_territory_bins ON CONFLICT(id) DO UPDATE z'"));
  assert.ok(mapped.includes("'l''été'"));
  assert.ok(mapped.includes("-- previous_outage_territory_bins;"));
});

test("an in-flight statement reloads generation and retries the same bound values after guard abort", async () => {
  let generation = "inline-v1";
  const batches = [];
  const native = {
    prepare(sql) {
      return {
        sql, args: [],
        bind(...args) { return { ...this, args }; },
        first() { return { state_value: generation }; },
      };
    },
    async batch(statements) {
      batches.push(statements);
      if (batches.length === 1) {
        generation = "shared-v1";
        throw new Error("D1_ERROR: archive_bin_generation_changed");
      }
      return [{ success: true }];
    },
  };
  const db = await archiveBinDatabase(native);
  const sql = "INSERT INTO previous_outage_territory_bins(id) VALUES (?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at";
  const statement = db.prepare(sql).bind("kept-value");
  assert.deepEqual(await db.batch([statement]), [{ success: true }]);
  assert.match(batches[0][0].sql, /previous_outage_territory_bins/);
  assert.match(batches[1][0].sql, /archive_bin_write_v1/);
  assert.deepEqual(batches[1][0].args, ["kept-value"]);
  assert.equal(db.archiveBinGeneration, "shared-v1");
});

test("bootstrap defaults only a missing marker; invalid stored generations fail closed", async () => {
  for (const value of [null, { state_value: "" }]) {
    const db = { prepare: () => ({ bind() { return this; }, first: async () => value }) };
    if (value === null) assert.equal((await archiveBinDatabase(db)).archiveBinGeneration, "inline-v1");
    else await assert.rejects(archiveBinDatabase(db), /unsupported_archive_bin_schema/);
  }
});
