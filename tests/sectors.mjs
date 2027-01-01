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
import {
  spliceBoundary,
  restoreGroup,
  transform as changeGroup,
} from "../fpv/app/scene-tools.mjs";
import { markWindow, practice } from "../fpv/app/sectors.mjs";
const section = [
  [1, 3, 1],
  [2, 3, 2],
];
assert.deepEqual(
  spliceBoundary(section, [
    [2, 3, 2],
    [3, 3, 3],
  ]),
  [[3, 3, 3]],
);
const metadata = new Map(),
  props = [["box", 1, 3, 2, 2, 2, 1, null, 0.3]],
  layers = [{ locked: false }];
const before = structuredClone([
  section,
  props,
  [{ angle: 1 }, { angle: 2 }],
  layers,
]);
changeGroup([...section, ...props], [0, 0], [1, 1], 90);
restoreGroup([structuredClone(before)], section, props, layers, metadata);
assert.deepEqual(
  [section, props, section.map((g) => metadata.get(g)), layers],
  before,
);
const marks = [
  { at: 1, text: "1" },
  { at: 2, text: "2" },
  { at: 2, text: "3" },
];
for (const t of [2.1, 1, 2.1])
  assert.equal(
    markWindow(marks, t)
      .map((m) => m.text)
      .join(""),
    t === 1 ? "1" : "123",
  );
assert.equal(
  compare(a, {
    ...a,
    course: { ...a.course, points: a.course.points.slice().reverse() },
  }),
  null,
);
assert(Math.abs(compare(a, b).rows[2].cumulative + 0.1) < 1e-8);
assert.equal(
  practice([
    { ...a, time: 3 },
    { ...a, time: 1, splits: [1] },
  ]).count,
  1,
);
const series = [4, 4, 5, 4, 4, 3, 4, 3, 3, 6].map((time, stamp) => ({
  ...a,
  time,
  stamp,
}));
assert.deepEqual(practice(series).trend, [1, 3]);
assert.equal(practice(series).chosen.time, 4);
import { changesAtGates, exclusions, referee } from "../fpv/app/sectors.mjs";
import { arch, outside, planSVG } from "../fpv/app/scene-tools.mjs";
const archSet = arch(1, 2, 12);
assert.equal(archSet[1][1] - 1, 1 - archSet[0][1]);
assert.equal(outside(archSet[0]), false);
assert.equal(outside(["wall", 48, 1, 2, 9, 1, 0, null, Math.PI / 2]), true);
assert.throws(() => arch(50, 10, 8));
const drawing = planSVG(
  [
    [0, 1, 2],
    [8, 4, 9],
  ],
  archSet,
);
assert.match(drawing, /3 · bridge · X 1.00 Z 2.00/);
assert.match(drawing, /G2/);
assert.deepEqual(
  changesAtGates(a, [flight([0.9, 2.1, 2.9]), flight([1.1, 1.9, 2.95])]),
  [0, 2, 1],
);
assert.equal(referee(12, [0.5, 0.25]).total, 12.75);
assert.throws(() => referee(12, [-3]));
assert.equal(
  exclusions({ ...a, win: false, time: 2.6, splits: [1, 2] })[0].kind,
  "сектор не завершён",
);
assert.equal(exclusions({ ...a, gaps: [[1.1, 1.25]] })[0].a, 1.1);
import { blindTracks, replaceScene } from "../fpv/app/journal.mjs";
const blind = blindTracks(
  [
    { ...a, time: 3 },
    { ...b, time: 4 },
  ],
  () => 0,
);
assert.equal(blind.paths.length, 2);
assert(!JSON.stringify(blind).includes("time"));
assert.deepEqual(
  blind.choose(0).map((r) => [r.attempt, r.selected, r.time]),
  [
    [2, true, 4],
    [1, false, 3],
  ],
);
const one = { name: "Intro", objects: [1] },
  two = { name: "Intro", objects: [2] };
const next = replaceScene([one, two], 1, { name: "Intro", objects: [3] });
assert.deepEqual(
  next.map((v) => v.objects),
  [[1], [3]],
);
assert.deepEqual(two.objects, [2]);
import {protocolTime} from "../fpv/app/sectors.mjs";
import {protocolCSV} from "../fpv/app/arena-rules.mjs";
const pilot={id:"pilot-1",time:12.3456,name:"One",phase:"final",splits:[6,12],end:"finish"};
const decision={event:"cup",pilot:pilot.id,phase:"final",base:12346,penaltyMs:125};
const ledger=[decision,{...decision,penaltyMs:1000},{...decision,phase:"qualification"},{...decision,event:"second"},{...decision,pilot:"pilot-2"}];
const judged=protocolTime(pilot,"cup",ledger);
assert.deepEqual(judged,{clean:12.346,penalty:1.125,total:13.471});
assert.ok(protocolCSV([pilot],[],"cup",ledger).includes('"One",12.346,"finish","6.000 12.000",1.125,13.471'));
