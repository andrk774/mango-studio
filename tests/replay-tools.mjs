import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cutList,
  sourceTime,
  editVtt,
  importEdit,
  sourceId,
  subtitles,
} from "../fpv/app/recording.mjs";
import { framing, occluded } from "../fpv/app/optics.mjs";
const frame = (t, z = 0) => [t, 0, 0, z, 0, 0, 0, 1, 0, 1, 0];
const r = {
  time: 26,
  course: { points: [[0, 0, -10]] },
  config: { tilt: 0 },
  frames: [frame(0), frame(26)],
  splits: [4],
  marks: [
    { at: 4, text: "here" },
    { at: 8, text: "remove" },
  ],
};
test("2791–2800 · non-destructive edit, gate boundaries, speed, filtering and source match", async () => {
  const a = cutList(r, [
    { from: 0, to: 4 },
    { from: 20, to: 26 },
  ]);
  assert.equal(a.time, 10);
  assert.equal(sourceTime(a, 7), 23);
  const b = cutList(
    r,
    [
      { from: 2, to: 4, speed: 0.5 },
      { from: 4, to: 10 },
    ],
    [1],
  );
  assert.equal(b.time, 10);
  assert.equal(b.cues.length, 2);
  assert.equal(b.cues[0].at, 4);
  const vtt = editVtt(b);
  assert.match(vtt, /line:80%/);
  assert.match(vtt, /line:90%/);
  assert.ok(!vtt.includes("remove"));
  assert.equal(r.marks.length, 2);
  assert.ok(!subtitles(r, 0, 4).includes("here"));
  const value = { source: await sourceId(r), cuts: b.cuts, exclude: [1] };
  assert.deepEqual(await importEdit(r, value), b);
  await assert.rejects(
    importEdit({ ...r, frames: [frame(0, 1), frame(26)] }, value),
  );
});
test("2761–2770 · projection, obstruction, arc and gaps", () => {
  const a = framing(r, { min: 0.05 });
  assert.equal(a.visible, 26);
  assert.equal(a.ratio, 1);
  const combo = framing(
    {
      ...r,
      time: 5,
      frames: [0, 0, -6, -6, -9, -9].map((z, i) => frame(i, z)),
    },
    { min: 0.08, max: 0.3 },
  );
  assert.deepEqual(combo.takes, [
    { from: 0, to: 1 },
    { from: 2, to: 3 },
    { from: 4, to: 5 },
  ]);
  assert.equal(framing(r, { min: 0.03, max: 0.04 }).best[2], 26);
  assert.ok(a.trace[0].offset > 0);
  assert.equal(a.trace[1].lead, null);
  assert.equal(framing({ ...r, course: { points: [[0, 0, 10]] } }).visible, 0);
  const hidden = framing({
    ...r,
    frames: [
      frame(0, -20),
      frame(1),
      frame(2, -20),
      frame(6),
      frame(10, -20),
      frame(12),
    ],
  });
  assert.deepEqual(hidden.longest, { start: 2, length: 4 });
  const lift = {
    ...r,
    time: 4,
    course: { points: [[0, 1, -10]], objects: [["wall", 0, -5, 2, 1, 2, 0]] },
    frames: [1, 3, 4, 5].map((y, i) => [i, 0, y, ...frame(i).slice(3)]),
  };
  assert.deepEqual(framing(lift).lift, {
    start: 0,
    first: 1,
    end: 3,
    duration: 3,
    pass: true,
  });
  assert.equal(framing(lift, { deadline: 2 }).lift.pass, false);
  assert.ok(occluded([0, 1, 0], [0, 1, -10], [["wall", 0, -5, 2, 1, 2, 0]]));
  const frames = Array.from({ length: 25 }, (_, i) => {
    const x = (i * Math.PI) / 12;
    return [
      i,
      10 * Math.sin(x),
      0,
      10 * Math.cos(x),
      0,
      Math.sin(x / 2),
      0,
      Math.cos(x / 2),
      0,
      1,
      0,
    ];
  });
  assert.ok(framing({ ...r, course: { points: [[0, 0, 0]] }, frames }).orbit);
});
import {
  trainingRelay,
  checkpoint,
  relayInput,
  acceptRelay,
  relayDurations,
  relayOrders,
} from "../fpv/app/arena-rules.mjs";
test("2781–2790 · rehearsal boundaries, acknowledgements, accounting and permutations", () => {
  const relay = trainingRelay(["P", "Q", "R"], 6),
    zero = [0, 0, 0, 0];
  assert.equal(acceptRelay(relay, "Q", 0, 0), false);
  checkpoint(relay, 2, 10);
  assert.equal(relayInput(relay, "Q", 0, [0, 0, 1, 0]), false);
  assert.equal(relay.ready, false);
  relayInput(relay, "Q", 0, zero);
  assert.equal(relay.ready, true);
  assert.equal(acceptRelay(relay, "R", 0, 11), false);
  assert.equal(acceptRelay(relay, "Q", 0, 11), true);
  assert.equal(acceptRelay(relay, "Q", 0, 11), false);
  assert.equal(relayInput(relay, "P", 0, [1, 0, 0, 0]), false);
  assert.equal(relayInput(relay, "Q", 1, zero), true);
  checkpoint(relay, 4, 18, true);
  assert.equal(relay.waiting, null);
  assert.equal(
    relay.intervals.reduce((a, v) => a + v.to - v.from, 0),
    18,
  );
  assert.deepEqual(relayDurations(relay), [
    { pilot: "P", control: 10, waiting: 0 },
    { pilot: "Q", control: 7, waiting: 1 },
    { pilot: "R", control: 0, waiting: 0 },
  ]);
  const orders = relayOrders([
    [4, 1, 3],
    [3, 2, 1],
    [2, 1],
  ]);
  assert.equal(orders.length, 6);
  assert.equal(orders.at(-1).time, null);
});
