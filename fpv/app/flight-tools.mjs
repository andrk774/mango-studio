// Saved frame times need not be spaced 50 ms apart.
export function frameIndex(frames, t) {
  let l = 0,
    r = frames.length;
  while (l + 1 < r) {
    const m = (l + r) >> 1;
    if (frames[m][0] <= t) l = m;
    else r = m;
  }
  return l;
}
export function stepFrame(frames, t, direction) {
  const i = frameIndex(frames, t);
  return Math.max(
    0,
    Math.min(
      frames.length - 1,
      direction > 0 ? i + 1 : frames[i][0] < t ? i : i - 1,
    ),
  );
}
export function withoutVoice(record) {
  return {
    ...record,
    marks: record.marks?.map(({ text, at }) => ({ text, at })) ?? [],
  };
}
export function deltaConditions(a, b) {
  const fields = ["mode", "wind", "independent", "camera", "place", "engine"];
  const lines = [];
  for (const key of fields)
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key]))
      lines.push(
        key + " · " + JSON.stringify(a[key]) + " → " + JSON.stringify(b[key]),
      );
  for (const key of new Set([
    ...Object.keys(a.config),
    ...Object.keys(b.config),
  ])) {
    if (JSON.stringify(a.config[key]) !== JSON.stringify(b.config[key]))
      lines.push(
        key +
          " · " +
          JSON.stringify(a.config[key]) +
          " → " +
          JSON.stringify(b.config[key]),
      );
  }
  return lines;
}
export const rampKey = (from, to, dt, ms) =>
  ms > 0 && to
    ? from +
      Math.sign(to - from) * Math.min(Math.abs(to - from), (dt * 1000) / ms)
    : to;
export const profileKey = (id, label) =>
  "id:" + (label ? JSON.stringify([id, label]) : id);
export const slot = (pad) => JSON.stringify([pad.id, pad.index ?? 0]);
export function selectPad(pads, id, index) {
  if (!id) return pads[0];
  return pads.find(
    (p) => p.id === id && (index == null || (p.index ?? 0) === index),
  );
}
export function ratio(simulated, wall) {
  return wall > 0 ? simulated / wall : 1;
}
export const cellSpread = (values) => Math.max(...values) - Math.min(...values);
