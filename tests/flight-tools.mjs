import assert from "node:assert/strict";
import {
  frameIndex,
  stepFrame,
  withoutVoice,
  deltaConditions,
  rampKey,
  profileKey,
  selectPad,
  slot,
  ratio,
  cellSpread,
} from "../fpv/app/flight-tools.mjs";
import { keepRecent, validRecord } from "../fpv/app/journal.mjs";
import { courses, presets } from "../fpv/app/course.mjs";
const rec = {
  win: false,
  course: courses[0],
  time: 1,
  mode: "assist",
  config: presets[0],
  frames: [0, 0.013, 0.853, 1].map((t) => [t, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0]),
  splits: [],
  marks: [{ at: 0.5, text: "test", audio: "data:audio/ogg;base64,AA==" }],
};
assert(validRecord(rec));
const copy = withoutVoice(rec);
assert(validRecord(copy));
assert(!JSON.stringify(copy).includes("audio"));
assert(rec.marks[0].audio);
assert.equal(frameIndex(rec.frames, 0.8), 1);
assert.equal(stepFrame(rec.frames, 0.013, 1), 2);
assert.equal(stepFrame(rec.frames, 0.8, -1), 1);
assert.equal(stepFrame(rec.frames, 0.853, -1), 1);
assert(
  deltaConditions(rec, { ...rec, wind: 3 }).some((x) => x.includes("wind")),
);
const pins = Array.from({ length: 9 }, () => ({ ...rec, pinned: true }));
assert.deepEqual(keepRecent(pins, copy), pins);
assert(keepRecent(pins.slice(0, 6), copy).includes(pins[0]));
assert.equal(rampKey(0, 1, 0.5, 1000), 0.5);
assert.equal(ratio(2, 4), 0.5);
assert(Math.abs(cellSpread([3.6, 3.7, 3.9]) - 0.3) < 1e-9);
assert(validRecord({ ...rec, cellDelta: [0, 0.3, 0.2, 0.1], usedWh: 0.01 }));
assert(!validRecord({ ...rec, cellDelta: [0] }));
assert.notEqual(profileKey("A", "1"), profileKey("A", "2"));
const pads = [
  { id: "A", index: 0 },
  { id: "A", index: 1 },
];
assert.notEqual(slot(pads[0]), slot(pads[1]));
assert.equal(selectPad(pads, "A", 1), pads[1]);
assert.equal(selectPad(pads, "B", 1), undefined);
console.log("FPV · input, energy, replay and protected journal OK");
