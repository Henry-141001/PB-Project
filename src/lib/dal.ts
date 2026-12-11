import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, schema } from "@/db";
import { getSession } from "./session";
import type { MatchLite, MatchType, Role, TData, TournamentType } from "./tournament";

/** Data Access Layer: every page and action checks access here, close to the data. */

export type CurrentUser = { id: string; role: Role; name: string };

/**
 * The logged-in organizer or player (null if none), read from the signed session cookie.
 * No database trip: the cookie can't be faked, and every action still checks ownership in the database.
 */
export async function currentUser(): Promise<CurrentUser | null> {
  const s = await getSession();
  return s?.kind === "user" ? { id: s.userId, role: s.role, name: s.name } : null;
}

/** Like currentUser, but sends visitors to the right place when they can't be here. */
export async function requireUser(role?: Role): Promise<CurrentUser> {
  const s = await getSession();
  if (s?.kind === "umpire") redirect(`/t/${s.tournamentId}/score/${s.matchId}`); // umpires stay on their match
  const user = await currentUser();
  if (!user) redirect("/login");
  if (role && user.role !== role) redirect("/dashboard");
  return user;
}

export type MatchRow = typeof schema.matches.$inferSelect;
export type TeamRow = typeof schema.teams.$inferSelect;
export type TournamentRow = typeof schema.tournaments.$inferSelect;

// All three queries run at the same time, so a page waits for one database round trip, not three
export async function loadTournament(id: string) {
  const [[t], teams, matches] = await Promise.all([
    db.select().from(schema.tournaments).where(eq(schema.tournaments.id, id)),
    db.select().from(schema.teams).where(eq(schema.teams.tournamentId, id)).orderBy(asc(schema.teams.createdAt), asc(schema.teams.id)),
    db.select().from(schema.matches).where(eq(schema.matches.tournamentId, id)).orderBy(asc(schema.matches.no)),
  ]);
  return t ? { t, teams, matches } : null;
}

export function toMatchLite(m: MatchRow, withCode: boolean): MatchLite {
  return {
    id: m.id, no: m.no, stage: m.stage, groupNo: m.groupNo, round: m.round, slot: m.slot, label: m.label,
    sideA: m.sideA, sideB: m.sideB, date: m.date, time: m.time, court: m.court, state: m.state,
    ...(withCode ? { code: m.code } : {}),
  };
}

export function toTData(t: TournamentRow, teams: TeamRow[], matches: MatchRow[], withCodes = false): TData {
  return {
    matchType: t.matchType,
    groups: t.groups,
    teams: teams.map((x) => ({ id: x.id, players: x.players })),
    matches: matches.map((m) => toMatchLite(m, withCodes)),
  };
}

/** One dashboard card. Organizers also see the join code and team count; players see their team. */
export type TournamentCard = {
  id: string; name: string; type: TournamentType; startDate: string; endDate: string; location: string; category: string;
  matchType: MatchType; generated: boolean; maxTeams: number;
  code?: string; teamCount?: number; // organizer only
  myTeam?: string; // player only
};

/**
 * The signed-in user's tournaments for the dashboard, newest first: the ones an
 * organizer owns, or the ones a player joined. One query either way.  [CR-05]
 */
export async function listMyTournaments(user: CurrentUser): Promise<TournamentCard[]> {
  const T = schema.tournaments;
  const teams = schema.teams;
  if (user.role === "Organizer") {
    const rows = await db
      .select({ t: T, teamCount: sql<number>`(select count(*)::int from ${teams} where ${teams.tournamentId} = ${T.id})` })
      .from(T)
      .where(eq(T.ownerId, user.id))
      .orderBy(desc(T.createdAt));
    return rows.map(({ t, teamCount }) => ({
      id: t.id, name: t.name, type: t.type, startDate: t.startDate, endDate: t.endDate, location: t.location, category: t.category,
      matchType: t.matchType, generated: t.generated, maxTeams: t.maxTeams, code: t.code, teamCount: Number(teamCount),
    }));
  }
  const rows = await db
    .select({ t: T, players: teams.players })
    .from(teams)
    .innerJoin(T, eq(T.id, teams.tournamentId))
    .where(eq(teams.ownerId, user.id))
    .orderBy(desc(teams.createdAt));
  return rows.map(({ t, players }) => ({
    id: t.id, name: t.name, type: t.type, startDate: t.startDate, endDate: t.endDate, location: t.location, category: t.category,
    matchType: t.matchType, generated: t.generated, maxTeams: t.maxTeams, myTeam: players.join(" / "),
  }));
}

/** A tournament page: open to its organizer and to players who joined it. */
export async function tournamentAccess(id: string) {
  const user = await requireUser();
  const data = await loadTournament(id);
  if (!data) notFound();
  const isOwner = data.t.ownerId === user.id;
  const myTeam = data.teams.find((x) => x.ownerId === user.id) ?? null;
  if (!isOwner && !myTeam) notFound();
  return { user, ...data, isOwner, myTeam };
}
