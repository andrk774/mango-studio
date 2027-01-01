import { Quaternion, Vector3 } from "three";
const text = (a, b) => (document.documentElement.lang === "en" ? b : a);
const by = (id) => document.getElementById(id);
export const optics = {
  comfort: false,
  portrait: false,
  sidelines: -1,
  frame: 0,
  primary: "all",
  glare: 0,
  stripes: false,
  marker: "shapes",
};
export function markers(i, kind = optics.marker) {
  const palette =
    kind === "line"
      ? ["◯", "□", "△", "◇"]
      : kind === "bars"
        ? ["╱", "╳", "╲", "╋"]
        : ["▲", "◆", "●", "■"];
  return palette[i % 4];
}
export const banked = (p) =>
  Math.abs(
    Math.atan2(
      2 * (p[3] * p[4] + p[6] * p[5]),
      1 - 2 * (p[3] * p[3] + p[5] * p[5]),
    ),
  ) >
  Math.PI / 10;
export function adjustTelemetry(el, p) {
  const focus = optics.primary === "all" || !banked(p) ? null : +optics.primary;
  [...el.children].forEach(
    (node, i) => (node.hidden = focus !== null && focus !== i),
  );
}
export function tiltProjection(frame, gate, tilt, fov, aspect) {
  const q = new Quaternion().fromArray(frame, 4).normalize();
  const camera = q
    .multiply(
      new Quaternion().setFromAxisAngle(
        new Vector3(1, 0, 0),
        (tilt * Math.PI) / 180,
      ),
    )
    .invert();
  const up = new Vector3(0, 1, 0).applyQuaternion(camera);
  const span = Math.tan((fov * Math.PI) / 360);
  const target =
    gate &&
    new Vector3(...gate)
      .sub(new Vector3().fromArray(frame, 1))
      .applyQuaternion(camera);
  return {
    depth: target ? -target.z : null,
    horizon: [up.x * aspect * span, up.y * span, -up.z],
    gate:
      target && target.z < -0.001
        ? [
            -target.x / (target.z * span * aspect),
            -target.y / (target.z * span),
          ]
        : null,
  };
}
export function tiltPreview(canvas, r, frame, second, fov) {
  const c = canvas.getContext("2d");
  c.fillStyle = "#183541";
  c.fillRect(0, 0, 480, 148);
  for (const [n, tilt] of [r.config.tilt, second].entries()) {
    const {
      horizon: [a, b, d],
      gate,
    } = tiltProjection(frame, r.course.points[frame[10]], tilt, fov, 240 / 148);
    c.save();
    c.beginPath();
    c.rect(n * 240, 0, 239, 148);
    c.clip();
    c.translate(120 + n * 240, 74);
    c.strokeStyle = "#4da0bb";
    c.strokeRect(-119, -73, 238, 146);
    c.strokeStyle = "#b8ffe0";
    c.beginPath();
    if (Math.abs(b) > 1e-6) {
      c.moveTo(-120, (74 * (-a + d)) / b);
      c.lineTo(120, (74 * (a + d)) / b);
    } else if (Math.abs(a) > 1e-6) {
      c.moveTo((-120 * d) / a, -74);
      c.lineTo((-120 * d) / a, 74);
    }
    c.stroke();
    const visible = gate && gate.every((x) => Math.abs(x) <= 1);
    if (visible) {
      c.strokeStyle = "#ffa454";
      c.lineWidth = 3;
      c.strokeRect(120 * gate[0] - 9, -74 * gate[1] - 9, 18, 18);
    }
    c.fillStyle = "#fff";
    c.font = "bold 13px sans-serif";
    c.fillText(
      tilt + "° · " + (visible ? "#" + (1 + frame[10]) : "—"),
      -105,
      -51,
    );
    c.restore();
  }
}
export function replayOptions(r) {
  const t = text;
  return `<details id="spectator" class="study"><summary>${t("Камера и кадр", "Camera and framing")}</summary>
    <label>${t("Без тряски и вспышек", "No shake or flashes")}<input type=checkbox id="softReplay" ${optics.comfort ? "checked" : ""}></label>
    <label>${t("Границы экрана 9×16", "Screen guides 9×16")}<input type=checkbox id="portraitReplay" ${optics.portrait ? "checked" : ""}></label>
    <label>${t("Зритель у ворот", "Watch from gate")}<select id="sideline"><option value="-1">${t("Обычный вид", "Default")}</option>${r.course.points
      .slice(0, r.course.lapLength)
      .map(
        (_, i) =>
          `<option value="${i}" ${optics.sidelines === i ? "selected" : ""}>№${i + 1}</option>`,
      )
      .join("")}</select></label>
    <p>${t("Горизонт и центр следующих ворот. Слева исходный наклон. Справа расчёт для того же кадра без искажений.", "Horizon and next gate center. Left is the original tilt. Right is the same frame reprojected without distortion.")}</p>
    <label>° <input id="testTilt" type=range min="-30" max="70" value="35"></label>
    <canvas width=480 height=148 id="tilts" style="position:static;display:block;width:100%;height:auto"></canvas></details>`;
}
function refreshOverlay() {
  const marker = by("portraitGuide"),
    light = by("glareOverlay");
  if (marker) marker.hidden = !optics.portrait;
  if (light) light.style.opacity = String(optics.glare / 100);
}
export function setupReplay(redraw) {
  by("testTilt").oninput = redraw;
  by("sideline").onchange = (e) => (optics.sidelines = +e.target.value);
  by("softReplay").onchange = (e) => (optics.comfort = e.target.checked);
  by("portraitReplay").onchange = (e) => {
    optics.portrait = e.target.checked;
    refreshOverlay();
  };
}
let sizeInfo, resize;
export function clearOptics() {
  optics.comfort = false;
  optics.portrait = false;
  optics.sidelines = -1;
  by("portraitGuide")?.remove();
  by("glareOverlay")?.remove();
  sizeInfo?.remove();
  if (resize) window.removeEventListener("resize", resize);
}
export function beginOptics(fov) {
  for (const [id, style] of [
    [
      "portraitGuide",
      "top:50%;left:50%;width:min(100vw,56.25vh);aspect-ratio:9/16;transform:translate(-50%,-50%);border:2px dashed white;box-shadow:0 0 0 100vmax #0008",
    ],
    [
      "glareOverlay",
      "inset:0;background:radial-gradient(ellipse at 31% 16%, white 1%, #fff8 38%,transparent 75%)",
    ],
  ]) {
    const el = document.createElement("div");
    el.style.cssText =
      "pointer-events:none;position:absolute;z-index:5;" + style;
    el.id = id;
    by("hud").append(el);
  }
  refreshOverlay();
  sizeInfo = document.createElement("small");
  by("hud").append(sizeInfo);
  sizeInfo.style.cssText =
    "position:absolute;top:26%;left:7%;color:white;background:#142e3def;padding:.6rem;pointer-events:none";
  sizeInfo.hidden = true;
  let landscape = innerWidth >= innerHeight;
  resize = () => {
    if (landscape === innerWidth >= innerHeight) return;
    landscape = !landscape;
    // THREE.PerspectiveCamera keeps the vertical FOV unchanged on resize.
    sizeInfo.textContent =
      text("Вертикаль ", "Vertical ") +
      fov +
      "° · Δ 0° · ↔ " +
      Math.round(
        (360 / Math.PI) *
          Math.atan(
            (Math.tan((fov * Math.PI) / 360) * innerWidth) / innerHeight,
          ),
      ) +
      "°";
    sizeInfo.hidden = false;
    const el = sizeInfo;
    setTimeout(() => (el.hidden = true), 5000);
  };
  window.addEventListener("resize", resize);
}
export function preflight({ panel, touch }) {
  const t = text;
  panel(
    t("Приборы перед вылетом", "Instrument preflight"),
    `<p>${t("Оранжевым отмечены пересечения стиков, вырезов и приборов. Значения примерные. Настройки действуют до перезагрузки.", "Orange shows overlapping sticks, insets and gauges. Example readings. Settings last until refresh.")}</p>
  <label>${t("Экранные стики для проверки", "Preview thumbsticks")}<input type=checkbox id="mockJoy" ${touch ? "checked" : ""}></label>
  <label>${t("Доп. вырез сверху, px", "Extra top inset, px")}<input type=range min=0 max=100 value=0 id="mockInset"></label>
  <label>${t("Блики", "Glare")}<input type=range min=0 max=100 id="glare" value="${optics.glare}"></label>
  <label>${t("Ширина рамки FPV, vmin · 0 по умолчанию", "Fixed FPV frame width, vmin · 0 for default")}<input type=range min=0 max=95 id="frameWidth" value="${optics.frame}"></label>
  <label>${t("В крене от 18°", "Bank over 18°")}<select id="bankMode"><option value="all">${t("Всё", "All")}</option><option value="0">km/h</option><option value="1">m</option><option value="2">%</option></select></label>
  <label>${t("Полосы и символы по номеру ворот", "Gate number patterns")}<input type=checkbox id="pattern" ${optics.stripes ? "checked" : ""}></label>
  <label>${t("Маркеры следующего вылета", "Next flight markers")}<select id="markerType"><option value="shapes">▲ ◆ ● ■</option><option value="line">◯ □ △ ◇</option><option value="bars">╱ ╳ ╲ ╋</option></select></label>
  <output id="markerSample"></output>
  <canvas id="instrumentPreview" style="display:block;position:static;width:100%;height:auto;max-height:55vh;object-fit:contain"></canvas>
  <output id="conflicts"></output>`,
    () => window.removeEventListener("resize", paint),
  );
  by("bankMode").value = optics.primary;
  by("markerType").value = optics.marker;
  function paint() {
    const hud = by("hud"),
      canvas = by("instrumentPreview");
    if (!canvas) return;
    const w = (canvas.width = innerWidth),
      h = (canvas.height = innerHeight),
      c = canvas.getContext("2d"),
      joy = by("mockJoy").checked;
    optics.glare = +by("glare").value;
    optics.frame = +by("frameWidth").value;
    optics.stripes = by("pattern").checked;
    optics.marker = by("markerType").value;
    by("markerType").disabled = !optics.stripes;
    by("markerSample").textContent = optics.stripes
      ? [0, 1, 2, 3]
          .map((i) => markers(i) + " 0" + (i + 1) + " " + "▰".repeat(i + 1))
          .join(" · ")
      : "";
    optics.primary = by("bankMode").value;
    // The real HUD owns responsive styles. Measure it invisibly in this task,
    // then restore the original nodes and visibility before the next frame.
    const ids = [
      "pilotTag",
      "objective",
      "timer",
      "telemetry",
      "leftJoy",
      "rightJoy",
    ];
    const old = ids.map((id) => [by(id).hidden, [...by(id).childNodes]]);
    const restore = [hud.hidden, hud.style.visibility];
    hud.hidden = false;
    hud.style.visibility = "hidden";
    const labels = [
      "FPV",
      "№ 1 · 12 m",
      "00:12.34",
      "18 km/h · 12 m · 92%",
      "L",
      "R",
    ];
    const inset = document.createElement("div");
    inset.style.cssText =
      "position:absolute;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    hud.append(inset);
    const css = getComputedStyle(inset),
      bounds = ["Top", "Right", "Bottom", "Left"].map(
        (side) => parseFloat(css["padding" + side]) || 0,
      );
    inset.remove();
    bounds[0] = Math.max(bounds[0], +by("mockInset").value);
    ids.forEach((id, i) => {
      by(id).hidden = i >= 4 && !joy;
      if (i < 4) by(id).textContent = labels[i];
    });
    const rect = ids.map((id) => by(id).getBoundingClientRect());
    ids.forEach((id, i) => {
      by(id).hidden = old[i][0];
      if (i < 4) by(id).replaceChildren(...old[i][1]);
    });
    [hud.hidden, hud.style.visibility] = restore;
    c.fillStyle = "#183641";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#bdd6da";
    c.fillRect(0, 0, w, bounds[0]);
    const alerts = [];
    rect.forEach((v, i) => {
      if (!v.width || !v.height) return;
      const hit =
        i < 4 &&
        (v.left < bounds[3] ||
          v.top < bounds[0] ||
          v.right > w - bounds[1] ||
          v.bottom > h - bounds[2] ||
          rect.some(
            (s, k) =>
              i !== k &&
              s.width &&
              s.left < v.right &&
              s.right > v.left &&
              s.bottom > v.top &&
              s.top < v.bottom,
          ));
      if (hit) alerts.push(labels[i]);
      c.fillStyle = hit ? "#cc590f" : "#35637d";
      c.fillRect(v.x, v.y, v.width, v.height);
      c.fillStyle = "#fff";
      c.font = "bold 16px sans-serif";
      c.fillText(labels[i], v.x + 5, v.y + v.height / 2 + 6);
    });
    const width = (optics.frame * Math.min(w, h)) / 100;
    if (width) {
      c.strokeStyle = "white";
      c.lineWidth = 2;
      c.strokeRect((w - width) / 2, (h - width * 0.7) / 2, width, width * 0.7);
    }
    const gradient = c.createRadialGradient(
      0.31 * w,
      0.16 * h,
      0,
      0.31 * w,
      0.16 * h,
      0.76 * w,
    );
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(1, "#fff0");
    c.globalAlpha = optics.glare / 100;
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    by("conflicts").textContent = alerts.length
      ? "⚠ " + alerts.join(" · ")
      : "✓";
  }
  for (const el of document.querySelectorAll("#content input,#content select"))
    el.addEventListener("input", paint);
  window.addEventListener("resize", paint);
  paint();
}

// The ray and each oriented box are transformed to the same local frame.
export function occluded(a, b, objects = []) {
  return objects.some(([kind, x, z, w, d, h, y, , angle = 0]) => {
    if (kind === "road") return false;
    const project = ([u, v, s]) => [
      (u - x) * Math.cos(angle) - (s - z) * Math.sin(angle),
      v - y - h / 2,
      (u - x) * Math.sin(angle) + (s - z) * Math.cos(angle),
    ];
    const origin = project(a),
      goal = project(b);
    let near = 0,
      far = 1;
    for (const [i, extent] of [w / 2, h / 2, d / 2].entries()) {
      const t = goal[i] - origin[i];
      if (Math.abs(t) < 1e-9) {
        if (Math.abs(origin[i]) > extent) return false;
        continue;
      }
      const first = (-extent - origin[i]) / t,
        last = (extent - origin[i]) / t;
      near = Math.max(near, Math.min(first, last));
      far = Math.min(far, Math.max(first, last));
      if (near > far) return false;
    }
    return far > 0 && near < 1;
  });
}
export function framing(
  r,
  {
    gate = 0,
    motion = null,
    third = [1 / 3, 1 / 3],
    width = 2,
    deadline = 3,
    min = 0.08,
    max = 0.3,
    fov = 90,
    aspect = 16 / 9,
  } = {},
) {
  const shots = [0, 0, 0],
    best = [0, 0, 0],
    takes = [null, null, null],
    trace = [];
  const scaleOf = (width) => (width < min ? 0 : width <= max ? 1 : 2);
  let hidden = null,
    longest = null,
    arc = 0,
    orbit = false,
    steady = 0,
    visible = 0,
    first = null,
    revealed = null,
    barrier = null,
    lift = null,
    previous;
  for (const frame of r.frames) {
    const t = frame[0],
      eye = frame.slice(1, 4),
      target = motion ? motion(t) : r.course.points[gate];
    const { gate: point, depth } = tiltProjection(
      frame,
      target,
      r.config.tilt,
      fov,
      aspect,
    );
    const size =
      depth > 0
        ? width / (2 * depth * aspect * Math.tan((fov * Math.PI) / 360))
        : 0;
    const inFrame = !!point && point.every((v) => Math.abs(v) <= 1);
    const blocked = inFrame && occluded(eye, target, r.course.objects);
    const seen = inFrame && !blocked;
    const bearing = Math.atan2(eye[0] - target[0], eye[2] - target[2]);
    const dt = previous ? t - previous.t : 0;
    let lead = null,
      direction = 0;
    // Check the upper and lower silhouette as well as the centre ray. The
    // exercise starts at the last fully obscured frame before the ascent.
    if (inFrame) {
      const edge = (sign) => [
        target[0],
        target[1] + (sign * width) / 2,
        target[2],
      ];
      const top = occluded(eye, edge(1), r.course.objects);
      const bottom = occluded(eye, edge(-1), r.course.objects);
      const full =
        Math.abs(point[0]) + size <= 1 &&
        Math.abs(point[1]) + size * aspect <= 1;
      if (blocked && top && bottom) barrier = { start: t, height: eye[1] };
      else if (
        !blocked ||
        (!top && Math.abs(point[1] + size * aspect) <= 1) ||
        (!bottom && Math.abs(point[1] - size * aspect) <= 1)
      ) {
        first ??= t;
        if (barrier) barrier.first ??= t;
        if (full && !blocked && !top && !bottom) {
          revealed ??= t;
          if (barrier && eye[1] > barrier.height) {
            lift ??= {
              start: barrier.start,
              first: barrier.first,
              end: t,
              duration: t - barrier.start,
              pass: t - barrier.start <= deadline,
            };
          }
          barrier = null;
        }
      }
    } else barrier = null;
    if (seen) {
      if (previous?.seen && dt > 0) {
        const angle = bearing - previous.bearing;
        arc += Math.atan2(Math.sin(angle), Math.cos(angle));
        orbit ||= Math.abs(arc) >= 2 * Math.PI - 0.00001;
        visible += dt;
        if (size >= min && size <= max) steady += dt;
        const velocity = (point[0] - previous.point[0]) / dt;
        if (Math.abs(velocity) > 0.02) {
          direction = Math.sign(velocity);
          lead = (1 - direction * point[0]) / 2;
        }
        for (let i = 0; i < 3; i++) {
          shots[i] =
            scaleOf(size) === i && scaleOf(previous.size) === i
              ? shots[i] + dt
              : 0;
          if (shots[i] > best[i]) {
            best[i] = shots[i];
            takes[i] = { from: Math.max(0, t - shots[i]), to: t };
          }
        }
      }
      hidden = null;
    } else {
      arc = 0;
      shots.fill(0);
      hidden ??= t;
    }
    if (hidden !== null && (!longest || t - hidden > longest.length))
      longest = { start: hidden, length: t - hidden };
    // A transition at this timestamp closes the entire preceding hidden interval.
    if (seen && previous && !previous.seen) {
      const start = previous.hidden;
      if (!longest || t - start > longest.length)
        longest = { start, length: t - start };
    }
    previous = {
      t,
      seen,
      hidden,
      point,
      bearing,
      lead,
      direction,
      size,
      state: blocked ? "blocked" : seen ? "visible" : "outside",
      offset: seen
        ? Math.hypot(point[0] - third[0], point[1] - third[1])
        : null,
    };
    trace.push(previous);
  }
  return {
    trace,
    first,
    revealed,
    lift,
    longest,
    orbit,
    visible,
    ratio: r.time ? steady / r.time : 0,
    best,
    takes,
  };
}
