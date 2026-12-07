/**
 * RT-02: the team limit holds when many players join at once.  [CR-04]
 * Runs against a throwaway in-memory PGlite database built from the real migrations,
 * so it never touches Neon or the local .pglite folder.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { claimTeamSlot, releaseTeamSlot } from "./capacity";
import * as schema from "./schema";

async function freshDb() {
  const db = drizzle(new PGlite(), { schema }); // in memory
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.insert(schema.users).values({ id: "u1", name: "Org", email: "org@example.test", phone: "0100000000", passwordHash: "x", role: "Organizer" });
  return db;
}

async function addTournament(db: Awaited<ReturnType<typeof freshDb>>, id: string, maxTeams: number, teamCount: number, generated = false) {
  await db.insert(schema.tournaments).values({
    id, code: id.toUpperCase().padEnd(6, "X"), ownerId: "u1", name: id, location: "Hall", organizer: "Org", orgPhone: "0100000000",
    type: "external", matchType: "rr", category: "Open", maxTeams, teamCount, generated,
    startDate: "2026-12-01", endDate: "2026-12-01", startTime: "08:00", endTime: "17:00",
  });
}

const countOf = async (db: Awaited<ReturnType<typeof freshDb>>, id: string) =>
  (await db.select({ n: schema.tournaments.teamCount }).from(schema.tournaments).where(eq(schema.tournaments.id, id)))[0].n;

test("RT-02: 20 simultaneous joins with 1 place left let exactly 1 in", async () => {
  const db = await freshDb();
  await addTournament(db, "full1", 4, 3);
  const results = await Promise.all(Array.from({ length: 20 }, () => claimTeamSlot(db, "full1")));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await countOf(db, "full1"), 4);
});

test("no place can be claimed once the draw is done", async () => {
  const db = await freshDb();
  await addTournament(db, "drawn1", 8, 2, true);
  assert.equal(await claimTeamSlot(db, "drawn1"), false);
});

test("releasing a place never takes the count below 0", async () => {
  const db = await freshDb();
  await addTournament(db, "empty1", 4, 0);
  await releaseTeamSlot(db, "empty1");
  assert.equal(await countOf(db, "empty1"), 0);
});

test("the backfill in migration 0001 sets team_count from the existing teams", async () => {
  const db = await freshDb();
  await addTournament(db, "old1", 8, 0); // a v1 tournament: teams exist, counter still 0
  await db.insert(schema.users).values({ id: "u2", name: "P2", email: "p2@example.test", phone: "0100000002", passwordHash: "x", role: "Player" });
  await db.insert(schema.teams).values([
    { id: "tm1", tournamentId: "old1", ownerId: "u1", players: ["A"] },
    { id: "tm2", tournamentId: "old1", ownerId: "u2", players: ["B"] },
  ]);
  const file = readFileSync("./drizzle/0001_team_count.sql", "utf8");
  const backfill = file.split("--> statement-breakpoint").find((s) => s.includes("UPDATE"));
  assert.ok(backfill, "migration 0001 must contain the backfill UPDATE");
  await db.execute(backfill);
  assert.equal(await countOf(db, "old1"), 2);
});
