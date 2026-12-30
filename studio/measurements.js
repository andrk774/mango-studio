const DataLab = (() => {
  const average = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const fmt = (x) => (Number.isFinite(x) ? String(+x.toPrecision(7)) : "—");
  function stats(rows) {
    if (!rows.length || rows.some((row) => !Number.isFinite(row[1])))
      throw Error("A · n > 0");
    const a = rows.map((r) => r[1]),
      n = a.length,
      mean = average(a);
    const sd = Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
    const sorted = a.slice().sort((x, y) => x - y);
    const q = (p) => {
      const j = p * (n - 1),
        i = Math.floor(j);
      return sorted[i] + (j - i) * (sorted[Math.ceil(j)] - sorted[i]);
    };
    const low = q(0.25),
      high = q(0.75),
      delta = 1.5 * (high - low);
    const outliers = rows.filter(
      (r) => r[1] < low - delta || r[1] > high + delta,
    );
    const dt = rows.slice(1).map((r, i) => r[0] - rows[i][0]);
    const rms =
      n > 1 && dt.every((x) => Math.abs(x - dt[0]) <= 1e-6 * Math.abs(dt[0]))
        ? Math.sqrt(average(a.map((x) => x * x)))
        : null;
    const charge = [0];
    for (let i = 1; i < n; i++)
      charge.push(charge[i - 1] + ((a[i - 1] + a[i]) * dt[i - 1]) / 7200000);
    return { mean, sd, se: sd / Math.sqrt(n), rms, outliers, dt, charge };
  }
  function fit(rows) {
    if (rows.length < 2 || rows.some((r) => !Number.isFinite(r[2])))
      throw Error("A, B · n ≥ 2");
    const x = average(rows.map((r) => r[1])),
      y = average(rows.map((r) => r[2]));
    let xx = 0,
      xy = 0,
      yy = 0;
    for (const [, a, b] of rows) {
      xx += (a - x) ** 2;
      xy += (a - x) * (b - y);
      yy += (b - y) ** 2;
    }
    const slope = xy / xx,
      bias = y - slope * x;
    return { slope, bias, r2: xy ** 2 / (xx * yy) };
  }
  function scatter(rows) {
    const scale = (j, span) => {
      const values = rows.map((r) => r[j]),
        min = Math.min(...values),
        range = Math.max(...values) - min;
      return (x) => (range ? ((x - min) * span) / range : span / 2);
    };
    const x = scale(1, 350),
      y = scale(2, 140);
    return `<svg viewBox="0 0 400 180"><rect width="400" height="180" rx="8" fill="#102937"/><path d="M25 8V160H390" stroke="white" fill="none"/><text x="8" y="22" fill="white">B</text><text x="380" y="176" fill="white">A</text>
    ${rows.map(([t, a, b]) => `<circle cx="${30 + x(a)}" cy="${154 - y(b)}" r="3.5" fill="#6ceecb"><title>${t} ms · ${a}, ${b}</title></circle>`).join("")}</svg>`;
  }
  function normalize(source, keys, delimiter, decimal) {
    if (source.length > 180000 || decimal === delimiter)
      throw Error("CSV · ≤180 KB · , ≠ ;");
    const [head, ...lines] = source.trim().split(/\r?\n/);
    if (lines.length > 4096) throw Error("CSV · 4096");
    const names = head.split(delimiter).map((s) => s.trim()),
      indexes = keys.map((k) => names.indexOf(k));
    if (
      indexes.includes(-1) ||
      new Set(indexes).size !== keys.length ||
      new Set(names).size !== names.length
    )
      throw Error("CSV · " + keys.join(" · "));
    const rows = [],
      bad = [];
    lines.forEach((line, i) => {
      const values = line.split(delimiter);
      const row = indexes.map((j) => {
        const s = values[j]?.trim();
        if (!s || (decimal === "," && s.includes("."))) return NaN;
        const token = s.replace(decimal, ".");
        return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(token)
          ? Number(token)
          : NaN;
      });
      const reason =
        values.length !== names.length
          ? "columns"
          : !row.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e15)
            ? "number"
            : row[0] < 0 || row[0] <= (rows.at(-1)?.[0] ?? -1)
              ? "time"
              : "";
      if (reason) bad.push({ line: i + 2, reason, raw: line });
      else rows.push(row);
    });
    return { rows, bad };
  }
  const unit = {
    V: ["V", 1],
    mV: ["V", 0.001],
    A: ["A", 1],
    mA: ["A", 0.001],
    W: ["W", 1],
    mW: ["W", 0.001],
  };
  function overlay(first, second, a, b) {
    if (
      !Object.hasOwn(unit, a) ||
      !Object.hasOwn(unit, b) ||
      unit[a][0] !== unit[b][0]
    )
      throw Error("V / mV · A / mA · W / mW");
    const other = new Map(second.map(([t, v]) => [t, v]));
    const rows = first.filter(
      ([t, v]) => Number.isFinite(v) && Number.isFinite(other.get(t)),
    );
    if (!rows.length) throw Error("Δt");
    return rows.map(([t, v]) => [t, v * unit[a][1], other.get(t) * unit[b][1]]);
  }
  function ui(csv, M) {
    const pref = engineeringData().columns ?? {};
    const field = (id, label, value) =>
      `<label>${label} <input id="dl${id}" size="6" maxlength="48" value="${esc(value)}"></label>`;
    csv.insertAdjacentHTML(
      "afterend",
      `<details id="dataLab"><summary>${tr("Столбцы, статистика и регрессия", "Columns, statistics and regression")}</summary>
    <p>${tr("Загрузите файл в поле выше. Укажите имена столбцов. Формат без кавычек. Время в мс возрастает.", "Load a file above, enter column names. Unquoted records with increasing time in ms.")}</p>
    <div class="wrap"><label>CSV <select id="dlSep"><option>;</option><option>,</option><option>TAB</option></select></label>
    <label>2,75 <select id="dlDec"><option>,</option><option>.</option></select></label>${field("Time", "ms", pref.time ?? "ms")}${field("X", "A", pref.x ?? "A")}${field("Y", "B", pref.y ?? "")}</div>
    <div class="wrap">${button("dlPreview", tr("Разобрать", "Preview"))}${button("dlApply", tr("Применить и запомнить", "Apply and remember"))}${button("dlReject", "Rejected.json")}</div>
    <div class="wrap">${field("First", "#", 1)}${field("Last", "…", 4096)}${field("Plan", "Δt ms", 100)}${field("UnitB", "B", "V")}
    ${button("dlAnalyze", "σ · RMS · Δt")}${button("dlRegression", "B = kA + b")}${button("dlResidual", tr("Остатки B − (KA + b)", "Residuals B − (KA + b)"))}${button("dlCharge", "mA → mAh")}</div>
    <label><input id="dlExclude" type="checkbox"> ${tr("Исключить отмеченные по IQR только из расчёта", "Exclude IQR candidates from calculations only")}</label>
    <div class="wrap">${button("dlPin", tr("Запомнить A для сравнения", "Pin A for comparison"))}${button("dlOverlay", tr("Наложить по времени", "Overlay by time"))}</div>
    <small>${tr("Единицы A, коэффициент K и смещение задаются ниже. Сравнение по одинаковым меткам времени.", "Set the unit for A, K and bias below. Overlay uses matching timestamps.")}</small>
    <pre id="dlStatus" role="status"></pre><div id="dlPlot"></div></details>`,
    );
    const $ = (k) => qs("#dl" + k),
      val = (k) => $(k).value.trim();
    if ([";", ",", "TAB"].includes(pref.sep)) $("Sep").value = pref.sep;
    if ([",", "."].includes(pref.dec)) $("Dec").value = pref.dec;
    const run = (id, fn) =>
      bind("#dl" + id, () => {
        $("Plot").replaceChildren();
        try {
          $("Status").textContent = fn();
        } catch (e) {
          $("Status").textContent = e.message;
        }
      });
    let bad = [],
      pinned;
    function parse(apply) {
      const time = val("Time"),
        x = val("X"),
        y = val("Y"),
        sep = val("Sep"),
        dec = val("Dec");
      const parsed = normalize(
        csv.value,
        [time, x, ...(y ? [y] : [])],
        sep === "TAB" ? "\t" : sep,
        dec,
      );
      bad = parsed.bad;
      if (apply && parsed.rows.length) {
        csv.value = [
          "ms,A" + (y ? ",B" : ""),
          ...parsed.rows.map((r) => r.join(",")),
        ].join("\n");
        saveEngineering({ columns: { time, x, y, sep, dec } });
      }
      return (
        "✓ " +
        parsed.rows.length +
        " · ✕ " +
        bad.length +
        "\n" +
        parsed.rows.slice(0, 6).join("\n") +
        "\n" +
        bad
          .slice(0, 3)
          .map((x) => "#" + x.line + " " + x.reason)
          .join("\n")
      );
    }
    run("Preview", () => parse(false));
    run("Apply", () => parse(true));
    bind("#dlReject", () =>
      download("Rejected.json", JSON.stringify(bad, null, 2)),
    );
    const selected = () =>
      M.parse(csv.value).slice(Math.max(0, +val("First") - 1), +val("Last"));
    const unitA = () => qs("#meterUnit").value.trim();
    run("Pin", () => {
      pinned = { rows: selected(), unit: unitA() };
      return "✓ " + pinned.rows.length + " · " + pinned.unit;
    });
    run("Overlay", () => {
      if (!pinned) throw Error("A?");
      const pairs = overlay(pinned.rows, selected(), pinned.unit, unitA());
      $("Plot").innerHTML = Electronics.graph([
        pairs.map((r) => r[1]),
        pairs.map((r) => r[2]),
      ]);
      return (
        "n = " +
        pairs.length +
        " · " +
        unit[unitA()][0] +
        " · Δmax " +
        fmt(Math.max(...pairs.map((r) => Math.abs(r[1] - r[2]))))
      );
    });
    for (const action of ["Analyze", "Regression", "Residual", "Charge"])
      run(action, () => {
        const source = selected(),
          { outliers } = stats(source);
        const rows = $("Exclude").checked
          ? source.filter((r) => !outliers.includes(r))
          : source;
        const { mean, sd, se, rms, charge, dt } = stats(rows);
        if (action === "Regression") {
          const { slope, bias, r2 } = fit(rows);
          $("Plot").innerHTML = scatter(rows);
          return (
            "n = " +
            rows.length +
            " · k = " +
            fmt(slope) +
            " " +
            val("UnitB") +
            "/" +
            unitA() +
            " · b = " +
            fmt(bias) +
            " " +
            val("UnitB") +
            " · R² = " +
            fmt(r2)
          );
        }
        if (action === "Residual") {
          const k = qs("#meterK").valueAsNumber,
            b = qs("#meterBias").valueAsNumber;
          const residual = rows.map((r) =>
            r[2] === null ? NaN : r[2] - k * r[1] - b,
          );
          if (!residual.every(Number.isFinite)) throw Error("B, K, b");
          const peak = residual.reduce(
            (j, x, i) => (Math.abs(x) > Math.abs(residual[j]) ? i : j),
            0,
          );
          $("Plot").innerHTML = Electronics.graph(
            [residual],
            false,
            [],
            [peak / (rows.length - 1 || 1)],
          );
          return (
            "max |Δ| · " +
            rows[peak][0] +
            " ms · " +
            fmt(residual[peak]) +
            " " +
            val("UnitB")
          );
        }
        if (action === "Charge") {
          if (unitA() !== "mA") throw Error("A · mA");
          $("Plot").innerHTML = Electronics.graph([charge]);
          return fmt(charge.at(-1)) + " mAh";
        }
        const plan = +val("Plan");
        if (!(plan > 0)) throw Error("Δt > 0");
        const late = dt.flatMap((t, j) => (t > plan * 1.01 ? [j] : []));
        $("Plot").innerHTML = dt.length
          ? Electronics.graph(
              [dt, dt.map(() => plan)],
              late.length > 0,
              [],
              late.slice(0, 50).map((i) => i / (dt.length - 1 || 1)),
            )
          : "";
        return (
          "n = " +
          rows.length +
          " · μ " +
          fmt(mean) +
          " · σ " +
          fmt(sd) +
          " · SE " +
          fmt(se) +
          " · RMS " +
          fmt(rms) +
          " " +
          unitA() +
          "\nIQR ⚠ " +
          outliers.map((r) => r[0] + " ms").join(", ") +
          "\nΔt ⚠ " +
          late.map((j) => dt[j] + " ms").join(", ")
        );
      });
    $("Exclude").onchange = () => $("Analyze").click();
  }
  return { normalize, stats, fit, overlay, ui };
})();
if (typeof module !== "undefined") module.exports = DataLab;
