/**
 * Postgres when DATABASE_URL is set; otherwise in-memory PGlite for local/dev.
 */
import { readdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

/**
 * Embedded fallback so hosted runtimes still create citizen tables when the
 * migrations/ folder is missing from the traced serverless bundle.
 */
export const CITIZEN_SCHEMA_SQL = `
create table if not exists citizens (
  id text primary key,
  username text not null unique,
  password_hash text not null,
  display_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists citizen_sessions (
  token text primary key,
  citizen_id text not null references citizens(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists citizen_sessions_citizen_id_idx on citizen_sessions(citizen_id);
create index if not exists citizen_sessions_expires_at_idx on citizen_sessions(expires_at);

create table if not exists chat_messages (
  id text primary key,
  citizen_id text not null references citizens(id) on delete cascade,
  username text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_created_at_idx on chat_messages(created_at);

create table if not exists votes (
  id text primary key,
  title text not null,
  summary text not null default '',
  status text not null default 'open',
  created_by text not null,
  created_at timestamptz not null default now(),
  closes_at timestamptz
);

create table if not exists vote_options (
  id text primary key,
  vote_id text not null references votes(id) on delete cascade,
  label text not null,
  sort_order int not null default 0
);

create index if not exists vote_options_vote_id_idx on vote_options(vote_id);

create table if not exists vote_ballots (
  vote_id text not null references votes(id) on delete cascade,
  citizen_id text not null references citizens(id) on delete cascade,
  option_id text not null references vote_options(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (vote_id, citizen_id)
);

create index if not exists vote_ballots_option_id_idx on vote_ballots(option_id);
`.trim();

export const CITIZEN_STATUS_SQL = `
alter table citizens
  add column if not exists status text not null default 'pending';

alter table citizens
  add column if not exists application_note text not null default '';

-- One-time backfill (schema_migrations runs this once on hosted Postgres).
update citizens set status = 'approved' where status = 'pending';

create index if not exists citizens_status_idx on citizens(status);
`.trim();

const EMBEDDED_MIGRATIONS = [
  { name: "001_citizens_v2.sql", sql: CITIZEN_SCHEMA_SQL },
  { name: "002_citizen_status.sql", sql: CITIZEN_STATUS_SQL },
];

/** @type {pg.Pool | undefined} */
let pool;
/** @type {Promise<PGlite> | undefined} */
let local;
/** @type {Promise<void> | undefined} */
let postgresReady;

/**
 * @template T
 * @param {string} text
 * @param {unknown[]} [params]
 * @returns {Promise<T[]>}
 */
export async function sql(text, params = []) {
  if (databaseUrl !== "") {
    await ensurePostgresMigrations();
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return /** @type {T[]} */ ((await pool.query(text, params)).rows);
  }
  local ??= startLocal().catch((error) => {
    local = undefined;
    throw error;
  });
  return (await (await local).query(text, params)).rows;
}

async function migrationEntries() {
  const dir = resolve(APP_ROOT, "migrations");
  const names = (await readdir(dir).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  /** @type {{ name: string, sql: string }[]} */
  const fromDisk = [];
  for (const name of names) {
    fromDisk.push({
      name,
      sql: await readFile(resolve(dir, name), "utf8"),
    });
  }
  if (fromDisk.length > 0) return fromDisk;
  return EMBEDDED_MIGRATIONS;
}

/** Apply pending SQL migrations once per process when hosted Postgres is used. */
async function ensurePostgresMigrations() {
  if (databaseUrl === "") return;
  postgresReady ??= (async () => {
    const entries = await migrationEntries();
    if (entries.length === 0) return;
    const client = new pg.Client({
      connectionString:
        process.env.DATABASE_URL_UNPOOLED?.trim() || databaseUrl,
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
          await client.query(
            "insert into schema_migrations (name) values ($1)",
            [entry.name],
          );
          await client.query("commit");
        } catch (error) {
          await client.query("rollback");
          throw error;
        }
      }
    } finally {
      await client.end();
    }
  })().catch((error) => {
    postgresReady = undefined;
    throw error;
  });
  await postgresReady;
}

async function startLocal() {
  const db = new PGlite();
  for (const entry of await migrationEntries()) {
    await db.exec(entry.sql);
  }
  return db;
}

export function usingPostgres() {
  return databaseUrl !== "";
}
