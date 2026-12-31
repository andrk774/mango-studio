import assert from "node:assert/strict";
import {
  compare,
  sectors,
  ideal,
  spread,
  lapText,
} from "../fpv/app/sectors.mjs";
const flight = (times = [1, 2, 3], x = 1) => {
  const points = times.map((_, i) => [0, 4, 20 * (i + 1)]);
  const frames = Array.from(
    { length: Math.round(20 * times.at(-1)) + 1 },
    (_, i) => {
      const t = i / 20;
      return [
        t,
        t * x,
        4,
        0,
        0,
        0,
        0,
        1,
        x,
        1,
        times.filter((v) => v <= t).length,
      ];
    },
  );
  return {
    win: true,
    mode: "assist",
    engine: "7",
    course: { points },
    config: { name: "A" },
    splits: times,
    frames,
    data: frames.map((_, i) => [0, 0, [0.6, 0, -0.6][i % 3], 0, 12, 3, 0]),
  };
};
const a = flight(),
  b = flight([1, 2.2, 3.1], 2);
const valid = sectors(a);
assert.equal(valid[0].distance, 1);
assert(Math.abs(valid[0].wh - 0.01) < 1e-8);
assert.equal(valid[0].flips[2], 13);
assert.equal(sectors(flight([1, 2, 3], 0))[0].distance, 0);
assert(Math.abs(sectors(flight([1, 2, 3], 0))[0].hoverWh - 0.01) < 1e-8);
assert.equal(compare(a, b).count, 3);
assert(Math.abs(ideal([a, b]) - 2.9) < 1e-8);
assert.deepEqual(spread([a, b])[1], { min: 1, max: 2, count: 2 });
const gapped = structuredClone(b);
gapped.frames.splice(24, 4);
gapped.data.splice(24, 4);
const cmp = compare(a, gapped);
assert.equal(cmp.count, 2);
assert.equal(cmp.rows[1].issue, "record");
assert.equal(cmp.rows[1].delta, null);
assert(Math.abs(cmp.delta - 0.1) < 1e-8);
assert.equal(ideal([a, { ...b, wind: 10 }]), null);
assert.equal(ideal([{ ...a, contacts: [1.4] }, gapped]), null);
assert.equal(compare(a, { ...b, splits: [1] }).count, 1);
assert.equal(compare(a, { ...b, gaps: [[1.2, 1.3, 1]] }).count, 2);
assert.equal(compare(a, { ...b, gaps: [[0.9, 1.1, 1]] }).count, 1);
assert.equal(compare(a, { ...b, gaps: [[0, 4, 5]] }).delta, null);
assert.equal(compare(a, { ...b, course: { points: [] } }), null);
assert.equal(sectors({ ...a, data: undefined })[1].wh, null);
assert(
  Math.abs(sectors({ ...a, splits: [0.775, 1.21, 3] })[1].distance - 0.435) <
    1e-8,
);
console.log(
  "FPV · intervals, clock gaps, lap comparison, clean sectors, spread, positions, input and energy OK",
);
import { technicalStop, missedSteps } from "../fpv/app/training.mjs";
const gaps = [];
missedSteps(gaps, 0.16, 1, 1 / 120);
assert(!technicalStop(gaps, 1 / 120));
missedSteps(gaps, 1.2, 10, 1 / 120);
assert(technicalStop(gaps, 1 / 120));

assert.match(lapText(a, []), /mWh\/m · ▰/);
