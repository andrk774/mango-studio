import assert from "node:assert/strict";
import { schedule, rank, planning, table } from "../fpv/app/league.mjs";
for (let n = 2; n <= 16; n++) {
  const names = Array.from({ length: n }, (_, i) => String(i));
  const { heats } = schedule(names);
  assert.equal(heats.length, (n * (n - 1)) / 2);
  assert.equal(
    new Set(heats.map((h) => h.pair.slice().sort().join("/"))).size,
    heats.length,
  );
  for (const name of names) {
    assert.equal(
      new Set(heats.filter((h) => h.pair.includes(name)).map((h) => h.round))
        .size,
      n - 1,
    );
  }
}
assert.throws(() => schedule(["A", "a"]));
const m = schedule(["A", "B", "C"], () => 0.99),
  pair = m.heats[0].pair;
const earlier = { track: "A", seconds: 80, rest: 20, warm: 10 },
  later = { ...earlier, track: "B", seconds: 20 };
m.heats[0].rules = earlier;
const plan = planning(m, later);
assert.equal(plan[1].slot, 90);
assert.equal(plan[1].short.length, 1);
const ok = (time) => ({ status: "OK", time });
const invalid = { status: "DQ", reason: "Wrong track" };
assert.throws(() => rank(pair, [ok(30), ok(0)], 80));
assert.throws(() => rank(pair, [ok(25), ok(21)], 20));
assert.throws(() => rank(pair, [ok(2), { status: "DNF", reason: " " }], 20));
const fin = rank(pair, [ok(21), invalid], 80);
assert.equal(fin.winner, pair[0]);
assert.equal(fin.result[1].ms, null);
assert(rank(pair, [ok(21), ok(21)], 80).tie);
m.heats[0].official = fin;
m.heats.push({
  pair,
  rules: later,
  official: rank(pair, [ok(15), ok(13)], 20),
});
assert.equal(table(m, 0)[0].score, 4);
assert.equal(table(m, 1)[0].score, 3);
console.log("All pairs 2..16, rest, ties, discarded times and DQ OK");

import { markers } from "../fpv/app/optics.mjs";
for (const mode of ["shapes", "line", "bars"]) {
  const series = [0, 1, 2, 3].map((i) => markers(i, mode));
  assert.equal(new Set(series).size, 4);
  assert.equal(markers(4, mode), series[0]);
}
