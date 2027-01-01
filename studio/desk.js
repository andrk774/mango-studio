// Paper construction and paired review panels. Export only explicit, checked fields.
const StudioDesk = (() => {
  function paper(
    { w, d, h, t },
    flap = 7,
    gap = 5,
    minimum = 3,
    windowW = 20,
    windowH = 10,
    extra = false,
  ) {
    if (
      ![w, d, h, t, flap, gap, minimum, windowW, windowH].every(
        (x) => Number.isFinite(x) && x >= 0,
      ) ||
      !w ||
      !d ||
      !h ||
      !flap ||
      windowW > w ||
      gap + windowH > d
    )
      throw Error("Проверьте размеры окна и корпуса");
    // Central bottom, left/right, front/back and lid. A–G are the seven remaining seams.
    const faces = [
      [0, 0, w, d, "Дно"],
      [-h, 0, h, d, "Л"],
      [w, 0, h, d, "П"],
      [0, -h, w, h, "Зад"],
      [0, d, w, h, "Перед"],
      [0, -h - d, w, d, "Крышка"],
    ];
    const tabs = [
      [-flap, -h, flap, h, "A"],
      [w, -h, flap, h, "B"],
      [-flap, d, flap, h, "C"],
      [w, d, flap, h, "D"],
      [-flap, -h - d, flap, d, "E"],
      [w, -h - d, flap, d, "F"],
      [0, -h - d - flap, w, flap, "G"],
    ];
    if (extra) tabs.push([-h, -flap, h, flap, "A"]);
    const overlap = ([x, y, u, v], [a, b, c, e]) =>
      x < a + c && x + u > a && y < b + e && y + v > b;
    const conflicts = tabs.map(
      (a, i) =>
        tabs.some((b, j) => i !== j && overlap(a, b)) ||
        faces.some((b) => overlap(a, b)),
    );
    const clearance = Math.min(gap, d - gap - windowH, (w - windowW) / 2);
    const weak = windowH * windowW > 0 && clearance < minimum;
    const bad = weak || conflicts.some(Boolean) || w - 2 * t <= 0;
    const area =
      [...faces, ...tabs].reduce((s, [, , a, b]) => s + a * b, 0) -
      windowW * windowH;
    const m = Math.max(flap, h),
      width = w + 2 * m,
      height = 2 * d + 2 * h + flap;
    const orientation =
      width <= 210 && height <= 297
        ? "A4 ↕"
        : width <= 297 && height <= 210
          ? "A4 ↔"
          : "A4 ×";
    const text = (x, y, label) =>
      `<text x="${x}" y="${y}" fill="black" text-anchor="middle" font-size="3">${label}</text>`;
    const rect = ([x, y, u, v, label], fill) =>
      `<rect x="${x}" y="${y}" width="${u}" height="${v}" fill="${fill}" stroke="black" stroke-width=".25"/>${text(x + u / 2, y + v / 2, label)}`;
    const fold = (x, y, u, v, outer = false) =>
      `<path d="M${x} ${y}l${u} ${v}" fill="none" stroke="white" stroke-width=".6"/><path d="M${x} ${y}l${u} ${v}" fill="none" stroke="black" stroke-width=".3" stroke-dasharray="${outer ? "1 1" : "4 1"}"/>${text(x + u / 2 + 2, y + v / 2 + 3, outer ? "−" : "+")}`;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-m} ${-h - d - flap} ${width} ${height}" width="${width}mm" height="${height}mm" style="max-width:100%;height:auto">` +
      faces.map((a) => rect(a, "white")).join("") +
      tabs
        .map((a, i) => rect(a, conflicts[i] ? "#ff837c" : "#e3ecea"))
        .join("") +
      [
        [-h / 2, 3, "A"],
        [w + h / 2, 3, "B"],
        [-h / 2, d - 1, "C"],
        [w + h / 2, d - 1, "D"],
        [-h + 2, d / 2, "E"],
        [w + h - 2, d / 2, "F"],
        [w / 2, d + h - 1, "G"],
      ]
        .map((a) => text(...a))
        .join("") +
      [
        fold(0, 0, 0, d),
        fold(w, 0, 0, d),
        fold(0, 0, w, 0),
        fold(0, d, w, 0),
        fold(0, -h, w, 0),
        fold(0, -h - d, 0, d + h, true),
        fold(w, -h - d, 0, d + h, true),
        fold(0, d, 0, h, true),
        fold(w, d, 0, h, true),
        fold(0, -h - d, w, 0, true),
      ].join("") +
      (windowW * windowH
        ? rect(
            [(w - windowW) / 2, gap, windowW, windowH, "×"],
            weak ? "#ff837c" : "#e1f3ff",
          )
        : "") +
      "</svg>";
    return {
      faces,
      tabs,
      area,
      width,
      height,
      inner: w - 2 * t,
      orientation,
      conflicts,
      weak,
      clearance,
      bad,
      svg,
    };
  }
  function foldPanel() {
    qs("#fitLab").insertAdjacentHTML(
      "afterend",
      `<details id="paper"><summary>Корпус из картона · SVG 1:1</summary>
    <div class="wrap">${["Клапан", "До сгиба", "Минимум", "Окно X", "Окно Y"].map((k, i) => `<label>${k} мм<input data-paper type=number min=0 step=any value="${[7, 5, 3, 20, 10][i]}"></label>`).join("")}
    <label><input type=checkbox id="extraFlap">Добавить второй клапан A</label><label>Шаг <input type=range min=0 max=5 value=0 id="foldStep"></label>
    <label>Задняя надпись °<input id="foldLabel" type=range min=0 max=360 value=0 step=90></label></div>
    <p>+ длинный штрих · внутрь. − короткий · наружу. Совместите буквы A–G. Печать 100% без полей, поворот листа по подсказке.</p>
    <output id="foldStatus"></output><div id="foldSVG"></div><div style="height:230px;perspective:650px;overflow:hidden"><div id="foldScene" style="position:relative;left:50%;top:45%;transform-style:preserve-3d"></div></div>
    <button id="paperSave">SVG</button></details>`,
    );
    let opts;
    function draw() {
      if (!opts) return;
      const save = qs("#paperSave"),
        result = qs("#foldStatus"),
        preview = qs("#foldSVG"),
        scene = qs("#foldScene");
      preview.replaceChildren();
      scene.replaceChildren();
      save.disabled = true;
      try {
        const model = paper(
          opts,
          ...all("[data-paper]").map((el) => el.valueAsNumber),
          qs("#extraFlap").checked,
        );
        const {
          width,
          height,
          inner,
          orientation,
          area,
          bad,
          clearance,
          conflicts,
        } = model;
        result.textContent =
          (bad ? "⚠ " : "✓ ") +
          width +
          "×" +
          height +
          " mm · " +
          orientation +
          " · внутри " +
          inner +
          " мм · " +
          area.toFixed(1) +
          " мм² · зазор " +
          clearance.toFixed(1) +
          " мм" +
          (conflicts.some(Boolean) ? " · перекрытие клапанов" : "");
        preview.innerHTML = model.svg;
        save.disabled = bad;
        save.onclick = () =>
          download(
            "paper.svg",
            model.svg.replace(' style="max-width:100%;height:auto"', ""),
          );
        const step = +qs("#foldStep").value,
          { w, d, h } = opts;
        scene.style.transform =
          "rotateX(45deg) rotateZ(24deg) scale3d(" +
          Array(3)
            .fill(180 / Math.max(width, height))
            .join(",") +
          ") translate3d(" +
          -w / 2 +
          "px," +
          -d / 2 +
          "px,0)";
        let back;
        model.faces.forEach(([x, y, u, v, name], i) => {
          const el = document.createElement("div"),
            label = document.createElement("span");
          label.textContent = name;
          if (i === 3)
            label.style.transform =
              "rotate(" + Number(qs("#foldLabel").value) + "deg)";
          el.append(label);
          el.style.cssText = `position:absolute;transform-style:preserve-3d;box-sizing:border-box;display:grid;place-items:center;border:1px solid #334455;background:#b3d2edab;color:#123;font-size:9px;left:${x}px;top:${i === 5 ? -d : y}px;width:${u}px;height:${v}px;transform-origin:${["center", "right", "left", "bottom", "top", "bottom"][i]};`;
          if (i <= step)
            el.style.transform = [
              "none",
              "rotateY(90deg)",
              "rotateY(-90deg)",
              "rotateX(-90deg)",
              "rotateX(90deg)",
              "rotateX(-90deg)",
            ][i];
          if (i === 3) back = el;
          (i === 5 ? back : scene).append(el);
        });
      } catch (e) {
        result.textContent = e.message;
      }
    }
    qs("#paper").oninput = draw;
    return (o) => {
      opts = o;
      draw();
    };
  }
  function assess(report, reviews) {
    if (
      !report.code ||
      reviews.length !== 2 ||
      reviews.some((r) => r.code !== report.code)
    )
      throw Error("Коды работ не совпадают");
    const scale = reviews[0].scale;
    if (
      !Number.isInteger(scale) ||
      scale < 1 ||
      reviews.some((r) => r.scale !== scale || r.version !== reviews[0].version)
    )
      throw Error("Сначала сопоставьте шкалы и версии");
    const scores = report.steps.map(({ title, value, required }, i) => {
      const pair = reviews.map((r) => r.scores[i]);
      if (
        pair.some(
          (x) => x !== null && (!Number.isFinite(x) || x < 0 || x > scale),
        )
      )
        throw Error("Баллы вне шкалы");
      if (pair.includes(null) && pair[0] !== pair[1])
        throw Error("Согласуйте неприменимые критерии");
      return { title, value, required, step: i + 1, pair };
    });
    const used = scores.filter((s) => s.pair[0] !== null),
      missing = scores
        .filter((s) => s.required && s.pair.some((v) => !v))
        .map((s) => s.title);
    const percent = used.length
      ? (100 * used.reduce((s, r) => s + r.pair[0] + r.pair[1], 0)) /
        (2 * used.length * scale)
      : null;
    return {
      code: report.code,
      scale,
      version: reviews[0].version,
      scores,
      percent,
      missing,
    };
  }
  function agreement(reports) {
    const summary = new Map();
    for (const r of reports)
      for (const {
        title,
        pair: [a, b],
      } of r.scores) {
        if (a === null) continue;
        const k = title + " · " + r.version + " / " + r.scale;
        const row = summary.get(k) ?? { count: 0, matched: 0 };
        row.count++;
        if (a === b) row.matched++;
        summary.set(k, { ...row, rate: (100 * row.matched) / row.count });
      }
    return Object.fromEntries(summary);
  }
  function skills(reports) {
    const summary = new Map();
    for (const r of reports)
      for (const s of r.scores) {
        if (s.pair.includes(null)) continue;
        const key = s.title + " · " + r.version;
        if (!summary.has(key)) summary.set(key, []);
        summary
          .get(key)
          .push({
            code: r.code,
            step: s.step,
            percent: (50 * (s.pair[0] + s.pair[1])) / r.scale,
          });
      }
    return Object.fromEntries(summary);
  }
  function mentors() {
    qs("#answer07").insertAdjacentHTML(
      "beforebegin",
      `<details id="mentors"><summary>Две рецензии · сверка оценок</summary>
     <label>Код отчёта<input id="workCode" maxlength="30" value="DEMO"></label>
     <p>Каждая строка — критерий | наблюдение. Звёздочка отмечает обязательный шаг. В оценках по порядку укажите балл или – для неприменимого задания.</p>
     <textarea id="workSteps" maxlength="6000">*Калибровка|4,9 В при эталоне 5 В
Измерения|Ток 8 мА
Оформление|Единицы указаны</textarea>
     ${[1, 2]
       .map(
         (
           i,
         ) => `<fieldset data-review><legend>Наставник ${i}</legend><label>Код<input value="DEMO" maxlength=30></label>
     <label>Версия<input value="1" maxlength=30></label><label>Шкала<input value=5 type=number min=1 max=100></label>
     <label>Баллы через пробел<input placeholder="4 5 -" maxlength=200></label>
     <label>Внутренняя заметка<textarea maxlength=1200></textarea></label></fieldset>`,
       )
       .join("")}
     <div class="wrap"><button id="checkScores">Проверить и добавить в журнал</button><button id="mentorCopy">Черновик JSON</button><button id="studentCopy">Копия ученика JSON</button></div>
     <div id="assessment"></div><pre id="skills"></pre></details>`,
    );
    const records = new Map(),
      result = qs("#assessment");
    const reference = qs("#workSteps").value;
    for (const id of ["checkScores", "mentorCopy", "studentCopy"])
      bind("#" + id, () => {
        result.replaceChildren();
        try {
          const report = {
            code: qs("#workCode").value.trim(),
            steps: qs("#workSteps")
              .value.trim()
              .split("\n")
              .map((s) => {
                const [name, value] = s.split("|");
                if (!name || !value) throw Error("Критерий | наблюдение");
                return {
                  title: name.replace(/^\*/, ""),
                  value,
                  required: name.startsWith("*"),
                };
              }),
          };
          const reviews = all("[data-review]").map((r) => {
            const [code, version, scale, scores, privateNote] = all(
              "input,textarea",
              r,
            ).map((el) => el.value.trim());
            if (!scores || scores.split(/\s+/).length !== report.steps.length)
              throw Error("По одному баллу на шаг");
            return {
              code,
              version,
              scale: +scale,
              scores: scores
                .split(/\s+/)
                .map((v) => (/^[-–]$/.test(v) ? null : Number(v))),
              privateNote,
            };
          });
          if (id === "mentorCopy")
            return download(
              "draft-review.json",
              JSON.stringify({ report, reviews }, null, 2),
            );
          const assessment = assess(report, reviews);
          if (id === "studentCopy")
            return download("review.json", JSON.stringify(assessment, null, 2));
          records.set(report.code, assessment);
          const demo =
            report.code === "DEMO" &&
            qs("#workSteps").value === reference &&
            assessment.scale === 5;
          for (const s of assessment.scores) {
            const details = document.createElement("details"),
              title = document.createElement("summary");
            title.textContent =
              s.step +
              " · " +
              s.title +
              " · " +
              s.pair.map((v) => v ?? "–").join(" / ") +
              (demo ? " · эталон " + [4, 5, 5][s.step - 1] : "");
            details.append(title, document.createTextNode(s.value));
            result.append(details);
          }
          result.append(
            (assessment.percent == null
              ? "—"
              : assessment.percent.toFixed(1) + "%") +
              (assessment.missing.length
                ? " · незачёт, обязательные шаги " +
                  assessment.missing.join(", ")
                : ""),
          );
          qs("#skills").textContent =
            "Навыки по работам в этой сессии\n" +
            Object.entries(skills(records.values()))
              .map(
                ([title, list]) =>
                  title +
                  " — " +
                  list
                    .map(
                      (r) =>
                        r.code +
                        " №" +
                        r.step +
                        " · " +
                        r.percent.toFixed(1) +
                        "%",
                    )
                    .join(", "),
              )
              .join("\n") +
            "\n\nСовпадения по навыкам в этой сессии\n" +
            Object.entries(agreement(records.values()))
              .map(
                ([k, v]) =>
                  k +
                  " · " +
                  v.matched +
                  "/" +
                  v.count +
                  " · " +
                  v.rate.toFixed(1) +
                  "%",
              )
              .join("\n");
        } catch (e) {
          result.textContent = e.message;
        }
      });
  }
  return { paper, foldPanel, assess, mentors, agreement, skills };
})();
if (typeof module !== "undefined") module.exports = StudioDesk;
