/** Regression tests for multi-court scheduling (CR-PB-2026-001, Task 3 Section 7.1).  [CR-02] */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFixtures, type MatchType, type NewMatch } from "./tournament";

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const build = (matchType: MatchType, n: number, courts: number, end?: { endDate: string; endTime: string }) =>
  buildFixtures({ matchType, teamIds: teams(n), startDate: "2026-12-05", startTime: "08:00", courts, ...end });
const when = (m: NewMatch) => `${m.date}T${m.time}`;
const minutes = (m: NewMatch) => Number(m.time!.slice(0, 2)) * 60 + Number(m.time!.slice(3));

test("RT-07: 8 teams, round robin, 2 courts: no court or team is double-booked", () => {
  const { matches } = build("rr", 8, 2);
  const bySlot = new Map<string, NewMatch[]>();
  for (const m of matches) bySlot.set(when(m), [...(bySlot.get(when(m)) ?? []), m]);
  for (const [, ms] of bySlot) {
    assert.ok(ms.length <= 2, "at most one match per court in a slot");
    assert.equal(new Set(ms.map((m) => m.court)).size, ms.length, "courts in one slot are all different");
    const playing = ms.flatMap((m) => [m.sideA, m.sideB]).map((s) => (s.t === "team" ? s.id : ""));
    assert.equal(new Set(playing).size, playing.length, "a team plays at most once per slot");
  }
  for (const m of matches) assert.ok(m.court === 1 || m.court === 2);
});

test("RT-07b: 2 courts halve the schedule (28 matches: 28 slots on 1 court, 14 on 2)", () => {
  const one = new Set(build("rr", 8, 1).matches.map(when)).size;
  const two = new Set(build("rr", 8, 2).matches.map(when)).size;
  assert.equal(one, 28);
  assert.equal(two, 14);
});

test("1 court reproduces the v1.0.0 schedule: one match every 20 minutes on court 1", () => {
  for (const type of ["rr", "ko", "groupko"] as const) {
    const timed = build(type, 6, 1).matches.filter((m) => m.date);
    timed.forEach((m, k) => {
      assert.equal(m.court, 1);
      assert.equal(minutes(m), 8 * 60 + 20 * k);
    });
  }
});

test("knockout on 2 courts: a match starts after both matches that feed it", () => {
  const { matches } = build("ko", 8, 2);
  const byId = new Map(matches.map((m) => [m.id, m]));
  for (const m of matches) {
    for (const s of [m.sideA, m.sideB]) {
      if (s.t !== "win") continue;
      const feeder = byId.get(s.m)!;
      if (feeder.date) assert.ok(when(m) > when(feeder), `M${m.no} must start after M${feeder.no}`);
    }
  }
});

test("group stage + knockout on 3 courts: the knockout starts after every group match", () => {
  const { matches } = build("groupko", 12, 3);
  const lastGroup = matches.filter((m) => m.stage === "group").map(when).sort().at(-1)!;
  for (const m of matches.filter((x) => x.stage === "ko" && x.date)) assert.ok(when(m) > lastGroup);
});

test("matches after the end time are counted as late", () => {
  // 28 matches on 1 court from 08:00; the end is 09:00, so slots 08:00-09:00 (4 matches) fit
  assert.equal(build("rr", 8, 1, { endDate: "2026-12-05", endTime: "09:00" }).late, 24);
  assert.equal(build("rr", 8, 1, { endDate: "2026-12-05", endTime: "18:00" }).late, 0);
});

test("unscheduled bye matches get no court", () => {
  const { matches } = build("ko", 5, 2);
  for (const m of matches.filter((x) => !x.date)) assert.equal(m.court, null);
});
