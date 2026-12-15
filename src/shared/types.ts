/**
 * Types shared by the data layer (db/schema.ts) and the domain logic (lib/).
 * Kept here, with no imports, so the database schema does not depend on the
 * domain modules and the domain does not depend on the database.  [CR-05]
 */

export type Role = "Organizer" | "Player";
export type TournamentType = "external" | "internal-plus" | "internal";
export type MatchType = "rr" | "ko" | "groupko";
export type Stage = "rr" | "group" | "ko";

// A match side: a team, a bye, the winner of another match, or a group place (e.g. 1A)
export type Src =
  | { t: "team"; id: string }
  | { t: "bye" }
  | { t: "win"; m: string }
  | { t: "grp"; g: number; r: number };

export type SetScore = { a: number; b: number; done: boolean };
export type Side = "a" | "b";
export type MatchState = {
  target: number;
  bestOf: number;
  sets: SetScore[];
  server: Side;
  winner: Side | null;
  history: string[];
};
