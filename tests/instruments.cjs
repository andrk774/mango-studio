const { test } = require("node:test");
const assert = require("node:assert/strict");
const lab = require("../studio/measurements");
test("2681 · indistinguishable decimal observations do not define a line", () => {
  const { rows } = lab.normalize(
    "ms,A,B\n0,0.1,0.1\n1,0.1,0.1\n2,0.1,0.1",
    ["ms", "A", "B"],
    ",",
    ".",
  );
  assert.throws(() => lab.fit(rows), /A/);
  rows[2][2] = 1;
  assert.throws(() => lab.fit(rows), /A/);
  assert.deepEqual(
    lab.fit([
      [0, 1, 0.1],
      [1, 2, 0.1],
      [2, 3, 0.1],
    ]),
    { slope: 0, bias: 0.1, r2: null },
  );
  assert.deepEqual(
    lab.fit([
      [0, 1, 3],
      [1, 2, 5],
      [2, 3, 7],
    ]),
    { slope: 2, bias: 1, r2: 1 },
  );
});
test("2682–2690 · holds, gaps, influence, grouped scatter and uncertainty", () => {
  const rows = [
    [0, 0, 2],
    [9000, 10, 12],
    [10000, 10, 12],
  ];
  assert.equal(lab.stats(rows).timeMean, 1);
  assert.equal(lab.stats([[0, 4]]).sd, null);
  assert.deepEqual(
    lab.pairs(rows).map((r) => r[2]),
    [2, 2, 2],
  );
  assert.equal(
    lab.influence([
      [0, 1, 3],
      [1, 2, 5],
      [2, 3, 7],
      [3, 20, 80],
    ])[0].t,
    3,
  );
  const data = lab.stats(
    [
      [0, 5],
      [100, 5],
      [60100, 5],
    ],
    200,
  );
  assert.equal(data.missingMs, 60000);
  assert.equal(data.charge[1], data.charge[2]);
  assert.equal(lab.uncertainty(8, 3, 4, "V", "V"), "8 ± 5");
  assert.throws(() => lab.uncertainty(8, 3, 4, "V", "W"));
  assert.equal(lab.uncertainty(1.23456, 0.03, 0, "V", "V"), "1.23 ± 0.03");
  const chart = lab.scatter(Array.from({ length: 5 }, (_, i) => [i, 0, 1]));
  assert.equal(chart.match(/circle r/g).length, 1);
  assert.match(chart, />5<\/text>/);
  assert.deepEqual(
    lab.means(
      [
        [0, 1],
        [1, 3],
        [2, 1],
        [3, 3],
      ],
      2,
    ),
    [
      [0, 2],
      [2, 2],
    ],
  );
});
const models = require("../studio/bench").experiments(
  (s) => s,
  require("../flow/graph"),
);
function run(key, override = {}) {
  const m = models[key];
  return m.run(
    ...m.fields.map(([, v], i) => override[i] ?? (Array.isArray(v) ? v[0] : v)),
  );
}
test("2651–2660 · bridge, smoothing, faults and estimates", () => {
  const a = run("bridge");
  const attempts = ["D1", "D2", "D3", "D4"].map((d) =>
    run("bridge", { 6: "?", 9: d }),
  );
  assert.equal(attempts.filter((r) => r.correct).length, 1);
  assert.deepEqual(attempts[0].series[0], attempts[1].series[0]);
  assert.equal(Math.max(...a.series[0]), 3.6);
  assert.ok(a.paths[90].includes("D1") && a.paths[270].includes("D2"));
  assert.match(a.text, /200 \/ 100/);
  assert.equal(Math.max(...run("bridge", { 0: 1 }).series[0]), 0);
  assert.equal(run("bridge", { 3: 1000 }).paths[180], "C → R");
  assert.equal(run("bridge", { 3: 1000, 5: true }).series[2].at(-1), 3.6);
  assert.match(run("filterCap").text, /1000/);
  assert.equal(run("bridge", { 6: "D1" }).series[0][90], 0);
  assert.equal(run("bridge", { 3: 100, 7: 1 }).stable, false);
  assert.match(run("bridge", { 0: 1, 2: 0 }).labels[0], /0.636/);
});
test("2661–2670 · matrix, jitter and layer-independent release", () => {
  const a = run("keypad");
  assert.equal(a.ghost.length, 4);
  assert.deepEqual(a.faults, ["C3"]);
  assert.match(a.text, /8 ms/);
  const b = run("keypad", { 1: true, 5: "2 1 3 4" });
  assert.deepEqual(b.ghost, []);
  assert.match(b.text, /1 2/);
  assert.match(b.text, /●21/);
  assert.doesNotMatch(b.text, /●11/);
  const probe = run("keypad", {
    0: "11",
    1: true,
    2: 2,
    5: "11=21 22=12 33=33",
  });
  assert.deepEqual(probe.lines, [2, 1, 3, 4]);
  assert.match(probe.text, /●11 Пуск/);
  assert.equal(probe.series[0][1], 1);
  assert.throws(() => run("keypad", { 5: "11=21 12=12 21=11 31=31" }));
  assert.deepEqual(run("keylog").held, []);
  assert.match(run("keylog").text, /↑11:A[\s\S]*↑12:B/);
  assert.deepEqual(run("keylog", { 0: "11:A,12:A 12:A 11:A,12:A" }).held, [
    "12",
  ]);
});
test("2671–2680 · classic CAN", () => {
  const a = run("canBus");
  assert.equal(run("canBus", { 4: false, 13: true }).ack, false);
  assert.equal(run("canBus", { 4: true, 13: true }).ack, true);
  assert.ok(
    Array.from({ length: a.maxBit }, (_, i) =>
      run("canBus", { 9: i + 1 }),
    ).some((r) => r.text.includes("00000(1)")),
  );
  assert.equal(a.winner, 0x120);
  assert.ok(a.ack && a.pass);
  assert.equal(a.attempts, 3);
  assert.match(run("canBus", { 7: false }).text, /\(1\)/);
  assert.match(a.text, /\[00000000\]/);
  const b = run("canBus", { 1: "0x120" });
  assert.ok(b.conflict && !b.ack);
  assert.equal(run("canBus", { 1: "0x120", 3: "00 7F", 4: false }).ack, false);
  assert.throws(() => run("canBus", { 2: "00 ".repeat(9) }));
  assert.equal(run("canBus", { 0: "0x12a", 1: "0x130" }).pass, true);
  assert.equal(run("canBus", { 0: "0x130", 1: "0x131" }).pass, false);
  assert.equal(run("canLoad").text, "10%");
});
test("2701–2710 · liquid balance, anti-windup and bumpless start", () => {
  assert.equal(run("basin").level, 10);
  assert.equal(run("basin", { 2: 3.4 }).overflow, 2);
  const { log, runs } = run("regulate");
  assert.equal(log[0].valve, 20);
  assert.ok(
    Math.abs(runs[1].at(-1).level - 10) < 0.01 && runs[0].at(-1).level < 6,
  );
  assert.equal(run("regulate", { 1: 11 }).log[1].i, 0);
  const d = run("regulate", { 5: 3, 7: true });
  assert.equal(d.log[0].valve, 40);
  assert.equal(d.log[4].sensor, d.log[1].level);
  for (const r of log) assert.equal(r.p + r.i + r.d, r.raw);
  const noisy = run("regulate", { 6: 2 });
  assert.ok(
    Math.max(...noisy.log.map((r) => r.filtered)) <
      Math.max(...noisy.log.map((r) => r.diff)),
  );
  assert.equal(
    noisy.settle,
    noisy.log.findLastIndex((r) => Math.abs(r.level - 10) > 0.1) + 1,
  );
});
test("2641–2650 · captures, gaps, width, holdoff and mask", () => {
  const m = require("../studio/engineering07").meter;
  const rows = Array.from({ length: 300 }, (_, i) => [
    i,
    +((i >= 60 && i < 63) || (i >= 70 && i < 77)),
    +(i >= 60 && i < 67),
  ]);
  const a = m.scope(rows);
  assert.equal(a.hits[0].from, 10);
  assert.equal(a.hits[0].data.length, 200);
  assert.equal(a.firstBad, 63);
  assert.equal(m.scope(rows, { edge: "↓" }).hits[0].at, 63);
  assert.equal(m.scope(rows, { width: 5 }).hits.length, 1);
  assert.equal(m.scope(rows, { hold: 20 }).hits.length, 1);
  assert.equal(
    m.scope([
      [0, 1],
      [1, 1],
      [2, null],
      [3, 1],
    ]).hits.length,
    0,
  );
  assert.equal(
    m.scope(
      [
        [0, 0],
        [300, 1],
      ],
      { gap: 20 },
    ).hits.length,
    0,
  );
  const incomplete = m.scope(rows.slice(0, 90), { depth: 100, pre: 50 })
    .hits[0];
  assert.equal(incomplete.data.length, 80);
  assert.ok(!incomplete.complete);
  assert.equal(m.scope(rows, { bit: 20 }).eyes.length, 15);
  assert.match(
    m.scopeGraph(
      a.hits.map((h) => h.data),
      0.1,
      3,
    ),
    /opacity="0.5"/,
  );
});
test("2691–2700 · local weather, gaps and phase", () => {
  const { climate } = require("../studio/experiments");
  const rows = Array.from({ length: 24 }, (_, i) => [
    new Date(2026, 0, 12, i).toISOString(),
    15,
    50,
    i === 23 ? 1010 : 1015,
    "instrument",
    "",
    "A",
  ]);
  const r = climate(
    [...rows, [rows[0][0], 50, 50, 1015, "simulation", "", "A"]],
    { wet: 15 },
  )[0];
  assert.equal(r.high, 15);
  assert.equal(r.pressure, 1010);
  const uphill = [...rows.at(-1)];
  uphill[6] = "B";
  uphill[3] = 1010 * (1 - 1000 / 44330) ** 5.255;
  const stations = climate([...rows, uphill], { altitude: 0, altitudeB: 1000 });
  assert.equal(stations[0].pressure, 1010);
  assert.ok(Math.abs(stations[1].pressure - 1010) < 1e-6);
  assert.equal(r.delta, -5);
  assert.ok(Math.abs(r.degrees - 5) < 1e-6);
  assert.equal(r.psych, 100);
  assert.equal(r.week.length, 7);
  assert.equal(climate(rows.slice(0, 20))[0].missing, 4);
  const at = (t) =>
    climate([[rows[0][0], t, 100, 1015, "instrument", "", "A"]])[0];
  assert.equal(at(-5).phase, "water");
  assert.ok(Math.abs(at(14).margin + 2) < 1e-5);
  assert.ok(Math.abs(at(20).density / 2 - 8.6) < 0.1);
});
test("2731–2740 · board transfer, conflicts, routes and profiles", () => {
  const G = require("../flow/graph"),
    E = require("../studio/engineering");
  const p = G.make("dev", ["analog", "threshold", "led"]);
  p.nodes[1].value = 3000;
  assert.match(E.reviewBoard(p, "nano").warnings[0], /3000.*1023/);
  assert.equal(E.threshold(2, 5, 10), 409);
  assert.equal(
    E.boardSummary(p, Object.keys(G.boards)).lines.length,
    Object.keys(G.boards).length,
  );
  assert.ok(!E.boardSummary(p, ["dev", "pico"]).common.includes("pwm"));
  assert.equal(E.reviewBoard(p, "pico").simulation, true);
  const saved = E.maps(p);
  p.nodes[1].value = 777;
  assert.equal(E.reviewBoard(p, "dev", saved).candidate.nodes[1].value, 777);
  p.nodes[0].type = "led";
  assert.throws(() => E.reviewBoard(p, "dev", saved), /GPIO/);
  const project = G.bare();
  for (let i = 0; i < 5; i++) G.node(project, "led", 0, 0);
  const same = structuredClone(project);
  assert.throws(() => E.reassign(project, "c5"), /GPIO/);
  assert.deepEqual(project, same);
  const mix = G.make("dev", ["button", "pwm", "led"]);
  const description = E.boardSummary(mix, ["pico"]).lines[0];
  assert.match(description, /#1 button ✓.*#2 pwm ×.*#3 led ✓/);
  assert.ok(E.boardSummary(G.bare(), ["dev"]).common.includes("servo"));
  assert.deepEqual(E.boardSummary(mix, []).common, []);
  const bus = G.bare();
  G.node(bus, "ads", 0, 0);
  G.node(bus, "lux", 0, 0);
  assert.equal(E.reviewBoard(bus, "dev").bus[21].length, 2);
});
test("2721–2730 · periodic maze, key, size and reservations", () => {
  const g = require("../studio/gridGames");
  const config = {
    start: 0,
    goal: 2,
    walls: new Set(),
    open: "001",
    period: 3,
    door: 1,
  };
  assert.deepEqual(g.route(config), [0, 0, 1, 2]);
  assert.equal(g.route({ ...config, open: "000" }).length, 5);
  assert.deepEqual(
    g.route({ ...config, walls: new Set([9]), open: "000" }),
    [],
  );
  assert.equal(g.route({ ...config, key: 9 })[1], 9);
  assert.ok(g.collision(0, 1, 1, 0));
  assert.ok(!g.collision(0, 1, 2, 3));
  assert.ok(!g.choices(config, 0, 0, true).includes(1));
  assert.ok(g.choices(config, 0, 1, true).includes(1));
  const a = g.route({ ...config, reserved: [2, 1, 0] });
  assert.ok(a.length > 3);
  const wide = { ...config, door: -1, walls: new Set([18, 19, 20, 21]) };
  assert.equal(g.route({ ...wide, size: 2 }).length, 3);
  assert.equal(g.route({ ...wide, size: 3 }).length, 0);
  assert.deepEqual(g.route({ ...wide, size: 2, start: 72 }), []);
  assert.deepEqual(g.route({ ...wide, size: 2, walls: new Set([9]) }), []);
});
test("2751–2760 · directional mirrors, split, filters and loops", () => {
  const { beam } = require("../studio/gridGames");
  assert.equal(beam(["/\\", "\\/"], [0, 0, 7]).cycles.length, 1);
  assert.equal(beam(["....\\", ".....", ".*..+"]).targets.length, 1);
  assert.equal(beam(["....Z..", ".......", ".*..+.*"]).targets.length, 2);
  assert.deepEqual(beam([".Rr"]).targets, [2]);
  assert.equal(beam([".Rg"]).targets.length, 0);
  assert.equal(beam([".Rr"]).path.at(-1).mask, 1);
});
test("2711–2720 · unfolded dimensions, tabs and windows", () => {
  const { paper } = require("../studio/desk");
  const box = { w: 80, d: 50, h: 30, t: 2 };
  const a = paper(box);
  assert.equal(a.faces.length, 6);
  assert.equal(a.tabs.length, 7);
  assert.equal(a.inner, 76);
  assert.ok(!a.bad);
  assert.ok(paper(box, 7, 2).weak);
  assert.equal(
    paper(box, 7, 5, 3, 20, 10, true).conflicts.filter(Boolean).length,
    2,
  );
  assert.equal(paper(box, 7, 5, 3, 0, 0).area - a.area, 200);
  assert.equal(paper({ ...box, w: 160 }).orientation, "A4 ↔");
  assert.match(a.svg, /stroke-dasharray="1 1"/);
});
test("2741–2750 · double review, provenance and separate copies", () => {
  const { assess, agreement, skills } = require("../studio/desk");
  const work = {
    code: "A",
    steps: [
      { title: "X", required: true, value: 42 },
      { title: "Y" },
      { title: "Z" },
    ],
  };
  const r = {
    code: "A",
    version: 1,
    scale: 5,
    scores: [5, 5, null],
    privateNote: "secret",
  };
  const a = assess(work, [r, r]);
  assert.equal(a.percent, 100);
  assert.ok(!JSON.stringify(a).includes("secret"));
  assert.throws(() => assess(work, [r, { ...r, scale: 10 }]));
  assert.throws(() => assess(work, [r, { ...r, code: "B" }]));
  const b = assess(work, [r, { ...r, scores: [0, 5, null] }]);
  assert.deepEqual(b.missing, ["X"]);
  const matrix = skills([a, { ...b, code: "B" }]);
  assert.deepEqual(
    Object.values(matrix).map((list) => list.map((r) => r.percent)),
    [
      [100, 50],
      [100, 100],
    ],
  );
  assert.equal(Object.values(agreement([a, a, a, b]))[0].rate, 75);
});
