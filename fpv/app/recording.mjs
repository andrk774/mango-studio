import { fmt } from "./course.mjs";
const stamp = (seconds) => {
  const ms = Math.max(0, Math.round(seconds * 1000));
  return (
    [
      Math.floor(ms / 3600000),
      Math.floor(ms / 60000) % 60,
      Math.floor(ms / 1000) % 60,
    ]
      .map((t) => String(t).padStart(2, "0"))
      .join(":") +
    "." +
    String(ms % 1000).padStart(3, "0")
  );
};
export function subtitles(record, from = 0, to = record.time) {
  if (!(from >= 0 && from < to && to <= record.time))
    throw Error("Проверьте границы фрагмента");
  return editVtt(cutList(record, [{ from, to }]));
}
export function percentile(samples, q) {
  const a = [...samples].sort((x, y) => x - y);
  return a.length ? a[Math.max(0, Math.ceil(q * a.length) - 1)] : null;
}
export class PerformanceLog {
  events = [];
  draws = [];
  add(type, t, ms) {
    if (!Number.isFinite(ms) || ms < 0) return;
    const a = this[type];
    a.push([t, ms]);
    while (a.length && (a[0][0] < t - 60000 || a.length > 12000)) a.shift();
  }
  summary(now) {
    const get = (rows) => {
      const list = rows.filter((x) => x[0] >= now - 60000).map((x) => x[1]);
      return list.length
        ? [percentile(list, 0.5), percentile(list, 0.95), list.length]
        : null;
    };
    return { events: get(this.events), draws: get(this.draws) };
  }
}
export function limited(mask) {
  return [
    "тангаж",
    "курс",
    "крен",
    "тяга",
    ...Array.from({ length: 8 }, (_, i) => "М" + (i + 1)),
  ]
    .filter((_, i) => mask & (1 << i))
    .join(", ");
}
export function reportTrace(r) {
  const gaps = r.gaps || [],
    limits = r.limits || [],
    jerks = r.jerks || [];
  const meter = (values, title) => {
    const [median, high, n] = values || [];
    return (
      "<p>" +
      title +
      " · " +
      (Number.isFinite(median) && Number.isFinite(high) && Number.isInteger(n)
        ? "медиана " +
          median.toFixed(2) +
          " мс · P95 " +
          high.toFixed(2) +
          " мс · " +
          n +
          " проб"
        : "нет проб") +
      "</p>"
    );
  };
  const graph = (items, y, color) =>
    items
      .map(
        ([a, b]) =>
          '<rect x="' +
          (a * 310) / r.time +
          '" y="' +
          y +
          '" width="' +
          Math.max(1, ((b - a) * 310) / r.time) +
          '" height="6" fill="' +
          color +
          '"/>',
      )
      .join("");
  return (
    (r.perf
      ? '<details class="study"><summary>Производительность · последние 60 с</summary>' +
        meter(r.perf.events, "Клавиши и касания до шага физики") +
        meter(r.perf.draws, "Вызов отрисовки на CPU") +
        "</details>"
      : "") +
    ((gaps.length || limits.length || jerks.length) && r.time
      ? '<details class="study"><summary>Шкала событий · ' +
        fmt(r.time) +
        '</summary><svg viewBox="0 0 310 28" aria-label="События от старта до финиша">' +
        graph(limits, 1, "#ff9b56") +
        graph(gaps, 10, "#ff6a73") +
        graph(
          jerks.map((t) => [t, t + 0.05]),
          19,
          "#ffdb70",
        ) +
        "</svg>" +
        "<small>Оранжевый — насыщение, красный — перегрузка, жёлтый — рывки камеры.</small>" +
        (gaps.length
          ? "<p>Недостоверные интервалы · пропущено шагов " +
            gaps.reduce((n, g) => n + g[2], 0) +
            "</p>" +
            gaps
              .map(([a, b, n]) => fmt(a) + "–" + fmt(b) + " · " + n)
              .join("<br>")
          : "") +
        (limits.length
          ? "<p>Насыщение каналов</p>" +
            limits
              .slice(0, 120)
              .map(([a, b, m]) => fmt(a) + "–" + fmt(b) + " · " + limited(m))
              .join("<br>") +
            (limits.length > 120
              ? "<p>Первые 120 интервалов. Полный ряд на шкале.</p>"
              : "")
          : "") +
        (jerks.length
          ? "<p>Рывки · " + jerks.map(fmt).join(" · ") + "</p>"
          : "") +
        "</details>"
      : "")
  );
}

export function cutList(record, segments, exclude = []) {
  if (
    !Array.isArray(segments) ||
    !segments.length ||
    segments.length > 64 ||
    !Array.isArray(exclude) ||
    exclude.some((i) => !Number.isInteger(i) || !record.marks?.[i])
  )
    throw Error("1…64 фрагмента · проверьте список пометок");
  const cuts = [],
    cues = [];
  let time = 0;
  const events = [
    ...(record.marks ?? []).flatMap(({ at, text }, i) =>
      exclude.includes(i) ? [] : [{ at, text, line: 80 }],
    ),
    ...record.splits.map((at, i) => ({
      at,
      text: "Ворота №" + (i + 1),
      line: 90,
    })),
  ];
  for (const { from, to, speed = 1 } of segments) {
    if (
      ![from, to, speed].every(Number.isFinite) ||
      !(
        0 <= from &&
        from < to &&
        to <= record.time &&
        0.1 <= speed &&
        speed <= 4
      )
    )
      throw Error("0 ≤ A < B ≤ " + record.time + " · 0.1…4×");
    const start = time;
    time += (to - from) / speed;
    cuts.push({ from, to, speed, start, stop: time });
    for (const event of events)
      if (
        event.at >= from &&
        (event.at < to || (to === record.time && event.at === to))
      ) {
        const at = start + (event.at - from) / speed;
        cues.push({
          ...event,
          at,
          end: Math.max(at + 0.001, Math.min(time, at + 1.75 / speed)),
        });
      }
  }
  return { cuts, time, cues: cues.sort((a, b) => a.at - b.at) };
}
export function sourceTime(list, t) {
  if (!Number.isFinite(t) || t < 0 || t > list.time) throw Error("t");
  const c = list.cuts.find((c) => t < c.stop) ?? list.cuts.at(-1);
  return Math.min(c.to, c.from + (t - c.start) * c.speed);
}
export function editVtt(list) {
  return (
    "WEBVTT\n\n" +
    list.cues
      .map(
        (c) =>
          stamp(c.at) +
          " --> " +
          stamp(c.end) +
          " line:" +
          c.line +
          "%\n" +
          c.text
            .replace(/[\r\n\0]+/g, " ")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;") +
          "\n\n",
      )
      .join("")
  );
}
export async function sourceId(r) {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      r.time,
      r.course,
      r.config,
      r.frames,
      r.splits,
      (r.marks ?? []).map(({ at, text }) => [at, text]),
    ]),
  );
  if (!globalThis.crypto?.subtle)
    throw Error("SHA-256 · откройте на localhost или HTTPS");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
}
export async function importEdit(r, value) {
  if (value?.source !== (await sourceId(r)))
    throw Error("Исходный полёт или пометки отличаются");
  return cutList(r, value.cuts, value.exclude);
}
