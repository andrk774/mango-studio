// Small, local series for reproducible class experiments. No expression
// evaluation. Only decimal values, bounded arrays and explicit units.
const MeterBench = ({
  t,
  register,
  format: f,
  seq,
  output: o,
  int,
  input,
  count,
  sum,
  check,
}) => {
  const series = (label, s) => [label, s];
  const read = (s, min = 2, max = 96) => {
    const parts = s.trim().split(/\s+/);
    check(
      parts.length >= min &&
        parts.length <= max &&
        parts.every((v) => /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(v)),
      t("Введите через пробел числа", "Enter space-separated numbers") +
        " · " +
        min +
        "…" +
        max,
    );
    const values = parts.map((v) => Number(v.replace(",", ".")));
    check(
      values.every((v) => Math.abs(v) <= 1e8),
      "|x| ≤ 10⁸",
    );
    return values;
  };
  const equalLength = (a, b) =>
    check(
      a.length === b.length,
      t("Оба ряда должны быть одной длины", "Series lengths must match"),
    );
  const interpolate = (xs, ys, x) => {
    equalLength(xs, ys);
    check(
      xs.every((v, i) => !i || v - xs[i - 1] >= 1e-7),
      "X₁ < X₂ < … · Δ ≥ 10⁻⁷",
    );
    if (x < xs[0] || x > xs.at(-1)) return null;
    const i = xs.findIndex((v, i) => i && v >= x);
    return (
      ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1])
    );
  };
  const meter = register(t("Метрология", "Metrology"));
  meter(
    "meterRange",
    "Журнал вольтметра",
    "Voltmeter log",
    [
      series("V", "2.129 2.103 25 2.10"),
      input("± max V", 20),
      input("± Δ V", 0.05),
      input("0 V", 0.02, -1e8, 1e8),
      input(t("Шаг, мин", "Step min"), 1),
      int(t("Прогрев, мин", "Warm-up min"), 1, 0, 1e5),
    ],
    (s, max, u, z, step, warm) => {
      const samples = read(s),
        digits = Math.max(0, -Math.floor(Math.log10(u))),
        good = [];
      const fmt = (n) => n.toFixed(digits);
      const log = samples.map((v, i) => {
        const ready = i * step >= warm && Math.abs(v) <= max;
        if (ready) good.push(v - z);
        return (
          "#" +
          (i + 1) +
          " · " +
          v +
          " → " +
          (Math.abs(v) > max
            ? "OL ×"
            : fmt(v - z) + " ± " + fmt(u) + " V" + (ready ? "" : " ☾"))
        );
      });
      const end = step * (samples.length - 1);
      return o(
        t("Исходное → с поправкой", "Raw → corrected") +
          " · −(" +
          z +
          ") V\n" +
          log.join("\n") +
          "\nμ · n=" +
          good.length +
          " · " +
          (good.length ? fmt(sum(good) / good.length) + " V" : "—") +
          "\n☾ " +
          t("прогрев", "warm-up") +
          " · OL " +
          t("перегрузка", "overload"),
        [samples],
        samples.some((v) => Math.abs(v) > max) || !good.length,
        ["0", f(end) + " min"],
        warm ? [Math.min(1, warm / end)] : [],
      );
    },
  );
  meter(
    "ranges",
    "Диапазон и разрешение",
    "Range and resolution",
    [
      input("U V", 3.3, 0),
      count("Counts", 2000),
      input("A ±V", 2),
      input("B ±V", 20),
    ],
    (v, c, ...ranges) =>
      o(
        ranges
          .map(
            (r, i) =>
              (i ? "B" : "A") +
              " · ±" +
              r +
              " V · Δ " +
              f((1000 * r) / c) +
              " mV · " +
              (v >= r ? "OL ×" : f(r - v) + " V " + t("запас", "headroom")),
          )
          .join("\n"),
      ),
  );
  meter(
    "kelvin",
    "Сопротивление по двум и четырём проводам",
    "Two and four wire measurement",
    [input("R mΩ", 20), input("Lead mΩ", 12, 0)],
    (r, a) =>
      o(
        "2 × " +
          a +
          " + " +
          r +
          " = " +
          f(2 * a + r) +
          " mΩ · Δ " +
          f((200 * a) / r) +
          "%\n4-W · " +
          r +
          " mΩ",
      ),
  );
  meter(
    "hysteresis",
    "Прямой и обратный ход",
    "Sensor hysteresis",
    [series("↑", "0 1 2 3 4"), series("↓", "4 3.1 2.3 1.2 0")],
    (a, b) => {
      const x = read(a),
        y = read(b).reverse();
      equalLength(x, y);
      const diff = x.map((v, i) => Math.abs(v - y[i])),
        peak = Math.max(...diff);
      return o("max |↑ − ↓| = " + f(peak) + " · #" + (diff.indexOf(peak) + 1), [
        x,
        y,
      ]);
    },
  );
  meter(
    "calibration",
    "Калибровка по точкам",
    "Multi-point calibration",
    [
      series("X", "0 200 500 900"),
      series("Y", "0 10 20 30"),
      input("X₀", 350, -1e8, 1e8),
    ],
    (a, b, x) => {
      const xs = read(a),
        ys = read(b),
        value = interpolate(xs, ys, x),
        lo = xs[0],
        span = xs.at(-1) - lo;
      return o(
        value === null
          ? t("Вне диапазона калибровки", "Outside calibration range")
          : "Y₀ = " + f(value),
        [
          seq(101, (i) =>
            interpolate(xs, ys, i === 100 ? xs.at(-1) : lo + (span * i) / 100),
          ),
        ],
        value === null,
        [lo, xs.at(-1)],
        value === null ? [] : [(x - lo) / span],
      );
    },
  );
  meter(
    "driftRef",
    "Контрольный образец",
    "Reference drift",
    [
      input(t("Эталон", "Reference"), 10, -1e8),
      input(t("До", "Before"), 10.2, -1e8),
      input(t("После", "After"), 10.4, -1e8),
      input("Δ max", 0.1),
    ],
    (ref, before, after, max) =>
      o(
        "Δ₁ " +
          f(before - ref) +
          " → Δ₂ " +
          f(after - ref) +
          " · Δ₂ − Δ₁ = " +
          f(after - before),
        [
          [before, after],
          [ref, ref],
        ],
        Math.abs(after - before) > max,
      ),
  );
  meter(
    "overlap",
    "Пересечение интервалов",
    "Overlapping intervals",
    [
      input("A", 1, -1e8, 1e8),
      input("± A", 0.03),
      input("B", 1.04, -1e8, 1e8),
      input("± B", 0.02),
    ],
    (a, da, b, db) => {
      const lo = Math.max(a - da, b - db),
        hi = Math.min(a + da, b + db);
      return o(
        "[A] ∩ [B] = " +
          (lo > hi ? "∅" : "[" + f(lo) + " … " + f(hi) + "]") +
          " · |A−B| = " +
          f(Math.abs(a - b)),
        [],
        lo > hi,
      );
    },
  );
  const power = register(t("Таблицы и питание", "Curves and power"));
  power(
    "capacitor",
    "Ёмкость под напряжением",
    "Capacitance vs voltage",
    [
      series("V", "0 1 2 3 4 5"),
      series("µF", "10 9.9 9 8 5.2 4"),
      input("V", 4.5, 0),
    ],
    (a, b, x) => {
      const xs = read(a),
        ys = read(b),
        v = interpolate(xs, ys, x);
      check(xs[0] === 0 && ys.every((y) => y > 0), "X₁ = 0 · C > 0");
      return o(
        v == null
          ? "V > " + xs.at(-1)
          : "C = " + f(v) + " µF · Δ " + f((v / ys[0] - 1) * 100) + "%",
        [seq(101, (i) => interpolate(xs, ys, xs.at(-1) * (i / 100)))],
        v === null,
        ["0", xs.at(-1) + " V"],
        v == null ? [] : [x / xs.at(-1)],
      );
    },
  );
  power(
    "cold",
    "Ёмкость и температура",
    "Capacity vs temperature",
    [
      series("°C", "-10 0 20 35"),
      series("mAh", "650 850 1000 950"),
      input("°C", 10, -100, 150),
      input("mA", 25),
    ],
    (a, b, temp, current) => {
      const xs = read(a),
        ys = read(b),
        q = interpolate(xs, ys, temp);
      check(
        ys.every((y) => y > 0),
        "mAh > 0",
      );
      return o(
        q === null
          ? t("Нет данных", "No data")
          : f(q) + " mAh · " + f(q / current) + " h",
        [],
        q === null,
      );
    },
  );
  power(
    "solar",
    "Суточный баланс солнечного датчика",
    "Daily solar budget",
    [
      input("Wh max", 10),
      input("Wh start", 3, 0),
      input("W", 1),
      series("PV W × 1 h", "0 0 0 0 0 0 1 2 3 3 3 3 3 3 3 2 1 0 0 0 0 0 0 0"),
    ],
    (max, start, w, s) => {
      check(start <= max, "Wh start ≤ Wh max");
      const pv = read(s, 24, 24);
      check(
        pv.every((v) => v >= 0),
        "PV ≥ 0",
      );
      const line = [start],
        lost = [];
      pv.forEach((v, i) => {
        const q = line.at(-1) + v - w;
        if (q < 0) lost.push(i);
        line.push(Math.min(max, Math.max(0, q)));
      });
      return o(
        t("Часы дефицита", "Shortfall hours") +
          " · " +
          (lost.join(", ") || "—") +
          "\n24 h → " +
          f(line.at(-1)) +
          " Wh",
        [line],
        !!lost.length,
        ["0", "12", "24 h"],
      );
    },
  );
  power(
    "sendEnergy",
    "Энергия между отметками журнала",
    "Energy over a log interval",
    [
      series("mW", "2 500 1 480 2 470 4"),
      input("Δt ms", 25),
      int("Start #", 1, 1, 96),
      int("Stop #", 7, 1, 96),
    ],
    (s, dt, a, b) => {
      const values = read(s);
      check(
        values.every((v) => v >= 0) && a < b && b <= values.length,
        "P ≥ 0 · A < B ≤ N",
      );
      let q = 0;
      for (let i = a; i < b; i++) q += (values[i] + values[i - 1]) * 0.5 * dt;
      const x = values.length - 1;
      return o(
        t(
          "Включите повторы до подтверждения",
          "Include all retries until ACK",
        ) +
          "\nΣ " +
          f(q) +
          " µJ · " +
          f(q / 3600) +
          " µWh",
        [values],
        false,
        ["1", x + 1],
        [(a - 1) / x, (b - 1) / x],
      );
    },
  );
  const light = register(t("Свет и матрицы", "LED and matrices"));
  const rgb = "RGB".split("").map((c, i) => int(c, [255, 128, 64][i], 0, 255));
  light(
    "matrix",
    "Матрица · пик и ограничение тока",
    "Matrix peak and current limit",
    [
      ...rgb,
      series("LED ×", "1 5 10 16 2"),
      input("mA / channel", 20),
      input("max mA", 200),
    ],
    (r, g, b, s, ma, max) => {
      const n = read(s);
      check(
        n.every((v) => Number.isInteger(v) && v >= 0),
        "N ≥ 0",
      );
      const draw = n.map((v) => (v * ma * (r + g + b)) / 255),
        peak = Math.max(...draw);
      const factor = peak > max ? max / peak : 1,
        clamped = [r, g, b].map((v) => Math.floor(v * factor));
      return o(
        "#" +
          (draw.indexOf(peak) + 1) +
          " · " +
          f(peak) +
          " mA · Δ " +
          f(max - peak) +
          " mA\nRGB ×" +
          f(factor) +
          " → " +
          clamped.join(" / ") +
          "\n" +
          t(
            "Только каналы, без тока покоя",
            "Channels only, idle draw excluded",
          ),
        [draw, n.map((v) => (v * ma * sum(clamped)) / 255)],
        factor < 1,
      );
    },
  );
  light(
    "channel",
    "Порядок цветов и общий анод",
    "Channels and common anode",
    [
      ["Byte", [1, 2, 3]],
      ["Order", ["RGB", "GRB"]],
      [t("Общий анод", "Common anode"), false],
    ],
    (k, order, common) => {
      const c = order[k - 1],
        level = "RGB".split("").map((ch) => Number((c === ch) !== common));
      return {
        ...o(
          c +
            " · R G B → " +
            level.join(" ") +
            (common
              ? "\n" +
                t(
                  "Общий анод у +V, низкий уровень замыкает цепь.",
                  "Anode at +V, low output sinks current.",
                )
              : ""),
        ),
        swatches: [c === "R" ? "#ff0000" : c === "G" ? "#00ff00" : "#0000ff"],
      };
    },
  );
  light(
    "gamma",
    "Лестница яркости",
    "Brightness steps",
    [input("γ", 2.2, 0.1, 5)],
    (gamma) => {
      const linear = seq(12, (i) => i / 11),
        adjusted = linear.map((v) => v ** gamma);
      return {
        ...o("PWM · γ 1 / γ " + gamma, [linear, adjusted]),
        swatches: [...linear, ...adjusted].map(
          (v) =>
            "#" +
            Math.round(v * 255)
              .toString(16)
              .padStart(2, "0")
              .repeat(3),
        ),
      };
    },
  );
  light(
    "snake",
    "Адрес подсветки змейкой",
    "Serpentine LED address",
    [count("W", 8, 12), count("H", 8, 12), int("LED", 11, 0, 143)],
    (w, h, index) => {
      check(index < w * h, "LED < " + w * h);
      const y = Math.floor(index / w),
        x = y % 2 ? w - 1 - (index % w) : index % w;
      return o(
        "X = " +
          x +
          " · Y = " +
          y +
          "\n" +
          seq(h, (j) =>
            seq(w, (i) => (j === y && i === x ? "●" : "·")).join(" "),
          ).join("\n"),
      );
    },
  );
  light(
    "strip",
    "Частота кадров ленты",
    "LED strip frame rate",
    [
      count("LED", 150),
      count("bit", 24),
      input("kbit/s", 800),
      input("Reset µs", 280),
      input("fps", 60),
    ],
    (n, bits, speed, reset, fps) => {
      const us = (n * bits * 1000) / speed + reset;
      return o(f(us) + " µs · max " + f(1e6 / us) + " fps", [], us * fps > 1e6);
    },
  );
  light(
    "sampleColor",
    "Сравнение с белым эталоном",
    "White reference",
    [
      ...rgb,
      ...rgb.map(([c]) => input("White " + c, 255, 1, 65535)),
      int("Ambient", 10, 0, 255),
    ],
    (r, g, b, ...refs) => {
      const ambient = refs.pop();
      check(
        refs.every((v) => v > ambient),
        "White > Ambient",
      );
      const values = [r, g, b].map((v, i) =>
        Math.max(0, (v - ambient) / (refs[i] - ambient)),
      );
      return o(
        "RGB % · " + values.map((v) => f(v * 100)).join(" / "),
        [],
        values.some((v) => v > 1),
      );
    },
  );
  light(
    "contrast",
    "Контраст sRGB",
    "sRGB contrast",
    [...rgb, ...rgb.map(([c]) => int("BG " + c, 24, 0, 255))],
    (...bytes) => {
      const a = bytes.slice(0, 3),
        b = bytes.slice(3);
      const lum = (c) =>
        sum(
          c.map((v, i) => {
            const x = v / 255;
            return (
              [0.2126, 0.7152, 0.0722][i] *
              (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
            );
          }),
        );
      const lo = lum(a) + 0.05,
        hi = lum(b) + 0.05,
        k = Math.max(lo, hi) / Math.min(lo, hi);
      return {
        ...o(
          f(k) + " ∶ 1 · " + t("Обычный текст 4,5 ∶ 1", "Body text 4.5 ∶ 1"),
          [],
          k < 4.5,
        ),
        swatches: [a, b].map(
          (c) => "#" + c.map((x) => x.toString(16).padStart(2, "0")).join(""),
        ),
      };
    },
  );
  const stem = register(t("Домашние опыты", "Everyday experiments"));
  const sample = (n, label, seed) => series(label + " ×" + n, seed);
  stem(
    "window",
    "Метеостанция · сутки",
    "Weather station · day",
    [
      sample(
        24,
        t("Солнце", "Sun"),
        "12 11 11 10 9 9 12 14 17 19 21 24 30 31 33 32 29 27 23 18 16 15 14 14",
      ),
      sample(
        24,
        t("Тень", "Shade"),
        "12 11 11 10 9 9 12 13 15 16 18 19 20 21 22 22 21 20 19 18 16 15 14 14",
      ),
    ],
    (a, b) => {
      const sun = read(a, 24, 24),
        shade = read(b, 24, 24),
        delta = sun.map((v, i) => v - shade[i]),
        max = Math.max(...delta);
      return o(
        "max Δ " +
          f(max) +
          " °C · " +
          delta.indexOf(max) +
          " h · μΔ " +
          f(sum(delta) / 24) +
          " °C",
        [sun, shade],
        false,
        ["0", "23 h"],
      );
    },
  );
  stem(
    "tea",
    "Чашка с крышкой и без",
    "Cup with and without a lid",
    [
      series(t("С крышкой, °C", "With lid °C"), "82 80 78 76 74 72"),
      series(t("Без крышки, °C", "Without lid °C"), "86 83 80 75 70 65"),
      input("T₀ °C", 80),
      input("Δt min", 1),
    ],
    (a, b, initial, k) => {
      const lines = [a, b].map((s) => {
        const row = read(s),
          i = row.indexOf(initial);
        check(
          i >= 0 && i < row.length - 1,
          t(
            "Общая начальная температура должна быть в обоих рядах до конца опыта.",
            "Use an initial value present before the end in both series.",
          ),
        );
        return row.slice(i);
      });
      const n = Math.min(...lines.map((v) => v.length));
      return o(
        "T₀ " +
          initial +
          " °C · Δ " +
          f(lines[0][n - 1] - lines[1][n - 1]) +
          " °C",
        lines.map((v) => v.slice(0, n)),
        false,
        ["0", f((n - 1) * k) + " min"],
      );
    },
  );
  stem(
    "air",
    "Проветривание аудитории",
    "Classroom ventilation",
    [
      series("CO₂ ppm", "1000 1300 1400 1320 990 830 740"),
      count(t("Окно открыто, №", "Opened at #"), 3, 96),
      input("Δt min", 1),
      input("ppm", 850),
    ],
    (s, start, dt, limit) => {
      const values = read(s);
      check(
        start <= values.length && values.every((v) => v >= 0),
        "CO₂ ≥ 0 · # ≤ N",
      );
      const i = values.findIndex((v, j) => j >= start - 1 && v <= limit);
      return o(
        "Δt " + (i < 0 ? "—" : f((i - start + 1) * dt) + " min"),
        [values, [limit, limit]],
        i < 0,
        ["1", values.length],
        [
          (start - 1) / (values.length - 1),
          ...(i < 0 ? [] : [i / (values.length - 1)]),
        ],
      );
    },
  );
  stem(
    "pendulum",
    "Период маятника",
    "Pendulum period",
    [input("L cm", 25), input("g m/s²", 9.81), input("t s", 10)],
    (l, g, dt) => {
      const period = 2 * Math.PI * Math.sqrt(l / (100 * g));
      check(dt / period <= 20, "t ≤ 20 T");
      const wave = seq(2001, (i) =>
        Math.cos((i * 2 * Math.PI * dt) / period / 2000),
      );
      const times = [];
      for (let i = 1; i < wave.length; i++)
        if (wave[i - 1] > 0 && wave[i] <= 0) times.push((i * dt) / 2000);
      const n = Math.max(times.length - 1, 0);
      return o(
        "N = " +
          n +
          " · T = " +
          f(period) +
          " s · " +
          t("Ворота", "Gate") +
          " = " +
          (n ? f((times.at(-1) - times[0]) / n) + " s" : "—"),
        [wave],
        false,
        ["0", dt + " s"],
        times.map((v) => v / dt),
      );
    },
  );
  stem(
    "sorter",
    "Сортировка по цвету",
    "Colour sorter",
    [
      series("RGB · 0…255", "220 10 5 20 220 14 21 32 30 5 20 200"),
      int("Δ min", 20, 1, 255),
    ],
    (s, min) => {
      const v = read(s, 3);
      check(
        v.length % 3 === 0 && v.every((x) => x >= 0 && x <= 255),
        "R G B · 0…255",
      );
      const list = seq(v.length / 3, (i) => {
        const c = v.slice(i * 3, i * 3 + 3),
          [hi, second] = [...c].sort((x, y) => y - x);
        return hi - second < min ? "?" : "RGB"[c.indexOf(hi)];
      });
      return o(
        list.join(" → ") +
          "\n" +
          [..."RGB?"]
            .map((k) => k + " ×" + list.filter((v) => v === k).length)
            .join(" · "),
      );
    },
  );
  stem(
    "scale",
    "Весы с тарированием",
    "Tared scale",
    [
      input("Tare", 50, 0),
      input("ADC/g", 3),
      series("g", "100 250 500"),
      series("ADC", "350 801 1546"),
    ],
    (zero, k, a, b) => {
      const ref = read(a, 3, 3),
        x = read(b, 3, 3).map((v) => (v - zero) / k);
      return o(
        ref
          .map((v, i) => v + " g → " + f(x[i]) + " g · Δ " + f(x[i] - v) + " g")
          .join("\n"),
        [ref, x],
      );
    },
  );
  stem(
    "luxMap",
    "План освещения",
    "Light map",
    [count("W", 3, 10), series("lx", "305 480 651 280 400 450 220 320 391")],
    (w, s) => {
      const data = read(s);
      check(
        data.length % w === 0 && data.every((x) => x >= 0),
        "W × H · lx ≥ 0",
      );
      const hi = Math.max(...data),
        lo = Math.min(...data),
        symbols = "░▒▓█";
      return o(
        seq(data.length / w, (y) =>
          data
            .slice(w * y, w * (y + 1))
            .map(
              (v) =>
                symbols[Math.round((3 * (v - lo)) / (hi - lo || 1))] +
                " " +
                f(v),
            )
            .join("  "),
        ).join("\n") +
          "\n" +
          lo +
          "…" +
          hi +
          " lx",
      );
    },
  );
  stem(
    "tank",
    "Объём цилиндрического сосуда",
    "Cylindrical tank fill rate",
    [
      input("Ø cm", 20),
      input("H cm", 50),
      input("d₁ cm", 40, 0),
      input("d₂ cm", 20, 0),
      input("Δt s", 10),
    ],
    (d, h, a, b, dt) => {
      check(Math.max(a, b) <= h, "d ≤ H");
      const k = (Math.PI * d * d) / 4000;
      return o(
        f((h - a) * k) +
          " L → " +
          f((h - b) * k) +
          " L · " +
          f(((a - b) * k) / dt) +
          " L/s · " +
          t("До края", "Until full") +
          " " +
          (a > b ? f((b * dt) / (a - b)) + " s" : "—"),
      );
    },
  );
  stem(
    "people",
    "Два датчика прохода",
    "Pair of entry sensors",
    [
      series("A ms", "0 700 1300 2200"),
      series("B ms", "120 615 1300 2900"),
      input("Δ max ms", 300),
    ],
    (a, b, dt) => {
      const x = read(a),
        y = read(b);
      equalLength(x, y);
      const paths = x.map((v, i) =>
        v === y[i] || Math.abs(v - y[i]) > dt ? "?" : v < y[i] ? "→" : "←",
      );
      return o(
        t(
          "По одной паре отметок на проход.",
          "One timestamp pair per passage.",
        ) +
          "\n" +
          paths.join(" ") +
          "\n" +
          [..."→←?"]
            .map((k) => k + " ×" + paths.filter((v) => v === k).length)
            .join(" · "),
      );
    },
  );
};
if (typeof module !== "undefined") module.exports = MeterBench;
