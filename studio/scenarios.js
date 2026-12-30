// Every call to simulate starts with fresh memory. Compare by immutable
// output IDs so reordering independent blocks cannot change an oracle.
const FlowScenarios = ((G, E) => {
  function compare(trace, expected) {
    if (
      trace.samples.length !== expected.ref.length ||
      trace.out.length !== expected.out.length ||
      trace.out.some((id) => !expected.out.includes(id))
    )
      return "Δ # / n";
    for (let i = 0; i < trace.samples.length; i++) {
      const { t, values } = trace.samples[i],
        ref = expected.ref[i];
      if (t !== ref[0]) return "Δ t " + t;
      for (const [j, id] of expected.out.entries())
        if (Math.abs(values[id] - ref[j + 1]) > (expected.tolerance?.[j] ?? 0))
          return t + " ms · #" + id + " · " + values[id] + " ≠ " + ref[j + 1];
    }
    return "";
  }
  function orderCheck(p, csv, trace) {
    const reversed = { ...p, nodes: p.nodes.slice().reverse() };
    const diff = compare(E.simulate(reversed, csv), {
      ref: E.reference(trace),
      out: trace.out,
    });
    return diff
      ? [
          diff,
          ...[p, reversed].map((graph) =>
            G.validate(graph)
              .order.map((n) => n.id)
              .join(" → "),
          ),
        ].join("\n")
      : "";
  }
  function response(samples, input, out, limit) {
    const events = [];
    let pending;
    for (let i = 1; i < samples.length; i++) {
      const { t, values } = samples[i];
      if (values[input] && !samples[i - 1].values[input]) {
        if (pending !== undefined)
          events.push({ start: pending, ms: null, late: true });
        pending = t;
      }
      if (pending !== undefined && values[out] && !samples[i - 1].values[out]) {
        events.push({
          start: pending,
          ms: t - pending,
          late: t - pending > limit,
        });
        pending = undefined;
      }
    }
    if (pending !== undefined)
      events.push({ start: pending, ms: null, late: true });
    return events;
  }
  function missed(on, off, period) {
    if (!(on >= 0 && off > on && period > 0))
      throw Error("0 ≤ t₁ < t₂ · Δt > 0");
    return Math.ceil(on / period) * period >= off;
  }
  function explain(p, sample, id) {
    const block = p.nodes.find((n) => n.id === id);
    const sources = p.edges
      .filter((e) => e[1] === id)
      .sort((l, r) => l[2] - r[2])
      .map(
        ([source, , slot]) =>
          "IN " + (slot + 1) + " (#" + source + ") = " + sample.values[source],
      );
    return (
      sample.t +
      " ms · #" +
      id +
      " " +
      block.type +
      " = " +
      sample.values[id] +
      (G.def[block.type][4] ? " · K = " + block.value : "") +
      "\n" +
      sources.join(" · ") +
      (sample.stale.includes(id) ? " ⚠ stale" : "")
    );
  }
  function runAll(p) {
    return (p.scenarios ?? []).map((test) => {
      try {
        const trace = E.simulate(p, test.csv);
        const diff = compare(trace, test) || orderCheck(p, test.csv, trace);
        return { name: test.name, diff, trace };
      } catch (e) {
        return { name: test.name, diff: e.message };
      }
    });
  }
  function ui(p, commit, csv, run) {
    const out = p.nodes.filter((n) => G.def[n.type][1] === 2);
    const options = (nodes) =>
      nodes
        .map(
          (n) =>
            `<option value="${n.id}">#${n.id} ${blockName(n.type)}</option>`,
        )
        .join("");
    const input = p.nodes.filter((n) => G.def[n.type][1] !== 2);
    const cases = p.scenarios ?? [];
    qs("#oscillo").insertAdjacentHTML(
      "beforebegin",
      `<details id="signalChecks"><summary>${tr("Сценарии и время реакции", "Test suite and latency")}</summary>
    <p>${tr("Каждый тест начинается со сброса. Проверяется также другой порядок независимых блоков. Ветви включены.", "Tests run from reset with all branches enabled, including a check with reversed node order.")}</p>
    <label>${tr("Имя", "Name")} <input id="caseName" maxlength="40"></label>
    <div class="wrap">${out.map((n) => `<label>± #${n.id}<input type="number" data-tolerance step="any" min="0" value="0" required></label>`).join("")}</div>
    ${button("caseSave", tr("Сохранить CSV и эталон", "Save CSV and reference"))}
    ${button("caseRun", tr("Проверить все", "Run all"))}
    <div id="caseResults"></div>
    <div class="wrap"><select aria-label="IN" id="reactionIn">${options(input)}</select> → <select aria-label="OUT" id="reactionOut">${options(out)}</select>
    <label>max ms <input type="number" id="reactionLimit" value="100" min="0"></label>${button("reactionRun", tr("Отклик ↑", "Latency ↑"))}</div>
    <div class="wrap"><label>↑ ms<input type="number" id="pulseOn" value="3"></label><label>↓ ms<input type="number" id="pulseOff" value="5"></label>
    <label>Δt ms<input type="number" id="pollPeriod" value="10"></label>${button("pollCheck", tr("Опрос", "Polling"))}</div>
    <pre id="caseReport" role="status"></pre></details><pre id="tracePoint" role="status"></pre>`,
    );
    const report = qs("#caseReport");
    const n = (id) => qs("#" + id).valueAsNumber;
    const display = (results) => {
      qs("#caseResults").innerHTML = cases
        .map((test, i) => {
          const result = results?.[i];
          return `<div><button data-case="${i}">${esc(test.name)}</button> <button data-drop-case="${i}">×</button>
        ${result ? (result.diff ? '<strong class="bad">✕ ' + esc(result.diff) + "</strong>" : "✓") : ""}</div>`;
        })
        .join("");
      for (const el of all("[data-case]"))
        el.onclick = () => {
          const test = cases[el.dataset.case];
          csv.value = test.csv;
          csv.oninput();
          qs("#caseName").value = test.name;
          all("[data-tolerance]").forEach(
            (field, j) =>
              (field.value = test.tolerance[test.out.indexOf(out[j].id)] ?? 0),
          );
          run("runSignal");
        };
      for (const el of all("[data-drop-case]"))
        el.onclick = () => {
          if (!confirm("× " + cases[el.dataset.dropCase].name + "?")) return;
          dismiss();
          commit(() => p.scenarios.splice(+el.dataset.dropCase, 1));
        };
    };
    display();
    bind("#caseSave", () => {
      try {
        const name = qs("#caseName").value.trim(),
          inputs = all("[data-tolerance]");
        if (!name || !inputs.every((f) => f.checkValidity()))
          throw Error(
            tr("Проверьте имя и допуски", "Check name and tolerances"),
          );
        const trace = E.simulate(p, csv.value);
        const next = {
          name,
          csv: csv.value,
          ref: E.reference(trace),
          out: trace.out,
          tolerance: inputs.map((f) => f.valueAsNumber),
        };
        if (
          cases.some((t) => t.name === name) &&
          !confirm(tr("Заменить? ", "Replace? ") + name)
        )
          return;
        const scenarios = [...cases.filter((t) => t.name !== name), next];
        if (
          scenarios.length > 16 ||
          new Blob([JSON.stringify({ ...p, scenarios })]).size > 96000
        )
          throw Error("16 · 96 KB");
        dismiss();
        commit(() => (p.scenarios = scenarios));
      } catch (e) {
        report.textContent = e.message;
      }
    });
    bind("#caseRun", () => {
      const results = runAll(p);
      display(results);
      report.textContent =
        results.filter((r) => !r.diff).length + " / " + results.length;
      for (const machine of p.nodes.filter((n) =>
        ["eventState", "machine"].includes(n.type),
      )) {
        const id = machine.id;
        for (const [i, [, next]] of machine.states.entries()) {
          const seen = results.some((r) =>
            r.trace?.samples.some(
              (sample, j, rows) =>
                j && rows[j - 1].values[id] === i && sample.values[id] === next,
            ),
          );
          report.textContent +=
            "\n" +
            (seen ? "✓ " : "⚠ ") +
            "#" +
            id +
            " · S" +
            i +
            " → S" +
            next;
        }
      }
    });
    bind("#reactionRun", () => {
      try {
        if (!(n("reactionLimit") >= 0)) throw Error("ms ≥ 0");
        const samples = E.simulate(p, csv.value).samples;
        const events = response(
          samples,
          +qs("#reactionIn").value,
          +qs("#reactionOut").value,
          n("reactionLimit"),
        );
        report.textContent =
          events
            .map(
              (x) =>
                (x.late ? "⚠ " : "✓ ") +
                x.start +
                " ms · Δ " +
                (x.ms ?? "—") +
                " ms",
            )
            .join("\n") || tr("Нет фронтов", "No rising edges");
      } catch (e) {
        report.textContent = e.message;
      }
    });
    bind("#pollCheck", () => {
      try {
        report.textContent = missed(
          n("pulseOn"),
          n("pulseOff"),
          n("pollPeriod"),
        )
          ? tr("⚠ Импульс пропущен", "⚠ Missed pulse")
          : "✓";
      } catch (e) {
        report.textContent = e.message;
      }
    });
  }
  return { compare, orderCheck, response, missed, explain, runAll, ui };
})(
  typeof Graph === "undefined" ? require("../flow/graph") : Graph,
  typeof Engineering === "undefined" ? require("./engineering") : Engineering,
);
if (typeof module !== "undefined") module.exports = FlowScenarios;
