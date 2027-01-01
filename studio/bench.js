// Teaching instruments share the existing electronics form and chart. Inputs
// are ideal parameters, never specifications for a physical board.
const StudioBench = (() => {
  const format = (x) => String(+x.toPrecision(6));
  const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const output = (
    text,
    series = [],
    warn = false,
    labels = [],
    markers = [],
  ) => ({ text: (warn ? "⚠ " : "") + text, series, warn, labels, markers });
  const int = (s, v, min = 0, max = 65535) => [s, v, min, max, "int"];
  const input = (s, v, min = 0.000001, max = 1e9) => [s, v, min, max];
  const count = (s, v, max) => int(s, v, 1, max);
  const pad = (n, len = 8) => n.toString(2).padStart(len, "0");
  const sum = (ar) => ar.reduce((a, b) => a + b, 0);
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  function experiments(t, G) {
    const cases = {};
    let group = t("Детали", "Components");
    const add = (key, ru, en, fields, run) =>
      (cases[key] = { group, ru, en, fields, run });
    const V = input("V", 5),
      ohm = input("R Ω", 1000);
    const palette = t(
      "Чёрный,Коричневый,Красный,Оранжевый,Жёлтый,Зелёный,Синий,Фиолетовый,Серый,Белый",
      "Black,Brown,Red,Orange,Yellow,Green,Blue,Violet,Grey,White",
    ).split(",");
    const bands = [
      "#111",
      "#974b22",
      "#de2a28",
      "#fb8810",
      "#ffd427",
      "#21ae63",
      "#2d66b7",
      "#9544a8",
      "#777",
      "#fff",
    ];
    add(
      "bands",
      "Резистор · четыре полосы",
      "Four-band resistor",
      [
        ["I", palette.slice(1)],
        ["II", palette],
        ["×", palette],
        ["± %", [5, 10, 1, 2]],
      ],
      (a, b, c, p) => {
        const digits = [a, b, c].map((x) => palette.indexOf(x));
        const r = (digits[0] * 10 + digits[1]) * 10 ** digits[2];
        return {
          ...output(
            format(r) +
              " Ω ± " +
              p +
              "% · " +
              format(r * (1 - p / 100)) +
              "…" +
              format(r * (1 + p / 100)) +
              " Ω",
          ),
          bands: [
            ...digits.map((v) => bands[v]),
            { 1: bands[1], 2: bands[2], 5: "#c69437", 10: "#bcbfc2" }[p],
          ],
        };
      },
    );
    add(
      "capCode",
      "Код на конденсаторе",
      "Capacitor marking",
      [
        int(t("Код", "Code"), 104, 100, 999),
        [t("Ответ, нФ · 0 скрывает", "Answer nF · 0 hides"), 0],
      ],
      (code, answer) => {
        check(
          code % 10 < 8,
          t(
            "Для упражнения последний разряд от 0 до 7.",
            "Use 0 to 7 in the last digit.",
          ),
        );
        const base = Math.floor(code / 10),
          pf = base * 10 ** (code % 10);
        return answer
          ? output(
              base +
                " × 10^" +
                (code % 10) +
                " pF = " +
                pf +
                " pF = " +
                format(pf / 1000) +
                " nF",
              [],
              answer !== pf / 1000,
            )
          : output(t("Укажите ёмкость в нФ.", "Enter capacitance in nF."));
      },
    );
    add(
      "series",
      "Соседние номиналы E6, E12, E24",
      "E6, E12, E24 neighbours",
      [ohm, ["E", [12, 6, 24]]],
      (r, e) => {
        const base = [
          10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47,
          51, 56, 62, 68, 75, 82, 91, 100,
        ].filter((_, i) => i % (24 / e) === 0);
        const unit = 10 ** (Math.floor(Math.log10(r)) - 1);
        const list = base.map((x) => +format(x * unit));
        const lo = list.filter((x) => x <= r).at(-1),
          hi = list.find((x) => x >= r);
        return output(
          "E" + e + " · " + format(lo) + " ≤ " + r + " ≤ " + format(hi) + " Ω",
        );
      },
    );
    add(
      "pair",
      "Пара резисторов из набора",
      "Pair from stock",
      [
        ohm,
        ...seq(5, (i) =>
          input("R" + (i + 1) + " Ω", [120, 330, 470, 680, 1000][i]),
        ),
      ],
      (target, ...stock) => {
        const pairs = [];
        for (let i = 0; i < stock.length; i++)
          for (let j = i + 1; j < stock.length; j++) {
            const a = stock[i],
              b = stock[j];
            for (const [op, r] of [
              [" + ", a + b],
              [" ∥ ", (a * b) / (a + b)],
            ])
              pairs.push({ a, b, op, r, delta: Math.abs(r - target) });
          }
        const { a, b, op, r } = pairs.sort((x, y) => x.delta - y.delta)[0];
        return output(
          a +
            op +
            b +
            " = " +
            format(r) +
            " Ω · Δ " +
            format((r / target - 1) * 100) +
            "%",
        );
      },
    );
    add(
      "divide",
      "Делитель с нагрузкой",
      "Loaded divider",
      [V, input("R₁ Ω", 1000), input("R₂ Ω", 1000), input("R load Ω", 1000)],
      (v, a, b, load) => {
        const r = (b * load) / (b + load),
          u = (v * b) / (a + b),
          active = (v * r) / (a + r);
        return output(
          format(u) +
            " V → " +
            format(active) +
            " V · Δ " +
            format((active / u - 1) * 100) +
            "%",
          [
            [0, u],
            [0, active],
          ],
          false,
          ["0", v + " V"],
        );
      },
    );
    add(
      "diode",
      "Диод · рабочая точка и катод",
      "Diode · working point and cathode",
      [
        V,
        ohm,
        input("Vf", 0.7),
        input("Rd Ω", 10),
        [t("Развернуть", "Reverse"), false],
      ],
      (v, r, vf, rd, reverse) => {
        const i = reverse ? 0 : Math.max(0, (v - vf) / (r + rd)),
          ud = v - i * r;
        const shape = seq(101, (k) =>
          reverse ? 0 : Math.max(0, ((k * v) / 100 - vf) / rd) * 1000,
        );
        return output(
          (reverse ? "(+) ─|◀─ (−)" : "(+) ─▶|─ (−)") +
            " · " +
            t("полоса | у катода", "stripe | at cathode") +
            "\nU = " +
            format(reverse ? -ud : ud) +
            " V · I = " +
            format(1000 * i) +
            " mA · " +
            t("Линейная модель без пробоя", "Linear model without breakdown"),
          [shape, seq(101, (k) => (((1 - k / 100) * v) / r) * 1000)],
          false,
          ["0", format(reverse ? -v : v) + " V"],
          [ud / v],
        );
      },
    );
    add(
      "coil",
      "Ток катушки RL",
      "RL current step",
      [V, ohm, input("L mH", 100)],
      (v, r, l) =>
        output(
          "τ = " +
            format(l / r) +
            " ms · I∞ = " +
            format((v / r) * 1000) +
            " mA",
          [seq(101, (k) => (v / r) * (1 - Math.exp(-k / 20)) * 1000)],
          false,
          ["0", format((5 * l) / r) + " ms"],
          [0.2],
        ),
    );
    group = t("Энергия", "Energy");
    add(
      "battery",
      "Ватты и старение батареи",
      "Watt-hours and ageing",
      [
        input("A · mAh", 1800),
        input("A · V", 3.7),
        input("B · mAh", 3000),
        input("B · V", 1.2),
        input("W", 0.4),
        input(t("Потеря %", "Loss %"), 15, 0, 100),
      ],
      (a, b, c, d, w, loss) =>
        output(
          [a * b, c * d]
            .map(
              (q, i) =>
                (i ? "B" : "A") +
                " · " +
                format(q / 1000) +
                " Wh · " +
                format(q / 1000 / w) +
                " h → " +
                format((q / 1000 / w) * (1 - loss / 100)) +
                " h",
            )
            .join("\n"),
        ),
    );
    add(
      "sag",
      "Просадка батареи под нагрузкой",
      "Battery voltage sag",
      [V, input("R Ω", 0.25), input("I max A", 3), input("V min", 4.5)],
      (v, r, i, min) => {
        const threshold = (v - min) / r;
        return output(
          "U = " +
            format(v - r * i) +
            " V · I (V min) = " +
            format(Math.max(0, threshold)) +
            " A",
          [
            [v, v - r * i],
            [min, min],
          ],
          v - r * i < min,
          ["0", i + " A"],
          threshold >= 0 && threshold <= i ? [threshold / i] : [],
        );
      },
    );
    add(
      "sleep",
      "Сон, пробуждение и отправка",
      "Sleep, boot and transmit",
      [
        input("mAh", 2000),
        input("Δt s", 60),
        input("Sleep µA", 30, 0),
        input("LED mA", 0.2, 0),
        input("DC mA", 0.15, 0),
        input("Boot ms", 240),
        input("Boot mA", 40),
        input("TX ms", 30),
        input("TX mA", 140),
        count("TX ×", 2, 100),
        input(t("Цель, дни", "Target days"), 180),
      ],
      (q, period, sleep, led, dc, bootMs, bootI, txMs, txI, n, days) => {
        const idle = sleep / 1000 + led + dc,
          busy = (bootMs + n * txMs) / 1000;
        check(
          busy <= period,
          t("Увеличьте период опроса.", "Increase sampling period."),
        );
        const charges = [
          idle * (period - busy),
          (bootMs * bootI) / 1000,
          (n * txMs * txI) / 1000,
        ];
        const max = q / (days * 24),
          extra = charges[1] + charges[2] - idle * busy;
        check(
          extra > 0,
          t(
            "Рабочий ток должен превышать ток сна.",
            "Active current must exceed idle current.",
          ),
        );
        return output(
          "Sleep " +
            format(idle) +
            " mA · " +
            charges
              .map(
                (x, j) =>
                  ["☾", "Boot", "TX ×" + n][j] + " " + format(x / 3.6) + " µAh",
              )
              .join(" · ") +
            "\n" +
            format((q * period) / sum(charges) / 24) +
            " d · " +
            t("Для цели период ≥ ", "Target interval ≥ ") +
            (max > idle
              ? format(Math.max(busy, extra / (max - idle))) + " s"
              : t("недостижимо", "unreachable")),
          [],
          max <= idle || sum(charges) > max * period,
        );
      },
    );
    add(
      "retry",
      "Потеря связи с лабораторией",
      "Lab connection lost",
      [
        count("Offline s", 300),
        input("TX s", 0.1),
        input("TX mA", 100),
        input("Idle mA", 1, 0),
        input("Pause A s", 0.5),
        input("Pause B s", 10),
      ],
      (duration, tx, i, idle, ...pauses) =>
        output(
          pauses
            .map((s, j) => {
              const period = s + tx,
                n = Math.floor(duration / period),
                active = n * tx + Math.min(tx, duration - n * period);
              return (
                (j ? "B" : "A") +
                " · TX ×" +
                Math.ceil(duration / period) +
                " · " +
                format((active * i + (duration - active) * idle) / 3600) +
                " mAh"
              );
            })
            .join("\n"),
        ),
    );
    group = t("Память", "Memory");
    add(
      "wear",
      "Ресурс записи настроек",
      "Settings endurance",
      [
        count(t("Ресурс, циклы", "Cycles"), 100000, 1e8),
        count(t("Записей в день", "Writes/day"), 600, 1e8),
        ...seq(4, (i) => int("#" + (i + 1), [1, 1, 2, 2][i])),
      ],
      (cycles, writes, ...values) => {
        const changed = values.filter(
          (v, i) => i === 0 || v !== values[i - 1],
        ).length;
        return output(
          t(
            "Одна ячейка без выравнивания износа",
            "One cell without wear levelling",
          ) +
            "\n" +
            values.length +
            " → " +
            changed +
            " · " +
            format(cycles / writes) +
            " d → " +
            format(((cycles / writes) * values.length) / changed) +
            " d",
        );
      },
    );
    add(
      "byteOrder",
      "Порядок байтов и знак",
      "Byte order and sign",
      [int("A", 255, 0, 255), int("B", 246, 0, 255), input("°C / bit", 0.1)],
      (a, b, k) =>
        output(
          [
            [a, b],
            [b, a],
          ]
            .map(([hi, lo], i) => {
              const val = hi * 256 + lo;
              return (
                (i ? "LE" : "BE") +
                " · MSB [" +
                pad(hi) +
                "] " +
                pad(lo) +
                " · u16 " +
                val +
                " · i16 " +
                ((val << 16) >> 16) +
                " · " +
                format(((val << 16) >> 16) * k) +
                " °C"
              );
            })
            .join("\n"),
        ),
    );
    add(
      "alignment",
      "Выравнивание полей C",
      "C layout",
      [
        ...seq(4, (i) => [
          "#" + (i + 1) + " B",
          i % 2 ? [4, 2, 1, 8] : [1, 2, 4, 8],
        ]),
        ["max align", [4, 8, 2, 1]],
      ],
      (a, b, c, d, max) => {
        const fields = [a, b, c, d];
        function layout(list) {
          let size = 0,
            line = "";
          for (const x of [...list, 0]) {
            const align = Math.min(max, x || Math.max(...list)),
              padding = (align - (size % align)) % align;
            size += padding + x;
            line += "·".repeat(padding) + "█".repeat(x);
          }
          return list.join("+") + " B → " + size + " B\n" + line;
        }
        return output(
          layout(fields) +
            "\n" +
            layout(fields.sort((a, b) => b - a)) +
            "\n" +
            t(
              "· зазор, модель естественного выравнивания",
              "· padding, natural alignment model",
            ),
        );
      },
    );
    add(
      "overflow",
      "Переполнение без знака",
      "Unsigned overflow",
      [int("A", 250, 0, 65535), int("B", 15, 0, 65535), ["bit", [8, 16]]],
      (a, b, bits) => {
        const v = a + b,
          n = 2 ** bits;
        return output(
          "A + B = " +
            v +
            " → " +
            (v % n) +
            "\n" +
            t("Отброшено", "Discarded") +
            " [" +
            pad(Math.floor(v / n), 1) +
            "] · " +
            pad(v % n, bits),
          [],
          v >= n,
        );
      },
    );
    add(
      "journal",
      "Когда заполнится журнал",
      "Journal capacity",
      [
        count(t("Объём, КиБ", "Space KiB"), 1024, 1e8),
        count(t("Запись, байт", "Record B"), 32, 1e8),
        input("Hz", 50),
        int(t("Заголовок, байт", "Header B"), 64, 0, 1e8),
      ],
      (k, b, hz, header) => {
        const n = Math.floor((k * 1024 - header) / b);
        check(n > 0, t("Нет места для записи.", "No room for a record."));
        return output(
          n +
            " × " +
            b +
            " B · " +
            t(
              "Первая перезапись при старте в t = 0",
              "First overwrite when starting at t = 0",
            ) +
            "\n" +
            format(n / hz) +
            " s · " +
            format(n / hz / 3600) +
            " h",
        );
      },
    );
    add(
      "ring",
      "Кольцевой буфер",
      "Ring buffer",
      [count("N", 5, 16), ["Step", 7, 0, 100, "range"]],
      (n, step) => {
        const cells = seq(n, (i) =>
          i >= step ? "–" : 1 + i + n * Math.floor((step - 1 - i) / n),
        );
        return output(
          cells.map((v, i) => (i === step % n ? "[" + v + "]" : v)).join(" ") +
            "\n" +
            t("Начало", "Read") +
            " #" +
            (Math.max(0, step - n) % n) +
            " · " +
            t("Запись", "Write") +
            " #" +
            (step % n) +
            " · " +
            t("Вытеснение", "Overwrite") +
            " " +
            cells[step % n],
        );
      },
    );
    add(
      "heap",
      "Свободные участки кучи",
      "Heap fragmentation",
      [
        ...seq(4, (i) => count("#" + (i + 1) + " B", 32 * (i + 1))),
        ...seq(4, (i) => ["Free #" + (i + 1), i % 2 === 0]),
        count("Request B", 100),
      ],
      (...args) => {
        let block = 0,
          total = 0,
          max = 0;
        const map = args.slice(0, 4).map((n, i) => {
          const free = args[i + 4];
          block = free ? block + n : 0;
          total += free ? n : 0;
          max = Math.max(block, max);
          return (free ? "□ " : "■ ") + n;
        });
        return output(
          map.join(" · ") +
            "\nΣ " +
            total +
            " B · max " +
            max +
            " B · " +
            args[8] +
            " B " +
            (max >= args[8] ? "✓" : "×"),
          [],
          max < args[8],
        );
      },
    );
    add(
      "stack",
      "Стек вложенных вызовов",
      "Call stack",
      [
        count("Stack B", 2048),
        count("Main B", 256),
        count("Frame B", 224),
        ["Depth", 9, 1, 20, "range"],
      ],
      (max, base, cost, n) => {
        const first = Math.floor((max - base) / cost) + 1;
        return output(
          "Main → " +
            seq(n, (i) =>
              i + 1 >= first ? "×" + (i + 1) : String(i + 1),
            ).join(" → ") +
            "\n" +
            (base + cost * n) +
            " / " +
            max +
            " B · " +
            t("Первое превышение", "First overrun") +
            " #" +
            Math.max(0, first),
          [seq(n + 1, (i) => base + cost * i), [max, max]],
          first <= n,
        );
      },
    );
    group = t("Время в Flow", "Flow timing");
    add(
      "wrap",
      "Переполнение millis()",
      "millis() rollover",
      [
        count(t("До нуля, мс", "Before wrap, ms"), 5, 60000),
        count(t("Задержка, мс", "Delay, ms"), 10, 60000),
      ],
      (before, delay) => {
        const p = G.make("dev", ["button", "hold", "led"]),
          mem = { 1: { pressed: true } };
        p.nodes[1].value = delay;
        const start = 2 ** 32 - before;
        const times = [0, delay - 1, delay, delay + 1];
        const states = times.map((dt, i) => {
          mem[1].pressed = i === 0;
          return G.run(p, mem, start + dt)[3].y;
        });
        const events = states.filter((v, i) => !v && states[i - 1]).length;
        return output(
          "Button → Hold → LED · " +
            start +
            " → " +
            ((start + delay) >>> 0) +
            " ms\n" +
            events +
            " × OFF · Δt " +
            delay +
            " ms",
          [states],
          events !== 1,
          times.map((v) => "+" + v),
        );
      },
    );
    add(
      "tie",
      "Событие и таймер одновременно",
      "Edge and timer collision",
      [[t("Сначала таймер", "Timer first"), false]],
      (timer) => {
        const p = G.make("dev", ["button", "eventState", "debug"]),
          mem = { 1: { pressed: false } };
        p.nodes[1].timerFirst = timer;
        G.run(p, mem, 0);
        mem[1].pressed = true;
        const wait = p.nodes[1].states[0][0];
        return output(
          "0 → " +
            G.run(p, mem, wait)[2].y +
            " · t = " +
            wait +
            " ms · " +
            (timer ? "timer > button" : "button > timer"),
        );
      },
    );
    add(
      "blocked",
      "Пропуски опроса",
      "Blocked polling",
      [
        count("Δt ms", 10),
        int("Start ms", 18, 0, 60000),
        count("Block ms", 30, 60000),
      ],
      (period, start, length) => {
        const from = Math.ceil(start / period),
          to = Math.ceil((start + length) / period);
        const first = Math.max(from - 2, 0);
        const status = seq(
          Math.min(to - first + 2, 120),
          (i) => +(i + first < from || i + first >= to),
        );
        return output(
          t("Пропущено", "Missed") +
            " ×" +
            (to - from) +
            (to > from
              ? " · " + from * period + "…" + (to - 1) * period + " ms"
              : "") +
            "\n" +
            t(
              "1 — опрос, 0 — пропуск, до 120 точек",
              "1 sampled, 0 missed, up to 120 points",
            ),
          [status],
          to > from,
          [
            first * period + " ms",
            (first + status.length - 1) * period + " ms",
          ],
        );
      },
    );
    add(
      "coincide",
      "Совпадение таймеров",
      "Synchronized timers",
      [count("A ms", 100), count("B ms", 60), count("C ms", 250)],
      (a, b, c) => {
        const gcd = (x, y) => (y ? gcd(y, x % y) : x),
          lcm = (x, y) => (x / gcd(x, y)) * y;
        const next = lcm(lcm(a, b), c);
        return output(
          "Δt = " +
            next +
            " ms · A ×" +
            next / a +
            " · B ×" +
            next / b +
            " · C ×" +
            next / c,
        );
      },
    );
    add(
      "duty",
      "Заполнение импульса и такты",
      "Duty cycle and clock ticks",
      [input("MHz", 80), input("T µs", 1000), input("ON µs", 200, 0)],
      (mhz, T, on) => {
        check(on <= T, "ON ≤ T");
        return output(
          "D = " +
            format((100 * on) / T) +
            "% · ON " +
            format(mhz * on) +
            " / T " +
            format(mhz * T) +
            " ticks · " +
            format(1e6 / T) +
            " Hz",
          [seq(201, (i) => +(i / 200 < on / T))],
          false,
          ["0", T + " µs"],
          [on / T],
        );
      },
    );
    add(
      "drift",
      "Дрейф двух часов",
      "Clock drift",
      [
        input("A ppm", 20, -10000, 10000),
        input("B ppm", -10, -10000, 10000),
        input("h", 24),
      ],
      (a, b, h) =>
        output(
          "A − B = " + format((a - b) * h * 0.0036) + " s",
          [
            [0, a * h * 0.0036],
            [0, b * h * 0.0036],
          ],
          false,
          ["0", h + " h"],
        ),
    );
    const register = (section) => (key, ru, en, fields, run) => {
      if (cases[key]) throw Error(key);
      cases[key] = { group: section, ru, en, fields, run };
    };
    const env = {
      t,
      G,
      register,
      format,
      seq,
      output,
      int,
      input,
      count,
      pad,
      sum,
      check,
    };
    (typeof SignalBench === "undefined"
      ? require("./benchSignals")
      : SignalBench)(env);
    (typeof MeterBench === "undefined"
      ? require("./benchMeasures")
      : MeterBench)(env);
    (typeof TimeBench === "undefined" ? require("./benchTime") : TimeBench)(
      env,
    );
    (typeof ControlBench === "undefined"
      ? require("./controlBench")
      : ControlBench)(env);
    return cases;
  }
  return { experiments };
})();
if (typeof module !== "undefined") module.exports = StudioBench;
