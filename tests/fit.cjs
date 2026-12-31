const assert = require("node:assert/strict");
const fit = require("../studio/fitLab").sources((s) => s);
const opts = {
  w: 100,
  d: 60,
  h: 28,
  t: 2,
  gap: 0.2,
  board: "pico",
  windowW: 56,
  windowD: 44,
  portNames: ["SD"],
};
const model = {
  view: [20, 20, 5, 80, 40, 17],
  posts: [[5, 5, 2, 8, 8, 28]],
  faces: [[44, 0, 8, 56, 2, 12]],
};
const run = (key, ...values) => fit[key].run(opts, model, values);
for (const [key, spec] of Object.entries(fit)) {
  const view = run(
    key,
    ...spec.fields.map(([, v]) => (Array.isArray(v) ? v[0] : v)),
  );
  assert(view.boxes.length, key);
  assert(
    view.boxes.every((b) => b.slice(0, 4).every(Number.isFinite)),
    key,
  );
}
assert(!run("push", 6, 2, 0.4, 50).bad);
assert(run("push", 10, 2, 0.4, 50).bad);
assert(!run("cell", 42, 4, 30, 8, 10).bad);
assert(run("cell", 42, 15, 30, 8, 10).bad);
assert(run("feet", 5, 8, 10).bad);
assert.deepEqual(run("feet", 10, 8, 5).part.add[0], [0, 0, 0, 8, 8, 10]);
assert(run("balance", 5, 10, 100, 150, 0).bad);
assert(!run("balance", 5, 10, 100, 35, 22).bad);
assert(run("rail", 15, 0.2, 12).bad);
assert(!run("rail", 7.5, 0.2, 12).bad);
assert(!run("sd", 90, 15, 1.5, 24).bad);
assert(run("sd", 90, 15, 1.5, 5).bad);
assert(run("antenna", 4, 6, 16, 20, 25, 5).bad);
assert(!run("antenna", 4, 6, 16, 78, 25, 5).bad);
assert(!run("key", 24, 3, 0).bad);
assert(run("key", 24, 3, 180).bad);
assert(run("hinge", 1, 20, 80).bad);
assert(!run("hinge", 1, 20, 12).bad);
assert(!run("insert", "ST7789", 2).bad);
assert(
  run("insert", "SSD1306", 2).part.cut[0][0] >
    run("insert", "ST7789", 2).part.cut[0][0],
);
console.log("Mechanical fit · 10 models OK");
