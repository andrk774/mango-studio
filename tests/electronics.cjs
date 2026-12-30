const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const board = require("../studio/breadboard"),
  electronics = require("../studio/electronics"),
  flash = require("../studio/flashBench");
const G = require("../flow/graph"),
  E = require("../studio/engineering");
const near = (a, b, eps = 1e-6) => assert(Math.abs(a - b) < eps, a + " ≠ " + b);
const blank = board.inspect("");
assert.deepEqual(blank.linked("A3"), ["A3", "B3", "C3", "D3", "E3"]);
assert(Number.isNaN(blank.voltage("P16")));
near(board.inspect("W P14 P17").voltage("P30"), 3);
assert.equal(board.inspect("W N1 P1").parts[0].bad, true);
assert.equal(board.inspect("W N1 A5\nW P1 C5").issues.length, 1);
assert.deepEqual(board.inspect("B E3 0").linked("E3").slice(-5), [
  "F3",
  "G3",
  "H3",
  "I3",
  "J3",
]);
assert(board.inspect("B E3 90").linked("E3").includes("A6"));
assert(board.inspect("C N3 P3").parts[0].bad);
assert(!board.inspect("C P3 N3").parts[0].bad);
assert.equal(board.distance("A1", "A11"), 25.4);
const pair = [
  ["A1", "J1"],
  ["A2", "J2"],
];
assert.equal(
  board.inspect("W B1 F2\nW C2 G2", { flow: pair }).mismatches.length,
  2,
);
const dc = board.inspect("R P1 A2 1000\nR D2 N4 1000");
near(dc.voltage("C2"), 1.5);
near(dc.voltage("N1", "C2"), -1.5);
const meter = { a: "A2", b: "N4", mode: "V", jack: "V/Ω", r: 1000 };
near(board.inspect("R P1 A2 1000", { meter }).voltage("C2"), 1.5);
assert(
  board.inspect("", { meter: { ...meter, mode: "A", jack: "A" } }).issues
    .length,
);
assert(board.inspect("R P1 N1 100 0.125", { volts: 5 }).parts[0].bad);
assert(board.inspect("W P6 B7", { usb: "A7" }).issues[0].includes("USB"));
assert.equal(
  board.inspect("W P6 B7", { usb: "A7", isolated: true }).issues.length,
  0,
);
assert.throws(() => board.inspect("R A1 P1 -1"));
const test = (k, args) => electronics.model(k, args);
near(test("rc", [1000, 100, 1, 100]).series[0][40], 0.63212, 0.00001);
assert.match(test("filter", [1000, 1, 1, true]).text, /-3\.010/);
assert.equal(Math.max(...test("amp", [4, 1, -3, 3]).series[1]), 3);
assert.match(test("bridge", [1, 1, 1, 1, 5]).text, /0 V/);
assert.match(test("ntc", [10000, 10000, 25, 3950]).text, /25 °C/);
assert.match(test("adc", [2, 4, 3]).text, /Δ = 1 V/);
assert.match(test("adc", [3, 4, 3]).text, /Δ = 0.5 V/);
assert.match(test("unknown", [1000, 3, 47, 47]).text, /Δ 0%/);
assert.equal(electronics.led(5, 2, 10, 0), 300);
assert.deepEqual(electronics.logic(5, 3.6, 3, 2, 0.2, 0.3, false, false), [
  "Vout max > Vin max",
  "GND ↔ GND",
]);
assert.deepEqual(electronics.logic(3, 3.6, 3, 2, 0.2, 0.3, false, true), []);
assert.match(test("wire", [100, 1, 1, 3]).text, /0.2 V/);
assert.match(test("start", [200, 1, 0, 200, 1, 0, 300]).text, /400 mA/);
assert.match(test("heat", [10, 5, 100, 60, 25, 85]).text, /30 °C/);
assert.match(test("eff", [100, 5, 80, 70, 5, 5, 50, 1000]).text, /125/);
assert(test("gpio", [12, 12, 1, true, 20, 30]).warn);
const pull = test("pull", [4.7, 4.7, 0, 200, 300]);
assert.match(pull.text, /2.35 kΩ/);
assert(pull.warn);
assert(test("mux", [true, true]).warn);
assert(!test("mux", [false, true]).warn);
assert(test("bus", [10, 10, 10, 10, 20]).warn);
assert.notDeepEqual(
  test("spi", [5, 0, 0]).markers,
  test("spi", [5, 1, 0]).markers,
);
assert.equal(electronics.uart(123, 9600, "N", 1).bits.length, 10);
assert.match(test("rtc", [8, 19, 12, true]).text, /LED OFF/);
assert.match(test("rtc", [8, 19, 12, false]).text, /LED ON/);
assert.deepEqual(Object.values(flash.images("3.0")), [false, false]);
assert.deepEqual(Object.values(flash.images("3.1")), [false, true]);
assert.throws(() => flash.checkBackup(2 << 20, 4 << 20));
assert.deepEqual(
  flash.model(4 << 20, 40000).map((x) => x.written),
  [32768, 4096, 3136, 0],
);
near(flash.bandwidth(9600, 12, 10), 1.25);
const ads = G.make("dev", ["ads", "debug"]);
ads.nodes[0].addr = 1;
assert.match(G.compile(ads), /beginTransmission\(0x49\)/);
assert.match(
  E.virtualBus(ads, E.simulate(ads, "ms,1\n0,51").samples[0]).join(" "),
  /0x49/,
);
const ds = G.make("dev", ["ds", "debug"]);
ds.nodes[0].rom = "28123456789abcde";
assert.match(G.compile(ds), /getTempC\(s1ROM\)/);
ds.nodes[0].rom = "28);";
assert.throws(() => G.compile(ds));
const bmp = G.make("dev", ["pressure", "debug"]);
assert.match(
  E.virtualBus(bmp, E.simulate(bmp, "ms,1\n0,1024").samples[0]).join(" "),
  /0xF7.*R \(model\)( 0x..){3} ACK/,
);
const locked = G.make();
locked.nodes[0].locked = true;
assert.throws(() => E.reassign(locked, "s3"), /#1/);
assert.equal(E.reassign(locked, "dev").nodes[0].pins[0], 25);
const simple = (type, src = "analog") => {
  const p = G.make("dev", [src, type, "debug"]);
  if (G.def[type][0] === 2)
    G.connect(
      p,
      G.node(p, type === "reserve" ? "analog" : "touch", 0, 150).id,
      2,
      1,
    );
  return p;
};
const run = (graph, csv) => E.simulate(graph, csv, new Set(), true).samples;
const values = (graph, csv) => run(graph, csv).map((s) => s.values[2]);
assert.deepEqual(
  run(simple("median"), "ms,1\n0,7@0\n1,7@0\n2,7@0\n3,NaN\n4,NaN").at(-1)
    .memory[2].window,
  [7],
);
for (const timerFirst of [true, false]) {
  const p = simple("eventState");
  p.nodes[1].timerFirst = timerFirst;
  assert.deepEqual(values(p, "ms,1\n0,0\n3000,1"), [0, timerFirst ? 1 : 2]);
}
assert.deepEqual(
  values(simple("freshAck"), "ms,1,4\n0,4,0\n6000,NaN,0\n7000,4,0\n7100,4,1"),
  [1, 0, 0, 1],
);
assert.deepEqual(
  values(simple("sampleHold"), "ms,1,4\n0,4,0\n1,7,1\n2,9,1"),
  [0, 7, 7],
);
const freq = simple("frequency");
const pulses = Array.from({ length: 41 }, (_, i) => [50 * i, i % 2].join(","));
assert.equal(values(freq, ["ms,1", ...pulses].join("\n")).at(-1), 10);
const r = run(simple("reserve"), "ms,1,4\n0,2,3\n6000,NaN,5\n12000,NaN,NaN");
assert.equal(r[1].values[2], 5);
assert(r[2].stale.includes(2));
assert.deepEqual(
  values(simple("previous"), "ms,1\n0,4\n10,7\n20,9"),
  [0, 4, 7],
);
const feedback = G.make("dev", ["previous", "not", "debug"]);
G.connect(feedback, 2, 1, 0);
assert.deepEqual(values(feedback, "ms\n0\n1\n2"), [1, 0, 1]);
const temperature = simple("threshold", "dht");
temperature.nodes[1].value = -5;
assert.deepEqual(values(temperature, "ms,1\n0,-6\n1,-4"), [0, 1]);
assert.deepEqual(
  values(simple("resetCount"), "ms,1,4\n0,0,0\n1,1,0\n2,0,0\n3,1,1"),
  [0, 1, 1, 0],
);
assert.deepEqual(
  values(simple("hysteresis"), "ms,1\n0,0\n1,510\n2,410\n3,399"),
  [0, 1, 1, 0],
);
assert.deepEqual(
  values(G.make("dev", ["button", "led"]), "ms,1\n0,1\n15,0\n50,0"),
  [0, 0, 0],
);
// Exercise all new code paths on the host with the same ADC values as JS.
const program = G.make("dev", ["analog", "debug"]);
const types = [
  "eventState",
  "freshAck",
  "sampleHold",
  "frequency",
  "reserve",
  "previous",
  "hysteresis",
  "resetCount",
];
const gate = G.node(program, "analog", 0, 1);
const ids = types.map((type) => {
  const n = G.node(program, type, 0, 0);
  G.connect(program, 1, n.id, 0);
  if (G.def[type][0] === 2) G.connect(program, gate.id, n.id, 1);
  return n.id;
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mango-logic-"));
try {
  fs.writeFileSync(
    path.join(tmp, "Arduino.h"),
    `#include <iostream>
#include <cstdint>
struct {void begin(int){} void print(const char*){} void println(long){}} Serial;
uint32_t t; int a,b;
uint32_t millis(){return t;}
void delay(int){}
int analogRead(int pin){return pin==32?a:b;}`,
  );
  const rows = Array.from({ length: 360 }, (_, i) => [
    i * 50,
    [0, 510, 450, 10, 0][i % 5],
    i % 6 === 2 ? 1 : 0,
  ]);
  const expected = run(
    program,
    ["ms,1,3", ...rows.map((r) => r.join(","))].join("\n"),
  ).map((r) => ids.map((id) => r.values[id]).join(","));
  fs.writeFileSync(
    path.join(tmp, "host.cpp"),
    G.compile(program) +
      `int main(){setup();while(std::cin>>t>>a>>b){loop();std::cout<<${ids.map((id) => "v" + id).join('<<","<<')}<<"\\n";}}`,
  );
  execFileSync("g++", ["-std=c++17", "-I.", "host.cpp", "-o", "host"], {
    cwd: tmp,
  });
  const lines = execFileSync("./host", [], {
    cwd: tmp,
    input: rows.map((row) => row.join(" ")).join("\n"),
    encoding: "utf8",
  })
    .trim()
    .split("\n");
  assert.deepEqual(lines, expected);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(
  "DC board, power, sensors, UART and 360 simulator/C++ steps × 8 logic blocks OK",
);
const S = require("../studio/scenarios");
const testGraph = simple("previous");
const csv = "ms,1\n0,0\n3,4\n104,0",
  trace = E.simulate(testGraph, csv);
const scenario = {
  csv,
  ref: E.reference(trace),
  out: trace.out,
  tolerance: [2],
};
assert(S.response(trace.samples, 1, 3, 100)[0].late);
assert(S.missed(3, 5, 10));
testGraph.scenarios = [0, 2, 3].map((x, i) => {
  const r = structuredClone(scenario);
  r.name = "test " + i;
  r.ref[2][1] += x;
  return r;
});
assert.deepEqual(
  S.runAll(testGraph).map((t) => !!t.diff),
  [false, false, true],
);
assert.match(S.explain(testGraph, trace.samples[2], 2), /IN 1 \(#1\) = 0/);
const lab = require("../studio/measurements"),
  meterLib = require("../studio/engineering07").meter;
const normalized = lab.normalize(
  "B;T;A\n1;0;2,75\n3;5;broken",
  ["T", "A", "B"],
  ";",
  ",",
);
assert.deepEqual(normalized.rows, [[0, 2.75, 1]]);
assert.equal(normalized.bad.length, 1);
assert.deepEqual(lab.overlay([[0, 1000]], [[0, 1]], "mV", "V"), [[0, 1, 1]]);
assert.throws(() => lab.overlay([[0, 1000]], [[0, 1]], "mA", "V"));
const points = [
  [0, 1, 3],
  [1, 2, 5],
  [2, 3, 7],
];
assert.deepEqual(lab.fit(points), { slope: 2, bias: 1, r2: 1 });
near(lab.stats(points).sd, 1);
near(lab.stats(points).se, 1 / Math.sqrt(3));
assert.equal(
  lab.stats([
    [0, 1],
    [100, 1],
    [200, 1],
    [300, 1],
    [700, 10],
  ]).outliers[0][0],
  700,
);
near(
  lab.stats([
    [0, 100],
    [1800000, 100],
  ]).charge[1],
  50,
);
near(
  lab.stats([
    [0, -100],
    [1800000, -100],
  ]).charge[1],
  -50,
);
const wave = Array.from({ length: 100 }, (_, j) => [
  10 * j,
  Math.sin((2 * Math.PI * 70 * j) / 100),
  Math.sin((2 * Math.PI * 70 * j) / 100),
]);
near(lab.stats(wave).rms, Math.SQRT1_2);
near(meterLib.spectrum(wave).peak, 30);
near(
  meterLib.spectrum(wave).amplitude,
  meterLib.spectrum(wave, true).amplitude,
);
assert(meterLib.lag(wave).alternatives.length > 1);
near(
  board.inspect("R P1 A1 1000", {
    meter: { a: "A1", b: "N1", mode: "A", jack: "A" },
  }).amps,
  0.003,
);
const debounce = G.make("dev", ["button", "led"]);
assert.deepEqual(values(debounce, "ms,1\n0,1\n15,0\n50,0"), [0, 0, 0]);
const both = simple("both");
const bothPoint = E.simulate(both, "ms,1,4\n0,1,0").samples[0];
assert.match(S.explain(both, bothPoint, 2), /IN 2 \(#4\) = 0/);
assert.equal(
  S.orderCheck(both, "ms,1,4\n0,1,0", E.simulate(both, "ms,1,4\n0,1,0")),
  "",
);
