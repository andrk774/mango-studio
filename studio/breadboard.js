// Ideal low-voltage DC model. First contract conductors, then solve only
// connected resistive components with a known potential. No guessed ground
// for an isolated component. Capacitors are open at steady state.
const Breadboard = (() => {
  const columns = "PNABCDEFGHIJ",
    rows = 30,
    pitch = 2.54;
  const holes = Array.from({ length: rows }, (_, i) =>
    Array.from(columns, (c) => c + (i + 1)),
  ).flat();
  const xy = (hole) => {
    if (!holes.includes(hole)) throw Error("A1…J30 / P1…N30 · " + hole);
    const i = columns.indexOf(hole[0]);
    return [i + (i >= 2 ? 1 : 0) + (i >= 7 ? 2 : 0), Number(hole.slice(1)) - 1];
  };
  const distance = (a, b, spare = 0) => {
    const [x, y] = xy(a),
      [u, v] = xy(b);
    return Math.round((Math.hypot(x - u, y - v) * pitch + spare) * 100) / 100;
  };
  function parse(text) {
    if (text.length > 8000) throw Error("≤ 8000");
    return text
      .toUpperCase()
      .trim()
      .split(/\r?\n/)
      .filter((x) => x.trim())
      .map((line, i) => {
        const [kind, a, b, value, power, ...extra] = line.trim().split(/\s+/);
        if (
          !["W", "R", "C", "B"].includes(kind) ||
          extra.length ||
          (kind !== "R" && (value || power)) ||
          (kind === "R" &&
            ![+value, +(power ?? 0.25)].every((n) => n >= 0.001 && n <= 1e9)) ||
          (kind === "B" && !["0", "90"].includes(b))
        )
          throw Error("#" + (i + 1) + " · " + line);
        xy(a);
        if (kind === "B") {
          const row = +a.slice(1);
          if (a[0] !== "E" || row > 27) throw Error("B E1…E27 0/90");
          const pins = [a, "F" + row, "F" + (row + 3), "E" + (row + 3)];
          if (b === "90") pins.push(pins.shift());
          return { kind, line, pins };
        }
        xy(b);
        return { kind, line, pins: [a, b], r: +value, power: +(power ?? 0.25) };
      });
  }
  function solve(nodes, branches, fixed) {
    // Flood out from voltage sources to eliminate floating islands.
    const known = new Map(fixed),
      active = new Set(fixed.keys());
    for (let old = -1; old !== active.size; ) {
      old = active.size;
      for (const [a, b] of branches)
        if (active.has(a) || active.has(b)) {
          active.add(a);
          active.add(b);
        }
    }
    const vars = nodes.filter((n) => active.has(n) && !fixed.has(n));
    const len = vars.length,
      matrix = vars.map(() => new Float64Array(len + 1));
    for (const [a, b, r] of branches) {
      if (a === b) continue;
      for (const [u, v] of [
        [a, b],
        [b, a],
      ]) {
        const i = vars.indexOf(u);
        if (i < 0) continue;
        matrix[i][i] += 1 / r;
        if (fixed.has(v)) matrix[i][len] += fixed.get(v) / r;
        else matrix[i][vars.indexOf(v)] -= 1 / r;
      }
    }
    // Grounded passive networks have positive-definite conductance matrices.
    for (let i = 0; i < len; i++) {
      const row = matrix[i],
        pivot = row[i];
      if (!(pivot > 0)) throw Error("DC · singular");
      for (let j = i; j <= len; j++) row[j] /= pivot;
      for (let k = 0; k < len; k++)
        if (k !== i) {
          const f = matrix[k][i];
          for (let j = i; j <= len; j++) matrix[k][j] -= f * row[j];
        }
    }
    vars.forEach((n, i) => known.set(n, matrix[i][len]));
    return known;
  }
  function inspect(text, options = {}) {
    const {
      split = true,
      volts = 3,
      usb = "",
      isolated = false,
      ref = "N1",
      margin = 0,
      flow = [],
      meter = null,
    } = options;
    if (!(volts > 0 && volts <= 24 && margin >= 0 && margin <= 1000))
      throw Error("DC · 0…24 V / %");
    const parts = parse(text),
      parent = new Map(holes.map((h) => [h, h]));
    const net = (h) => {
      if (!parent.has(h)) throw Error("A1…J30 / P1…N30 · " + h);
      while (parent.get(h) !== h) h = parent.get(h);
      return h;
    };
    const join = (a, b) => parent.set(net(b), net(a));
    holes.forEach((h) => {
      const i = columns.indexOf(h[0]),
        row = h.slice(1);
      join(
        i < 2
          ? h[0] + (split && +row > 15 ? 16 : 1)
          : (i < 7 ? "A" : "F") + row,
        h,
      );
    });
    for (const {
      kind,
      pins: [a, b, c, d],
    } of parts) {
      if (kind === "W" || kind === "B") join(a, b);
      if (kind === "B") join(c, d);
    }
    const nodes = [...new Set(holes.map(net))];
    const shorts = new Set(),
      issues = [],
      supply = net("P1"),
      gnd = net("N1");
    const fixed = new Map([
      [supply, volts],
      [gnd, 0],
    ]);
    if (supply === gnd) {
      shorts.add(gnd);
      issues.push("STOP · P1 (+) ↔ N1 (GND)");
    }
    if (usb && !isolated) {
      const backfeed = net(usb);
      if (fixed.has(backfeed)) {
        issues.push(
          "STOP · USB 5 V (" +
            usb +
            ") ↔ " +
            (backfeed === supply ? "EXT + (P1)" : "GND (N1)"),
        );
        shorts.add(backfeed);
      } else fixed.set(backfeed, 5);
    }
    const branches = parts
      .filter((p) => p.kind === "R")
      .map(({ pins: [a, b], r }) => [net(a), net(b), r]);
    let blocked = "",
      series = null;
    if (meter) {
      const { a, b, mode, jack, r } = meter;
      if ((mode === "A") !== (jack === "A"))
        blocked = "STOP · COM + " + (mode === "A" ? "A" : "V/Ω");
      else if (mode === "A") {
        // A valid series insertion requires a single lifted resistor lead.
        // Model the ideal meter in the gap between that lead and a supply.
        const lead = net(a),
          supplyPin = net(b);
        const matches = branches.filter(([x, y]) => x === lead || y === lead);
        if (
          !fixed.has(supplyPin) ||
          fixed.has(lead) ||
          matches.length !== 1 ||
          matches[0][0] === matches[0][1]
        )
          blocked = "STOP · A ∥";
        else {
          fixed.set(lead, fixed.get(supplyPin));
          const [x, y, r] = matches[0];
          series = { lead, other: lead === x ? y : x, r };
        }
      } else if (mode === "V") {
        if (!(r > 0 && r <= 1e12)) throw Error("Ω · 0…10¹²");
        branches.push([net(a), net(b), r]);
      }
    }
    if (blocked) issues.push(blocked);
    const potential =
      shorts.size || blocked ? new Map() : solve(nodes, branches, fixed);
    const voltage = (h, base = ref) =>
      potential.get(net(h)) - potential.get(net(base));
    net(ref);
    for (const part of parts) {
      const [a, b] = part.pins,
        u = voltage(a, b);
      if (part.pins.some((pin) => shorts.has(net(pin)))) part.bad = true;
      if (part.kind === "R" && Number.isFinite(u)) {
        part.watts = (u * u) / part.r;
        if (part.watts * (1 + margin / 100) > part.power + 1e-12) {
          issues.push(
            part.line +
              " · " +
              part.watts.toPrecision(4) +
              " W > " +
              part.power +
              " W / ×" +
              (1 + margin / 100),
          );
          part.bad = true;
        }
      }
      if (part.kind === "C" && u < -1e-9) {
        part.bad = true;
        issues.push(
          "C · " + a + " (+) ↔ " + b + " (−) · ΔU " + u.toFixed(3) + " V",
        );
      }
    }
    const mismatches = flow.filter(
      ([a, b], i) =>
        net(a) !== net(b) ||
        flow.some(
          ([c, d], j) =>
            i !== j &&
            [net(c), net(d)].some((x) => x === net(a) || x === net(b)),
        ),
    );
    return {
      parts,
      net,
      voltage,
      amps: series ? voltage(series.other, series.lead) / series.r : NaN,
      issues,
      mismatches,
      linked: (h) => holes.filter((x) => net(x) === net(h)),
    };
  }
  const fmt = (v) => (Number.isFinite(v) ? String(+v.toFixed(5)) : "?");
  const demo =
    "W P2 A2\nR B2 B6 1000 0.25\nR C6 C10 1000 0.25\nW A10 N10\nC D6 D10\nB E12 0";
  function diagram(model, selected, split, mask, print = false) {
    const coord = (h) => xy(h).map((v, i) => 20 * v + (i ? 44 : 42));
    const size = print
      ? 'width="50.8mm" height="85.09mm"'
      : 'width="400" height="670"';
    const labels =
      Array.from(
        columns,
        (c, i) => `<text x="${coord(c + "1")[0]}" y="23">${c}</text>`,
      ).join("") +
      Array.from(
        { length: rows },
        (_, i) => `<text x="14" y="${49 + i * 20}">${i + 1}</text>`,
      ).join("");
    const path = (a, b, color, w = 3) =>
      `<path d="M${coord(a)} L${coord(b)}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
    const lines = model.parts
      .map(({ kind, pins: [a, b, c, d], bad }) => {
        const color = bad
          ? "#ce261b"
          : kind === "W"
            ? "#2465bb"
            : kind === "C"
              ? "#7842b7"
              : "#94550e";
        if (kind === "B")
          return path(a, b, color, 5) + path(c, d, bad ? color : "#16764f", 5);
        const [x, y] = coord(a),
          [u, v] = coord(b);
        return (
          path(a, b, color) +
          (kind === "W"
            ? ""
            : `<text x="${(x + u) / 2}" y="${(y + v) / 2 + 5}" stroke="white" stroke-width="4" paint-order="stroke">${kind}</text>`) +
          (kind === "C" ? `<text x="${u + 9}" y="${v + 6}">−</text>` : "")
        );
      })
      .join("");
    const dots = holes
      .map((h) => {
        const [x, y] = coord(h);
        return `<circle data-hole="${h}" cx="${x}" cy="${y}" r="${h === selected ? 8 : 5.5}" fill="${model.net(h) === model.net(selected) ? "#ffb01e" : "#475d6a"}" stroke="${h === selected ? "#111" : "#fff"}"><title>${h} · ${fmt(model.voltage(h))} V</title></circle>`;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 400 670" font-family="monospace" font-size="14" font-weight="bold" text-anchor="middle" fill="#1d3948" aria-label="2.54 mm"><rect width="400" height="670" rx="12" fill="#ecf0f3"/><rect x="196" width="32" height="642" fill="#d6dfe7"/>
    ${labels}${["P", "N"]
      .map((h, i) => {
        const color = i ? "#3150be" : "#d01b29";
        return split
          ? path(h + 1, h + 15, color) + path(h + 16, h + 30, color)
          : path(h + 1, h + 30, color);
      })
      .join("")}
    ${lines}${dots}${mask ? `<rect x="${212 - 10 * (mask + 1)}" y="60" width="${20 * (mask + 1)}" height="160" fill="#173942"/><text x="212" y="142" fill="white">?</text>` : ""}
    <path d="M42 644v8h200v-8" stroke="#142939" fill="none"/><text x="304" y="656">25.4 mm</text></svg>`;
  }
  function ui(place, p) {
    const plan = Graph.plan(p);
    const flow = [...plan].map(([gpio, role], i) => [
      "A" + (i + 1),
      "J" + (i + 1),
      "#" + (i + 1) + " · GPIO " + gpio + " → " + role,
    ]);
    const field = (id, label, value) =>
      `<label>${label} <input id="bb${id}" size="5" maxlength="12" value="${value}"></label>`;
    const check = (id, label, on = false) =>
      `<label><input id="bb${id}" type="checkbox" ${on ? "checked" : ""}> ${label}</label>`;
    place.insertAdjacentHTML(
      "afterbegin",
      `<details class="eng" id="boardLab"><summary>${tr("Макетка · электрические цепи и мультиметр", "Breadboard · circuits and meter")}</summary>
      <p>${tr("Только модель. Внешнее питание между P1 (+) и N1 (GND). Нажимайте на гнёзда для прозвонки. ? означает плавающий узел или нет решения.", "Simulation only. External supply across P1 (+) and N1 (GND). Select sockets to probe. ? means floating or undefined.")}</p>
      <div class="boardLayout"><div id="bbSvg"></div><div>
      <div class="wrap">${check("Split", tr("Разрыв 15/16", "Split 15/16"), true)}${field("V", "EXT V", 3)}${field("Usb", "USB 5 V", "")}${check("Isolated", tr("Развязка USB", "USB isolation"))}</div>
      <label>${tr("Монтаж · по одной детали в строке", "One part per line")}<textarea id="bbText" maxlength="8000" rows="7" spellcheck="false">${demo}</textarea></label>
      <small>W A1 F1 · R A2 A3 Ω [W] · C A4(+) A5(−) · B E6 0/90°</small>
      <div class="wrap">${button("bbExample", tr("Делитель", "Divider"))}${button("bbFlow", "Flow → A/J")}${button("bbPrint", "HTML · 1:1")}</div>
      <div class="wrap">${field("Ref", "0 V", "N1")}${field("Spare", tr("Запас, мм", "Spare, mm"), 0)}${field("Margin", tr("Запас P, %", "Power margin, %"), 0)}</div>
      <div class="wrap">${field("A", "①", "A6")}${field("B", "② COM", "N1")}${button("bbWire", "+ W ① ↔ ②")}</div>
      <div class="wrap"><label>${tr("Режим", "Mode")} <select id="bbMode"><option>Ω</option><option>V</option><option>A</option></select></label>
      <label>${tr("Гнездо", "Jack")} <select id="bbJack"><option>V/Ω</option><option>A</option></select></label>${field("R", "Rin Ω", 1000000)}${check("Mask", tr("Закрыть модулем", "Hide under module"))}</div>
      <small>${tr("Ω — прозвонка без питания. A — только в разрыв между свободным выводом резистора (①) и шиной питания (COM).", "Ω checks unpowered continuity. A requires one free resistor lead (①) and a supply rail (COM).")}</small>
      <label>${tr("Расстояние между рядами выводов модуля, мм", "Module pin-row spacing, mm")} <select id="bbSpan">${[3, 5, 7, 9, 11].map((n) => `<option value="${n}">${fmt(n * pitch)}</option>`).join("")}</select></label>
      <pre id="bbReport" role="status"></pre></div></div></details>`,
    );
    const get = (id) => qs("#bb" + id, place),
      v = (id) => get(id).value.trim().toUpperCase();
    let which = "A",
      compared = false;
    function render(print = false) {
      try {
        const text = v("Text"),
          split = get("Split").checked,
          a = v("A"),
          b = v("B"),
          mode = v("Mode"),
          spare = +v("Spare");
        if (!Number.isFinite(spare) || spare < 0) throw Error("mm ≥ 0");
        const m = inspect(text, {
          split,
          volts: +v("V"),
          usb: v("Usb"),
          isolated: get("Isolated").checked,
          ref: v("Ref"),
          margin: +v("Margin"),
          flow: compared ? flow : [],
          meter: { a, b, mode, jack: v("Jack"), r: +v("R") },
        });
        const continuity = m.net(a) === m.net(b);
        const lines = [
          ...m.issues,
          mode === "Ω"
            ? continuity
              ? "● 0 Ω"
              : "○ OL"
            : mode === "V"
              ? fmt(m.voltage(a, b)) + " V"
              : Number.isFinite(m.amps)
                ? fmt(m.amps * 1000) + " mA"
                : "STOP",
          ...(get("Mask").checked
            ? [
                tr(
                  "Свободные гнёзда слева / справа в каждом ряду",
                  "Free sockets per row, left / right",
                ) +
                  " · " +
                  (11 - +v("Span")) / 2 +
                  " / " +
                  (11 - +v("Span")) / 2,
              ]
            : []),
          a + " · " + fmt(m.voltage(a)) + " V · " + m.linked(a).join(" "),
          ...m.parts.map(
            (part) =>
              (part.bad ? "⚠ " : "") +
              part.line +
              (part.kind === "W"
                ? " · " + distance(...part.pins, spare) + " mm"
                : part.watts != null
                  ? " · " + fmt(part.watts) + " W"
                  : ""),
          ),
          ...(compared
            ? flow.map(
                (line) =>
                  (m.mismatches.includes(line) ? "✕ " : "✓ ") +
                  line.join(" · "),
              )
            : []),
        ];
        get("Report").textContent = lines.join("\n");
        get("Svg").innerHTML = diagram(
          m,
          a,
          split,
          get("Mask").checked ? +v("Span") : 0,
        );
        if (print)
          download(
            "Mango-board.html",
            `<!doctype html><meta charset=utf-8><title>Mango · 100%</title><h2>100% · 25.4 mm</h2>${diagram(m, a, split, false, true)}<pre style="white-space:pre-wrap">${esc(lines.join("\n"))}</pre>`,
          );
      } catch (e) {
        get("Svg").replaceChildren();
        get("Report").textContent = e.message;
      }
    }
    get("Svg").onclick = (e) => {
      const h = e.target.closest("[data-hole]")?.dataset.hole;
      if (h) {
        get(which).value = h;
        which = which === "A" ? "B" : "A";
        render();
      }
    };
    get("Wire").onclick = () => {
      get("Text").value += "\nW " + v("A") + " " + v("B");
      render();
    };
    get("Example").onclick = () => {
      compared = false;
      get("Text").value = demo;
      render();
    };
    get("Flow").onclick = () => {
      if (flow.length > rows) return toast("Flow · 30 GPIO max");
      compared = true;
      get("Text").value = flow
        .map((_, i) => "W B" + (i + 1) + " G" + (i + 1))
        .join("\n");
      render();
    };
    get("Print").onclick = () => render(true);
    qs("#boardLab", place).oninput = () => render();
    render();
  }
  return { parse, inspect, distance, ui };
})();
if (typeof module !== "undefined") module.exports = Breadboard;
