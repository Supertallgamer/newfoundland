import { readdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { CITIZEN_SCHEMA_SQL } from "../server/db.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const url = process.env.DATABASE_URL?.trim() ?? "";

async function migrationEntries() {
  const names = (await readdir(resolve(root, "migrations")).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  /** @type {{ name: string, sql: string }[]} */
  const fromDisk = [];
  for (const name of names) {
    fromDisk.push({
      name,
      sql: await readFile(resolve(root, "migrations", name), "utf8"),
    });
  }
  if (fromDisk.length > 0) return fromDisk;
  return [{ name: "001_citizens_v2.sql", sql: CITIZEN_SCHEMA_SQL }];
}

const entries = await migrationEntries();

if (url === "" || entries.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url,
});
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await client.query("select name from schema_migrations")).rows.map(
      (r) => r.name,
    ),
  );
  for (const entry of entries.filter((e) => !done.has(e.name))) {
    await client.query("begin");
    try {
      await client.query(entry.sql);
      await client.query("insert into schema_migrations (name) values ($1)", [
        entry.name,
      ]);
      await client.query("commit");
      console.log(`migrate: applied ${entry.name}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
