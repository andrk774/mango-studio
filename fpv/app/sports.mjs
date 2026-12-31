import { passage, posture } from "./coaching.mjs";
import { start } from "./course.mjs";
const choose = (ru, en) => (document.documentElement.lang === "en" ? en : ru);
const points = [
  [1, 4, 25],
  [-4, 4, 10],
  [5, 4, -10],
  [0, 4, -21],
  [-4, 4, -42],
];
const arc = Array.from({ length: 8 }, (_, i) => {
  const a = Math.PI + (i * Math.PI) / 4;
  return [16 + 16 * Math.cos(a), 4, 15 + 16 * Math.sin(a)];
});
export const sports = {
  slalom: { name: "Слалом", points },
  limiter: { name: "Ограничитель стика крена", points },
  bend: { name: "Вираж", points: arc },
  pair: { name: "Интервал", points: arc },
  beat: { name: "Ритм", points },
  memory: { name: "Память", points },
};
export function companion(t) {
  // The pace model follows a closed circuit at four metres per second.
  const theta = Math.PI + (t - 5) * 0.25;
  const yaw = Math.atan2(Math.sin(theta), -Math.cos(theta));
  return [
    16 + 16 * Math.cos(theta),
    4,
    15 + 16 * Math.sin(theta),
    0,
    Math.sin(yaw / 2),
    0,
    Math.cos(yaw / 2),
  ];
}
export function applyLimit(controls, gate, changed) {
  if (Math.abs(controls[2]) <= 0.58) return controls;
  changed.add(gate + 1);
  const next = controls.slice();
  next[2] = Math.sign(next[2]) * 0.58;
  return next;
}
export function corridor(r, gap = 4) {
  let distance = 0,
    within = 0,
    pace = 0,
    held = 0;
  for (let i = 1; i < r.frames.length; i++) {
    const a = r.frames[i - 1],
      b = r.frames[i],
      dt = b[0] - a[0];
    if (a[0] < r.splits[0] || !r.splits.length || dt <= 0 || dt > 0.075)
      continue;
    const x = (a[1] + b[1]) / 2,
      z = (a[3] + b[3]) / 2;
    const metres = Math.hypot(b[1] - a[1], b[3] - a[3]);
    distance += metres;
    if (Math.abs(Math.hypot(x - 16, z - 15) - 16) <= 2) within += metres;
    const p = companion((a[0] + b[0]) / 2);
    pace += dt;
    if (Math.abs(Math.hypot(x - p[0], z - p[2]) - gap) <= 1) held += dt;
  }
  return {
    within: distance ? within / distance : null,
    held: pace ? held / pace : null,
  };
}
export function cleanPair(r, errors) {
  let previous = false;
  for (let i = 0; i < r.splits.length; i++) {
    const low = r.splits[i - 1] || 0,
      hi = r.splits[i];
    const clean =
      !r.contacts.some((t) => low <= t && t <= hi) &&
      !r.gaps.some(([a, b]) => a < hi && b > low) &&
      !errors.entries.some((e) => e.gate === i + 1 && e.miss) &&
      !errors.mistakes.some(([idx]) => idx === i + 1);
    if (previous && clean) return true;
    previous = clean;
  }
  return false;
}
export function sportsReport(r, changed, unlock) {
  const mode = r.sportsMode;
  const en = document.documentElement.lang === "en";
  const info = passage(r);
  const lines = [];
  if (mode === "limiter")
    lines.push(
      choose(
        "Ограничение крена до 58% стика · секторы",
        "Roll stick clamped at 58% · sectors",
      ) +
        " " +
        ([...changed].join(", ") || "—"),
    );
  if (mode === "beat") {
    lines.push(choose("Факт минус ритм, с", "Actual minus beat, s"));
    r.splits.forEach((t, i) =>
      lines.push("#" + (i + 1) + " · " + (t - r.interval * (i + 1)).toFixed(2)),
    );
  }
  if (["bend", "pair"].includes(mode)) {
    const { within, held } = corridor(r, r.gap);
    const percent = (n) => (n === null ? "—" : (100 * n).toFixed(1) + "%");
    lines.push(
      choose("Внутри дуг, доля пути", "Distance within arcs") +
        " · " +
        percent(within),
    );
    if (mode === "pair")
      lines.push(
        choose("В интервале, доля времени", "Time in formation") +
          " · " +
          percent(held),
      );
    const worst = Math.max(0, ...info.losses.slice(1).map((e) => e.drop));
    lines.push(
      choose("Потеря высоты в вираже", "Height loss in turn") +
        " · " +
        (info.losses.length < 2 ? "—" : worst.toFixed(2) + " m"),
    );
    if (within !== null && info.losses.length >= 2)
      lines.push(
        choose(
          "Баллы · доля пути минус 10 за метр потери",
          "Score · coverage minus 10 per metre lost",
        ) +
          " · " +
          Math.max(0, Math.round(100 * within - worst * 10)),
      );
  }
  if (mode === "slalom" && cleanPair(r, info) && unlock()) {
    lines.push(
      choose(
        "Два чистых сектора · открылся ритм",
        "Two clean sectors · rhythm unlocked",
      ),
    );
  }
  lines.push(posture(r, [], en));
  return lines.join("\n");
}
export function sportMenu({ $, panel, ready, launch }) {
  const t = choose;
  let signal = null,
    waiting = false,
    timer;
  panel(
    t("Спортивные упражнения", "Sports drills"),
    `
    <p>${t("Реакция на стартовый сигнал. Нажмите «Газ» после команды. Замер включает задержку экрана.", "Wait for the signal before pressing thrust. Includes display latency.")}</p>
    <div class="rack"><button id="waitGo">${t("Приготовиться", "Ready")}</button><button id="thrustGo" disabled>${t("Газ", "Thrust")}</button></div><output id="goStatus"></output>
    <label>${t("Упражнение", "Exercise")}<select id="exerciseMode">${Object.entries(
      sports,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${k === "beat" && !ready ? "disabled" : ""}>${t(v.name, k)}</option>`,
      )
      .join("")}</select></label>
    <p id="exerciseHelp"></p>
    <label id="exerciseInterval">${t("Период, с", "Beat, s")}<input id="beatTime" type=number min=2 max=20 step=1 required value=6></label>
    <label id="exerciseGap">${t("Интервал ±1 м", "Distance ±1 m")}<input id="pairGap" type=number min=2 max=12 required value=4></label>
    <canvas id="courseSketch" width=320 height=320 style="display:block;position:static;width:100%;height:auto;max-width:320px"></canvas>
    <button id="startExercise" class="orange">${t("Вылет", "Fly")}</button>
  `,
    () => clearTimeout(timer),
  );
  $("#waitGo").onclick = () => {
    clearTimeout(timer);
    waiting = true;
    signal = null;
    $("#goStatus").textContent = "…";
    $("#thrustGo").disabled = false;
    timer = setTimeout(
      () => {
        signal = performance.now();
        $("#goStatus").textContent = t("Старт!", "Go!");
      },
      1200 + Math.random() * 2300,
    );
  };
  $("#thrustGo").onclick = () => {
    if (!waiting) return;
    waiting = false;
    clearTimeout(timer);
    $("#thrustGo").disabled = true;
    $("#goStatus").textContent =
      signal === null
        ? t("Фальстарт", "False start")
        : Math.round(performance.now() - signal) + " ms";
  };
  const selector = $("#exerciseMode");
  selector.onchange = () => {
    const k = selector.value;
    $("#exerciseGap").hidden = k !== "pair";
    $("#exerciseInterval").hidden = k !== "beat";
    $("#exerciseHelp").textContent = {
      slalom: t(
        "Ворота с разными интервалами. Два чистых участка подряд открывают «Ритм».",
        "Variable spacing. Fly two consecutive clean sectors to unlock rhythm.",
      ),
      limiter: t(
        "После полёта проверьте, где отклонение стика крена превысило 58%.",
        "Review sectors where the roll stick reached 58%.",
      ),
      bend: t(
        "Ведите модель между дугами. За каждый метр максимальной потери высоты в повороте вычитается 10 баллов.",
        "Stay between arcs. Lose ten points per metre of maximum descent.",
      ),
      pair: t(
        "С первых ворот держите дистанцию до розовой модели на кольце. Скорость 4 м/с.",
        "Maintain distance to the pink model from gate one. Pace 4 m/s.",
      ),
      memory: t(
        "Запомните номера. Подсказки отключены. Смотрите перепутанные номера после полёта.",
        "Memorize gate numbers. Check wrong crossings after flight.",
      ),
      beat: t(
        "Пересекайте ворота в момент вспышки маркера. Отсчёт от старта.",
        "Fly through gates on each beat from takeoff.",
      ),
    }[k];
    const c = $("#courseSketch").getContext("2d");
    c.fillStyle = "#193344";
    c.fillRect(0, 0, 320, 320);
    c.fillStyle = "#fff";
    c.strokeStyle = "#71dded";
    c.lineWidth = 2;
    c.beginPath();
    c.font = "bold 15px sans-serif";
    [start, ...sports[k].points].forEach(([x, , z], i) => {
      c.lineTo(160 + x * 3, 160 + z * 3);
      c.fillText(i || "S", 165 + x * 3, 160 + z * 3);
    });
    c.stroke();
  };
  selector.onchange();
  $("#startExercise").onclick = () => {
    const k = selector.value;
    if (
      (k === "beat" && (!ready || !$("#beatTime").reportValidity())) ||
      (k === "pair" && !$("#pairGap").reportValidity())
    )
      return;
    launch({
      course: { ...sports[k], map: 0 },
      task: "sport-" + k,
      sportsMode: k,
      rubric:
        k === "memory"
          ? { independent: true, limit: 301, smooth: 0 }
          : undefined,
      interval: k === "beat" ? +$("#beatTime").value : 6,
      gap: k === "pair" ? +$("#pairGap").value : 4,
    });
  };
}
