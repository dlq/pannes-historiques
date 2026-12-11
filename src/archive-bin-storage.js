// Versioned bin storage keeps hot readers on physical indexed tables. The
// original SQL/parameters are retained so an in-flight job can retry a rejected
// old-generation write after an atomic schema-generation switch.
export const BIN_SCHEMA_KEY = "archive_bin_schema";
const TABLE = "previous_outage_territory_bins";
const INDEX = "idx_previous_outage_territory_bins_";
const STORAGE = Object.freeze({
  "inline-v1": { table: TABLE, index: INDEX },
  "shared-v1": { table: "archive_bin_assignments_v1", index: "idx_archive_bin_assignments_v1_" },
  "rollback-v1": { table: "archive_bin_rollback_v1", index: "idx_archive_bin_rollback_v1_" },
});
const STATEMENT = Symbol("archive-bin-statement");

function sqlMask(sql) {
  let mask = "";
  let quote = null;
  let lineComment = false;
  let blockComment = false;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    const next = sql[i + 1];
    if (lineComment) {
      mask += c === "\n" ? "\n" : " ";
      if (c === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      mask += " ";
      if (c === "*" && next === "/") {
        mask += " ";
        i++;
        blockComment = false;
      }
      continue;
    }
    if (quote) {
      mask += " ";
      if (c === quote) {
        if (next === quote) {
          mask += " ";
          i++;
        } else quote = null;
      }
      continue;
    }
    if (c === "'" || c === '"' || c === "`") {
      quote = c;
      mask += " ";
    } else if (c === "-" && next === "-") {
      lineComment = true;
      mask += "  ";
      i++;
    } else if (c === "/" && next === "*") {
      blockComment = true;
      mask += "  ";
      i++;
    } else mask += c;
  }
  return mask;
}

export function rewriteArchiveBinSql(sql, generation) {
  const storage = STORAGE[generation];
  if (!storage) throw new Error("unsupported_archive_bin_schema");
  let mask = sqlMask(sql);
  let table = storage.table;
  if (
    generation === "shared-v1" &&
    /INSERT\s+INTO\s+previous_outage_territory_bins\b/i.test(mask)
  ) {
    const conflict = /\s+ON\s+CONFLICT\s*\(id\)\s+DO\s+UPDATE/i.exec(mask);
    if (!conflict) throw new Error("unsupported_archive_bin_insert");
    sql = sql.slice(0, conflict.index);
    mask = mask.slice(0, conflict.index);
    table = "archive_bin_write_v1";
  }
  const replacements = [];
  for (const match of mask.matchAll(/\bprevious_outage_territory_bins\b/g))
    replacements.push({ start: match.index, length: match[0].length, text: table });
  for (const match of mask.matchAll(/\bidx_previous_outage_territory_bins_[A-Za-z0-9_]+/g))
    replacements.push({
      start: match.index,
      length: match[0].length,
      text: storage.index + match[0].slice(INDEX.length),
    });
  for (const item of replacements.sort((a, b) => b.start - a.start))
    sql = sql.slice(0, item.start) + item.text + sql.slice(item.start + item.length);
  return sql;
}

export function rewriteArchiveBinFile(sql, generation) {
  const mask = sqlMask(sql);
  const parts = [];
  let start = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== ";") continue;
    parts.push(rewriteArchiveBinSql(sql.slice(start, i), generation));
    start = i + 1;
  }
  parts.push(rewriteArchiveBinSql(sql.slice(start), generation));
  return parts.filter((part) => part.trim()).join(";\n") + ";";
}

export function archiveBinGenerationChanged(error) {
  const text = String(error?.message || error);
  return (
    text.includes("archive_bin_generation_changed") ||
    /no such table: (?:main\.)?(?:previous_outage_territory_bins|archive_bin_assignments_v1)/.test(
      text,
    )
  );
}

export async function archiveBinDatabase(database) {
  if (database.archiveBinStorage) return database;
  let generation = "inline-v1";
  async function reload() {
    const row = await database
      .prepare("SELECT state_value FROM municipal_archive_build_state WHERE state_key = ?")
      .bind(BIN_SCHEMA_KEY)
      .first();
    generation = row ? row.state_value : "inline-v1";
    if (!STORAGE[generation]) throw new Error("unsupported_archive_bin_schema");
  }
  await reload();
  const native = (statement) => {
    const { sql, args } = statement[STATEMENT];
    const prepared = database.prepare(rewriteArchiveBinSql(sql, generation));
    return args.length ? prepared.bind(...args) : prepared;
  };
  async function execute(operation) {
    try {
      return await operation();
    } catch (error) {
      if (!archiveBinGenerationChanged(error)) throw error;
      const previous = generation;
      await reload();
      if (generation === previous) throw error;
      // The database-side guard aborted the old statement/batch atomically.
      return operation();
    }
  }
  function statement(sql, args = []) {
    return {
      [STATEMENT]: { sql, args },
      bind: (...values) => statement(sql, values),
      all: () => execute(() => native(statement(sql, args)).all()),
      first: (column) => execute(() => native(statement(sql, args)).first(column)),
      run: () => execute(() => native(statement(sql, args)).run()),
      raw: (options) => execute(() => native(statement(sql, args)).raw(options)),
    };
  }
  return {
    archiveBinStorage: true,
    get archiveBinGeneration() {
      return generation;
    },
    prepare: (sql) => statement(sql),
    batch: (statements) => execute(() => database.batch(statements.map(native))),
  };
}
