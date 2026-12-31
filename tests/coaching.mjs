import { optics } from "../fpv/app/optics.mjs";
import assert from "node:assert/strict";
import {
  accelerations,
  passage,
  exitAngle,
  stats,
} from "../fpv/app/coaching.mjs";
import {
  sports,
  applyLimit,
  cleanPair,
  companion,
  corridor,
  sportsReport,
} from "../fpv/app/sports.mjs";
import { banked, tiltProjection, adjustTelemetry } from "../fpv/app/optics.mjs";
import { validateTrack } from "../fpv/app/course.mjs";
for (const track of Object.values(sports)) validateTrack({ ...track, map: 0 });
globalThis.document = { documentElement: { lang: "ru" } };
const frame = (t, z, x = 0, y = 4, v = 20) => [t, x, y, z, 0, 0, 0, 1, v, 1, 0];
const r = {
  time: 3,
  frames: Array.from({ length: 61 }, (_, i) => frame(i / 20, 40 - i)),
  splits: [1, 2, 3],
  course: {
    points: [
      [0, 4, 20],
      [0, 4, 0],
      [0, 4, -20],
    ],
  },
  contacts: [],
  gaps: [],
};
const pass = passage(r);
assert.equal(pass.entries.length, 3);
assert.equal(stats(pass.entries, "speed", 5)[0].misses, 0);
assert.equal(cleanPair(r, pass), true);
assert.equal(cleanPair({ ...r, contacts: [1.5] }, pass), false);
let unlocked = false;
assert.match(
  sportsReport(
    { ...r, sportsMode: "slalom" },
    new Set(),
    () => (unlocked = true),
  ),
  /открылся/,
);
assert(unlocked);
assert.match(
  sportsReport({ ...r, sportsMode: "beat", interval: 1 }, new Set()),
  /#3 · 0.00/,
);
assert.equal(exitAngle(r, 0), -Math.PI / 2);
assert.equal(exitAngle(r, 2), null);
const miss = structuredClone(r);
miss.frames[20][1] = 3;
assert.equal(passage(miss).entries[0].miss, true);
const turn = structuredClone(r);
turn.frames[35][2] = 2;
assert.equal(passage(turn).losses[1].drop, 2);
const reset = structuredClone(r);
reset.frames[26][8] = 0;
reset.frames[29][3] = 19;
reset.frames[29][8] = 1;
const loss = passage(reset).returns[0];
assert.equal(loss.gate, 1);
assert.equal(loss.back.toFixed(2), "0.15");
assert.equal(loss.run.toFixed(2), "0.05");
const gateOrder = passage({ ...r, splits: [] });
assert.deepEqual(gateOrder.mistakes, [
  [1, 2],
  [1, 3],
]);
const ticks = new Set();
assert.equal(applyLimit([0, 0, 1, 0], 2, ticks)[2], 0.58);
assert(ticks.has(3));
assert.equal(applyLimit([0, 0, -0.4, 0], 1, ticks)[2], -0.4);
assert.equal(ticks.size, 1);
const arc = {
  splits: [0.1],
  frames: Array.from({ length: 120 }, (_, i) => {
    const t = i * 0.05,
      [x, y, z] = companion(t - 1);
    return frame(t, z, x, y);
  }),
};
assert.deepEqual(corridor(arc), { within: 1, held: 1 });
assert.equal(
  accelerations(r).reduce((n, row) => n + row[1], 0),
  0,
);
const spin = structuredClone(r);
spin.frames[20][6] = 1;
spin.frames[20][7] = 0;
assert(Math.max(...accelerations(spin).map((v) => v[1])) > 5000);
assert.equal(banked(spin.frames[20].slice(1)), true);
assert.equal(banked(spin.frames[21].slice(1)), false);
const level = tiltProjection(r.frames[0], r.course.points[0], 0, 80, 1);
const tilted = tiltProjection(r.frames[0], r.course.points[0], 15, 80, 1);
assert.equal(level.gate[1], 0);
assert(tilted.gate[1] < 0);
console.log(
  "Interval, height, slalom, rhythm, gate order, reset, camera angles and clean sectors OK",
);

const meters = { children: [{}, {}, {}] };
optics.primary = "1";
adjustTelemetry(meters, spin.frames[20].slice(1));
assert.deepEqual(
  meters.children.map((m) => m.hidden),
  [true, false, true],
);
adjustTelemetry(meters, spin.frames[21].slice(1));
assert.deepEqual(
  meters.children.map((m) => m.hidden),
  [false, false, false],
);
