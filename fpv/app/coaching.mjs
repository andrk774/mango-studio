import { gates, crosses, start } from "./course.mjs";

// All coordinates here are recorded positions, not a second run of physics.
const ok = (r, a, b) =>
  b[0] > a[0] &&
  b[0] - a[0] <= 0.075 &&
  !(r.gaps || []).some(([lo, hi]) => lo < b[0] && a[0] < hi);
function velocity(a, b) {
  const [x, y, z, w] = a.slice(4, 8),
    [u, v, h, s] = b.slice(4, 8);
  // Relative rotation in world axes. The signs of q and -q are equivalent.
  const angle = [
    w * u - s * x - v * z + h * y,
    w * v - s * y - h * x + u * z,
    w * h - s * z - u * y + v * x,
  ];
  const cos = s * w + u * x + v * y + h * z,
    len = Math.hypot(...angle);
  if (len < 1e-9) return [0, 0, 0];
  const k =
    ((cos < 0 ? -1 : 1) * 2 * Math.atan2(len, Math.abs(cos))) /
    ((b[0] - a[0]) * len);
  return angle.map((v) => v * k);
}
export function accelerations(r) {
  const list = [];
  let last = null;
  for (let i = 1; i < r.frames.length; i++) {
    const a = r.frames[i - 1],
      b = r.frames[i];
    if (!ok(r, a, b) || b[0] - a[0] < 0.01) {
      last = null;
      continue;
    }
    const v = velocity(a, b);
    if (last) {
      const rad =
        (Math.hypot(...v.map((x, i) => x - last[i])) * 2) /
        (b[0] - r.frames[i - 2][0]);
      list.push([a[0], (rad * 180) / Math.PI]);
    }
    last = v;
  }
  return list;
}

export function passage(r) {
  const arches = gates(r.course),
    mistakes = [],
    entries = [],
    losses = [],
    returns = [];
  const plane = (g, p) => (p[1] - g.x) * g.dx + (p[3] - g.z) * g.dz;
  let next = 0,
    entry = r.frames[0][2],
    floor = entry,
    interrupted = false,
    reset = null;
  for (let i = 1; i < r.frames.length; i++) {
    const a = r.frames[i - 1],
      b = r.frames[i];
    while (next < r.splits.length && r.splits[next] <= a[0] + 1e-6) {
      if (!interrupted)
        losses.push({ gate: next + 1, drop: Math.max(0, entry - floor) });
      next++;
      entry = floor = a[2];
      interrupted = false;
      reset = null;
    }
    if (!ok(r, a, b)) {
      interrupted = true;
      reset = null;
      continue;
    }
    floor = Math.min(floor, b[2]);
    const g = arches[next];
    if (!g) continue;
    const last = arches[next - 1];
    // A pause is counted only after an actual departure >4 m from a passed
    // gate and a subsequent stop. Require observed return before measuring
    // the time to regain the last speed at that gate.
    if (last) {
      const distance = (p) =>
        Math.hypot(p[1] - last.x, p[2] - last.y, p[3] - last.z);
      if (!reset && distance(b) > 4 && a[8] >= 0.5 && b[8] < 0.5) {
        const at = r.splits[next - 1];
        const prior = r.frames.find((f) => f[0] >= at);
        if (prior && prior[8] >= 1) reset = { start: b[0], target: prior[8] };
      }
      if (reset && !reset.back && distance(b) < 2) reset.back = b[0];
      if (reset?.back && b[8] >= reset.target) {
        returns.push({
          gate: next,
          back: reset.back - reset.start,
          run: b[0] - reset.back,
        });
        reset = null;
      }
    }
    if (
      plane(g, a) < 0 &&
      plane(g, b) >= 0 &&
      Math.hypot(b[1] - g.x, b[2] - g.y, b[3] - g.z) < g.size * 2 + 1
    ) {
      const k = -plane(g, a) / (plane(g, b) - plane(g, a));
      const speed = a[8] + k * (b[8] - a[8]);
      const from = r.course.points[next - 1] || r.course.origin || start;
      const spacing = Math.hypot(g.x - from[0], g.y - from[1], g.z - from[2]);
      entries.push({
        gate: next + 1,
        spacing,
        speed,
        miss: !crosses(g, a.slice(1, 4), b.slice(1, 4)),
      });
    }
    for (let j = 0; j < arches.length; j++) {
      if (j === next || (arches[j].x === g.x && arches[j].z === g.z)) continue;
      if (crosses(arches[j], a.slice(1, 4), b.slice(1, 4))) {
        mistakes.push([next + 1, j + 1]);
        break;
      }
    }
  }
  if (!interrupted && r.splits.length > next)
    losses.push({ gate: next + 1, drop: Math.max(0, entry - floor) });
  return { entries, mistakes, losses, returns };
}
export function exitAngle(r, i) {
  const t = r.splits[i];
  if (!Number.isFinite(t)) return null;
  const first = r.frames.findIndex((f) => f[0] >= t);
  if (first < 0) return null;
  const a = r.frames[first];
  if (a[0] - t > 0.075) return null;
  for (let j = first + 1; j < r.frames.length; j++) {
    const b = r.frames[j];
    if (!ok(r, r.frames[j - 1], b)) return null;
    if (b[0] - t < 0.35) continue;
    return Math.hypot(b[1] - a[1], b[3] - a[3]) < 0.1
      ? null
      : Math.atan2(b[3] - a[3], b[1] - a[1]);
  }
  return null;
}
export function stats(entries, key, step) {
  const bins = new Map();
  for (const e of entries) {
    const base = step * Math.floor(e[key] / step);
    const bucket = bins.get(base) || { base, attempts: 0, misses: 0 };
    bucket.attempts++;
    bucket.misses += Number(e.miss);
    bins.set(base, bucket);
  }
  return [...bins.values()].sort((a, b) => a.base - b.base);
}
export function posture(r, all, en = false) {
  const t = (a, b) => (en ? b : a);
  const { entries, mistakes, losses, returns } = passage(r);
  const text = (list, key, unit) =>
    stats(list, key, 5)
      .map(
        (b) =>
          b.base +
          "–<" +
          (b.base + 5) +
          unit +
          " · " +
          b.misses +
          "/" +
          b.attempts +
          " · " +
          ((100 * b.misses) / b.attempts).toFixed(1) +
          "%",
      )
      .join("\n") || "—";
  return [
    t(
      "Оценка по кадрам. Ближние пересечения плоскости ворот. Промахи / попытки.",
      "Frame estimate. Nearby gate plane crossings. Misses / attempts.",
    ),
    t("Шаг ворот · эта запись", "Gate spacing · this run"),
    text(entries, "spacing", " m"),
    t("Скорость · все выбранные повторы", "Speed · all matching replays"),
    text(
      [...entries, ...all.flatMap((a) => passage(a).entries)],
      "speed",
      " m/s",
    ),
    t("Ожидались → пройдены", "Expected → crossed"),
    mistakes.map((pair) => pair.join("→")).join(" · ") || "—",
    t(
      "Макс. потеря высоты от начала сектора",
      "Max height loss from sector start",
    ),
    losses
      .map((v) => "№" + v.gate + " −" + v.drop.toFixed(2) + " m")
      .join(" · ") || "—",
    t(
      "После остановки · возврат к предыдущим воротам + разгон до прежней скорости",
      "After stop · return to last gate + regain gate speed",
    ),
    returns
      .map(
        (v) =>
          "№" +
          v.gate +
          " · " +
          v.back.toFixed(2) +
          " s + " +
          v.run.toFixed(2) +
          " s",
      )
      .join("\n") || "—",
  ].join("\n");
}
export function charts(r, peers, root, en, jump) {
  const t = (a, b) => (en ? b : a);
  const report = document.createElement("pre");
  report.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere";
  report.id = "passages";
  report.textContent = posture(r, peers, en);
  root.append(report);
  const canvas = (id, w, h) => {
    const c = document.createElement("canvas");
    c.id = id;
    c.width = w;
    c.height = h;
    c.style.cssText =
      "display:block;position:static;width:100%;max-width:" +
      w +
      "px;height:auto;background:#142837";
    root.append(c);
    return c.getContext("2d");
  };
  const label = document.createElement("p");
  label.textContent = t(
    "Направления вылета за 0,35 с · сверху, текущий повтор жёлтый",
    "Top-down exits over 0.35 s · yellow is the current replay",
  );
  const select = document.createElement("select");
  select.id = "exitGate";
  select.setAttribute("aria-label", t("Ворота", "Gate"));
  r.splits.forEach((time, i) => select.append(new Option("№" + (i + 1), i)));
  root.append(label, select);
  const c = canvas("exitPlot", 210, 210);
  select.onchange = () => {
    c.clearRect(0, 0, 210, 210);
    c.strokeStyle = "#77b4d0";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(105, 105, 85, 0, Math.PI * 2);
    c.moveTo(10, 105);
    c.lineTo(200, 105);
    c.moveTo(105, 10);
    c.lineTo(105, 200);
    c.stroke();
    const list = [r, ...peers].map((a) => exitAngle(a, +select.value));
    c.fillStyle = "#fff";
    c.fillText("n = " + list.filter((x) => x !== null).length, 8, 14);
    list.forEach((v, i) => {
      if (v === null) return;
      c.lineWidth = i ? 2 : 4;
      c.strokeStyle = i ? "#57d3dbbb" : "#ffd060";
      c.beginPath();
      c.moveTo(105, 105);
      c.lineTo(105 + Math.cos(v) * 85, 105 + Math.sin(v) * 85);
      c.stroke();
    });
  };
  select.onchange();
  const data = accelerations(r);
  if (!data.length) return;
  const peak = data.reduce((a, b) => (a[1] > b[1] ? a : b));
  const btn = document.createElement("button");
  btn.id = "peakAngle";
  btn.textContent =
    t("Пик ускорения камеры", "Camera acceleration peak") +
    " · " +
    peak[1].toFixed(1) +
    " °/s² · " +
    peak[0].toFixed(2) +
    " s";
  btn.onclick = () => jump(peak[0]);
  root.append(btn);
  const chart = canvas("accPlot", 500, 94);
  for (const [time, value] of data) {
    const y = (85 * value) / (peak[1] || 1);
    chart.fillStyle = y > 68 ? "#ff9959" : "#79eece";
    chart.fillRect((time * 498) / r.time, 91 - y, 2, 1 + y);
  }
}
