/** Regression tests for fixtures and standings (CR-PB-2026-001, Task 3 Section 7.1).  [CR-04] */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFixtures, standings, type MatchLite } from "./tournament";

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const fixtures = (matchType: "rr" | "ko" | "groupko", n: number) =>
  buildFixtures({ matchType, teamIds: teams(n), startDate: "2026-12-01", startTime: "08:00" });

test("RT-05: round robin with 6 teams plays every pair exactly once", () => {
  const { matches } = fixtures("rr", 6);
  const pairs = matches.map((m) => {
    assert.ok(m.sideA.t === "team" && m.sideB.t === "team");
    return [m.sideA.id, m.sideB.id].sort().join("-");
  });
  assert.equal(matches.length, 15);
  assert.equal(new Set(pairs).size, 15);
});

test("RT-06: knockout with 5 teams makes a bracket of 8 with 3 byes for the top seeds", () => {
  const { matches, draw } = fixtures("ko", 5);
  const first = matches.filter((m) => m.round === 0);
  const sides = first.flatMap((m) => [m.sideA, m.sideB]);
  assert.equal(sides.length, 8);
  assert.equal(sides.filter((s) => s.t === "bye").length, 3);
  const byeSeeds = first
    .filter((m) => m.sideA.t === "bye" || m.sideB.t === "bye")
    .map((m) => {
      const team = m.sideA.t === "team" ? m.sideA : m.sideB;
      assert.ok(team.t === "team");
      return draw.indexOf(team.id) + 1;
    })
    .sort();
  assert.deepEqual(byeSeeds, [1, 2, 3]);
});

test("group stage puts at least 3 teams in each group", () => {
  const { groups } = fixtures("groupko", 12);
  assert.ok(groups);
  for (const g of groups) assert.ok(g.length >= 3);
});

test("standings never credit a tied set to either side", () => {
  const m: MatchLite = {
    id: "m1", no: 1, stage: "rr", groupNo: null, round: 1, slot: null, label: "Round 1", date: null, time: null,
    sideA: { t: "team", id: "A" }, sideB: { t: "team", id: "B" },
    state: { target: 11, bestOf: 3, server: "a", winner: "a", history: [],
      sets: [{ a: 5, b: 5, done: true }, { a: 11, b: 4, done: true }, { a: 11, b: 9, done: true }] },
  };
  const [first, second] = standings(["A", "B"], [m]);
  assert.equal(first.id, "A");
  assert.equal(first.gw, 2);
  assert.equal(second.gw, 0); // v1.0.0 gave B one game for the 5-5 set
});
