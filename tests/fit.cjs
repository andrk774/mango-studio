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
assert(run("rib", 18, 10, 8, 20, 3).bad);
assert(!run("rib", 10, 10, 8, 20, 3).bad);
assert.match(run("fastener", 13, 8, 1, 2, 1).info, /2 mm$/);
assert.match(run("fastener", 9, 8, 1, 2, 1).info, /4…9 mm/);
assert.deepEqual(run("coupon", 100, 100, 100, "→").part.cut, [
  [5, 5, 0, 17, 9, 2],
]);
assert.deepEqual(run("coupon", 150, 100, 100, "→").part.cut, [
  [5, 5, 0, 23, 9, 2],
]);
const asymmetric = { ...model, faces: [[12, 0, 8, 24, 2, 12]] };
assert.match(
  fit.coupon.run(opts, asymmetric, [100, 100, 100, "←"]).info,
  /X 76 mm/,
);
const {adjust,slice,tiles}=require('../studio/fitLab')
const part={add:[[0,0,0,100,60,28]],cut:[[12,0,5,22,2,14]]}
const adjusted=adjust(part,{...opts,nozzle:.4},[1.02,1,1],true,'07')
assert.deepEqual(adjusted.add[0],[0,0,0,102,60,28])
assert.equal(adjusted.cut[0][0],78*1.02)
assert.equal(slice(adjusted,0).length,2)
assert.equal(slice(adjusted,10).length,1)
assert(slice(adjusted,58.2).length>4)
assert.equal(tiles({...opts,w:260,h:280},part.cut).length,4)
assert(tiles({...opts,w:260,h:280},part.cut).every(s=>s.includes('h100')))
