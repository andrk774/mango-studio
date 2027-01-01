// The recorder samples every 6 physics steps (50 ms). A split can lie
// inside that interval. Slice the interval rather than duplicating it.
import { deltaConditions } from "./flight-tools.mjs";
const sameTrack = (a, b) =>
  JSON.stringify(a.course) === JSON.stringify(b.course);
export function sectors(r) {
  const { frames, data } = r;
  let at = 1;
  return r.splits.map((end, index) => {
    const start = r.splits[index - 1] ?? 0;
    const bad = (r.gaps || []).some(([lo, hi]) => lo < end && hi > start);
    const result = {
      seconds: end - start,
      issue: bad ? "steps" : null,
      distance: 0,
      moving: 0,
      speed: null,
      clean: !(r.contacts || []).some((t) => t <= end && t >= start),
      flips: data ? [0, 0, 0, 0] : null,
      wh: data ? 0 : null,
      hoverWh: data ? 0 : null,
    };
    const signs = [0, 0, 0, 0];
    const motion = (row) => {
      for (let axis = 0; axis < 4; axis++) {
        if (Math.abs(row[axis]) <= 0.05) continue;
        const sign = Math.sign(row[axis]);
        if (signs[axis] && signs[axis] !== sign) result.flips[axis]++;
        signs[axis] = sign;
      }
    };
    let first = true;
    while (at < frames.length) {
      const a = frames[at - 1],
        b = frames[at],
        dt = b[0] - a[0];
      if (a[0] >= end) break;
      if (b[0] <= start) {
        at++;
        continue;
      }
      if (dt <= 0 || dt > 0.075 || (a[0] > start && first))
        result.issue = "record";
      if (dt > 0) {
        const left = Math.max(0, (start - a[0]) / dt),
          right = Math.min(1, (end - a[0]) / dt);
        const segment = Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]);
        const distance = segment * (right - left);
        if (!Number.isFinite(distance)) result.issue = "record";
        result.distance += distance;
        result.speed = a[8] + (b[8] - a[8]) * right;
        if (data) {
          const d = data[at - 1],
            e = data[at];
          if (first && a[0] >= start) motion(d);
          if (b[0] <= end) motion(e);
          const p = d[4] * d[5],
            q = e[4] * e[5];
          const energy =
            ((p + ((q - p) * (left + right)) / 2) * dt * (right - left)) / 3600;
          if (!Number.isFinite(energy) || energy < 0) result.issue = "record";
          if (segment / dt < 0.1) result.hoverWh += energy;
          else {
            result.wh += energy;
            result.moving += distance;
          }
        }
      }
      first = false;
      if (b[0] > end) break;
      at++;
    }
    if (first || frames.at(-1)[0] + 1e-5 < end) result.issue = "record";
    return result;
  });
}
export function compare(a, b) {
  if (!sameTrack(a, b)) return null;
  const A = sectors(a),
    B = sectors(b);
  let count = 0,
    total = 0;
  const rows = Array.from({ length: Math.max(A.length, B.length) }, (_, i) => {
    const current = A[i],
      other = B[i];
    const issue = !current || !other ? "missing" : current.issue || other.issue;
    if (issue) return { current, other, issue, delta: null };
    const delta = current.seconds - other.seconds;
    count++;
    total += delta;
    return {
      current,
      other,
      delta,
      cumulative: count === i + 1 ? total : null,
      issue: null,
    };
  });
  return { count, delta: count ? total : null, rows };
}
export function ideal(records) {
  const [a] = records;
  if (!a?.engine || !a.splits.length) return null;
  const laps = records
    .filter((r) => r.win && sameTrack(a, r) && !deltaConditions(a, r).length)
    .map(sectors);
  if (laps.length < 2) return null;
  let total = 0;
  for (let i = 0; i < a.course.points.length; i++) {
    const times = laps.flatMap((lap) =>
      lap[i]?.clean && !lap[i].issue ? [lap[i].seconds] : [],
    );
    if (!times.length) return null;
    total += Math.min(...times);
  }
  return total;
}
export function spread(records) {
  const [a] = records;
  const laps = records.filter((r) => sameTrack(a, r)).map(sectors);
  return a.course.points.map((_, i) => {
    const speeds = laps.flatMap((lap) =>
      lap[i] && !lap[i].issue ? [lap[i].speed] : [],
    );
    return speeds.length >= 2
      ? {
          min: Math.min(...speeds),
          max: Math.max(...speeds),
          count: speeds.length,
        }
      : null;
  });
}

export function lapText(record, candidates, en = false) {
  const tr = (ru, eng) => (en ? eng : ru);
  const laps = [record, ...candidates];
  const ranges = spread(laps),
    target = ideal(laps);
  const out = [
    tr(
      "По пройденным воротам. Интервалы более 75 мс исключены.",
      "Completed gates. Excludes intervals over 75 ms.",
    ),
  ];
  if (target != null)
    out.push(
      tr(
        "Ориентир из лучших чистых секторов одной конфигурации",
        "Target from best clean sectors in the same configuration",
      ) +
        " · " +
        target.toFixed(3) +
        " s",
    );
  if (record.data?.length)
    out.push(
      tr(
        "Смены направления за пределами ±5% · курс / газ / крен / тангаж. Зависание при скорости менее 0,1 м/с.",
        "Reversals beyond ±5% · yaw / throttle / roll / pitch. Hover below 0.1 m/s.",
      ),
    );
  const lap = sectors(record);
  const ratio = (s) =>
    s.issue || !s.flips || s.moving <= 0.0001 ? 0 : s.wh / s.moving;
  const peak = Math.max(0, ...lap.map(ratio));
  lap.forEach((s, i) => {
    const range = ranges[i];
    out.push(
      "№" +
        (i + 1) +
        " · " +
        (s.issue
          ? tr("исключён", "excluded")
          : s.distance.toFixed(2) + " m · " + s.speed.toFixed(2) + " m/s"),
    );
    if (range)
      out.push(
        tr("Скорость у ворот", "Gate speed") +
          " · " +
          range.min.toFixed(2) +
          "…" +
          range.max.toFixed(2) +
          " m/s · n=" +
          range.count,
      );
    if (!s.issue && s.flips) {
      if (peak > 0 && s.moving > 0.0001)
        out.push(
          "mWh/m · " +
            "▰".repeat(Math.round((16 * ratio(s)) / peak)).padEnd(16, "·"),
        );
      out.push(
        "↺ " +
          s.flips.join(" / ") +
          " · " +
          (s.moving > 0.0001 ? ((1000 * s.wh) / s.moving).toFixed(3) : "—") +
          " mWh/m · " +
          tr("зависание", "hover") +
          " " +
          (1000 * s.hoverWh).toFixed(3) +
          " mWh",
      );
    }
  });
  return out.join("\n");
}
export function compareText(a, b, en = false) {
  const tr = (ru, eng) => (en ? eng : ru);
  const report = compare(a, b);
  if (!report) return "";
  const messages = {
    steps: tr("пропуск шагов физики", "missed physics steps"),
    record: tr("разрыв записи", "recording gap"),
    missing: tr("ворота не пройдены", "gate not crossed"),
  };
  const format = (v) => (v > 0 ? "+" : "") + v.toFixed(3) + " s";
  return [
    tr("Текущий минус второй · учтено", "Current minus second · counted") +
      " " +
      report.count +
      "/" +
      report.rows.length +
      " · Δ " +
      (report.delta == null ? "—" : format(report.delta)),
    ...report.rows.map(
      ({ issue, current, other, delta, cumulative }, i) =>
        "№" +
        (i + 1) +
        " · " +
        (issue
          ? tr("исключён", "excluded") + " · " + messages[issue]
          : format(delta) +
            " · Σ " +
            (cumulative == null ? "—" : format(cumulative)) +
            " · " +
            current.distance.toFixed(2) +
            " / " +
            other.distance.toFixed(2) +
            " m"),
    ),
  ].join("\n");
}

export function markWindow(marks, t) {
  return (marks || [])
    .filter((m) => m.at <= t && m.at > t - 1.4)
    .sort((a, b) => a.at - b.at);
}
export function practice(records) {
  const valid = records.filter(
    (r) =>
      r.win &&
      Number.isFinite(r.time) &&
      r.splits.length === r.course.points.length &&
      !r.gaps?.length,
  );
  if (!valid.length) return null;
  const runtimes = valid.map((r) => r.time).sort((a, b) => a - b),
    n = runtimes.length;
  const med =
    (runtimes[Math.floor((n - 1) / 2)] + runtimes[Math.floor(n / 2)]) / 2;
  const chosen = valid.reduce((a, b) =>
    Math.abs(a.time - med) <= Math.abs(b.time - med) ? a : b,
  );
  const spread = (list) => Math.max(...list) - Math.min(...list);
  const times = valid
    .slice()
    .sort((a, b) => a.stamp - b.stamp)
    .slice(-10)
    .map((v) => v.time);
  return {
    chosen,
    med,
    count: n,
    trend:
      times.length === 10
        ? [spread(times.slice(0, 5)), spread(times.slice(5))]
        : null,
  };
}

// Count only changes observable at gates. No interpolated overtakes.
export function changesAtGates(r, others) {
  const counts = Array.from({ length: r.splits.length }, () => 0);
  for (const o of others) {
    const result = compare(r, o);
    if (!result) continue;
    let prior = 0;
    for (const [i, row] of result.rows.entries()) {
      if (row.cumulative === null || row.issue) break;
      const side = Math.sign(row.cumulative);
      if (side && prior === -side) counts[i]++;
      if (side) prior = side;
    }
  }
  return counts;
}
export function exclusions(record) {
  const rows = (record.gaps || []).map(([a, b]) => ({
    a,
    b,
    kind: "шаги физики",
  }));
  for (let i = 1; i < record.frames.length; i++) {
    const a = record.frames[i - 1][0],
      b = record.frames[i][0];
    if (b - a > 0.075) rows.push({ a, b, kind: "нет отсчётов" });
  }
  if (!record.win && record.splits.length < record.course.points.length) {
    const a = record.splits.at(-1) ?? 0;
    if (record.time >= a)
      rows.push({ a, b: record.time, kind: "сектор не завершён" });
  }
  return rows.sort((a, b) => a.a - b.a);
}
export function referee(clean, adjustments) {
  if (
    !Number.isFinite(clean) ||
    clean < 0 ||
    !Array.isArray(adjustments) ||
    adjustments.length > 100 ||
    adjustments.some((n) => !Number.isFinite(n) || n < 0 || n > 3600)
  )
    throw Error("Укажите секунды от 0 до 3600");
  const penalty = adjustments.reduce((s, x) => s + x, 0);
  return { clean, penalty, total: clean + penalty };
}
/** Local adjudication uses integer milliseconds, like the exported protocol. */
export function protocolTime(pilot,event,ledger){
  const base=Math.round(pilot.time*1000);
  if(!Number.isSafeInteger(base)||base<0)throw Error("Некорректное время заезда");
  const verdicts=Array.isArray(ledger)&&event&&pilot.id&&pilot.phase?
    ledger.filter(e=>e&&e.event===event&&e.pilot===pilot.id&&e.phase===pilot.phase&&e.base===base&&Number.isInteger(e.penaltyMs)&&e.penaltyMs>=0&&e.penaltyMs<=3600000):[];
  const extra=verdicts.slice(0,100).reduce((sum,e)=>sum+e.penaltyMs,0);
  return {clean:base/1000,penalty:extra/1000,total:(base+extra)/1000};
}
