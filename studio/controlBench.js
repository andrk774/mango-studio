// Virtual instruments only. Each model uses its own physical units in the input labels.
function ControlBench({
  register,
  t,
  output: o,
  input: num,
  count,
  int,
  seq,
  sum,
  format: f,
  check,
  pad,
}) {
  const add = register(t("Сигналы и регулирование", "Signals and control"));
  const series = (s) => {
    const a = s.trim().split(/\s+/).map(Number);
    check(
      a.length <= 256 &&
        a.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6),
      "≤256 · ±10⁶",
    );
    return a;
  };
  const mean = (a) => sum(a) / a.length;
  const range = (s, v, lo, hi) => [s, v, lo, hi, "range"];
  const diode = "D" + (1 + Math.floor(Math.random() * 4));
  add(
    "bridge",
    "Мост · сглаживание и обрыв",
    "Bridge · filter and open diode",
    [
      num("V pk", 5, 0),
      num("Hz", 100),
      num("Vf", 0.7, 0),
      num("C µF", 0, 0),
      num("R Ω", 1000),
      ["R OFF", false],
      ["Обрыв / open", ["—", "D1", "D2", "D3", "D4", "?"]],
      range("Циклы / cycles", 5, 1, 25),
      range("Фаза °", 90, 0, 359),
      ["Ответ / guess", ["—", "D1", "D2", "D3", "D4"]],
    ],
    (peak, hz, drop, cap, res, open, broken, cycles, angle, guess) => {
      const mystery = broken === "?";
      if (mystery) broken = diode;
      const checkDiodes = ["D1", "D2"]
        .map((d) => d + " " + (d === broken ? "OL" : f(drop) + " V"))
        .join(" · ");
      const correct = mystery && guess !== "—" ? guess === broken : null;
      const N = 360,
        wave = [],
        half = [],
        smooth = [],
        paths = [],
        bands = [];
      let v = 0,
        begin = null,
        previous = null;
      const loss = open ? 1 : Math.exp(-1 / (N * hz * res * cap * 1e-6));
      for (let i = 0; i < cycles * N; i++) {
        const index = i % N,
          x = peak * Math.sin((index * Math.PI) / 180),
          pair = index < 180 ? ["D1", "D3"] : ["D2", "D4"];
        const source = pair.includes(broken)
          ? 0
          : Math.max(0, Math.abs(x) - 2 * drop);
        if (i >= N) previous = smooth[index];
        v = cap ? Math.max(source, v * loss) : source;
        const feed = source > 0 && source >= v;
        paths[index] = feed
          ? pair.join(" + ") + " → R"
          : v > 0 && !open
            ? "C → R"
            : "—";
        if (i >= (cycles - 1) * N) {
          if (!feed && v > 0 && !open) begin ??= index;
          else if (begin !== null) {
            bands.push([begin / (N - 1), index / (N - 1)]);
            begin = null;
          }
        }
        wave[index] = source;
        half[index] = Math.max(0, x - drop);
        smooth[index] = v;
      }
      if (begin !== null) bands.push([begin / (N - 1), 1]);
      const max = Math.max(...smooth),
        stable =
          !cap ||
          (previous !== null &&
            Math.abs(previous - v) <= Math.max(max * 0.001, 1e-9));
      const label = t("Мост / однополупериодная / C", "Bridge / half wave / C");
      const result = o(
        label +
          " · " +
          (broken === "—" ? hz * 2 : hz) +
          " / " +
          hz +
          " Hz\n" +
          angle +
          "° · " +
          paths[angle] +
          " · ΔVf " +
          f(drop * 2) +
          " V · Vpk " +
          f(Math.max(...wave)) +
          "\nC → R ▧ · " +
          (stable
            ? t("установилось", "steady")
            : t("предварительно", "provisional")) +
          " · ΔV " +
          f(max - Math.min(...smooth)) +
          "\n" +
          t(
            "Найдите ветвь без тока по пропавшей полуволне.",
            "Identify the open branch by the missing half-cycle.",
          ) +
          (mystery
            ? "\n" +
              t(
                "Дополнительная проверка отключённых диодов",
                "Isolated diode test",
              ) +
              " · " +
              checkDiodes +
              " · " +
              (correct === null ? "?" : correct ? "✓" : "×")
            : ""),
        [wave, half, smooth],
        !stable,
        ["μ " + f(mean(smooth)) + " V", "max " + f(max) + " V"],
        [angle / 359],
      );
      return { ...result, highlights: bands, paths, stable, correct };
    },
  );
  add(
    "filterCap",
    "Оценка ёмкости при малой пульсации",
    "Small ripple estimate",
    [num("I mA", 10), num("f ripple Hz", 100), num("ΔV", 0.1)],
    (i, h, v) => o("C ≈ I/(f·ΔV) ≈ " + f((1000 * i) / h / v) + " µF"),
  );
  add(
    "keypad",
    "Клавиатура 4×3 · опрос строк",
    "4×3 keypad scan",
    [
      ["Координаты RC / keys", "11 12 21"],
      ["Диоды / diodes", false],
      range("Строка / row", 1, 1, 4),
      num("ms", 2),
      ["RC → действие / action", "11=Пуск"],
      ["Проба · нажато=подсвечено / key=light", "11=11 21=21 31=31 41=41"],
      ["Обход / tested", "11 12 21 22 31 32 41 42"],
    ],
    (keys, diodes, row, dt, labels, wires, tested) => {
      const parse = (s) => {
        const a = s.trim().split(/\s+/).filter(Boolean);
        check(
          a.every((x) => /^[1-4][1-3]$/.test(x)),
          "RC 11…43",
        );
        return new Set(a);
      };
      const down = parse(keys),
        seen = parse(tested),
        lines = wires.includes("=") ? Array(4).fill(null) : series(wires);
      if (wires.includes("=")) {
        for (const probe of wires.trim().split(/\s+/)) {
          const m = /^([1-4])([1-3])=([1-4])([1-3])$/.exec(probe);
          check(m && m[2] === m[4], "11=21 21=11 31=31 41=41");
          const physical = Number(m[1]) - 1,
            found = Number(m[3]);
          check(
            lines[physical] === null || lines[physical] === found,
            "R" + m[1] + " · ?",
          );
          lines[physical] = found;
        }
        if (lines.filter((v) => v === null).length === 1) {
          lines[lines.indexOf(null)] = [1, 2, 3, 4].find(
            (v) => !lines.includes(v),
          );
        }
      }
      check(
        lines.slice().sort().join("") === "1234",
        "1…4 · проверьте каждый ряд / test each row",
      );
      const names = new Map(labels.split(/\s+/).map((x) => x.split("=")));
      const rows = ["1", "2", "3", "4"],
        cols = ["1", "2", "3"],
        ghost = new Set();
      if (!diodes) {
        // A connected component spanning two or more rows and columns is ambiguous.
        for (const root of rows) {
          const a = new Set([root]),
            b = new Set();
          for (const r of a) {
            for (const c of cols) if (down.has(r + c)) b.add(c);
            for (const c of b)
              for (const next of rows) if (down.has(next + c)) a.add(next);
          }
          if (a.size > 1 && b.size > 1)
            for (const r of a) for (const c of b) ghost.add(r + c);
        }
      }
      const grid = rows.map((r) =>
        cols
          .map((c) => {
            const k = r + c;
            return (
              (lines[Number(r) - 1] !== row
                ? "·"
                : ghost.has(k)
                  ? "?"
                  : down.has(k)
                    ? "●"
                    : "○") +
              k +
              " " +
              (names.get(k) || "")
            );
          })
          .join("\t"),
      );
      const faults = cols
        .filter((c) => rows.every((r) => !seen.has(r + c)))
        .map((c) => "C" + c);
      faults.push(
        ...rows
          .filter((r) => cols.every((c) => !seen.has(r + c)))
          .map((r) => "R" + r),
      );
      return {
        ...o(
          grid.join("\n") +
            "\nT " +
            f(4 * dt) +
            " ms · ? " +
            [...ghost].join(" ") +
            "\nR ↔ " +
            rows.filter((r, i) => +r !== lines[i]).join(" ") +
            "\n" +
            rows.map((r, i) => "R" + r + "→R" + lines[i]).join(" · ") +
            " · OFF " +
            faults.join(" "),
          cols.map((c) =>
            rows.map((scanned) => {
              const r = String(1 + lines.indexOf(+scanned));
              return +(down.has(r + c) || ghost.has(r + c));
            }),
          ),
          !!ghost.size,
          rows,
          [(row - 1) / 3],
        ),
        ghost: [...ghost],
        lines,
        faults,
      };
    },
  );
  add(
    "keylog",
    "Клавиши · такт, слой, дребезг",
    "Key events · tick, layer, debounce",
    [
      [
        "RC:слой через пробел, – пусто / RC:layer, - empty",
        "11:A 11:A 11:B,12:B 11:B,12:B 12:B 12:B - -",
      ],
      count("Такт × / ticks", 2, 20),
    ],
    (data, n) => {
      const stable = new Map(),
        runs = new Map(),
        events = [];
      for (const [i, token] of data.trim().split(/\s+/).entries()) {
        const keys = new Map();
        if (token !== "-")
          for (const item of token.split(",")) {
            check(/^[1-4][1-3]:[\wа-яё]+$/iu.test(item), "11:A,12:A -");
            keys.set(...item.split(":"));
          }
        for (const key of new Set([
          ...keys.keys(),
          ...runs.keys(),
          ...stable.keys(),
        ])) {
          const down = keys.has(key);
          if (stable.has(key) === down) {
            runs.delete(key);
            continue;
          }
          const run = (runs.get(key) || 0) + 1;
          runs.set(key, run);
          if (run >= n) {
            events.push(
              i +
                " " +
                (down ? "↓" : "↑") +
                key +
                ":" +
                (down ? keys : stable).get(key),
            );
            if (down) stable.set(key, keys.get(key));
            else stable.delete(key);
            runs.delete(key);
          }
        }
      }
      return { ...o(events.join("\n")), held: [...stable.keys()] };
    },
  );
  const bits = (s, n) => pad(s, n);
  add(
    "canBus",
    "CAN 2.0A · спор узлов",
    "CAN 2.0A · arbitration",
    [
      ["ID A", "0x120"],
      ["ID B", "0x128"],
      ["A hex", "00 7F"],
      ["B hex", "01 FF"],
      ["Приёмник / observer", true],
      ["Фильтр / base", "0x120"],
      ["Mask", "0x7F0"],
      ["Поля / fields", true],
      range("Байт / byte", 1, 1, 8),
      range("Бит / bit", 6, 1, 128),
      count("Повторы A / repeats", 3, 100),
      num("kbit/s", 500),
      num("ms", 10),
      ["Только A / B off", false],
    ],
    (
      a,
      b,
      x,
      y,
      observer,
      base,
      mask,
      fields,
      selected,
      bit,
      n,
      rate,
      ms,
      solo,
    ) => {
      function id(s) {
        const v = Number(s);
        check(
          s.trim() && Number.isInteger(v) && v >= 0 && v <= 2047,
          "ID 0…0x7ff",
        );
        return v;
      }
      const bytes = (s) => {
        const a = s.trim() ? s.trim().split(/\s+/) : [];
        check(
          a.length <= 8 && a.every((k) => /^[0-9a-f]{2}$/i.test(k)),
          "CAN · 0…8 × FF",
        );
        return a.map((k) => parseInt(k, 16));
      };
      function encode(k, s) {
        const data = bytes(s),
          header = "0" + bits(id(k), 11) + "000" + bits(data.length, 4);
        const raw = header + data.map((v) => bits(v, 8)).join("");
        let crc = 0;
        for (const ch of raw) {
          const flip = ((crc >> 14) ^ Number(ch)) & 1;
          crc = (crc << 1) & 32767;
          if (flip) crc ^= 0x4599;
        }
        const stream = [];
        let repeat = 0,
          last = "";
        for (const [i, ch] of [...(raw + bits(crc, 15))].entries()) {
          const byte =
            i >= header.length && i < raw.length
              ? Math.floor((i - header.length) / 8) + 1
              : 0;
          stream.push({ ch, byte });
          repeat = last === ch ? repeat + 1 : 1;
          last = ch;
          if (repeat === 5) {
            last = String(1 - Number(ch));
            repeat = 1;
            stream.push({ ch: last, stuff: true, byte });
          }
        }
        return { id: id(k), data, stream, raw };
      }
      const A = encode(a, x),
        B = solo ? A : encode(b, y),
        winner = A.id <= B.id ? A : B;
      const conflict = A.id === B.id && A.raw !== B.raw;
      const first = A.stream.findIndex((v, i) => v.ch !== B.stream[i]?.ch);
      const ack = !conflict && (observer || A.id !== B.id);
      const format = (s) =>
        s.stream
          .map(
            ({ ch, stuff, byte }, i) =>
              (stuff
                ? "(" + ch + ")"
                : byte === selected
                  ? "[" + ch + "]"
                  : ch) + (i === bit - 1 ? "◀" : ""),
          )
          .join("");
      const sequence = (s) =>
        fields
          ? "ID " +
            s.id +
            " · DLC " +
            s.data.length +
            " · " +
            s.data
              .map((v, i) =>
                i + 1 === selected ? "[" + bits(v, 8) + "]" : bits(v, 8),
              )
              .join(" ")
          : format(s);
      const len = winner.stream.length + 10,
        attempts = A.id < B.id ? n : 0,
        wait = (attempts * (len + 3)) / rate;
      const usage = busLoad(
        Math.min(
          ms * rate,
          seq(n, (i) =>
            Math.max(0, Math.min(len, ms * rate - i * (len + 3))),
          ).reduce((a, b) => a + b, 0),
        ),
        rate,
        ms,
      );
      const bus = winner.stream.map((v, i) =>
        i <= first
          ? String(Number(A.stream[i].ch) & Number(B.stream[i].ch))
          : v.ch,
      );
      const pass = (winner.id & id(mask)) === (id(base) & id(mask));
      const note = conflict
        ? "TX ERROR"
        : "ID 0x" +
          winner.id.toString(16) +
          " · " +
          (ack ? "ACK" : "NACK") +
          " · " +
          (pass ? "✓ filter" : "✕ filter");
      const trace = (s) =>
        s.stream.slice(0, first >= 0 ? first + 1 : undefined).map((v) => +v.ch);
      const tracks = [
        trace(A),
        solo ? trace(B).map(() => 1) : trace(B),
        bus.slice(0, first >= 0 ? first + 1 : undefined).map(Number),
      ];
      return {
        ...o(
          note +
            " · Δ bit " +
            (first >= 0 ? first + 1 : "—") +
            "\nA " +
            sequence(A) +
            "\nB " +
            (solo ? "OFF" : sequence(B)) +
            "\nBUS · () stuff " +
            (conflict ? bus.slice(0, first + 1) : bus).join("") +
            "\n" +
            bit +
            " · " +
            winner.stream
              .slice(Math.max(0, bit - 6), bit)
              .map((v) => (v.stuff ? "(" + v.ch + ")" : v.ch))
              .join("") +
            (conflict || !ack || solo
              ? ""
              : "\nB · ×" +
                attempts +
                " · " +
                f(wait) +
                " ms · " +
                f(usage) +
                "%"),
          tracks,
          conflict || !ack,
        ),
        maxBit: conflict ? first + 1 : winner.stream.length,
        ack,
        conflict,
        pass,
        bus,
        winner: winner.id,
        attempts,
        wait,
      };
    },
  );
  function busLoad(bits, rate, ms) {
    return (100 * bits) / (rate * ms);
  }
  add(
    "canLoad",
    "CAN · занятость по трассе",
    "CAN · trace occupancy",
    [int("bits", 500, 0, 1e9), num("kbit/s", 500), num("ms", 10)],
    (bits, rate, ms) => {
      check(bits <= rate * ms, "bits ≤ rate·ms");
      return o(f(busLoad(bits, rate, ms)) + "%");
    },
  );
  add(
    "basin",
    "Баланс воды",
    "Water balance",
    [
      num("V L", 0, 0),
      num("Max L", 10),
      num("In L/s", 3, 0),
      num("Out L/s", 1, 0),
      num("s", 5),
    ],
    (v, cap, flow, out, dt) => {
      check(v <= cap, "V ≤ max");
      const target = v + dt * (flow - out),
        level = Math.max(0, Math.min(cap, target)),
        overflow = Math.max(0, target - cap);
      return {
        ...o(
          f(level) +
            " L · " +
            t("перелив", "overflow") +
            " " +
            f(overflow) +
            " L",
          [[v, level]],
          !!overflow,
        ),
        level,
        overflow,
      };
    },
  );
  add(
    "regulate",
    "Уровень · П, ПИ и ПИД",
    "Water level · P, PI, PID",
    [
      num("Цель cm", 10, 0, 100),
      num("Kp %/cm", 2, 0, 100),
      num("Ki", 0.2, 0, 100),
      num("Kd", 0.4, 0, 100),
      num("Слив %", 10, 0, 100),
      int("Задержка / lag", 0, 0, 50),
      num("Шум / noise", 0, 0, 5),
      ["Ручной старт / manual", false],
      num("Кран %", 40, 0, 100),
      num("± cm", 0.1, 0, 100),
      ["График / graph", ["P PI PID", "p i d", "d raw filtered", "valve"]],
    ],
    (target, kp, ki, kd, drain, delay, noise, manual, initial, band, mode) => {
      function simulate(ki, kd) {
        let level = 0,
          acc = 0,
          prev = 0,
          filtered = 0;
        const log = [];
        for (let i = 0; i < 600; i++) {
          const sensor =
            (i < delay ? 0 : delay ? log[i - delay].level : level) +
            noise * Math.sin(i * 2);
          const diff = i ? prev - sensor : 0;
          filtered = 0.6 * filtered + 0.4 * diff;
          prev = sensor;
          const e = target - sensor,
            p = kp * e,
            d = kd * filtered;
          if (manual && i === 0) acc = initial - p - d;
          const raw = p + acc + d,
            valve = Math.min(100, Math.max(0, raw));
          log.push({ level, sensor, p, i: acc, d, raw, valve, diff, filtered });
          if (!((raw >= 100 && e > 0) || (raw <= 0 && e < 0))) acc += ki * e;
          level = Math.min(100, Math.max(0, level + (valve - drain) / 20));
        }
        return log;
      }
      const runs = [simulate(0, 0), simulate(ki, 0), simulate(ki, kd)],
        log = runs[2];
      const settle =
        log.findLastIndex((r) => Math.abs(r.level - target) > band) + 1;
      const plots = {
        "p i d": ["p", "i", "d"],
        "d raw filtered": ["diff", "filtered"],
        valve: ["valve", "raw"],
      };
      return {
        ...o(
          "P / PI / PID · Δ " +
            runs.map((a) => f(target - a.at(-1).level)).join(" / ") +
            " cm\n" +
            "valve₀ " +
            f(log[0].valve) +
            "% · max +" +
            f(Math.max(0, ...log.map((r) => r.level - target))) +
            " cm · " +
            t("установление", "settled") +
            " " +
            (settle === log.length ? "—" : settle + " s"),
          plots[mode]?.map((k) => log.map((r) => r[k])) ??
            runs.map((a) => a.map((r) => r.level)),
        ),
        log,
        runs,
        settle,
      };
    },
  );
}
if (typeof module !== "undefined") module.exports = ControlBench;
