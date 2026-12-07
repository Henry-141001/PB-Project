/** Regression tests for rally scoring (CR-PB-2026-001, Task 3 Section 7.1).  [CR-04] */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { MatchState, Side } from "../shared/types";
import { applyScore, initialState, setsWon } from "./scoring";
import { gamesWon } from "./tournament";

const point = (st: MatchState, side: Side) => applyScore(st, { type: "point", side }).state;
const rally = (st: MatchState, a: number, b: number) => {
  for (let i = 0; i < Math.max(a, b); i++) {
    if (i < a) st = point(st, "a");
    if (i < b) st = point(st, "b");
  }
  return st;
};

test("RT-01: a set force-closed on a tie counts for neither side", () => {
  let st = rally(initialState(11, 3), 5, 5);
  st = applyScore(st, { type: "newSet", force: true }).state;
  assert.deepEqual(st.sets[0], { a: 5, b: 5, done: true });
  assert.deepEqual(gamesWon(st), { a: 0, b: 0 }); // v1.0.0 returned { a: 0, b: 1 }
  assert.equal(setsWon(st, "a"), 0);
  assert.equal(setsWon(st, "b"), 0);
});

test("RT-01b: a set force-closed with a leader still counts for the leader", () => {
  let st = rally(initialState(11, 3), 6, 4);
  st = applyScore(st, { type: "newSet", force: true }).state;
  assert.deepEqual(gamesWon(st), { a: 1, b: 0 });
});

test("RT-03: a set needs a 2-point lead past the target", () => {
  let st = rally(initialState(11, 3), 10, 10);
  st = point(st, "a"); // 11-10
  assert.equal(st.sets[0].done, false);
  const r = applyScore(st, { type: "point", side: "a" }); // 12-10
  assert.equal(r.state.sets[0].done, true);
  assert.equal(r.event?.kind, "set");
});

test("RT-04: undo after a set win reopens the set with the previous score", () => {
  let st = rally(initialState(11, 3), 10, 10);
  st = point(point(st, "a"), "a"); // 12-10, set won
  st = applyScore(st, { type: "undo" }).state;
  assert.deepEqual(st.sets, [{ a: 11, b: 10, done: false }]);
});

test("a best-of-3 match ends when one side wins 2 sets", () => {
  let st = rally(initialState(11, 3), 11, 0);
  st = applyScore(st, { type: "newSet" }).state;
  const r = applyScore(rally(st, 10, 0), { type: "point", side: "a" });
  assert.equal(r.state.winner, "a");
  assert.equal(r.event?.kind, "match");
});
