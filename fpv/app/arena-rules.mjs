import { protocolTime } from "./sectors.mjs";
// Shared by the server and the network menu.
export const formats = {
  race: "Гонка",
  tournament: "Турнир",
  squads: "Командная гонка",
  relay: "Эстафета",
  rehearsal: "Тренировка смен",
};
export const phases = {
  race: "Гонка",
  squads: "Командная гонка",
  qualification: "Квалификация",
  final: "Финал",
  relay: "Эстафета",
  rehearsal: "Тренировка смен",
};
export const teams = ["Янтарь", "Бирюза"];
export const canStart = (format, n) =>
  format === "relay" || format === "rehearsal" || format === "squads"
    ? n === 4 || n === 6
    : n >= (format === "tournament" ? 3 : 2);
export const validName = (s) =>
  typeof s === "string" &&
  s.trim().length > 0 &&
  s.length <= 16 &&
  !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(s);
export const validSticks = (v) =>
  Array.isArray(v) &&
  v.length === 4 &&
  v.every((x) => Number.isFinite(x) && Math.abs(x) <= 1);

// Legs end at whole gates. The final gate remains credited to the last pilot.
export function legIndex(gatesPassed, gates, size) {
  return Math.min(size - 1, Math.floor((gatesPassed * size) / gates));
}

export function place(a, b) {
  if (a.end === "finish" || b.end === "finish")
    return a.end === b.end ? a.time - b.time : a.end === "finish" ? -1 : 1;
  return b.pose[9] - a.pose[9] || b.time - a.time;
}

export function teamStandings(players) {
  return teams
    .map((team, i) => {
      const results = players
        .filter((p) => p.team === i && p.end === "finish")
        .sort((a, b) => a.time - b.time)
        .slice(0, 2);
      return {
        team,
        time: results.length < 2 ? null : results[0].time + results[1].time,
        names: results.map((p) => p.name),
      };
    })
    .sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
}
export function splitDelta(p, q) {
  const i = Math.min(p.splits?.length || 0, q.splits?.length || 0) - 1;
  if (i < 0) return "";
  const diff = q.splits[i] - p.splits[i];
  return ` №${i + 1} ${diff > 0 ? "+" : ""}${diff.toFixed(2)} с`;
}
export function protocolCSV(players, events, event = null, ledger = []) {
  const positions = ranks(players);
  const quote = (s) =>
    '"' +
    String(s)
      .replace(/^(\s*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  return (
    "\ufeffrank,pilot,time_s,result,splits_s,local_penalty_s,local_total_s\r\n" +
    players
      .map((p, i) =>
        [
          positions[i],
          quote(p.name),
          protocolTime(p, event, ledger).clean.toFixed(3),
          quote(p.end),
          quote(p.splits.map((t) => t.toFixed(3)).join(" ")),
          protocolTime(p, event, ledger).penalty.toFixed(3),
          protocolTime(p, event, ledger).total.toFixed(3),
        ].join(","),
      )
      .join("\r\n") +
    "\r\n\r\nutc,phase,pilot,event\r\n" +
    events
      .map((e) =>
        [
          new Date(e.stamp).toISOString(),
          quote(e.phase),
          quote(e.name),
          quote(e.note),
        ].join(","),
      )
      .join("\r\n")
  );
}

export const classes = { Scout: 0, Sprint: 1, Pico: 3 };
// Sorted results use competition ranking (1, 1, 3). Compare with the first
// time in a group, so a chain of close results cannot extend a tie forever.
export function ranks(players, step = 1 / 120) {
  let leader = 0;
  return players.map((p, i) => {
    const first = players[leader];
    if (
      p.end !== "finish" ||
      first.end !== "finish" ||
      Math.abs(p.time - first.time) >= step - 1e-10
    )
      leader = i;
    return leader + 1;
  });
}
export function qualification(names, seats) {
  if (
    !Array.isArray(names) ||
    names.length < 2 ||
    names.length > 64 ||
    !names.every(validName) ||
    new Set(names.map((x) => x.trim().toLowerCase())).size !== names.length ||
    !Number.isInteger(seats) ||
    seats < 2 ||
    seats > Math.min(6, names.length)
  )
    throw Error(
      "Укажите 2–64 разных имени и от 2 до 6 мест, не больше числа пилотов.",
    );
  // Each pilot appears exactly once in every starting position.
  return names.map((_, i) =>
    Array.from({ length: seats }, (_, j) => names[(i + j) % names.length]),
  );
}

// Authoritative practice relay. A handover starts only after crossing the
// designated gate. The model is held inside its gate until the receiver accepts.
export function trainingRelay(ids, gates) {
  if (
    ids.length < 2 ||
    ids.length > 6 ||
    new Set(ids).size !== ids.length ||
    gates < ids.length
  )
    throw Error("Relay");
  return {
    ids,
    gates,
    leg: 0,
    at: 0,
    gate: 0,
    waiting: null,
    ready: false,
    intervals: [],
    finished: false,
  };
}
export function checkpoint(state, gate, t, finish = false) {
  if (state.finished || t < state.at || gate < state.gate) return;
  const pilot = state.ids[state.leg];
  state.gate = gate;
  if (finish || gate >= state.gates) {
    state.intervals.push({
      pilot: state.waiting || pilot,
      from: state.at,
      to: t,
      gate,
      waiting: !!state.waiting,
    });
    state.finished = true;
    state.waiting = null;
    state.ready = false;
  } else if (
    !state.waiting &&
    legIndex(gate, state.gates, state.ids.length) > state.leg
  ) {
    state.intervals.push({
      pilot,
      from: state.at,
      to: t,
      gate,
      waiting: false,
    });
    state.waiting = state.ids[state.leg + 1];
    state.at = t;
    state.ready = false;
  }
}
export function relayInput(state, pilot, leg, sticks) {
  if (state.finished || state.leg !== leg || !validSticks(sticks)) return false;
  if (state.waiting === pilot)
    state.ready = sticks.every((v) => Math.abs(v) <= 0.04);
  return !state.waiting && state.ids[state.leg] === pilot;
}
export function acceptRelay(s, pilot, leg, t) {
  if (
    s.finished ||
    !s.ready ||
    s.leg !== leg ||
    s.waiting !== pilot ||
    t < s.at
  )
    return false;
  s.intervals.push({ pilot, gate: s.gate, from: s.at, to: t, waiting: true });
  s.leg++;
  s.waiting = null;
  s.at = t;
  s.ready = false;
  return true;
}
export function relayOrders(rows) {
  if (rows.length < 2 || rows.length > 6) throw Error("2…6");
  const out = [];
  function visit(order, others) {
    if (!others.length) {
      const times = order.map((r, i) => rows[r][i]);
      out.push({
        order,
        time: times.every((v) => Number.isFinite(v) && v > 0)
          ? times.reduce((a, b) => a + b, 0)
          : null,
      });
      return;
    }
    for (const i of others)
      visit(
        [...order, i],
        others.filter((j) => j !== i),
      );
  }
  visit(
    [],
    rows.map((_, i) => i),
  );
  return out.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
}

export function relayDurations(state) {
  return state.ids.map((pilot) => {
    const row = { pilot, control: 0, waiting: 0 };
    for (const item of state.intervals)
      if (item.pilot === pilot)
        row[item.waiting ? "waiting" : "control"] += item.to - item.from;
    return row;
  });
}
