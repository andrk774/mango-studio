// Discrete 9×9 route planner. The time dimension folds after the final reservation.
const GridGames = (() => {
  const moves = [-9, 1, 9, -1, 0];
  function collision(a, b, c, d) {
    return b === d || (a === d && b === c);
  }
  function choices(p, v, t, key) {
    const {
      walls,
      door = -1,
      period = 1,
      open = "1",
      size = 1,
      reserved = [],
    } = p;
    return moves
      .map((d) => v + d)
      .filter((j) => {
        if (
          j < 0 ||
          j >= 81 ||
          Math.abs((j % 9) - (v % 9)) > 1 ||
          (j % 9) + size > 9 ||
          Math.floor(j / 9) + size > 9
        )
          return false;
        for (let a = 0; a < size; a++)
          for (let b = 0; b < size; b++) {
            const c = j + 9 * a + b;
            if (
              walls.has(c) ||
              (c === door && (!key || open[(t + 1) % period] !== "1"))
            )
              return false;
            if (
              reserved.length &&
              collision(
                v,
                c,
                reserved[t] ?? reserved.at(-1),
                reserved[t + 1] ?? reserved.at(-1),
              )
            )
              return false;
          }
        return true;
      });
  }
  function route(p) {
    const { start, goal, period = 1, open = "1", key = -1, reserved = [] } = p;
    if (
      period !== open.length ||
      !/^[01]{1,32}$/.test(open) ||
      reserved.length > 512
    )
      throw Error("Door · 1…32 × 0/1");
    const root = { v: start, t: 0, held: key === -1 || start === key };
    const size = p.size ?? 1;
    if (
      ![1, 2, 3].includes(size) ||
      ![start, goal].every(
        (v) =>
          Number.isInteger(v) &&
          v >= 0 &&
          (v % 9) + size <= 9 &&
          Math.floor(v / 9) + size <= 9,
      )
    )
      return [];
    for (let a = 0; a < size; a++)
      for (let b = 0; b < size; b++) {
        const c = start + 9 * a + b;
        if (
          p.walls.has(c) ||
          reserved[0] === c ||
          (c === p.door && (!root.held || open[0] !== "1"))
        )
          return [];
      }
    const queue = [root],
      seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i],
        { t, v, held } = node;
      if (
        v === goal &&
        !reserved.slice(t).includes(v) &&
        reserved.at(-1) !== v
      ) {
        const path = [];
        for (let cur = node; cur; cur = cur.prev) path.push(cur.v);
        return path.reverse();
      }
      const stamp = [
        v,
        held,
        t < reserved.length ? t : reserved.length + (t % period),
      ].join(",");
      if (seen.has(stamp)) continue;
      seen.add(stamp);
      for (const next of choices(p, v, t, held))
        queue.push({
          v: next,
          t: t + 1,
          held: held || next === key,
          prev: node,
        });
    }
    return [];
  }
  function planner(walls, home, goal) {
    qs("#stats3d").insertAdjacentHTML(
      "afterend",
      `<details id="gridRoute"><summary>Дверь, ключ и два маршрута</summary>
    <p>Клетки 0…80 слева направо. Один такт на шаг или ожидание. 1 открывает дверь, 0 закрывает. −1 отключает ключ. Для пары тележек размером 1×1 маршрут первой имеет приоритет.</p>
    <p>Укажите верхний левый угол тележки. Весь квадрат должен поместиться на поле.</p>
    <div class="wrap"><label>Старт<input type="number" min="0" max="80" id="cartStart" value="${home}"></label>
    <label>Цель<input type="number" min="0" max="80" id="cartGoal" value="${goal}"></label><label>Дверь<input type="number" id="doorCell" value="40"></label><label>Период с такта 0<input id="doorTimes" maxlength="32" value="0011"></label>
    <label>Ключ<input type="number" id="routeKey" value="-1"></label><label>Сторона тележки<input type="number" min="1" max="3" id="routeSize" value="1"></label>
    <label>Задача · добавьте две стены за N тактов<input type="number" id="routeTarget" min="1" value="15"></label></div>
    <button id="findRoute">Рассчитать A и встречную B</button><button id="runRoute" disabled>Следующий такт</button>
    <pre id="routeReport"></pre></details>`,
    );
    const panel = qs("#gridRoute"),
      output = qs("#routeReport"),
      next = qs("#runRoute"),
      old = new Set(walls);
    const reset = () => {
      next.disabled = true;
      output.textContent = "Поле изменилось. Пересчитайте путь.";
    };
    panel.oninput = reset;
    bind("#findRoute", () => {
      reset();
      const open = qs("#doorTimes").value,
        door = +qs("#doorCell").value,
        key = +qs("#routeKey").value,
        size = +qs("#routeSize").value;
      try {
        if (![1, 2, 3].includes(size)) throw Error("1…3");
        const config = {
          walls,
          start: qs("#cartStart").valueAsNumber,
          goal: qs("#cartGoal").valueAsNumber,
          open,
          period: open.length,
          door,
          key,
          size,
        };
        const a = route(config),
          b =
            size === 1 && a.length
              ? route({
                  ...config,
                  start: config.goal,
                  goal: config.start,
                  reserved: a,
                })
              : [];
        const alternative = route({
          ...config,
          walls: new Set([...walls, door]),
        });
        const describe = (path) =>
          path.length
            ? path.filter((n, i) => i && n !== path[i - 1]).length +
              " шагов · " +
              (path.length - 1) +
              " тактов · " +
              path.join(" ")
            : "×";
        const solved =
          a.length &&
          a.length - 1 === +qs("#routeTarget").value &&
          walls.size === old.size + 2 &&
          [...old].every((k) => walls.has(k));
        const report =
          "A " +
          describe(a) +
          "\nБез двери " +
          describe(alternative) +
          "\nB " +
          describe(b) +
          (solved ? "\n✓" : "");
        let t = 0;
        const show = () => {
          const v = a[Math.min(t, a.length - 1)],
            held = key === -1 || a.slice(0, t + 1).includes(key);
          const arrows = a.length
            ? choices(config, v, t, held)
                .map((w) => "↑→↓←·"[moves.indexOf(w - v)])
                .join("")
            : "";
          output.textContent =
            report +
            "\n" +
            t +
            " · A " +
            (v ?? "—") +
            " " +
            arrows +
            " B " +
            (b[t] ?? b.at(-1) ?? "—");
          next.disabled = ++t >= Math.max(a.length, b.length);
        };
        next.onclick = show;
        show();
      } catch (e) {
        output.textContent = e.message;
      }
    });
    return reset;
  }

  // Directions run clockwise from north. Colour filters use three independent bits.
  function beam(grid, start = [0, 1, 7]) {
    const rows = grid.length,
      n = grid[0].length,
      targets = new Set(),
      path = [],
      cycles = [],
      visited = new Set();
    const queue = [{ state: start, trail: new Set() }];
    while (queue.length) {
      const {
        state: [at, d, mask],
        trail,
      } = queue.pop();
      const token = [at, d, mask].join("/");
      if (trail.has(token)) {
        cycles.push(token);
        continue;
      }
      if (visited.has(token)) continue;
      visited.add(token);
      const row = Math.floor(at / n),
        col = at % n,
        tile = grid[row][col];
      path.push({ at, d, mask });
      if (tile === "#") continue;
      if (tile === "*" || "rgb".includes(tile)) {
        if (tile === "*" || mask === 1 << "rgb".indexOf(tile)) targets.add(at);
        continue;
      }
      const out = "RGB".includes(tile)
        ? mask & (1 << "RGB".indexOf(tile))
        : mask;
      if (!out) continue;
      let directions = [d];
      if (tile === "/" || tile === "S") directions = [d ^ 1];
      if (tile === "\\" || tile === "Z") directions = [d ^ 3];
      if (tile === "+") directions = [(d + 1) % 4, (d + 3) % 4];
      const history = new Set(trail);
      history.add(token);
      for (const dir of directions) {
        const x = col + [0, 1, 0, -1][dir],
          y = row + [-1, 0, 1, 0][dir];
        if (x >= 0 && x < n && y >= 0 && y < rows)
          queue.push({ state: [y * n + x, dir, out], trail: history });
      }
    }
    return { targets: [...targets], cycles, path };
  }
  function mirrors() {
    qs("#mazeScore").insertAdjacentHTML(
      "afterend",
      `<details><summary>Оптика · зеркала</summary>
    <p>Луч входит слева в первую клетку. Поверните зеркала до попадания во все цели ✳. S и Z — закреплённые / и \\, + разделяет луч, RGB — фильтры, rgb — цели одного цвета. Измените карту и нажмите «Заново».</p>
    <textarea id="lightLevel" rows="5" maxlength="132">..../..
.......
.......
....+..
.......</textarea>
    <label>Лимит поворотов<input id="lightBudget" type="number" value="3" min="0" max="99"></label>
    <div class="wrap"><button id="lightReset">Заново</button><button id="lightStep">Шаг</button><button id="lightAll">Показать путь сразу</button></div>
    <div id="lightGrid" style="display:grid;max-width:380px"></div><output id="lightScore"></output></details>`,
    );
    const board = qs("#lightGrid"),
      out = qs("#lightScore"),
      level = qs("#lightLevel");
    level.value = "..../..\n.......\n.......\n.*..+.*\n.......";
    let grid, limit, step;
    function paint() {
      if (!grid) return;
      const { path, targets, cycles } = beam(grid);
      const visible = path.slice(0, step),
        last = visible.at(-1);
      const cells = grid.flat(),
        total = cells.filter((x) => "*rgb".includes(x)).length;
      board.style.gridTemplateColumns = "repeat(" + grid[0].length + ",1fr)";
      board.replaceChildren();
      cells.forEach((tile, i) => {
        const turn = ["/", "\\"].includes(tile),
          el = document.createElement(turn ? "button" : "span");
        const r = visible.findLast((r) => r.at === i);
        el.textContent =
          tile === "."
            ? r
              ? "↑→↓←"[r.d]
              : "·"
            : tile === "S"
              ? "/"
              : tile === "Z"
                ? "\\"
                : tile;
        el.style.cssText =
          "min-width:0;min-height:32px;padding:3px;text-align:center;" +
          (r ? "background:#c2f1a6;color:#112d39;" : "");
        if (turn) {
          el.disabled = limit <= 0;
          el.onclick = () => {
            limit--;
            grid[Math.floor(i / grid[0].length)][i % grid[0].length] =
              tile === "/" ? "\\" : "/";
            step = Infinity;
            paint();
          };
        }
        board.append(el);
      });
      const hit = targets.filter((k) => visible.some((r) => r.at === k)).length;
      out.textContent =
        "↻ " +
        limit +
        " · " +
        hit +
        "/" +
        total +
        (hit === total && total ? " ✓" : "") +
        (cycles.length && visible.length === path.length
          ? " · цикл " + cycles.length
          : "") +
        (last
          ? " · #" +
            last.at +
            " " +
            "↑→↓←"[last.d] +
            " " +
            "RGB"
              .split("")
              .filter((v, i) => last.mask & (1 << i))
              .join("")
          : "");
    }
    function restart() {
      const rows = level.value.trim().split(/\n/);
      if (
        rows.length > 11 ||
        rows.some(
          (r) =>
            r.length !== rows[0].length ||
            !/^[.SZRGB*+rgb#\/\\]{1,11}$/.test(r),
        ) ||
        !qs("#lightBudget").checkValidity()
      ) {
        out.textContent = "Проверьте карту до 11×11 и лимит";
        return;
      }
      grid = rows.map((r) => [...r]);
      limit = +qs("#lightBudget").value;
      step = Infinity;
      paint();
    }
    bind("#lightReset", restart);
    bind("#lightStep", () => {
      step = Number.isFinite(step) ? step + 1 : 1;
      paint();
    });
    bind("#lightAll", () => {
      step = Infinity;
      paint();
    });
    restart();
  }
  return { collision, choices, route, planner, beam, mirrors };
})();
if (typeof module !== "undefined") module.exports = GridGames;
