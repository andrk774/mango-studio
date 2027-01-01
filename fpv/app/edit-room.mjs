import { cutList, editVtt, importEdit, sourceId } from "./recording.mjs";
import { framing, tiltPreview } from "./optics.mjs";
import { frameIndex } from "./flight-tools.mjs";
import { $, download, close } from "./ui.mjs";

export const editPanel = `<details class="study"><summary>Монтаж и композиция</summary>
<p>В начале каждой строки введите границы в секундах и скорость. Оригинал останется целым.</p>
<textarea id="cuts" rows="4" maxlength="3000"></textarea>
<label>Вопрос перед просмотром<input id="forecast" maxlength=180></label><label>Подсказка<input id="forecastTip" maxlength=180 type=password></label>
<div id="includeMarks"></div><div class="rack"><button id="showCuts">Кадры</button><button id="watchCuts">Смотреть</button><button id="saveCuts">JSON</button><button id="vttCuts">WebVTT</button></div>
<label>Загрузить монтаж<input type=file accept=".json" id="loadCuts"></label>
<div id="contacts"></div><p id="editResult"></p>
<p>Маяк в центре выбранных ворот. Геометрическая оценка 16:9, поле зрения 90°. Учитываются сплошные блоки трассы.</p>
<label>Ворота<input id="framingGate" type=number min=1 value=1></label><label>Трети<select id="third"><option>↗</option><option>↖</option><option>↙</option><option>↘</option></select></label>
<label><input type=checkbox id="movingSubject">Модель двигается вдоль X (±3 м)</label>
<label>Допустимая ширина, % от и до<input id="frameRange" value="8 30"></label><label>Удержание плана, с<input id="shotTime" type=number min=".1" value="1"></label>
<label>Подъём из-за преграды, с<input id="revealTime" type="number" min=".1" step=".1" value="3"></label>
<button id="checkFrame">Оценить кадр</button><output id="frameReport"></output>
<canvas id="thirds" width=320 height=180 style="position:static;width:100%;height:auto"></canvas><div id="jumpShots"></div></details>`;
export function editRoom(r, replay, jump, thumbnail) {
  const out = $("#editResult"),
    cuts = $("#cuts"),
    marks = $("#includeMarks"),
    buttons = $("#contacts");
  const fail = (e) => (out.textContent = e.message);
  cuts.value = (replay.plan?.cuts ?? [{ from: 0, to: r.time, speed: 1 }])
    .map((c) => [c.from, c.to, c.speed].join(" "))
    .join("\n");
  function renderMarks(exclude = []) {
    marks.replaceChildren();
    for (const [i, m] of (r.marks ?? []).entries()) {
      const label = document.createElement("label"),
        check = document.createElement("input");
      check.type = "checkbox";
      check.value = i;
      check.checked = !exclude.includes(i);
      label.append(check, document.createTextNode(m.at + " с · " + m.text));
      marks.append(label);
    }
  }
  renderMarks(replay.omit);
  const excluded = () =>
    [...marks.querySelectorAll("input:not(:checked)")].map((c) => +c.value);
  function list() {
    const segments = cuts.value
      .trim()
      .split("\n")
      .map((line) => {
        const [from, to, speed = 1, ...rest] = line
          .trim()
          .split(/\s+/)
          .map(Number);
        if (rest.length) throw Error("A B ×");
        return { from, to, speed };
      });
    const result = cutList(r, segments, excluded());
    out.textContent =
      result.time.toFixed(2) + " с · " + result.cues.length + " подписей";
    return result;
  }
  function launch(i) {
    const data = list();
    if (!data.cuts[i]) throw Error("Обновите кадры");
    const q = $("#forecast").value;
    if (q) {
      const answer = window.prompt(q + " (Отмена — пропустить)");
      if (answer !== null && !answer.trim()) return;
      if ($("#forecastTip").value) window.alert($("#forecastTip").value);
    }
    replay.plan = data;
    replay.omit = excluded();
    replay.cutIndex = i;
    replay.clip = false;
    replay.contacts = false;
    delete replay.loop;
    delete replay.stop;
    close();
    jump(data.cuts[i].from, true);
  }
  function draw() {
    buttons.replaceChildren();
    list().cuts.forEach((c, i) => {
      const b = document.createElement("button"),
        canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = thumbnail ? 270 : 148;
      canvas.style.cssText =
        "position:static;display:block;width:100%;height:auto";
      if (thumbnail) thumbnail(canvas, c.from);
      else
        tiltPreview(
          canvas,
          r,
          r.frames[frameIndex(r.frames, c.from)],
          r.config.tilt,
          90,
        );
      b.textContent =
        i +
        1 +
        ". " +
        c.start.toFixed(2) +
        " → " +
        c.from +
        " с · " +
        c.speed +
        "×";
      b.append(canvas);
      b.onclick = () => {
        try {
          launch(i);
        } catch (e) {
          fail(e);
        }
      };
      buttons.append(b);
    });
  }
  for (const [id, fn] of Object.entries({
    showCuts: draw,
    watchCuts: () => launch(0),
    saveCuts: async () =>
      download(
        "cuts.json",
        JSON.stringify({
          source: await sourceId(r),
          cuts: list().cuts,
          exclude: excluded(),
        }),
      ),
    vttCuts: () => download("cuts.vtt", editVtt(list())),
  }))
    $("#" + id).onclick = async () => {
      try {
        await fn();
      } catch (e) {
        fail(e);
      }
    };
  $("#loadCuts").onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 30000) throw Error("30 kB");
      const obj = JSON.parse(await file.text()),
        data = await importEdit(r, obj);
      cuts.value = data.cuts
        .map((c) => [c.from, c.to, c.speed].join(" "))
        .join("\n");
      renderMarks(obj.exclude);
      draw();
    } catch (error) {
      fail(error);
    }
  };
  $("#checkFrame").onclick = () => {
    const gate = +$("#framingGate").value - 1,
      goal = r.course.points[gate];
    const [min, max] = $("#frameRange")
      .value.split(/\s+/)
      .map((v) => v / 100);
    if (
      !goal ||
      !(0 <= min && min < max && max <= 1) ||
      !(+$("#shotTime").value > 0)
    )
      return fail(Error("Проверьте ворота и ширину"));
    const third = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ][$("#third").selectedIndex].map((x) => x / 3);
    const deadline = +$("#revealTime").value;
    if (!(deadline > 0)) return fail(Error("Δt > 0"));
    const info = framing(r, {
      gate,
      deadline,
      third,
      min,
      max,
      motion: $("#movingSubject").checked
        ? (t) => [goal[0] + 3 * Math.sin(t), goal[1], goal[2]]
        : null,
    });
    const visible = info.trace.filter((x) => x.seen);
    $("#frameReport").textContent =
      "Видимость " +
      info.visible.toFixed(1) +
      " с · круг " +
      (info.orbit ? "✓" : "×") +
      " · перекрыто кадров " +
      info.trace.filter((r) => r.state === "blocked").length +
      " · ширина в норме " +
      (100 * info.ratio).toFixed(1) +
      "% · среднее смещение " +
      (visible.length
        ? (visible.reduce((s, x) => s + x.offset, 0) / visible.length).toFixed(
            2,
          )
        : "—") +
      " · общий / средний / крупный " +
      info.best
        .map((t) => t.toFixed(1) + (t >= +$("#shotTime").value ? " ✓" : " ×"))
        .join(" / ") +
      " · Подъём " +
      (info.lift
        ? info.lift.duration.toFixed(2) + " с " + (info.lift.pass ? "✓" : "×")
        : "—");
    const ctx = $("#thirds").getContext("2d");
    ctx.fillStyle = "#192e43";
    ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = "#57ebd4";
    for (const {
      point: [x, y],
    } of visible)
      ctx.fillRect(160 * (1 + x), 90 * (1 - y), 2, 2);
    ctx.fillStyle = "#ff9d52";
    ctx.fillRect(160 * (1 + third[0]) - 3, 90 * (1 - third[1]) - 3, 6, 6);
    const sample = visible.findLast((v) => v.lead != null);
    if (sample) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(
        160 * (1 + sample.point[0]),
        90 * (1 - sample.point[1]),
        320 * sample.lead * sample.direction,
        2,
      );
    }
    const buttons = $("#jumpShots");
    buttons.replaceChildren();
    if (
      info.takes.every(
        (take) => take && take.to - take.from >= +$("#shotTime").value,
      )
    ) {
      const join = document.createElement("button");
      join.textContent = "Собрать три плана";
      join.onclick = () => {
        cuts.value = info.takes
          .map((take) => [take.from, take.to, 1].join(" "))
          .join("\n");
        draw();
      };
      buttons.append(join);
    }
    for (const [label, t] of [
      ["Подъём", info.lift?.start],
      ["Появление", info.lift?.first ?? info.first],
      ["Раскрытие", info.lift?.end ?? info.revealed],
      [
        "Дольше всего вне кадра · " + info.longest?.length.toFixed(1) + " с",
        info.longest?.start,
      ],
    ]) {
      if (t == null) continue;
      const b = document.createElement("button");
      b.textContent = label + " · " + t.toFixed(2);
      b.onclick = () => {
        close();
        jump(t);
      };
      buttons.append(b);
    }
  };
}
