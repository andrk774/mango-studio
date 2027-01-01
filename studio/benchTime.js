// Models are evaluated from form data only. No hardware, clock or playback.
function TimeBench({
  register,
  t,
  format: f,
  output: out,
  seq,
  int,
  count,
  input,
  check,
  pad,
}) {
  const add = register(t("Время и движение", "Time and motion"));
  const fix = (n) => +n.toPrecision(14);
  add(
    "inrush",
    "Три нагрузки · порядок пуска",
    "Startup sequences",
    ["A", "B", "C"]
      .flatMap((k, i) => [[k + " mA", 100 + i * 50], input(k + " ms", 4 - i)])
      .concat([
        ["Δ ms", 1],
        ["max mA", 320],
      ]),
    (...args) => {
      const [step, limit] = args.slice(6);
      const rows = ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"].map((order) => {
        const loads = [...order].map((letter, i) => {
          const n = 2 * "ABC".indexOf(letter);
          return {
            start: fix(i * step),
            end: fix(i * step + args[n + 1]),
            current: args[n],
          };
        });
        const peak = Math.max(
          ...loads.map(({ start }) =>
            fix(
              loads.reduce(
                (sum, l) =>
                  sum + (l.start <= start && l.end > start ? l.current : 0),
                0,
              ),
            ),
          ),
        );
        return { order, peak, end: Math.max(...loads.map((l) => l.end)) };
      });
      return out(
        rows
          .map(
            (r) =>
              r.order +
              " · " +
              f(r.peak) +
              " mA · " +
              f(r.end) +
              " ms" +
              (r.peak > limit ? " ⚠" : ""),
          )
          .join("\n"),
        [rows.map((r) => r.peak)],
        rows.every((r) => r.peak > limit),
        rows.map((r) => r.order),
      );
    },
  );
  add(
    "riseTime",
    "Плавный пуск",
    "Linear startup",
    [["I mA", 400], input("Δ ms", 10), ["t ms", 5]],
    (i, d, cursor) => {
      const at = (x) => i * Math.min(1, x / d);
      return out(
        f(cursor) + " ms · " + f(at(cursor)) + " mA",
        [seq(101, (n) => at((n * d) / 100))],
        false,
        ["0", d + " ms"],
        cursor <= d ? [cursor / d] : [],
      );
    },
  );
  add(
    "summer",
    "ОУ · инвертирующий сумматор",
    "Inverting summer",
    [
      input("A V", 1, -100),
      input("B V", 0, -100),
      ["RA Ω", 1000],
      ["RB Ω", 1000],
      ["Rf Ω", 2000],
    ],
    (a, b, x, y, r) => {
      if (!x || !y || !r)
        return out(t("Разрыв цепи · R = 0", "Disconnected · R = 0"), [], true);
      const ka = -r / x,
        kb = -r / y;
      return out(
        "KA = " +
          f(ka) +
          " · KB = " +
          f(kb) +
          " · U = " +
          f(ka * a + kb * b) +
          " V",
      );
    },
  );
  add(
    "reject",
    "Подавление синфазной помехи",
    "Common mode rejection",
    [
      input("A V", 1, -100),
      input("B V", 1, -100),
      ["Noise V", 3],
      ["KA", 2],
      ["KB", 2],
    ],
    (a, b, n, x, y) => {
      const base = x * a - y * b,
        noise = (x - y) * n;
      return out(
        "U = " + f(base + noise) + " V · ΔU = " + f(noise) + " V",
        [[base, base + noise]],
        false,
        ["A−B", "A−B + Δ"],
      );
    },
  );
  add(
    "slew",
    "Ограничение скорости и восстановление",
    "Slew and recovery",
    [input("V", 3), input("V/µs", 1), input("max V", 5), input("ON µs", 10)],
    (v, r, limit, on) => {
      const peak = Math.min(v, limit, r * on),
        recovery = peak / r,
        end = on + recovery;
      const ideal = [0, 0, v, v, 0, 0],
        xs = [0, 0, peak / r, on, on, end];
      const text =
        "↑ " +
        f(peak / r) +
        " µs · ↓ " +
        f(recovery) +
        " µs · " +
        f(on) +
        "…" +
        f(end) +
        " µs";
      return {
        ...out(text, [ideal, [0, 0, peak, peak, peak, 0]], peak < v, [
          "0",
          f(end) + " µs",
        ]),
        positions: xs.map((x) => x / end),
        highlights: [[on / end, 1]],
      };
    },
  );
  add(
    "quadrature",
    "Энкодер · поменяйте A и B",
    "Encoder · swap A and B",
    [
      count("PPR", 4, 32),
      count(t("Обороты", "Turns"), 2, 4),
      [t("Назад", "Reverse"), false],
      ["A ↔ B", false],
      int("#", 2, 0, 512),
      [t("Запись AB", "Trace AB"), "00 01 11 10 00"],
    ],
    (ppr, turns, reverse, swap, cursor, trace) => {
      const ring = ["00", "01", "11", "10"];
      const dir = reverse === swap ? 1 : -1;
      const steps = seq(
        ppr * 4 * turns + 1,
        (n) => ring[(4 + ((dir * n) % 4)) % 4],
      );
      const mark = seq(steps.length, (i) => +(i > 0 && i % (4 * ppr) === 0));
      const chosen = Math.min(cursor, steps.length - 1);
      const dial = (360 + (((dir * chosen * 90) / ppr) % 360)) % 360;
      const table = seq(8, (n) => pad(n ^ (n >> 1), 3));
      const input = trace.trim().split(/\s+/);
      check(
        input.length <= 200 && input.every((s) => ring.includes(s)),
        "AB · 00 01 11 10",
      );
      const delta = input
        .slice(1)
        .map((s, i) => (4 + ring.indexOf(s) - ring.indexOf(input[i])) % 4);
      const errors = delta.flatMap((v, i) =>
        v === 2 ? [input[i] + "→" + input[i + 1]] : [],
      );
      const count = delta.reduce(
        (s, v) => s + (v === 1 ? 1 : v === 3 ? -1 : 0),
        0,
      );
      const description =
        "×1 = " +
        dir * turns * ppr +
        " · ×4 = " +
        dir * turns * ppr * 4 +
        " · Z = " +
        mark.filter(Boolean).length +
        "\n#" +
        chosen +
        " · " +
        f(dial) +
        "° · AB " +
        steps[chosen] +
        "\nGray · " +
        table.join(" ") +
        "\nAB · " +
        count +
        " " +
        (errors.length
          ? t("неоднозначно ", "ambiguous ") + errors.join(", ")
          : "");
      return {
        ...out(
          description,
          [
            steps.map((s) => +s[0]),
            steps.map((s) => +s[1] + 1.5),
            mark.map((x) => x + 3),
          ],
          !!errors.length,
          [],
          [chosen / (steps.length - 1)],
        ),
        dial,
        table,
        ticks: 8,
        mark,
      };
    },
  );
  add(
    "phaseSpeed",
    "Энкодер · скорость",
    "Encoder · speed",
    [
      ["α°", 359, 0, 360],
      ["β°", 1, 0, 360],
      count("PPR", 20, 50000),
      input("T ms", 10),
      input("Δt ms", 100),
      ["Age ms", 12],
      ["Timeout ms", 20],
      ["Mode", ["T", "N"]],
    ],
    (a, b, ppr, period, duration, age, timeout, mode) => {
      const delta = ((b - a + 540) % 360) - 180;
      const rpm =
        60000 /
        (ppr *
          (mode === "T" ? period : duration / Math.floor(duration / period)));
      const stale = age > timeout || (mode === "N" && duration < period);
      return out(
        "Δ " +
          f(delta) +
          "° · " +
          (stale ? t("нет свежего измерения", "stale") : f(rpm) + " rpm"),
        [],
        stale,
      );
    },
  );
  add(
    "calendar",
    "Часы · батарея и календарь UTC",
    "Clock battery and calendar UTC",
    [
      int("Y", 2000, 1600, 9900),
      int("M", 2, 1, 12),
      int("D", 28, 1, 31),
      int("h", 23, 0, 23),
      ["BCD min", "0x59"],
      int("s", 59, 0, 59),
      int("Δ s", 1, 0, 315360000),
      ["CPU", false],
      ["Battery", true],
      ["ppm", 10, -10000, 10000],
    ],
    (year, m, d, h, minutes, seconds, elapsed, cpu, battery, ppm) => {
      check(/^0x[0-5][0-9]$/i.test(minutes), "BCD · 0x00…0x59");
      const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
      check(d <= last, "D ≤ " + last);
      const start = Date.UTC(year, m - 1, d, h, +minutes.slice(2), seconds);
      const date = new Date(start + (cpu || battery ? elapsed : 0) * 1000);
      const now = date.getUTCHours();
      const two = (n) => String(n).padStart(2, "0");
      const text =
        "BCD " +
        minutes.slice(2) +
        " · " +
        last +
        " d\n" +
        date.toISOString().slice(0, 19).replace("T", " ") +
        " UTC · " +
        (now % 12 || 12) +
        ":" +
        two(date.getUTCMinutes()) +
        (now < 12 ? " AM" : " PM") +
        "\nΔ30d = " +
        f(ppm * 2.592) +
        " s\n" +
        t("Два чтения", "Split read") +
        " · " +
        minutes.slice(2) +
        ":" +
        two(date.getUTCSeconds()) +
        " → " +
        t("Снимок", "Snapshot") +
        " · " +
        two(date.getUTCMinutes()) +
        ":" +
        two(date.getUTCSeconds());
      return out(text, [], !cpu && !battery);
    },
  );
  add(
    "alarmDays",
    "Будильник UTC · следующее событие",
    "Alarm UTC · next event",
    [
      ["UTC", "2026-12-31T12:00"],
      ["1 Mon … 7 Sun", "12345"],
      int("h", 9, 0, 23),
      int("min", 0, 0, 59),
      count(t("Опросы", "Polls"), 10, 500),
    ],
    (stamp, days, h, m, polls) => {
      const date = new Date(stamp + ":00Z");
      check(
        /^\d{4}-\d{2}-\d{2}T\d\d:\d\d$/.test(stamp) &&
          Number.isFinite(+date) &&
          date.toISOString().slice(0, 16) === stamp,
        "YYYY-MM-DDTHH:MM",
      );
      check(/^[1-7]{1,7}$/.test(days), "1…7");
      const next = new Date(date);
      next.setUTCHours(h, m, 0, 0);
      while (next <= date || !days.includes(String(next.getUTCDay() || 7)))
        next.setUTCDate(next.getUTCDate() + 1);
      const seen = new Set(seq(polls, () => next.toISOString().slice(0, 16)));
      return out([...seen].join(" ") + " UTC · " + polls + " → " + seen.size);
    },
  );
  const audio = register(t("Учебный звук", "Audio measurements"));
  audio(
    "waveMeter",
    "Шкала dBFS и паузы",
    "dBFS and pauses",
    [
      ["L", "0 1 1 0 0 0 -1 -1 0"],
      ["R", "0 -1 -1 0 0 0 1 1 0"],
      count("Hz", 1000, 192000),
      ["≤ dBFS", -40, -120, 0],
      ["min ms", 2],
      ["Δ ms", 20],
      input("m/s", 340),
      int(t("С отсчёта", "Start frame"), 0, 0, 2000000),
      count(t("Окно", "Window"), 512, 4096),
    ],
    (
      left,
      right,
      rate,
      threshold,
      minPause,
      delay,
      speed,
      offset,
      size,
      file,
    ) => {
      const parse = (s) =>
        s
          .trim()
          .split(/[\s,;]+/)
          .map(Number);
      const [L, R, hz] = file || [parse(left), parse(right), rate];
      check(L.length === R.length && L.length > offset, "L = R · N > #");
      const db = (v) => 20 * Math.log10(Math.max(Math.abs(v), 1e-6));
      let peak = 0;
      function intervals(key, min) {
        const list = [];
        let start = null;
        for (let j = 0; j <= L.length; j++) {
          const v = Math.max(Math.abs(L[j]), Math.abs(R[j]));
          if (j !== L.length) {
            check(v <= 1, "−1 … +1");
            peak = Math.max(peak, v);
            if (key(v)) {
              start ??= j;
              continue;
            }
          }
          if (start !== null && j - start >= min) list.push([start, j]);
          start = null;
        }
        return list;
      }
      const clips = intervals((v) => v === 1, 2);
      const pauses = intervals(
        (v) => db(v) <= threshold,
        Math.ceil((minPause * hz) / 1000),
      );
      const duration = L.length / hz;
      const end = Math.min(offset + size, L.length);
      const a = Array.from(L.slice(offset, end)),
        b = Array.from(R.slice(offset, end));
      const desc = (r) =>
        r.length +
        " · " +
        r
          .slice(0, 30)
          .map(([x, y]) => x + "…" + (y - 1))
          .join(", ") +
        (r.length > 30 ? " …" : "");
      const text =
        f(duration) +
        " s · " +
        hz +
        " Hz · " +
        f(db(peak)) +
        " dBFS (min −120)\nclip · " +
        desc(clips) +
        "\n" +
        t("Паузы", "Pauses") +
        " · " +
        desc(pauses) +
        "\nL / R / mono · #" +
        offset +
        "…" +
        (end - 1) +
        " · echo " +
        f((delay * speed) / 2000) +
        " m";
      const pos = (n) =>
        Math.min(1, Math.max(0, (n - offset) / (a.length - 1 || 1)));
      return {
        ...out(text, [a, b, a.map((v, i) => (v + b[i]) / 2)], !!clips.length, [
          f(offset / hz),
          f((end - 1) / hz) + " s",
        ]),
        highlights: clips
          .filter(([x, y]) => x < end && y > offset)
          .map(([x, y]) => [pos(x), pos(y - 1)]),
        clips,
        pauses,
        duration,
      };
    },
  );
  const mechanics = register(t("Механика", "Mechanics"));
  mechanics(
    "rotation",
    "Шестерни · два диска",
    "Gear pair",
    [
      count("ZA", 12, 512),
      count("ZB", 36, 512),
      input("rpm", 120, -50000, 50000),
      ["r mm", 30],
      input("fps", 2),
      int("#", 1, 0, 1000),
    ],
    (a, b, rpm, r, fps, cursor) => {
      check(
        [a, b].every((z) => Number.isInteger(z) && z > 0),
        "Z > 0",
      );
      const freq = rpm / 60,
        gear = (-rpm * a) / b;
      const angle = (n) => ((((n * 360 * freq) / fps) % 360) + 360) % 360;
      const samples = seq(8, (i) => angle(cursor + i));
      return {
        ...out(
          f(rpm) +
            " rpm = " +
            f(freq) +
            " Hz · v = " +
            f((2 * Math.PI * freq * r) / 1000) +
            " m/s\nB " +
            f(gear) +
            " rpm · " +
            b +
            " A ↔ " +
            -a +
            " B\n" +
            samples.map(f).join("° · ") +
            "°",
          [samples],
        ),
        dial: angle(cursor),
        ticks: a,
        radius: r,
      };
    },
  );
  mechanics(
    "pulley",
    "Шкивы и проскальзывание",
    "Pulley slip",
    [
      input("A mm", 50),
      input("B mm", 100),
      ["A rpm", 120],
      ["% slip", 0, 0, 100],
    ],
    (a, b, r, slip) => {
      let ideal = (r * a) / b;
      return out(f(ideal) + " → " + f(ideal * (1 - slip / 100)) + " rpm");
    },
  );
  mechanics(
    "balance",
    "Рычаг и инерция двух точечных масс",
    "Lever and point masses",
    [
      ["A g", 200],
      input("A mm", 10),
      ["B g", 100],
      input("B mm", 20),
      ["rpm", 120],
      input("A₂ mm", 5),
      input("B₂ mm", 10),
    ],
    (a, x, b, y, r, u, v) => {
      const torque = fix(a * x - b * y),
        moment = a * u * u + b * v * v;
      check(moment > 0, "I > 0");
      return out(
        "Δ = " +
          f(torque) +
          " g·mm · " +
          (torque === 0 ? "✓" : "↻") +
          "\nω₂ = " +
          f((r * (a * x * x + b * y * y)) / moment) +
          " rpm",
        [[a * x, b * y]],
        torque !== 0,
        ["A", "B"],
      );
    },
  );
  mechanics(
    "turnLog",
    "Вращение · сдвиг",
    "Signed rotation",
    [["rpm", "60 -60"], input("Δ s", 1)],
    (record, dt) => {
      const speeds = record.trim().split(/\s+/).map(Number);
      check(
        speeds.every((v) => Number.isFinite(v) && Math.abs(v) < 1e7),
        "rpm",
      );
      const turns = [0];
      for (const value of speeds) turns.push(turns.at(-1) + (value * dt) / 60);
      return out("Δ = " + f(turns.at(-1)) + " × 360°", [turns]);
    },
  );
}
// Read bounded 16-bit little-endian PCM without autoplay or resampling.
TimeBench.wav = function (buffer) {
  const v = new DataView(buffer);
  const tag = (i) => String.fromCharCode(...new Uint8Array(buffer, i, 4));
  const h = (i) => v.getUint16(i, true),
    w = (i) => v.getUint32(i, true);
  if (
    buffer.byteLength < 44 ||
    tag(0) !== "RIFF" ||
    tag(8) !== "WAVE" ||
    w(4) + 8 !== buffer.byteLength
  )
    throw Error("WAV · RIFF");
  let channels, hz;
  for (let i = 12; i + 8 <= buffer.byteLength; ) {
    const n = w(i + 4),
      start = i + 8;
    if (n > buffer.byteLength - start) throw Error("WAV · size");
    if (
      tag(i) === "fmt " &&
      n >= 16 &&
      h(start) === 1 &&
      h(start + 14) === 16
    ) {
      channels = h(start + 2);
      hz = w(start + 4);
    }
    if (
      tag(i) === "data" &&
      [1, 2].includes(channels) &&
      hz > 0 &&
      hz <= 192000
    ) {
      const frames = n / (2 * channels);
      if (!Number.isInteger(frames) || !frames || frames > 2e6)
        throw Error("WAV · 1…2 000 000");
      const channel = (k) =>
        Float32Array.from({ length: frames }, (_, j) => {
          const raw = v.getInt16(start + (j * channels + k) * 2, true);
          return raw / (raw < 0 ? 32768 : 32767);
        });
      const left = channel(0);
      return [left, channels === 2 ? channel(1) : left, hz];
    }
    i = start + n + (n % 2);
  }
  throw Error("WAV · PCM 16-bit");
};
if (typeof module !== "undefined") module.exports = TimeBench;
