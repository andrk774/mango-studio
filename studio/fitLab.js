// Fit checks use the dimensions of the open enclosure, in millimetres.
// Each exercise states its projection. Only separate parts have STL buttons.
const FitLab = (() => {
  const overlaps = (a, b) =>
    a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const plan = (b) => [b[0], b[1], b[3], b[4]];
  const fmt = (n) => Number(n.toFixed(2));
  const green = "#5cd2ad",
    blue = "#69acdf",
    gold = "#ffc95e",
    red = "#ff8b75";
  const sources = (t) => {
    const specs = {};
    const add = (id, title, fields, run) =>
      (specs[id] = { title, fields, run });
    add(
      "push",
      t("Ход кнопки · разрез", "Button travel · section"),
      [
        [t("Толкатель", "Plunger"), 7],
        [t("Ход", "Travel"), 2],
        [t("Запас возврата", "Release gap"), 0.4],
        [t("Нажатие, %", "Press, %"), 50, 0, 100, "range"],
      ],
      ({ w, h, t: wall }, model, [length, travel, gap, press]) => {
        const top = model.view[5],
          space = h - top - gap - length;
        const y = h - gap - length - (travel * press) / 100;
        return {
          height: h + wall,
          bad: space < travel,
          info: "Δ = " + fmt(space - travel) + " mm",
          boxes: [
            [0, h, w, h + wall, blue],
            [model.view[0], model.view[2], model.view[3], top, green],
            [w / 2 - 3, y, w / 2 + 3, y + length, space < travel ? red : gold],
          ],
        };
      },
    );
    add(
      "cell",
      t("Извлечение батареи вверх", "Lift-out battery"),
      [
        ["X", 44],
        ["Y", 5],
        [t("Длина", "Length"), 45],
        [t("Ширина", "Width"), 10],
        [t("Высота", "Height"), 10],
      ],
      ({ w, d, t: wall, h }, m, [x, y, l, b, k]) => {
        const cell = [x - l / 2, y, x + l / 2, y + b],
          hits = [m.view, ...m.posts].filter((v) => overlaps(plan(v), cell));
        const bad =
          !!hits.length ||
          y < wall ||
          y + b > d - wall ||
          x - l / 2 < wall ||
          x + l / 2 > w - wall ||
          k + wall > h;
        return {
          bad,
          info:
            t(
              "Со снятой крышкой, препятствий · ",
              "Lid removed, obstructions · ",
            ) + hits.length,
          boxes: [...board(m), [...cell, bad ? red : gold]],
        };
      },
    );
    add(
      "feet",
      t("Съёмные ножки", "Removable feet"),
      [
        [t("Высота", "Height"), 8, 1, 80],
        [t("Ширина", "Width"), 9, 2, 40],
        [t("Штекер снизу", "Bottom plug"), 6, 0, 100],
      ],
      ({ w, d, h }, m, [lift, l, plug]) => {
        const bad = lift < plug || l * 2 + 2 >= Math.min(w, d);
        return {
          bad,
          height: h + lift + plug,
          info:
            "Δ = " +
            fmt(lift - plug) +
            " mm · " +
            t(
              "Отдельная ножка под наклейку, 4 шт.",
              "Separate adhesive foot, print four.",
            ),
          boxes: [
            [0, lift + plug, w, lift + plug + h, blue],
            [0, plug, l, plug + lift, gold],
            [w - l, plug, w, plug + lift, gold],
            [w / 2 - 2, lift, w / 2 + 2, lift + plug, bad ? red : green],
          ],
          part: { add: [[0, 0, 0, l, l, lift]], cut: [] },
        };
      },
    );
    add(
      "balance",
      t("Центр масс и опоры", "Centre of mass"),
      [
        [t("Отступ опор", "Foot inset"), 10],
        [t("Корпус, г", "Housing g"), 80, 1, 5000],
        [t("Груз, г", "Load g"), 100, 1, 5000],
        ["X", 20, -400],
        ["Y", 32, -400],
      ],
      ({ w, d }, m, [i, weight, load, x, y]) => {
        const a = ((w / 2) * weight + x * load) / (weight + load),
          b = ((d / 2) * weight + y * load) / (weight + load);
        const margin = Math.min(a - i, b - i, w - i - a, d - i - b);
        return {
          bad: margin <= 0,
          info: "XY " + fmt(a) + " / " + fmt(b) + " · Δ " + fmt(margin) + " mm",
          boxes: [
            [i, i, w - i, d - i, blue],
            [a - 1.5, b - 1.5, a + 1.5, b + 1.5, margin <= 0 ? red : gold],
          ],
        };
      },
    );
    add(
      "rail",
      t("Профиль DIN TH35", "DIN TH35 profile"),
      [
        [t("Профиль", "Profile"), [7.5, 15]],
        [t("Зазор по высоте", "Vertical clearance"), 0.4, 0, 2],
        [t("За корпусом", "Rear space"), 12, 0, 200],
      ],
      ({ w, d, t: wall }, m, [height, gap, space]) => {
        const depth = height + gap + wall,
          r = 35 + 2 * gap,
          total = r + 2 * wall;
        return {
          bad: total > d || depth > space || w < 20,
          width: total,
          height: depth,
          info:
            "TH35 × " +
            height +
            " · " +
            fmt(total) +
            " × " +
            fmt(depth) +
            " mm · " +
            t(
              "Пробная направляющая без защёлки",
              "Sliding trial bracket without latch",
            ),
          boxes: [
            [0, 0, total, wall, blue],
            [0, wall, wall, depth, blue],
            [total - wall, wall, total, depth, blue],
            [wall + gap, depth - 1, total - wall - gap, depth, gold],
          ],
          part: {
            add: [[0, 0, 0, 20, total, depth]],
            cut: [[0, wall, wall, 20, total - wall, depth]],
          },
        };
      },
    );
    add(
      "sd",
      t("Доступ к SD · сверху", "SD access · plan"),
      [
        [t("Извлечение, %", "Eject %"), 50, 0, 100, "range"],
        [t("Длина карты", "Card length"), 15],
        [t("Ход нажатия", "Push travel"), 1.5],
        [t("Перед панелью", "Front clearance"), 25],
      ],
      ({ portNames, w, d, t: wall }, m, [p, l, stroke, free]) => {
        const face = m.faces[portNames.indexOf("SD")];
        if (!face)
          throw Error(t("Включите SD в вырезах", "Enable the SD opening"));
        const x = (face[0] + face[3]) / 2;
        const pos =
          p < 20 ? (stroke * p) / 20 : stroke - ((l + stroke) * (p - 20)) / 80;
        const bad =
          wall + l + stroke > d - wall ||
          free < l ||
          face[3] - face[0] < 11 ||
          m.posts.some((b) =>
            overlaps([x - 5.5, 0, x + 5.5, l + stroke], plan(b)),
          );
        return {
          bad,
          height: d + l,
          info:
            "SD · " +
            fmt(pos) +
            " mm · " +
            t("Упрощённая проверка по стойкам", "Simplified post clearance"),
          boxes: [
            ...board(m).map(([x, y, u, v, c]) => [x, y + l, u, v + l, c]),
            [x - 5.5, l + pos, x + 5.5, 2 * l + pos, bad ? red : gold],
          ],
        };
      },
    );
    add(
      "antenna",
      t("Зона антенны · по паспорту", "Antenna clear zone"),
      [
        [t("Внутрь платы", "Inside PCB"), 4],
        [t("За краем", "Beyond board"), 8],
        [t("Ширина зоны", "Width"), 16],
        [t("Деталь X", "Part X"), 20],
        [t("Деталь Y", "Part Y"), 22],
        [t("Сторона детали", "Part size"), 5],
      ],
      ({ w, d, board: pcb }, m, [inside, outside, width, x, y, k]) => {
        const v = m.view,
          zone = [
            v[0] - outside,
            (v[1] + v[4] - width) / 2,
            v[0] + inside,
            (v[1] + v[4] + width) / 2,
          ],
          part = [x, y, x + k, y + k],
          posts = m.posts.filter((b) => overlaps(plan(b), zone)),
          conflict = overlaps(zone, part);
        const bad =
          posts.length > 0 ||
          conflict ||
          zone[0] < 0 ||
          zone[1] < 0 ||
          zone[3] > d;
        return {
          bad,
          info:
            pcb +
            " · " +
            t(
              "Допущение, антенна слева. Стойки ",
              "Assumes antenna at left. Posts ",
            ) +
            posts.length +
            " · " +
            t("деталь ", "part ") +
            (conflict ? "×" : "✓"),
          boxes: [
            ...board(m),
            [...zone, gold + "b0"],
            ...posts.map((b) => [...plan(b), red]),
            [...part, conflict ? red : blue],
          ],
        };
      },
    );
    add(
      "key",
      t("Ориентация крышки", "Lid orientation"),
      [
        [t("Штифт X, %", "Pin X %"), 24, 1, 99],
        [t("Сторона", "Size"), 4],
        ["°", [0, 180]],
      ],
      ({ w, d, gap }, m, [fraction, k, angle]) => {
        const x = (w * fraction) / 100,
          c = angle ? w - x : x,
          bad =
            Math.abs(c - x) > gap || k / 2 + gap >= Math.min(x, w - x, d / 2);
        return {
          bad,
          info: bad
            ? t("Штифт не войдёт", "Pin blocked")
            : t("Штифт входит в паз", "Pin fits"),
          boxes: [
            [
              x - k / 2 - gap,
              d / 2 - k / 2 - gap,
              x + k / 2 + gap,
              d / 2 + k / 2 + gap,
              blue,
            ],
            [
              c - k / 2,
              d / 2 - k / 2,
              c + k / 2,
              d / 2 + k / 2,
              bad ? red : gold,
            ],
          ],
        };
      },
    );
    add(
      "hinge",
      t("Петля · сечение", "Hinge section"),
      [
        [t("До стены сзади", "Rear clearance"), 12],
        [t("До полки сверху", "Overhead"), 70],
        ["°", 100, 0, 180, "range"],
      ],
      ({ d, h, t: wall }, m, [rear, above, angle]) => {
        const sweep = (deg) => {
          const a = (deg * Math.PI) / 180;
          return [d + d * Math.cos(a), h + d * Math.sin(a)];
        };
        const hit = Array.from({ length: 181 }, (_, i) => i).find((i) => {
          const [x, y] = sweep(i);
          return x < d - rear || y > h + above;
        });
        return {
          bad: hit != null && angle >= hit,
          info:
            t(
              "Первое касание по кромке, шаг 1° · ",
              "First edge collision, 1° steps · ",
            ) + (hit == null ? "—" : hit + "°"),
          width: d * 2,
          height: h + d + wall,
          boxes: [
            [d, 0, 2 * d, h, blue],
            [d - rear - 1, 0, d - rear, h + d, red],
            [0, h + above, 2 * d, h + above + 1, red],
          ],
          line: [d, h, ...sweep(angle)],
        };
      },
    );
    add(
      "insert",
      t("Сменная рамка дисплея", "Display insert"),
      [
        ["LCD", ["SSD1306", "ST7789"]],
        [t("Ширина фланца", "Flange"), 2, 1, 8],
      ],
      ({ windowW: w, windowD: d, t: wall, gap }, m, [screen, rim]) => {
        const [x, y] = screen === "SSD1306" ? [22, 11] : [49, 37];
        const W = w + 2 * rim,
          D = d + 2 * rim,
          edge = ([a, b]) => [
            (W - a) / 2,
            (D - b) / 2,
            (W + a) / 2,
            (D + b) / 2,
          ];
        const hole = edge([x + 2 * gap, y + 2 * gap]),
          bad = x + 2 * gap + 2 > w || y + 2 * gap + 2 > d;
        return {
          bad,
          width: W,
          height: D,
          info: bad
            ? t(
                "Задайте общее окно не менее 54 × 42 мм",
                "Set a common opening of at least 54 × 42 mm",
              )
            : screen + " · " + fmt(W) + " × " + fmt(D) + " mm",
          boxes: [
            [0, 0, W, D, blue],
            [...edge([w, d]), green],
            [...hole, "#0d283b"],
          ],
          part: {
            add: [
              [0, 0, 0, W, D, wall],
              [rim, rim, wall, W - rim, D - rim, 2 * wall],
            ],
            cut: [[hole[0], hole[1], 0, hole[2], hole[3], 2 * wall]],
          },
        };
      },
    );
    return specs;
  };
  function board(m) {
    return [
      [...plan(m.view), green],
      ...m.posts.map((v) => [...plan(v), gold]),
    ];
  }
  function mount(print) {
    const cases = sources(tr);
    qs("#caseFit").insertAdjacentHTML(
      "afterend",
      `<details id="fitLab"><summary>${tr("Монтаж и посадка", "Mechanical fit")}</summary>
    <p>${tr("Габариты из открытого корпуса. Упрощённые проекции, зазоры уточняйте на образце. Лоток и крышка остаются исходными.", "Open enclosure dimensions. Simplified projections, verify fit on a sample. Tray and lid remain unchanged.")}</p>
    <select id="fitTopic" aria-label="Fit">${Object.entries(cases)
      .map(([k, v]) => `<option value="${k}">${v.title}</option>`)
      .join("")}</select>
    <div class="dual" id="fitInputs"></div><canvas id="fitDiagram" width="520" height="250"></canvas><output id="fitStatus"></output>
    ${button("fitPart", tr("Отдельная деталь STL", "Separate part STL"))}</details>`,
    );
    const picker = qs("#fitTopic"),
      box = qs("#fitInputs"),
      out = qs("#fitStatus"),
      save = qs("#fitPart"),
      c = qs("#fitDiagram").getContext("2d");
    let o, m;
    function show() {
      c.fillStyle = "#102a3a";
      c.fillRect(0, 0, 520, 250);
      save.hidden = true;
      save.disabled = true;
      save.onclick = null;
      if (!m) {
        out.textContent = "—";
        return;
      }
      const spec = cases[picker.value];
      try {
        const values = all("input,select", box).map((el, j) => {
          if (el.tagName === "SELECT")
            return spec.fields[j][1][el.selectedIndex];
          if (!el.checkValidity())
            throw Error(spec.fields[j][0] + " · " + el.min + "…" + el.max);
          return el.valueAsNumber;
        });
        const {
          width = o.w,
          height = o.d,
          boxes,
          bad,
          info,
          line,
          part,
        } = spec.run(o, m, values);
        const k = Math.min(480 / width, 220 / height),
          dx = 260 - (width * k) / 2,
          dy = 125 + (height * k) / 2;
        c.strokeStyle = "#fff";
        c.lineWidth = 1;
        c.strokeRect(dx, dy - height * k, width * k, height * k);
        for (const [x, y, u, v, col] of boxes) {
          c.fillStyle = col;
          c.fillRect(dx + x * k, dy - v * k, (u - x) * k, (v - y) * k);
        }
        if (line) {
          const [x, y, u, v] = line;
          c.beginPath();
          c.moveTo(dx + x * k, dy - y * k);
          c.lineTo(dx + u * k, dy - v * k);
          c.strokeStyle = bad ? red : gold;
          c.lineWidth = 4;
          c.stroke();
        }
        out.textContent = (bad ? "⚠ " : "✓ ") + info;
        if (part && !bad) {
          save.hidden = false;
          save.disabled = false;
          save.onclick = print(part, "mango-" + picker.value + ".stl");
        }
      } catch (err) {
        out.textContent = "× " + err.message;
      }
    }
    function load() {
      box.innerHTML = cases[picker.value].fields
        .map(
          ([label, v, min = 0, max = 300, type]) =>
            `<label>${label}${Array.isArray(v) ? "<select>" + v.map((x) => "<option>" + x + "</option>").join("") + "</select>" : `<input type="${type || "number"}" required value="${v}" min="${min}" max="${max}" step="${type ? 1 : "any"}">`}</label>`,
        )
        .join("");
      show();
    }
    picker.onchange = load;
    box.oninput = show;
    load();
    return (opts, model) => {
      o = opts;
      m = model;
      show();
    };
  }
  return { sources, mount };
})();
if (typeof module !== "undefined") module.exports = FitLab;
