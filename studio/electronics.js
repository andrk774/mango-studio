// Ideal components. Limits are user-entered datasheet values. None of these
// estimates certify wiring, allowable currents or a real power supply.
const Electronics = (() => {
  const fmt = (x) => (Number.isFinite(x) ? String(+x.toPrecision(6)) : "—");
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const sine = (peak, offset = 0) =>
    range(241, (i) => offset + peak * Math.sin((i * Math.PI) / 120));
  const total = (a) => a.reduce((s, v) => s + v, 0);
  const mark = (bad) => (bad ? "⚠ " : "");
  const hex = (n) => "0x" + n.toString(16).padStart(2, "0");
  function led(source, drop, current, tolerance) {
    check(
      source > drop && current > 0 && tolerance >= 0 && tolerance < 100,
      "VCC > Vf · mA > 0",
    );
    const min = ((source - drop) * 1000) / current / (1 - tolerance / 100);
    const e24 = [
      10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51,
      56, 62, 68, 75, 82, 91, 100,
    ];
    const unit = Math.pow(10, Math.floor(Math.log10(min)) - 1);
    return unit * e24.find((r) => r * unit >= min * (1 - 1e-12));
  }
  function uart(byte, baud, parity, stop) {
    const data = range(8, (i) => (byte >> i) & 1),
      bits = [0, ...data];
    if (parity !== "N") bits.push((total(data) + (parity === "O" ? 1 : 0)) % 2);
    for (let i = 0; i < stop; i++) bits.push(1);
    return { bits, us: (1e6 * bits.length) / baud };
  }
  function logic(level, limit, high, min, low, max, ground, isolated) {
    return [
      level > limit ? "Vout max > Vin max" : "",
      high < min ? "VOH < VIH" : "",
      low > max ? "VOL > VIL" : "",
      !ground && !isolated ? "GND ↔ GND" : "",
    ].filter(Boolean);
  }
  function graph(
    series,
    warning = false,
    pointLabels = [],
    markers = [],
    positions,
    bands = [],
  ) {
    const all = series.flat(),
      lo = Math.min(0, ...all),
      hi = Math.max(0, ...all);
    const x = (i, n) => 58 + (384 * i) / (n - 1 || 1),
      y = (v) => 127 - ((v - lo) * 110) / (hi - lo || 1);
    const colors = [warning ? "#ff9d81" : "#64ebc7", "#ffc35e", "#f2a2ff"];
    return `<svg viewBox="0 0 464 158" font-size="11" xmlns="http://www.w3.org/2000/svg" fill="#effaff" role="img" aria-label="${fmt(lo)} … ${fmt(hi)}">
    <rect width="464" height="158" rx="10" fill="#112d39"/>
    ${range(5, (i) => `<path stroke="#38545d" d="M58 ${17 + i * 27.5}h384"/>`).join("")}
    <text x="5" y="20">${fmt(hi)}</text><text x="5" y="131">${fmt(lo)}</text>
    ${bands.map(([start, stop]) => `<rect x="${58 + 384 * start}" y="16" width="${384 * (stop - start)}" height="112" fill="#ff6448" fill-opacity=".2"/>`).join("")}
    ${series.map((row, j) => `<polyline fill="none" stroke="${colors[j]}" stroke-width="2" points="${row.map((v, i) => (positions ? 58 + 384 * positions[i] : x(i, row.length)) + "," + y(v)).join(" ")}"/>`).join("")}
    ${markers.map((t) => `<path stroke="#ffc35e" stroke-dasharray="4 3" d="M${58 + t * 384} 15v115"/>`).join("")}
    ${pointLabels.map((s, i) => `<text x="${x(i, pointLabels.length)}" y="146" text-anchor="middle">${esc(s)}</text>`).join("")}</svg>`;
  }
  function model(k, args, secret = 47) {
    const [a, b, c, d, e, f, g, h, i] = args;
    const result = (
      text,
      series = [],
      warn = false,
      labels = [],
      markers = [],
    ) => ({ text: mark(warn) + text, series, warn, labels, markers });
    switch (k) {
      case "rc": {
        const tau = (a * b) / 1000;
        const wave = range(201, (n) => Math.exp(-n / 40));
        return result(
          "τ = " +
            fmt(tau) +
            " ms · U(τ) = " +
            fmt(c * (1 - Math.exp(-1))) +
            " V · 63.2%\n" +
            fmt(d) +
            " ms → ↑ " +
            fmt(c * (1 - Math.exp(-d / tau))) +
            " V · ↓ " +
            fmt(c * Math.exp(-d / tau)) +
            " V",
          [wave.map((v) => c * (1 - v)), wave.map((v) => c * v)],
          false,
          ["0", "τ", "2τ", "3τ", "4τ", "5τ"],
          [0.2],
        );
      }
      case "filter": {
        const cut = 1e6 / (2 * Math.PI * a * b);
        const db = (x) => -10 * Math.log10(1 + x * x);
        const freq = d ? cut : c;
        return result(
          "fc = " +
            fmt(cut) +
            " Hz · f = " +
            fmt(freq) +
            " Hz · " +
            fmt(db(freq / cut)) +
            " dB · " +
            fmt((-Math.atan(freq / cut) * 180) / Math.PI) +
            "°",
          [range(161, (j) => db(10 ** (j / 40 - 2)))],
          false,
          ["fc/100", "fc/10", "fc", "10fc", "100fc"],
          freq / cut >= 0.01 && freq / cut <= 100
            ? [0.5 + Math.log10(freq / cut) / 4]
            : [],
        );
      }

      case "amp": {
        check(c < d, "min < max");
        const round = (x) => +x.toPrecision(14);
        const ideal = sine(a * b, e ?? 0).map(round);
        const out = ideal.map((v) => Math.min(round(d), Math.max(round(c), v)));
        const clipped = out.filter((v, k) => v !== ideal[k]).length;
        const gain =
          a === 0
            ? null
            : (Math.max(...out) - Math.min(...out)) / (2 * Math.abs(a));
        return result(
          "Vout · " +
            fmt(Math.min(...out)) +
            " … " +
            fmt(Math.max(...out)) +
            " V · " +
            clipped +
            " / " +
            out.length +
            " clip\n|K| = " +
            (gain == null ? "—" : fmt(gain)) +
            " · " +
            (gain > 0 ? fmt(20 * Math.log10(gain)) + " dB" : "—"),
          [ideal, out],
          clipped > 0,
        );
      }
      case "bridge":
        return result("ΔU = " + fmt(e * (b / (a + b) - d / (c + d))) + " V");
      case "ntc": {
        const T = (r) => 1 / (1 / (273.15 + c) + Math.log(r / b) / d) - 273.15;
        check(T(a) > -273.15, "NTC · B");
        return result(
          fmt(a) + " Ω → " + fmt(T(a)) + " °C",
          [range(101, (n) => T(b * 10 ** (n / 50 - 1)))],
          false,
          ["R₀/10", "R₀", "10R₀"],
        );
      }
      case "adc": {
        const levels = 2 ** a,
          step = b / levels,
          signal = sine(b / 2, b / 2),
          code = (v) => Math.min(levels - 1, Math.floor(v / step));
        return result(
          levels + " · Δ = " + fmt(step) + " V · " + fmt(c) + " V → " + code(c),
          [signal, signal.map((v) => code(v) * step)],
          c > b,
        );
      }
      case "unknown": {
        const t = (a * secret) / 1000,
          actual = b * (1 - Math.exp(-c / t));
        return result(
          fmt(c) +
            " ms → " +
            fmt(actual) +
            " V" +
            (d
              ? " · C = " +
                secret +
                " μF · Δ " +
                fmt((100 * Math.abs(d - secret)) / secret) +
                "%"
              : ""),
          [range(101, (n) => b * (1 - Math.exp((-c * n) / 100 / t)))],
          false,
          ["0", fmt(c) + " ms"],
        );
      }
      case "logic": {
        const issues = logic(...args);
        return result(issues.join(" · ") || "✓ V / GND", [], !!issues.length);
      }
      case "led": {
        const r = led(a, b, c, d);
        return result(
          "E24 · " +
            fmt(r) +
            " Ω · Imax " +
            fmt(((a - b) * 1000) / (r * (1 - d / 100))) +
            " mA",
        );
      }
      case "wire":
        return result(
          "R = " +
            fmt(b + c) +
            " Ω · ΔU = " +
            fmt((a * (b + c)) / 1000) +
            " V · " +
            fmt(d - (a * (b + c)) / 1000) +
            " V",
          [],
          d < (a * (b + c)) / 1000,
        );

      case "start": {
        // A step needs both limits at the same x. Round relative to the
        // requested instant to discard the residual of e.g. 0.1 + 0.2.
        const snap = (x) => +x.toPrecision(15);
        const left = snap(c + b),
          right = snap(e + f),
          end = Math.max(left, right);
        check(b > 0 && e > 0 && left > c && right > f, "Δt > 0");
        const times = [...new Set([0, snap(c), left, snap(f), right])].sort(
          (u, v) => u - v,
        );
        const channels = (t) => [
          t >= snap(c) && t < left ? a : 0,
          t >= snap(f) && t < right ? d : 0,
        ];
        const series = [[], [], []],
          positions = [],
          over = [];
        const point = (t, [A, B]) => {
          positions.push(t / end);
          series[0].push(snap(A + B));
          series[1].push(A);
          series[2].push(B);
        };
        let last = [0, 0];
        times.forEach((t, n) => {
          point(t, last);
          last = channels(t);
          point(t, last);
          if (snap(total(last)) > g) {
            if (over.at(-1)?.[1] === t) over.at(-1)[1] = times[n + 1];
            else over.push([t, times[n + 1]]);
          }
        });
        const peak = Math.max(...series[0]),
          cursor = h ?? 0,
          [A, B] = channels(snap(cursor));
        const bad = [a > g ? "A" : "", d > g ? "B" : ""].filter(Boolean);
        const duration = over.map(([x, y]) => y - x);
        const delay = bad.length
          ? "⚠ " + bad.join(", ") + " > max"
          : "B ≥ A₀ + " + fmt(snap(a + d) > g ? b : 0) + " ms";
        return {
          ...result(
            "Imax = " +
              fmt(peak) +
              " mA · " +
              fmt(end) +
              " ms\n" +
              "t = " +
              fmt(cursor) +
              " ms · A " +
              fmt(A) +
              " + B " +
              fmt(B) +
              " = " +
              fmt(A + B) +
              " mA\n" +
              "> max · " +
              (duration.map(fmt).join(" + ") || "0") +
              " = " +
              fmt(total(duration)) +
              " ms · " +
              delay,
            series,
            peak > g,
            ["0", fmt(end) + " ms"],
            cursor <= end ? [cursor / end] : [],
          ),
          positions,
          over,
          highlights: over.map(([x, y]) => [x / end, y / end]),
        };
      }
      case "heat": {
        check(a >= b, "Vin ≥ Vout");
        const power = ((a - b) * c) / 1000;
        return result(
          fmt(power) +
            " W · ΔT " +
            fmt(power * d) +
            " °C · T " +
            fmt(e + power * d) +
            " °C",
          [],
          e + power * d > f,
        );
      }
      case "eff": {
        const run = (((a * e) / f) * 100) / c,
          sleep = (((b * e) / f) * 100) / d,
          mean = (run * g + sleep * (100 - g)) / 100;
        return result(
          "Iin (ON / ☾) = " +
            fmt(run) +
            " / " +
            fmt(sleep) +
            " mA · " +
            fmt(mean) +
            " mA · " +
            fmt(h / mean) +
            " h",
          [[d, c]],
          false,
          ["☾ %", "ON %"],
        );
      }
      case "gpio": {
        const groups = d ? [a + b, c] : [a, b + c];
        return result(
          "A · " +
            fmt(groups[0]) +
            " mA / " +
            e +
            " · B · " +
            fmt(groups[1]) +
            " mA / " +
            f,
          [],
          groups[0] > e || groups[1] > f,
        );
      }
      case "pull": {
        const r = 1 / total([a, b, c].filter(Boolean).map((x) => 1 / x)),
          rise = 0.8473 * r * d;
        return result(
          "R = " +
            fmt(r) +
            " kΩ · t30→70 = " +
            fmt(rise) +
            " ns / " +
            e +
            " ns",
          [range(101, (n) => 100 * (1 - Math.exp(-n / 25)))],
          rise > e,
          ["0", fmt(4 * r * d) + " ns"],
          [-Math.log(0.7) / 4, -Math.log(0.3) / 4],
        );
      }
      case "mux": {
        const enabled = [a, b, c, d, e, f, g].flatMap((x, j) => (x ? [j] : []));
        if (h) enabled.push(7);
        const list = enabled.filter((j) => j === 0 || j === 1);
        return result(
          "TCA9548A · " +
            hex(total(enabled.map((k) => 2 ** k))) +
            " · " +
            (list.map((j) => "CH" + j + " 0x23").join(" · ") || "—"),
          [],
          list.length > 1,
        );
      }
      case "bus": {
        const ms = total([a, b, c, d]),
          end = Math.max(ms, e);
        return result(
          fmt(ms) + " / " + e + " ms · " + fmt((ms / e) * 100) + "%",
          [
            range(201, (j) => {
              const x = (j * end) / 200;
              return x < a
                ? 1
                : x < a + b
                  ? 2
                  : x < a + b + c
                    ? 3
                    : x < ms
                      ? 4
                      : 0;
            }),
          ],
          ms > e,
          ["0", fmt(end) + " ms"],
          [e / end],
        );
      }
      case "spi": {
        const bits = range(8, (j) => (a >> (7 - j)) & 1);
        return result(
          "MSB · " + bits.join("") + " · " + (b === c ? "↑" : "↓"),
          [
            range(161, (j) =>
              j === 0 || j === 160 ? c : c ^ Math.floor((j + 5) / 10) % 2,
            ),
            range(161, (j) => 2 + bits[Math.min(7, Math.floor(j / 20))]),
          ],
          false,
          bits,
          bits.map((_, j) => (20 * j + 5 + 10 * b) / 160),
        );
      }
      case "uart": {
        const { bits, us } = uart(a, b, c, d);
        return result(
          "UART 8" +
            c +
            d +
            " · " +
            bits.length +
            " bit · " +
            fmt(us) +
            " μs · " +
            bits.join(""),
          [range(bits.length * 20, (j) => bits[Math.floor(j / 20)])],
          false,
          [
            "S",
            ...range(8, (x) => "D" + x),
            ...(c === "N" ? [] : ["P"]),
            ...range(d, () => "T"),
          ],
        );
      }
      case "rtc": {
        const on = !d && (a < b ? c >= a && c < b : c >= a || c < b);
        return result(
          "0x68 · 0x0F = " +
            (d ? "0x80 · OSF" : "0x00") +
            " · LED " +
            (on ? "ON" : "OFF"),
          [],
          !!d,
        );
      }
    }
  }
  function ui(place, board) {
    const pos = 0.001,
      secret = [10, 22, 33, 47, 68, 100][Math.floor(Math.random() * 6)];
    const cases = {
      rc: [
        "RC · заряд и разряд",
        "RC · charge and discharge",
        ["R Ω", 1000, 1, 10000, "range"],
        ["C", 100, 1, 1000, "range"],
        ["V", 3, pos],
        ["ms", 100],
      ],
      filter: [
        "Фильтр нижних частот",
        "Low-pass filter",
        ["R Ω", 1000, pos],
        ["C", 1, pos],
        ["Hz", 100, pos],
        ["f = fc", true],
      ],
      amp: [
        "Насыщение усилителя",
        "Amplifier clipping",
        ["Vin peak", 1],
        ["×", 4, pos],
        ["V min", -3, -100],
        ["V max", 3, -100],
        ["U₀ V", 0, -100],
      ],
      bridge: [
        "Измерительный мост",
        "Wheatstone bridge",
        ...range(4, (n) => ["R" + (n + 1) + " Ω", 1000, pos]),
        ["V", 3, pos],
      ],
      ntc: [
        "Термистор NTC",
        "NTC",
        ["R Ω", 10000, pos],
        ["R₀ Ω", 10000, pos],
        ["T₀ °C", 25, -100, 200],
        ["B K", 3950, 1000, 10000],
      ],
      adc: [
        "Квантование АЦП",
        "ADC quantization",
        ["bit", 3, 1, 16, "range"],
        ["Vref", 3.3, pos],
        ["Vin", 2],
      ],
      unknown: [
        "Найдите C по кривой заряда",
        "Find C from a charging curve",
        ["R Ω", 1000, pos],
        ["V", 3, pos],
        ["t ms", 100, pos],
        [tr("Ответ μF · 0 скрывает", "Guess μF · 0 hides"), 0],
      ],
      logic: [
        "Цифровой выход и вход модуля",
        "Logic levels and ground",
        ["Vout max", 5],
        ["Vin max", 3.6],
        ["VOH min", 4.5],
        ["VIH min", 2.2],
        ["VOL max", 0.3],
        ["VIL max", 0.8],
        ["GND ↔ GND", false],
        [tr("Развязка", "Isolation"), false],
      ],
      led: [
        "Резистор LED",
        "LED series resistor",
        ["VCC max", 5],
        ["Vf min", 2],
        ["I max mA", 10, pos],
        ["± %", 0, 0, 99],
      ],
      wire: [
        "Потери в проводах",
        "Wire drop",
        ["mA", 100],
        ["+ Ω", 1],
        ["− Ω", 1],
        ["V", 5],
      ],
      start: [
        "Пусковые токи",
        "Startup current",
        ...["A", "B"].flatMap((k) => [
          [k + " mA", 200],
          [k + " Δt ms", 100, pos],
          [k + " t₀ ms", 0],
        ]),
        ["max mA", 300],
        ["t ms", 0],
      ],
      heat: [
        "Линейный стабилизатор",
        "Linear regulator",
        ["Vin", 10],
        ["Vout", 5],
        ["mA", 100],
        ["°C/W", 60],
        ["Ta °C", 25, -100],
        ["max °C", 85],
      ],
      eff: [
        "КПД и автономность",
        "Efficiency and runtime",
        ["ON mA", 100],
        ["☾ mA", 1],
        ["η ON %", 80, pos, 100],
        ["η ☾ %", 70, pos, 100],
        ["Vout", 5, pos],
        ["Vin", 5, pos],
        ["ON %", 50, 0, 100],
        ["mAh", 2000, pos],
      ],
      gpio: [
        "Группы GPIO",
        "GPIO groups",
        ...board.pins.slice(0, 3).map((pin) => ["GPIO " + pin + " mA", 12]),
        [tr("Второй в A", "Second in A"), true],
        ["A max mA", 20],
        ["B max mA", 30],
      ],
      pull: [
        "I²C · подтяжки и время фронта",
        "I²C · pull-ups and rise time",
        ["R1 kΩ", 4.7, pos],
        ["R2 kΩ", 4.7],
        ["R3 kΩ", 0],
        ["pF", 200, pos],
        ["max ns", [300, 1000, 120]],
      ],
      mux: [
        "TCA9548A · два BH1750",
        "TCA9548A · two BH1750",
        ...range(8, (j) => ["CH" + j, j < 2]),
      ],
      bus: [
        "Занятость шины",
        "Bus utilization",
        ...range(4, (j) => ["#" + (j + 1) + " ms", 10]),
        ["Δt ms", 20, pos],
      ],
      spi: [
        "SPI · фронты выборки",
        "SPI · sampling edges",
        ["MOSI", 165, 0, 255, "int"],
        ["CPHA", [0, 1]],
        ["CPOL", [0, 1]],
      ],
      uart: [
        "UART · биты кадра",
        "UART · frame bits",
        ["Byte", 65, 0, 255, "int"],
        ["baud", 9600, 1],
        ["Parity", ["N", "E", "O"]],
        ["Stop", [1, 2]],
      ],
      rtc: [
        "DS3231 · часы и лампа",
        "DS3231 · lamp timer",
        ["ON h", 8, 0, 23, "int"],
        ["OFF h", 20, 0, 23, "int"],
        ["h", 12, 0, 23, "int"],
        ["OSF", true],
      ],
    };
    const extra = StudioBench.experiments(tr, Graph);
    const groups = new Map([[tr("Основы", "Basics"), Object.keys(cases)]]);
    for (const [key, c] of Object.entries(extra)) {
      if (!groups.has(c.group)) groups.set(c.group, []);
      groups.get(c.group).push(key);
      cases[key] = [c.ru, c.en, ...c.fields];
    }
    place.insertAdjacentHTML(
      "afterbegin",
      `<details class="eng" id="electronicsLab"><summary>${tr("Опыты · сигналы, питание, шины", "Experiments · signals, power, buses")}</summary>
    <p>${tr("Идеальные модели. Все паспортные значения замените своими. Для отключения R2 или R3 задайте ноль.", "Ideal models. Replace all example ratings with datasheet values. Set R2 or R3 to zero to disconnect.")}</p>
    <select id="eeTopic" aria-label="Lab">${Array.from(groups, ([name, keys]) => `<optgroup label="${esc(name)}">${keys.map((k) => `<option value="${k}">${esc(tr(cases[k][0], cases[k][1]))}</option>`).join("")}</optgroup>`).join("")}</select>
    <div class="wrap" id="eeFields"></div><button id="canPlay" hidden></button>
    <label hidden id="eeWave">WAV · PCM 16-bit ≤ 8 MB <input type="file" accept=".wav" id="eeFile"></label><div id="eeCap" hidden>
      <label>${tr("Единица ёмкости", "Capacitance unit")} <select id="eeUnit">
        <option value="1">${tr("мкФ", "µF")}</option><option value="1000">${tr("мФ", "mF")}</option><option value="0.001">${tr("нФ", "nF")}</option>
      </select></label>
      <span id="eeScale" role="status"></span>
      <button type="button" id="eeUndo" hidden>${tr("Отменить смену единицы", "Undo unit change")}</button>
    </div>
    <pre id="eeResult" role="status"></pre><div style="max-width:620px" id="eeGraph"></div></details>`,
    );
    const picker = qs("#eeTopic"),
      fields = qs("#eeFields"),
      out = qs("#eeResult"),
      plot = qs("#eeGraph");
    const cap = qs("#eeCap"),
      unit = qs("#eeUnit"),
      undo = qs("#eeUndo"),
      scale = qs("#eeScale");
    let last = 1,
      previous = 1;
    unit.onchange = () => {
      previous = last;
      last = +unit.value;
      const ratio = last / previous;
      scale.textContent =
        "⚠ C " + (ratio > 1 ? "× " + fmt(ratio) : "÷ " + fmt(1 / ratio));
      undo.hidden = false;
      draw();
    };
    undo.onclick = () => {
      last = previous;
      unit.value = String(previous);
      scale.textContent = "";
      undo.hidden = true;
      draw();
    };
    let recording,
      generation = 0;
    const file = qs("#eeFile");
    file.onchange = async () => {
      const ticket = ++generation,
        source = file.files[0];
      recording = null;
      if (!source) {
        draw();
        return;
      }
      try {
        check(source.size <= 8000000, "WAV ≤ 8 MB");
        const buffer = await source.arrayBuffer();
        if (ticket !== generation) return;
        recording = TimeBench.wav(buffer);
        draw();
      } catch (error) {
        if (ticket !== generation) return;
        out.textContent = error.message;
        plot.replaceChildren();
        file.value = "";
      }
    };
    const play=qs("#canPlay");
    let clock=null;
    function stopBits(){
      clearInterval(clock);
      clock=null;
      play.textContent="▶ CAN";
    }
    play.onclick=()=>{
      if(clock!==null)return stopBits();
      const inputs=all("input,select",fields);
      const bit=inputs[9];
      inputs[7].checked=false;
      bit.value="1";
      draw();
      play.textContent="⏸ CAN";
      clock=setInterval(()=>{
        if(!fields.isConnected||bit.valueAsNumber>=Number(bit.max))return stopBits();
        bit.stepUp();
        draw();
      },250);
    };
    function draw() {
      const key = picker.value,
        defs = cases[key].slice(2);
      try {
        const args = all("input,select", fields).map((el, j) => {
          if (el.type === "checkbox") return el.checked;
          if (el.tagName === "INPUT" && el.type === "text") return el.value;
          if (el.tagName === "SELECT") return defs[j][1][el.selectedIndex];
          check(el.checkValidity(), defs[j][0] + " · " + el.min + "…" + el.max);
          if (el.type === "range") el.nextElementSibling.textContent = el.value;
          return el.valueAsNumber;
        });
        if (!cap.hidden) args[1] *= last;
        const {
          text,
          series,
          warn,
          labels,
          markers,
          bands,
          swatches,
          positions,
          highlights,
          dial,
          ticks,
          table,
          radius,maxBit,
        } = extra[key]
          ? extra[key].run(...args, ...(key === "waveMeter" ? [recording] : []))
          : model(key, args, secret);
        if(maxBit){
          const slider=all("input,select",fields)[9];
          slider.max=maxBit;
          if(args[9]>maxBit)return draw();
        }
        out.textContent = text;
        plot.dataset.key = key;
        plot.innerHTML = series.length
          ? graph(series, warn, labels, markers, positions, highlights)
          : "";
        if (Number.isFinite(dial)) {
          const direction = ((dial - 90) * Math.PI) / 180;
          plot.insertAdjacentHTML(
            "beforeend",
            `<svg width="94" viewBox="0 0 100 100" role="img" aria-label="${fmt(dial)}°"><circle cx="50" cy="50" r="46" fill="#112d39"/>${range(ticks || 0, (k) => `<path stroke="white" d="M50 4v4" transform="rotate(${(k * 360) / ticks} 50 50)"/>`).join("")}<path stroke="#64ebc7" stroke-width="5" d="M50 50L${50 + 41 * Math.cos(direction)} ${50 + 41 * Math.sin(direction)}"/></svg>`,
          );
        }
        if (ticks && Number.isFinite(dial)) {
          const svg = LessonTools.tracks(table, dial, ticks, radius);
          const face = document.createElement("div");
          face.innerHTML = svg;
          face.firstElementChild.style.cssText =
            "max-width:100%;max-height:210px;height:auto";
          const save = document.createElement("button");
          save.textContent =
            "SVG · " +
            (radius ?? 35) * 2 +
            " mm · " +
            ticks +
            (table ? " · " + table[Math.floor(dial / 45) % 8] : "");
          save.onclick = () => download("Dial.svg", svg);
          plot.append(face, save);
        }
        if (swatches) {
          const colors = document.createElement("div");
          colors.style.display = "grid";
          colors.style.gridTemplateColumns =
            "repeat(" + Math.min(12, swatches.length) + ",1fr)";
          for (const value of swatches) {
            const chip = document.createElement("span");
            chip.style.backgroundColor = value;
            chip.style.height = "2rem";
            chip.title = value;
            colors.append(chip);
          }
          plot.append(colors);
        }
        if (bands) {
          plot.innerHTML = `<svg viewBox="0 0 340 88" role="img" aria-label="${esc(text)}"><path stroke="#849498" stroke-width="5" d="M0 44h340"/><rect x="36" y="10" width="268" height="68" rx="26" fill="#e4c089"/>${bands.map((color, k) => `<path d="M${[80, 118, 156, 254][k]} 10v68" stroke="${color}" stroke-width="20"/>`).join("")}</svg>`;
        }
      } catch (e) {
        out.textContent = e.message;
        if (key !== "rotation" || plot.dataset.key !== key)
          plot.replaceChildren();
      }
    }
    function load() {
      stopBits();
      play.hidden=picker.value!=="canBus";
      generation++;
      file.value = "";
      recording = null;
      qs("#eeWave").hidden = picker.value !== "waveMeter";
      cap.hidden = !(picker.value === "filter" || picker.value === "rc");
      unit.value = "1";
      last = previous = 1;
      undo.hidden = true;
      scale.textContent = "";
      fields.innerHTML = cases[picker.value]
        .slice(2)
        .map(
          ([label, val, min = 0, max = 1e6, type]) =>
            `<label>${label} ${typeof val === "string" ? `<input type="text" required maxlength="1024" value="${esc(val)}">` : Array.isArray(val) ? "<select>" + val.map((x) => "<option>" + x + "</option>").join("") + "</select>" : typeof val === "boolean" ? '<input type="checkbox" ' + (val ? "checked" : "") + ">" : `<input required type="${type === "range" ? "range" : "number"}" min="${min}" max="${max}" step="${type ? 1 : "any"}" value="${val}">${type === "range" ? "<output></output>" : ""}`}</label>`,
        )
        .join("");
      draw();
    }
    NetworkTrace.mount(place);
    picker.onchange = load;
    fields.oninput = ()=>{stopBits();draw()};
    load();
  }
  return { ui, model, graph, led, uart, logic };
})();
if (typeof module !== "undefined") module.exports = Electronics;
