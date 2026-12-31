// Isolated teaching models. A sample table must be finite and bounded before
// chart rendering. None of these experiments open a physical interface.
const SignalBench = ({
  t,
  G,
  register,
  format: f,
  seq,
  output: o,
  int,
  input,
  count,
  pad,
  sum,
  check,
}) => {
  const logic = register(t("Цифровая логика", "Digital logic"));
  const gates = ["AND", "OR", "XOR", "NAND", "NOR", "XNOR"];
  function gate(op, a, b) {
    switch (op) {
      case "AND":
        return a & b;
      case "OR":
        return a | b;
      case "XOR":
        return a ^ b;
      case "NAND":
        return 1 - (a & b);
      case "NOR":
        return 1 - (a | b);
      case "XNOR":
        return +(a === b);
    }
  }
  const levels = [0, 1, "?"];
  const infer = (op, a, b) => {
    const values = new Set();
    for (const x of a === "?" ? [0, 1] : [a])
      for (const y of b === "?" ? [0, 1] : [b]) values.add(gate(op, x, y));
    return values.size === 1 ? [...values][0] : "?";
  };
  logic(
    "undefinedInput",
    "Логика с обрывом",
    "Open logic input",
    [
      ["A", ["?", 0, 1]],
      ["B", levels],
      ["Op", gates],
    ],
    (a, b, op) => {
      const value = infer(op, a, b);
      return o(
        "A " +
          op +
          " B → " +
          value +
          "\n" +
          t("Знак ? обозначает разомкнутый вход.", "? means disconnected."),
        [],
        value === "?",
      );
    },
  );
  logic(
    "truth",
    "Таблица и сравнение схем",
    "Truth table and equivalence",
    [
      ["X = A … B", gates],
      ["Y = X … C", gates],
      ["U = B … C", gates],
      ["V = A … U", gates],
    ],
    (x, y, u, v) => {
      const rows = seq(8, (i) => {
        const [a, b, c] = pad(i, 3).split("").map(Number);
        return [
          a,
          b,
          c,
          gate(x, a, b),
          gate(y, gate(x, a, b), c),
          gate(u, b, c),
          gate(v, a, gate(u, b, c)),
        ];
      });
      const first = rows.find((a) => a[4] !== a[6]);
      return o(
        "A B C X Y U V\n" +
          rows
            .map((row) => row.join(" ") + (row === first ? " ◀" : ""))
            .join("\n") +
          "\n" +
          (first ? "Y ≠ V · ABC " + first.slice(0, 3).join("") : "Y ≡ V"),
        [],
        !!first,
      );
    },
  );
  logic(
    "add",
    "Двоичный сумматор",
    "Binary addition",
    [int("A", 9, 0, 15), int("B", 7, 0, 15), ["Step", 4, 1, 4, "range"]],
    (a, b, n) => {
      let carry = 0;
      const lines = seq(n, (i) => {
        const av = (a >> i) & 1,
          bv = (b >> i) & 1,
          c = carry,
          total = av + bv + c;
        carry = total >> 1;
        return (
          "bit " +
          i +
          " · " +
          av +
          " + " +
          bv +
          " + " +
          c +
          " → " +
          (total & 1) +
          " · carry " +
          carry
        );
      });
      return o(
        pad(a, 4) +
          " + " +
          pad(b, 4) +
          "\n" +
          lines.join("\n") +
          (n === 4 ? "\n= " + pad(a + b, 5) : ""),
      );
    },
  );
  logic(
    "mux4",
    "Мультиплексор и приоритет",
    "Multiplexer and priority",
    [
      ...seq(4, (i) => ["D" + i, i === 1 || i === 3]),
      ["Address", ["00", "01", "10", "11"]],
    ],
    (a, b, c, d, address) => {
      const bits = [a, b, c, d],
        i = parseInt(address, 2),
        high = bits.lastIndexOf(true);
      return o(
        "MUX " +
          address +
          " · D" +
          i +
          " → " +
          Number(bits[i]) +
          "\n" +
          t("Приоритет D3 > D2 > D1 > D0", "Priority D3 > D2 > D1 > D0") +
          " → " +
          (high < 0 ? "—" : "D" + high + " = " + pad(high, 2)),
      );
    },
  );
  logic(
    "shift",
    "Сдвиговый регистр",
    "Shift register",
    [int("Byte", 165, 0, 255), ["CLK", 4, 0, 8, "range"], ["Latch", false]],
    (n, k, latch) => {
      const bits = pad(n >> (8 - k));
      return o(
        "IN · " +
          pad(n) +
          "\nCLK ×" +
          k +
          " → " +
          bits +
          "\nLED · " +
          (latch ? bits : "00000000").replaceAll("1", "●").replaceAll("0", "○"),
      );
    },
  );
  logic(
    "hazard",
    "Ложный импульс",
    "Logic glitch",
    [int("A ns", 2, 0, 50), int("¬A ns", 14, 0, 50)],
    (rise, fall) => {
      const a = seq(51, (i) => +(i >= rise)),
        b = seq(51, (i) => +(i < fall));
      return o(
        "A ∧ ¬A → Δt " + Math.max(0, fall - rise) + " ns",
        [a, b, a.map((v, i) => v * b[i] + 2)],
        fall > rise,
        ["0", "50 ns"],
      );
    },
  );
  const mem = register(t("Цикл программы", "Program cycle"));
  mem(
    "recover",
    "Прерывание записи",
    "Interrupted write",
    [int("A", 12), int("B", 35), ["Step", 2, 0, 3, "range"]],
    (a, b, step) => {
      const states = [
        t("Нет записи", "Idle"),
        t("Начало записи B", "Begin B"),
        t("Данные B без подтверждения", "B not committed"),
        t("Версия B подтверждена", "B committed"),
      ];
      return o(
        "A = " +
          a +
          " · B = " +
          (step >= 2 ? b : "—") +
          "\n" +
          states[step] +
          "\n" +
          t("Сбой питания → запуск", "Power loss → restart") +
          " · " +
          (step === 3 ? "B = " + b : "A = " + a),
        [],
        step === 1 || step === 2,
      );
    },
  );
  mem(
    "queue",
    "Очередь двух кнопок",
    "Two-button queue",
    [
      count("A ms", 4, 100),
      count("B ms", 5, 100),
      count("OUT ms", 8, 100),
      count("Max", 6, 64),
    ],
    (a, b, step, max) => {
      let size = 0,
        lost = 0,
        first = null;
      const levels = seq(101, (i) => {
        for (const interval of [a, b])
          if (i % interval === 0) {
            if (size < max) size++;
            else lost++;
          }
        if (size === max && first === null) first = i;
        if (i > 0 && i % step === 0 && size) size--;
        return size;
      });
      return o(
        t("Приём перед выдачей. Заполнение", "Enqueue before service. Full") +
          " · " +
          (first === null ? "—" : first + " ms") +
          " · " +
          t("потерь", "dropped") +
          " " +
          lost,
        [levels, [max, max]],
        lost > 0,
        ["0", "100 ms"],
      );
    },
  );
  mem(
    "schedule",
    "Диспетчер трёх задач",
    "Three-task scheduler",
    [
      ...seq(3, (i) => count("ABC"[i] + " ms", [7, 3, 5][i], 12)),
      count("Quantum ms", 2, 12),
    ],
    (a, b, c, quantum) => {
      const draw = (q) => {
        const pending = [a, b, c],
          timeline = [];
        while (pending.some(Boolean))
          for (let i = 0; i < 3; i++) {
            const n = Math.min(pending[i], q);
            pending[i] -= n;
            timeline.push("ABC"[i].repeat(n));
          }
        return timeline.join("");
      };
      return o("1 = 1 ms\nFIFO · " + draw(12) + "\nRR · " + draw(quantum));
    },
  );
  const bus = register(t("Передача данных", "Data transfer"));
  bus(
    "lines",
    "Границы записей UART",
    "UART framing",
    [
      int("A", 23),
      int("B", 86),
      ["EOL", ["CRLF", "LF", "CR"]],
      ["Cut", 2, 0, 16, "range"],
    ],
    (a, b, eol, cut) => {
      const sep = { CRLF: "\r\n", LF: "\n", CR: "\r" }[eol],
        raw = a + sep + b + sep;
      const show = (s) => s.replaceAll("\r", "⟨CR⟩").replaceAll("\n", "⟨LF⟩");
      const state = raw.slice(0, cut).split(sep),
        pending = state.pop();
      return o(
        show(raw.slice(0, cut)) +
          " | " +
          show(raw.slice(cut)) +
          "\n" +
          t("Принято", "Complete") +
          " · " +
          (state.join(", ") || "—") +
          "\n" +
          t("Буфер", "Pending") +
          " · " +
          (show(pending) || "—") +
          "\n" +
          t("После склейки", "Reassembled") +
          " · " +
          raw.split(sep).slice(0, -1).join(", "),
      );
    },
  );
  bus(
    "parity",
    "Искажение бита UART",
    "UART bit error",
    [
      int("Byte", 170, 0, 255),
      ["Parity", ["Even", "Odd"]],
      ["Flip", 3, 0, 7, "range"],
      ["Flip 2", false],
    ],
    (v, p, k, two) => {
      const parity = (n) =>
        [...pad(n)].filter((c) => c === "1").length % 2 ^ +(p === "Odd");
      const rx = v ^ (1 << k) ^ (two ? 1 << (k + 1) % 8 : 0),
        error = parity(rx) !== parity(v);
      return o(
        "TX " +
          pad(v) +
          " P" +
          parity(v) +
          "\nRX " +
          pad(rx) +
          " P" +
          parity(v) +
          "\n" +
          (error
            ? t("Ошибка чётности", "Parity error")
            : t("Две ошибки не обнаружены", "Two errors not detected")),
        [],
        error,
      );
    },
  );
  bus(
    "baud",
    "Рассогласование UART 8N1",
    "UART 8N1 clock mismatch",
    [
      int("Byte", 165, 0, 255),
      count("TX baud", 9600, 1e7),
      count("RX baud", 8800, 1e7),
    ],
    (a, tx, rx) => {
      const bits = [0, ...seq(8, (i) => (a >> i) & 1), 1];
      const seen = bits.map(
        (_, i) => bits[Math.floor(((i + 0.5) * tx) / rx)] ?? 1,
      );
      const i = seen.findIndex((v, i) => v !== bits[i]);
      return o(
        "TX " +
          bits.join("") +
          "\nRX " +
          seen.join("") +
          "\n" +
          (i < 0
            ? "✓"
            : t("Первое отличие, позиция", "First mismatch, position") +
              " " +
              i),
        [bits, seen.map((v) => v + 2)],
        i >= 0,
      );
    },
  );
  bus(
    "stretch",
    "I²C · ожидание и подтверждение",
    "I²C stretch and acknowledgement",
    [
      count("kHz", 100, 1000),
      int("Stretch µs", 25, 0, 500),
      ["NACK", ["—", "Addr", "Byte 1", "Byte 2"]],
    ],
    (khz, delay, nack) => {
      const n = nack === "Addr" ? 1 : nack === "Byte 1" ? 2 : 3;
      const parts = seq(
        n,
        (i) =>
          (i ? "Byte " + i : "Addr") +
          " " +
          (i === n - 1 && nack !== "—" ? "×" : "✓"),
      );
      const period = 1000 / khz,
        stretchStart = 8 * period,
        total = period * n * 9 + delay;
      const samples = seq(1401, (k) => (k * total) / 1400);
      const clock = samples.map((t) => {
        if (t >= stretchStart && t < stretchStart + delay) return 0;
        return +(((t >= stretchStart ? t - delay : t) / period) % 1 >= 0.5);
      });
      // Show SDA only during acknowledge slots. Higher trace is the
      // normal ninth clock, lower one the actual line with stretching.
      const baseline = samples.map(
        (t) => 2 + +(t < period * n * 9 && (t / period) % 1 >= 0.5),
      );
      const ack = samples.map((t) => {
        const pos =
          t < stretchStart
            ? t
            : t < stretchStart + delay
              ? stretchStart
              : t - delay;
        const k = Math.floor(pos / period);
        return (
          4 + (k % 9 === 8 ? (nack !== "—" && k === 9 * n - 1 ? 1 : 0) : 0.5)
        );
      });
      return o(
        "S → " +
          parts.join(" → ") +
          " → P\n" +
          f((n * 9 * 1000) / khz) +
          " + " +
          delay +
          " µs = " +
          f((n * 9 * 1000) / khz + delay) +
          " µs\nSCL · SCL ref · ACK ↓ / NACK ↑",
        [clock, baseline, ack],
        nack !== "—",
        ["0", f(total) + " µs"],
        [stretchStart / total, (stretchStart + delay) / total],
      );
    },
  );
  bus(
    "selectSPI",
    "Два датчика SPI",
    "Two SPI devices",
    [
      ["CS A", false],
      ["CS B", false],
      int("A", 35, 0, 255),
      int("B", 224, 0, 255),
    ],
    (a, b, x, y) => {
      const conflict = !a && !b;
      return o(
        "CS ↓ = ON · MISO " +
          (conflict
            ? t("конфликт выходов", "conflicting drivers")
            : a && b
              ? "Z"
              : pad(a ? y : x)) +
          "\nA " +
          (a ? "Z" : pad(x)) +
          " · B " +
          (b ? "Z" : pad(y)),
        [],
        conflict,
      );
    },
  );
  bus(
    "payload",
    "Размер пакета телеметрии",
    "Telemetry packet size",
    [count("N", 8, 1024), int("ADC", 2056, 0, 65535), int("Δ", 5, -500, 500)],
    (n, adc, step) => {
      const data = seq(n, (i) => adc + step * i);
      check(
        data.every((x) => x >= 0 && x <= 65535),
        "0 ≤ ADC ≤ 65535",
      );
      const text = JSON.stringify(data);
      return o(
        "JSON " +
          text.length +
          " B · uint16 " +
          new Uint16Array(data).byteLength +
          " B\n" +
          text.slice(0, 56) +
          (text.length > 56 ? "…" : ""),
      );
    },
  );
  bus(
    "rs485",
    "Отражения на линии RS-485",
    "RS-485 reflections",
    [
      input("L m", 50, 0.5, 10000),
      input("Z₀ Ω", 120, 10, 1000),
      input("R source Ω", 40, 1, 1e4),
      input("R end Ω", 1000, 1, 1e6),
      input("v m/µs", 200, 10, 300),
    ],
    (l, z, s, r, v) => {
      const delay = l / v,
        reflection = (r - z) / (r + z),
        source = (s - z) / (s + z),
        initial = z / (z + s);
      const reference = seq(201, (k) => (k < 20 ? 0 : initial));
      const wave = seq(201, (k) => {
        let voltage = 0;
        for (let i = 0; i < 5; i++)
          if (k >= 20 + 40 * i)
            voltage += initial * (1 + reflection) * (reflection * source) ** i;
        return voltage;
      });
      return o(
        "Δt = " +
          f(delay) +
          " µs · Γ = " +
          f(reflection) +
          "\n" +
          t(
            "Ступень 1 В на приёмнике, сравнение с согласованным концом. Без потерь.",
            "1 V step at receiver versus matched termination. Lossless model.",
          ),
        [wave, reference],
        false,
        ["0", f(10 * delay) + " µs"],
      );
    },
  );
  logic(
    "kmap",
    "Карта Карно · группа 2×2",
    "Karnaugh map · 2×2 group",
    [
      ["AB", ["00", "01", "11", "10"]],
      ["CD", ["00", "01", "11", "10"]],
    ],
    (ab, cd) => {
      const gray = ["00", "01", "11", "10"],
        r = gray.indexOf(ab),
        c = gray.indexOf(cd);
      const group = [];
      const diagram = gray
        .map(
          (row, y) =>
            row +
            "   " +
            gray
              .map((col, x) => {
                if (
                  (y === r || y === (r + 1) % 4) &&
                  (x === c || x === (c + 1) % 4)
                ) {
                  group.push(row + col);
                  return "■ ";
                }
                return "· ";
              })
              .join(" "),
        )
        .join("\n");
      const fixed = [],
        drop = [];
      for (let i = 0; i < 4; i++) {
        if (group.every((v) => v[i] === group[0][i]))
          fixed.push((group[0][i] === "1" ? "" : "¬") + "ABCD"[i]);
        else drop.push("ABCD"[i]);
      }
      return o(
        "AB   00 01 11 10  CD\n" +
          diagram +
          "\n" +
          fixed.join(" ∧ ") +
          " · " +
          t("Убраны ", "Removed ") +
          drop.join(", "),
      );
    },
  );
};
if (typeof module !== "undefined") module.exports = SignalBench;
