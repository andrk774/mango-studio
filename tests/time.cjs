const assert = require("node:assert/strict");
const E = require("../studio/electronics");
const T = require("../studio/benchTime");
const labs = require("../studio/bench").experiments(
  (a) => a,
  require("../flow/graph"),
);
const run = (id, ...args) => labs[id].run(...args);
const a = E.model("start", [50, 1000, 0, 400, 1, 5, 300, 5]);
assert.deepEqual(a.over, [[5, 6]]);
assert.equal(Math.max(...a.series[0]), 450);
assert.match(a.text, /A 50 \+ B 400 = 450/);
assert.deepEqual(a.positions.slice(2, 6), [0.005, 0.005, 0.006, 0.006]);
assert.deepEqual(a.series[0].slice(2, 6), [50, 450, 450, 50]);
const b = E.model("start", [200, 0.2, 0.1, 200, 0.1, 0.3, 300]);
assert.equal(b.warn, false);
assert.equal(Math.max(...b.series[0]), 200);
assert.equal(E.model("start", [100, 1, 0, 200, 2, 0, 300]).warn, false);
assert.deepEqual(E.model("start", [301, 1, 0, 302, 2, 2, 300]).over, [
  [0, 1],
  [2, 4],
]);
assert.match(E.model("start", [100, 1, 0, 200, 2, 0, 250]).text, /A₀ \+ 1/);
assert.match(a.text, /B > max/);
assert.equal(
  run("inrush", 100, 2, 200, 2, 300, 1, 1, 400).text.split("\n").length,
  6,
);
assert.match(run("riseTime", 400, 10, 5).text, /200 mA/);
assert.match(run("summer", 1, 0, 1, 1, 2).text, /U = -2 V/);
assert.match(run("summer", 1, -1, 1, 1, 2).text, /U = 0 V/);
assert(run("summer", 1, 0, 0, 1, 2).warn);
assert.equal(E.model("amp", [0.1, 3, -0.3, 0.3]).warn, false);
assert.equal(E.model("amp", [1, 1, 0, 2, 1]).warn, false);
assert.match(E.model("amp", [0.1, 10, -2, 2]).text, /20 dB/);
assert.match(E.model("amp", [0, 10, -2, 2]).text, /K\| = —/);
assert.match(run("slew", 3, 1, 4, 10).text, /↑ 3 µs/);
assert.deepEqual(run("slew", 7, 1, 4, 10).highlights, [[10 / 14, 1]]);
assert.match(run("reject", 2, 1, 100, 3, 3).text, /ΔU = 0/);
const q = (rev, swap, n, trace = "00 01") =>
  run("quadrature", 1, 2, rev, swap, n, trace);
const enc = q(false, false, 2);
assert.equal(enc.dial, 180);
assert.equal(q(false, false, 1).dial, 90);
assert.equal(q(false, false, 2).dial, 180);
assert.match(enc.text, /×1 = 2 · ×4 = 8 · Z = 2/);
assert.equal(q(true, false, 1).series[0][1], 1);
assert.equal(q(true, true, 1).series[0][1], 0);
assert(q(false, false, 1, "00 11").warn);
for (let i = 0; i < 8; i++)
  assert.equal(
    [...enc.table[i]].filter((v, n) => v !== enc.table[(i + 1) % 8][n]).length,
    1,
  );
for (const mode of ["T", "N"])
  assert.match(
    run("phaseSpeed", 359, 1, 10, 1, 10, 0, 5, mode).text,
    /Δ 2° · 6000 rpm/,
  );
assert(run("phaseSpeed", 359, 1, 10, 1, 10, 10, 5, "T").warn);
const clock = (year, m, h) =>
  run("calendar", year, 2, 28, h, m, 59, 1, false, true, 10);
assert.match(
  clock(2000, "0x59", 23).text,
  /29 d\n2000-02-29 00:00:00 UTC · 12:00 AM\nΔ30d = 25.92 s/,
);
assert.match(clock(2100, "0x42", 12).text, /42 · 28 d[\s\S]+12:43 PM/);
assert.throws(() => clock(2000, "0x4A", 12), /BCD/);
assert.match(
  run("alarmDays", "2027-12-31T20:00", "12345", 8, 0, 10).text,
  /2028-01-03T08:00 UTC · 10 → 1/,
);
const audio = (s, z, file) =>
  run("waveMeter", s, z, 1000, -40, 2, 20, 340, 0, 512, file);
assert.match(audio("0.5", "0").text, /-6.0206 dBFS/);
assert.match(audio("0", "0").text, /-120 dBFS/);
const wave = audio("1 1 0 -1 -1 0 0", "-1 -1 0 1 1 0 0");
assert.deepEqual(wave.clips, [
  [0, 2],
  [3, 5],
]);
assert.deepEqual(wave.pauses, [[5, 7]]);
assert(wave.series[2].every((x) => x === 0));
assert.match(wave.text, /3.4 m/);
for (const hz of [44100, 48000]) {
  const wav = new ArrayBuffer(44 + 2 * hz);
  const buf = Buffer.from(wav);
  buf.write("RIFF");
  buf.writeUInt32LE(36 + 2 * hz, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(hz, 24);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(2 * hz, 40);
  assert.equal(audio("", "", T.wav(wav)).duration, 1);
}
assert.throws(() => T.wav(new ArrayBuffer(0)));
const disk = run("rotation", 10, 30, 120, 0, 2, 0);
assert.match(disk.text, /120 rpm = 2 Hz · v = 0 m\/s\nB -40 rpm/);
assert(disk.series[0].every((v) => v === 0));
for (const n of [0, 1.1])
  assert.throws(() => run("rotation", n, 30, 120, 0, 2, 0));
assert.match(run("turnLog", "60 -60", 1).text, /Δ = 0/);
assert.match(run("pulley", 1, 2, 120, 0).text, /60 → 60/);
assert.match(
  run("balance", 200, 10, 100, 20, 120, 5, 10).text,
  /Δ = 0[\s\S]+480 rpm/,
);
console.log("Power edges, amplifier, encoder, RTC, PCM and mechanics OK");
const N = require("../studio/networkTrace");
const trace = {
  run: "demo",
  clients: ["t1", "t2"],
  allowed: ["t1"],
  events: [
    {
      id: "t1",
      seq: 1,
      sent: 2,
      received: [3, 3.5],
      value: 20,
      unit: "°C",
      interval: 10,
    },
    {
      id: "t2",
      seq: 1,
      sent: 2,
      received: [],
      value: 12,
      unit: "°C",
      interval: 10,
    },
  ],
};
const inspect = (t, x = trace) => N.inspect(x, t, 5000, 150, 2);
const first = inspect(2000);
assert.deepEqual(
  first.nodes.map((s) => s.LED),
  ["нет данных", "отказ"],
);
assert.deepEqual(
  first.clock.map((s) => s.t),
  [2000, 2000, 3000],
);
assert.equal(first.peak, 2);
assert.equal(first.staggered, 1);
assert.equal(inspect(3000).nodes[0].LED, "норма");
const stale = inspect(8000).nodes[0];
assert.equal(stale.LED, "просрочено");
assert.equal(stale.hold, "20 °C");
assert.equal(
  inspect(8000, { ...trace, events: trace.events.concat(trace.events) })
    .packets,
  2,
);
assert.equal(
  N.inspect({ trace }, 8000, 5000, 150, 2, { t1: "D1" }).nodes[0].label,
  "D1",
);
trace.events[0].interval = 5;
assert.equal(inspect(8000).nodes[0].mAhHour, 2 * stale.mAhHour);
if (process.env.ROUTER_EXAMPLE)
  assert.equal(
    inspect(180000, require(process.env.ROUTER_EXAMPLE)).nodes[0].LED,
    "просрочено",
  );
const L = require("../studio/lessonTools");
assert.equal(L.parts("А́Б").length, 2);
const scene = (id, to, auto) => ({
  id,
  actor: "Лина",
  text: id,
  choices: to.map((to) => ({ label: "Go", to })),
  auto,
});
assert.throws(
  () => L.story(JSON.stringify([scene("A", [], "B"), scene("B", [], "A")])),
  /Цикл/,
);
const scenes = [
  scene("start", ["get", "exit"]),
  { ...scene("get", ["start"]), item: "map" },
  scene("exit", []),
  scene("lost", []),
];
scenes[0].choices[1].needs = "map";
const game = L.story(JSON.stringify(scenes.reverse()));
assert.equal(game.go(game.start).options.length, 1);
game.go("get");
assert.equal(game.go(game.start).options.length, 2);
assert.deepEqual(game.unreachable, ["lost"]);
assert.deepEqual(game.history, ["Лина · start", "Лина · get", "Лина · start"]);
assert.equal(L.speech("1 мВ 2 МВ"), "1 милливольт 2 мегавольт");
const code = "int v2;\nv20=100;\nv2=1;\nread(v2);";
assert.deepEqual(
  L.notes(code, [2, 20, 2, 1], 2, true).map((s) => s.number),
  [1, 3, 4],
);
assert.equal(L.notes(code, [2, 20, 2, 1], 2, false).length, 4);
const graph = require("../flow/graph");
const graphData = graph.make("dev", ["timer", "led"]);
const original = graph.compile(graphData);
const updated = original
  .replace("K1 = 1000", "K1 = 500")
  .replace("P2_0 = 25", "P2_0 = 999");
assert.throws(() => graph.sync(graphData, updated));
assert.equal(graph.compile(graphData), original);
assert.match(L.changes(original, updated), /K1 = 1000.*K1 = 500/);
const samples = [0, 0, 1, 2].map((n, i) => ({
  t: [0, 20, 120, 175][i],
  values: { 1: n, 2: 0 },
}));
assert.equal(L.next(samples, 0, 1), 2);
assert.equal(L.next(samples, 0, 1, 1), 3);
assert.equal(samples[3].t - samples[2].t, 55);
assert.equal(L.index(samples, 3, 1), 3);
assert.equal(L.index(samples, 3, -1), 2);
assert.equal(L.bus(samples[2].values, [2, 1]), "01");
assert.equal(L.bus(samples[2].values, [1, 2]), "10");
console.log("Offline broker, narrative, source and cursor checks OK");
const snapshot = L.capture(graphData, original);
const x0 = graphData.nodes[0].x;
graphData.nodes[0].x += 40;
L.failure(snapshot, "Flow.ino:12:8: error");
assert.equal(JSON.parse(L.failure().wiring).nodes[0].x, x0);
assert.deepEqual(L.failure().lines, [12]);
assert.equal(L.failure().source, original);

graphData.nodes[0].value = 100;
const sim = require("../studio/engineering").simulate;
const traceBeforeCut = sim(
  graphData,
  "ms,VCC\n0,1\n111,1\n130,0\n145,1",
  new Set(),
  true,
).samples;
const previous = traceBeforeCut[L.index(traceBeforeCut, 2, -1)];
assert.equal(traceBeforeCut[3].memory[1].timerLast, 0);
assert.equal(previous.memory[1].timerLast, 111);
assert.equal(previous.values[1], 1);
assert.deepEqual(
  previous.memory,
  sim(graphData, "ms,VCC\n0,1\n111,1", new Set(), true).samples[1].memory,
);
const dial = L.tracks(enc.table, enc.dial, 8, 36);
assert.equal((dial.match(/data-bit/g) || []).length, 24);
assert.equal((dial.match(/data-division/g) || []).length, 8);
assert.match(dial, /width="72mm"/);
assert(!dial.includes("rotate(360 "));
const sensor = graph.make("dev", ["ds", "threshold", "led"]);
const walk = L.explanation(graph, sensor);
assert.match(walk.lines[1], /Если .*включить, иначе выключить/);
assert.deepEqual(walk.usage.get("OneWire.h"), [1]);
graph.compile(graph.make("dev", ["button", "led"]), [], walk.usage);
assert(!walk.usage.has("OneWire.h"));
assert(!L.glossary(graph.make().nodes).includes("ADC"));
assert.match(L.glossary(sensor.nodes), /LED/);
assert.equal(L.interval("0 20 Старт\n20 150 Нагрев", 20), "Нагрев");
assert.throws(() => L.interval("50 10 Ошибка", 15));
const cut = L.clip("ms,VCC\n0,1\n111,1\n130,0\n145,1", 1, 2, "");
const sliced = sim(graphData, cut.csv, new Set(), true).samples;
assert.deepEqual(sliced[cut.index], previous);
assert.equal(sliced.length, 3);
assert.match(
  L.describeTrace(
    [2, 1, 0, 1, 2].map((v, t) => ({
      t,
      values: { 1: v },
      stale: [],
      faults: [],
    })),
    1,
  ),
  /спад до 0.*рост до 2/,
);
{
 const relief=require('../studio/lessonTools.js').relief({nodes:[{id:1,type:'<input>'},{id:2,type:'OUT'}],edges:[[1,2,0],[1,2,1]]})
 require('node:assert').equal(relief.match(/<circle/g).length,3)
 require('node:assert')(!relief.includes('<input>') && relief.includes('2 / 2') && relief.includes('2 / 1'))
}
