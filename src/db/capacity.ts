/**
 * Tournament capacity as an atomic counter.  [CR-03]
 *
 * Before: joining counted the teams, then inserted a team, in two separate queries.
 * Two players joining at the same moment could both see one free place and both
 * get in, so a tournament could end up with more than max_teams teams.
 *
 * Now: a single conditional UPDATE claims a place. The database applies it to the
 * row one request at a time, so at most max_teams claims can ever succeed.
 * This is the same "claim first" pattern generateFixtures already uses.
 */
import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

type AnyDb = PgDatabase<PgQueryResultHKT, typeof schema>;
const T = schema.tournaments;

/** Takes one free place. Returns false when the tournament is full, already drawn, or missing. */
export async function claimTeamSlot(db: AnyDb, tournamentId: string): Promise<boolean> {
  const rows = await db
    .update(T)
    .set({ teamCount: sql`${T.teamCount} + 1` })
    .where(and(eq(T.id, tournamentId), eq(T.generated, false), lt(T.teamCount, T.maxTeams)))
    .returning({ id: T.id });
  return rows.length > 0;
}

/** Gives a place back after a team leaves, is removed, or its insert failed. Never goes below 0. */
export async function releaseTeamSlot(db: AnyDb, tournamentId: string): Promise<void> {
  await db
    .update(T)
    .set({ teamCount: sql`${T.teamCount} - 1` })
    .where(and(eq(T.id, tournamentId), gt(T.teamCount, 0)));
}
