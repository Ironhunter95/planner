import "server-only";
import postgres from "postgres";

/** Everything the planner stores is a small JSON document: a collection, an id and its fields. */
export const COLLECTIONS = [
  "days", "weeks", "goals", "milestones", "ideas", "tasks",
  "life", "routines", "checks", "money", "config", "events",
] as const;

export type Doc = { c: string; id: string; data: Record<string, unknown> };
export type Row = Doc & { rev: number; deleted: boolean };

const globalForDb = globalThis as unknown as { sql?: postgres.Sql; ready?: Promise<void> };

export function sql() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // prepare:false keeps this working behind Neon's connection pooler
  return (globalForDb.sql ??= postgres(url, { max: 3, idle_timeout: 20, prepare: false, onnotice: () => {} }));
}

/** Creates the tables on first use, so there is no migration step to run. */
export function ensureTables() {
  return (globalForDb.ready ??= createTables().catch((e) => {
    globalForDb.ready = undefined;
    throw e;
  }));
}

async function createTables() {
  const db = sql();
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(20270101)`;
    await tx`create sequence if not exists planner_rev`;
    await tx`
      create table if not exists planner_docs (
        collection text not null,
        id text not null,
        data jsonb not null default '{}'::jsonb,
        deleted boolean not null default false,
        rev bigint not null default nextval('planner_rev'),
        updated_at timestamptz not null default now(),
        primary key (collection, id)
      )`;
    await tx`create index if not exists planner_docs_rev on planner_docs (rev)`;
    await tx`
      create table if not exists planner_logins (
        ip text not null,
        at timestamptz not null default now()
      )`;
  });
}
