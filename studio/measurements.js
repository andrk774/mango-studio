const DataLab = (() => {
  const average = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const fmt = (x) => (Number.isFinite(x) ? String(+x.toPrecision(7)) : "—");
  function stats(rows, maxGap = Infinity) {
    if (!(maxGap > 0)) throw Error("Δt > 0");
    if (!rows.length || rows.some((row) => !Number.isFinite(row[1])))
      throw Error("A · n > 0");
    const a = rows.map((r) => r[1]),
      n = a.length,
      mean = average(a);
    const sd =
      n === 1
        ? null
        : Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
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
    let missingMs = 0,
      duration = 0,
      held = 0;
    for (const [i, step] of dt.entries()) {
      if (!(step > 0)) throw Error("Δt > 0");
      if (step > maxGap) {
        charge.push(charge[i]);
        missingMs += step;
      } else {
        charge.push(charge[i] + ((a[i] + a[i + 1]) * step) / 7200000);
        duration += step;
        held += a[i] * step;
      }
    }
    return {
      mean,
      sd,
      se: sd === null ? null : sd / Math.sqrt(n),
      rms,
      outliers,
      dt,
      charge,
      missingMs,
      timeMean: duration ? held / duration : null,
    };
  }
  function fit(rows) {
    if (
      rows.length < 2 ||
      rows.some((r) => !Number.isFinite(r[1]) || !Number.isFinite(r[2]))
    )
      throw Error("A, B · n ≥ 2");
    // Check the observations before averaging. Identical decimal values may
    // differ from their floating-point mean, creating a spurious perfect fit.
    if (rows.every((r) => r[1] === rows[0][1]))
      throw Error(
        "A = const · наклон и R² не определены / slope and R² undefined",
      );
    if (rows.every((r) => r[2] === rows[0][2]))
      return { slope: 0, bias: rows[0][2], r2: null };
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
  function pairs(rows) {
    if (rows.some((r) => !Number.isFinite(r[1]) || !Number.isFinite(r[2])))
      throw Error("A, B");
    return rows.map(([t, a, b]) => [t, (a + b) / 2, b - a]);
  }
  function influence(rows) {
    if (rows.length < 3) throw Error("n ≥ 3");
    const base = fit(rows).slope;
    return rows
      .map(([t], i) => {
        const subset = rows.toSpliced(i, 1);
        const change = subset.every((r) => r[1] === subset[0][1])
          ? null
          : fit(subset).slope - base;
        return { t, change };
      })
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  }
  function means(rows, width) {
    if (!Number.isInteger(width) || width < 1 || width > rows.length)
      throw Error("1 ≤ n ≤ N");
    const windows = [];
    for (let i = 0; i + width <= rows.length; i += width)
      windows.push([
        rows[i][0],
        average(rows.slice(i, i + width).map((r) => r[1])),
      ]);
    return windows;
  }
  function uncertainty(value, a, b, unitA, unitB) {
    if (
      ![value, a, b].every(Number.isFinite) ||
      a < 0 ||
      b < 0 ||
      !unitA ||
      unitA !== unitB
    )
      throw Error("σ ≥ 0 · A, B units");
    const combined = Math.hypot(a, b);
    const digits = combined
      ? Math.max(-12, Math.min(12, -Math.floor(Math.log10(combined))))
      : 12;
    const format = (x) =>
      digits < 0
        ? String(Math.round(x / 10 ** -digits) * 10 ** -digits)
        : x.toFixed(digits);
    return combined ? format(value) + " ± " + format(combined) : value + " ± 0";
  }
  function scatter(rows, labelA = "A", labelB = "B", mark) {
    const groups = new Map();
    for (const [t, a, b] of rows) {
      const key = [a, b].join(",");
      if (!groups.has(key)) groups.set(key, { a, b, times: [] });
      groups.get(key).times.push(t);
    }

    const scale = (j, span) => {
      const values = rows.map((r) => r[j]),
        min = Math.min(...values),
        range = Math.max(...values) - min;
      return (x) => (range ? ((x - min) * span) / range : span / 2);
    };
    const x = scale(1, 350),
      y = scale(2, 140);
    return `<svg viewBox="0 0 400 180"><rect width="400" height="180" rx="8" fill="#102937"/><path d="M25 8V160H390" stroke="white" fill="none"/><text x="8" y="22" fill="white">${labelB}</text><text x="320" y="176" fill="white">${labelA}</text>
    ${[...groups.values()].map(({ times, a, b }) => `<g transform="translate(${30 + x(a)} ${154 - y(b)})"><circle r="${times.length > 1 ? 11 : 4}" fill="${times.includes(mark) ? "#ffad52" : "#6ceecb"}"><title>${times.join(", ")} ms · ${a}, ${b}</title></circle>${times.length > 1 ? `<text text-anchor="middle" y="4" font-size="10">${times.length}</text>` : ""}</g>`).join("")}</svg>`;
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
    <div class="wrap">${button("dlPairs", "B − A / (A + B)÷2")}${button("dlInfluence", tr("Влияние на k", "Slope influence"))}${field("Width", "n", 2)}${button("dlMeans", tr("Средние окон", "Window means"))}</div>
    <div class="wrap">${field("SigmaA", "σ A", 3)}${field("SigmaB", "σ B", 4)}${button("dlCombine", tr("Сумма средних ± σ (независимые)", "Sum of means ± σ (independent)"))}</div>
    <small>${tr("Удержание и заряд исключают интервалы длиннее двух шагов Δt. Для окон берутся полные группы.", "Hold and charge skip gaps over two Δt. Windows use complete groups.")}</small>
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
    for (const action of [
      "Analyze",
      "Regression",
      "Residual",
      "Charge",
      "Pairs",
      "Influence",
      "Means",
      "Combine",
    ])
      run(action, () => {
        const source = selected(),
          { outliers } = stats(source);
        const rows = $("Exclude").checked
          ? source.filter((r) => !outliers.includes(r))
          : source;
        const { mean, sd, se, rms, charge, dt, missingMs, timeMean } = stats(
          rows,
          2 * Number(val("Plan")),
        );
        if (action === "Pairs") {
          const points = pairs(rows);
          $("Plot").innerHTML = scatter(points, "(A+B)/2", "B−A");
          return "μ Δ = " + fmt(average(points.map((r) => r[2])));
        }
        if (action === "Influence") {
          const points = influence(rows);
          $("Plot").innerHTML = scatter(rows, "A", "B", points[0].t);
          return points
            .map(({ t, change }) => t + " ms · Δk " + fmt(change))
            .join("\n");
        }
        if (action === "Means") {
          const windows = means(rows, Number(val("Width")));
          $("Plot").innerHTML = Electronics.graph([windows.map((r) => r[1])]);
          return (
            "n = " +
            windows.length +
            " · σ " +
            fmt(sd) +
            " → " +
            fmt(stats(windows).sd)
          );
        }
        if (action === "Combine") {
          pairs(rows);
          return (
            uncertainty(
              mean + average(rows.map((r) => r[2])),
              Number(val("SigmaA")),
              Number(val("SigmaB")),
              unitA(),
              val("UnitB"),
            ) +
            " " +
            unitA()
          );
        }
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
          return (
            fmt(charge.at(-1)) +
            " mAh" +
            (missingMs
              ? tr(" · неполно · нет данных ", " · incomplete · missing ") +
                missingMs +
                " ms"
              : "")
          );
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
          " · μ(t) " +
          fmt(timeMean) +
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
  return {
    normalize,
    stats,
    fit,
    overlay,
    ui,
    means,
    pairs,
    influence,
    uncertainty,
    scatter,
  };
})();
if (typeof module !== "undefined") module.exports = DataLab;
