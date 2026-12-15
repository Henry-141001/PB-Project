/**
 * Marks migration 0000 (the v1 schema) as already applied on a database that
 * was built earlier with `drizzle-kit push`, so `npm run db:migrate` starts
 * from 0001 instead of trying to create tables that already exist.  [CR-01]
 *
 *   npm run db:baseline     (uses DATABASE_URL, or local PGlite when it is empty)
 *
 * Safe to run more than once: it does nothing when a migration is already recorded,
 * and refuses to run on an empty database (use `npm run db:migrate` there instead).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { db } from "../src/db";

type Rows = { rows: { n: number }[] };
const rows = async (query: ReturnType<typeof sql>) => ((await db.execute(query)) as unknown as Rows).rows;

async function main() {
  const [baseline] = readMigrationFiles({ migrationsFolder: "./drizzle" });
  if (!baseline) throw new Error("No migrations found in ./drizzle. Run `npm run db:generate` first.");

  const [{ n: tables }] = await rows(sql`
    select count(*)::int as n from information_schema.tables
    where table_schema = 'public' and table_name in ('users', 'tournaments', 'teams', 'matches')`);
  if (tables !== 4) {
    throw new Error(`Expected the 4 v1 tables, found ${tables}. On an empty database run \`npm run db:migrate\` instead.`);
  }

  await db.execute(sql`create schema if not exists drizzle`);
  await db.execute(sql`create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`);
  const [{ n: recorded }] = await rows(sql`select count(*)::int as n from drizzle.__drizzle_migrations`);
  if (recorded > 0) {
    console.log(`Nothing to do: ${recorded} migration(s) already recorded.`);
    return;
  }

  await db.execute(sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${baseline.hash}, ${baseline.folderMillis})`);
  console.log("Baseline recorded: migration 0000 is marked as applied. Run `npm run db:migrate` for later migrations.");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
