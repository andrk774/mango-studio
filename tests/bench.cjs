const assert = require("node:assert/strict");
const G = require("../flow/graph"),
  F = require("../flow/compiler");
const p = G.make("dev", ["timer", "led"]);
p.nodes[0].value = 100;
const mem = {},
  quick = {};
for (const tick of [
  4294967291, 4294967295, 4294967296, 4294967299, 4294967300, 4294967400,
]) {
  const expected = Math.floor(tick / 100) % 2;
  assert.equal(G.run(p, mem, tick)[1].y, expected);
  assert.equal(
    +F.update({ source: "timer", value: 100 }, quick, tick),
    expected,
  );
}
const lab = require("../studio/bench");
const bench = lab.experiments((ru) => ru, G);
for (const [key, c] of Object.entries(bench)) {
  const args = c.fields.map(([, v]) => (Array.isArray(v) ? v[0] : v));
  const out = c.run(...args);
  assert.equal(typeof out.text, "string", key);
  assert(!/NaN|Infinity|undefined/.test(out.text), key);
  assert(out.series.flat().every(Number.isFinite), key);
}
const run = (key, ...args) => bench[key].run(...args);
const expiry = run("wrap", 5, 10);
assert.deepEqual(expiry.series[0], [1, 1, 0, 0]);
assert.match(expiry.text, /4294967291 → 5/);
assert.match(expiry.text, /1 × OFF/);
assert.equal(run("divide", 10, 100, 100, 100).series[1][1], 10 / 3);
console.log("New models:", Object.keys(bench).length);
const result = (key, ...values) => run(key, ...values).text;
assert.match(
  result("bands", "Коричневый", "Чёрный", "Красный", 5),
  /950…1050 Ω/,
);
assert.match(result("capCode", 104, 100), /100 nF/);
assert.throws(() => run("capCode", 109, 1));
assert.match(result("series", 2200, 12), /2200 ≤ 2200 ≤ 2200/);
assert.match(result("series", 2250, 12), /2200 ≤ 2250 ≤ 2700/);
assert.match(result("pair", 50, 100, 100), /100 ∥ 100 = 50/);
assert.match(result("diode", 5, 100, 0.7, 10, true), /I = 0 mA/);
assert.match(result("diode", 5, 100, 0.6, 10, false), /I = 40 mA/);
assert.match(result("coil", 10, 1000, 100), /0.1 ms/);
assert.match(result("battery", 1000, 4, 2000, 2, 1, 25), /4 Wh · 4 h → 3 h/);
assert(run("sag", 5, 0.5, 3, 4).warn);
assert.match(
  result("sleep", 2000, 60, 30, 0.2, 0.15, 240, 40, 30, 140, 2, 180),
  /215.59 s/,
);
assert.throws(() => run("sleep", 100, 1, 0, 0, 0, 2000, 1, 1, 1, 1, 10));
assert.match(result("retry", 3, 1, 100, 1, 1, 10), /A · TX ×2[\s\S]*B · TX ×1/);
assert.match(result("wear", 100, 4, 2, 2, 2, 2), /25 d → 100 d/);
assert.match(result("byteOrder", 255, 246, 0.1), /i16 -10 · -1 °C/);
assert.match(result("alignment", 1, 4, 1, 4, 4), /16 B[\s\S]*12 B/);
assert.match(result("overflow", 255, 1, 8), /256 → 0/);
assert.match(result("journal", 1, 64, 4, 0), /4 s/);
assert.throws(() => run("journal", 1, 100, 1, 1000));
assert.match(result("ring", 4, 8), /Вытеснение 5/);
assert.match(
  result("heap", 32, 64, 32, 64, true, true, false, false, 90),
  /max 96 B/,
);
assert.match(result("stack", 100, 50, 10, 7), /превышение #6/);
assert.match(result("tie", true), /0 → 1/);
assert.match(result("tie", false), /0 → 2/);
assert.match(result("blocked", 5, 5, 10), /×2/);
assert.match(result("coincide", 10, 15, 100), /300 ms/);
assert.match(result("duty", 8, 100, 20), /20% · ON 160/);
assert.match(result("drift", 100, -100, 1), /0.72 s/);
assert.match(result("undefinedInput", "?", 1, "AND"), /→ \?/);
assert.match(result("undefinedInput", "?", 0, "AND"), /→ 0/);
assert.match(result("truth", "AND", "AND", "AND", "AND"), /Y ≡ V/);
assert.match(result("truth", "AND", "OR", "OR", "AND"), /ABC 001/);
assert.match(result("add", 15, 1, 4), /= 10000/);
assert.match(
  result("mux4", false, true, true, false, "01"),
  /D1 → 1[\s\S]*D2 = 10/,
);
assert.match(result("shift", 255, 3, true), /○○○○○●●●/);
assert(run("hazard", 2, 10).warn);
assert.match(result("recover", 10, 42, 2), /запуск · A = 10/);
assert.match(result("recover", 10, 42, 3), /запуск · B = 42/);
assert(run("queue", 1, 1, 2, 1).warn);
assert.match(result("schedule", 2, 2, 2, 1), /ABCABC/);
assert.match(result("lines", 1, 2, "CRLF", 2), /Буфер · 1⟨CR⟩/);
assert(run("parity", 255, "Odd", 2, false).warn);
assert(!run("parity", 255, "Odd", 2, true).warn);
assert(!run("baud", 85, 9600, 9600).warn);
assert.match(result("stretch", 100, 20, "Addr"), /110 µs/);
assert(run("selectSPI", false, false, 1, 2).warn);
assert.match(result("payload", 3, 12, 0), /10 B · uint16 6 B/);
assert.match(
  result("meterRange", "1.121 2,18 99 5", 20, 0.01, 0.1, 1, 1),
  /n=2 · 3.49 V/,
);
assert.throws(() => run("meterRange", "1 <img>", 20, 0.01, 0, 1, 1));
assert.match(result("ranges", 3, 2000, 2, 20), /OL ×[\s\S]*10 mV/);
assert.match(result("kelvin", 10, 2), /14 mΩ/);
assert.match(result("hysteresis", "1 2 3", "3 3 1"), /= 1 · #2/);
assert.match(result("calibration", "1 3 5", "10 30 40", 4), /35/);
assert(run("calibration", "1 3 5", "10 30 40", 9).warn);
assert.throws(() => run("calibration", "3 2", "1 2", 2));
assert(run("driftRef", 0, 1, 2, 0.2).warn);
assert(!run("overlap", 0, 1, 2, 1).warn);
assert.match(result("capacitor", "0 10", "10 5", 5), /7.5 µF/);
assert.match(result("cold", "-10 10", "100 900", 0, 100), /5 h/);
assert(run("solar", 10, 1, 1, Array(24).fill(0).join(" ")).warn);
assert.match(result("sendEnergy", "100 100 100", 50, 1, 3), /10000 µJ/);
assert.match(
  result("matrix", 255, 255, 255, "1 2", 20, 60),
  /#2 · 120 mA[\s\S]*127 \/ 127 \/ 127/,
);
assert.match(result("channel", 1, "GRB", true), /1 0 1/);
assert.equal(run("gamma", 1).swatches[4], run("gamma", 1).swatches[16]);
assert.match(result("snake", 8, 8, 8), /X = 7 · Y = 1/);
assert(run("strip", 1000, 24, 800, 280, 60).warn);
assert.match(
  result("sampleColor", 105, 55, 5, 205, 205, 205, 5),
  /50 \/ 25 \/ 0/,
);
assert.match(result("contrast", 255, 255, 255, 0, 0, 0), /21 ∶ 1/);
const ex = require("../studio/labExercises");
const simple = G.make("dev", ["button", "not", "led"]);
assert.deepEqual(ex.truth(simple, G).rows, [
  [0, 1, 1],
  [1, 0, 0],
]);
simple.edges.pop();
assert.deepEqual(ex.truth(simple, G).rows, [
  [0, 1, "?"],
  [1, 0, "?"],
]);
assert.equal(ex.truth(p, G), null);
const weather = Array(24).fill("2").join(" ");
assert.match(result("window", weather, weather), /max Δ 0/);
assert.match(result("tea", "80 75 60", "90 80 72 50", 80, 1), /Δ 10/);
assert.match(result("air", "1500 1200 550", 2, 5, 600), /5 min/);
assert.match(result("pendulum", 100, Math.PI ** 2, 6.2), /T = 2 s/);
assert.match(result("sorter", "255 0 0 20 30 20", 20), /R → \?/);
assert.match(result("scale", 10, 2, "1 2 3", "12 14 17"), /Δ 0.5/);
assert.match(result("luxMap", 2, "1 2 3 4"), /1…4 lx/);
assert.match(result("tank", 20, 50, 30, 20, 1), /3.14159 L\/s/);
assert.match(result("people", "0 10 20", "10 0 20", 11), /→ ← \?/);
assert.equal(run("stretch", 100, 25, "Addr").series.length, 3);
assert.equal(Math.max(...run("stretch", 100, 25, "Addr").series[2]), 5);
assert.equal(Math.max(...run("stretch", 100, 25, "—").series[2]), 4.5);
assert.match(result("kmap", "10", "10"), /¬B ∧ ¬D/);
const matched = run("rs485", 100, 120, 40, 120, 200);
assert.deepEqual(matched.series[0], matched.series[1]);
assert(
  run("rs485", 100, 120, 40, 500, 200).series[0][22] > matched.series[0][22],
);
