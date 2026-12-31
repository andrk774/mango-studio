// An in-person time trial. One organizer records times manually for local
// pilots. This protocol has no authority over the network arena.
const requireRule = (test) => {
  if (!test) throw new RangeError("Invalid trial");
};
export function schedule(names, random = Math.random) {
  requireRule(
    names.length >= 2 &&
      names.length <= 16 &&
      new Set(names.map((s) => s.trim().toLowerCase())).size === names.length &&
      names.every((name) => name.trim() && name.length <= 28),
  );
  const seats = [...names];
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }
  const ring = [...seats],
    heats = [];
  if (ring.length % 2) ring.push(null);
  for (let round = 1; round < ring.length; round++) {
    for (let i = 0; i < ring.length / 2; i++) {
      const pair = [ring[i], ring[ring.length - 1 - i]];
      if (pair.every(Boolean)) heats.push({ round, pair });
    }
    ring.splice(1, 0, ring.pop());
  }
  return { seats, heats };
}
export function planning(meet, rules) {
  const last = new Map();
  let start = 0;
  return meet.heats.map((heat) => {
    const current = heat.rules || rules;
    const short = heat.pair.filter(
      (p) => last.has(p) && start - last.get(p) < current.rest,
    );
    const slot = start;
    start += current.seconds;
    heat.pair.forEach((p) => last.set(p, start));
    start += current.warm;
    return { slot, short };
  });
}
export function rank(pair, rows, limit) {
  requireRule(rows.length === 2);
  const result = rows.map(({ status, time, reason }, i) => {
    if (status === "OK") {
      requireRule(
        Number.isFinite(time) &&
          time > 0 &&
          time <= limit &&
          Math.round(time * 1000) > 0,
      );
      return { pilot: pair[i], status, ms: Math.round(time * 1000) };
    }
    requireRule(
      ["DNF", "DQ"].includes(status) &&
        reason.trim().length > 0 &&
        reason.length <= 160,
    );
    return { pilot: pair[i], status, reason: reason.trim(), ms: null };
  });
  const finish = result
    .filter((r) => r.ms !== null)
    .sort((a, b) => a.ms - b.ms);
  const tie = finish.length === 2 && finish[0].ms === finish[1].ms;
  return {
    result,
    tie,
    winner: tie || !finish.length ? null : finish[0].pilot,
  };
}
export function table(meet, drop) {
  requireRule(Number.isInteger(drop) && drop >= 0);
  const scores = new Map(meet.seats.map((p) => [p, []]));
  for (const h of meet.heats) {
    if (!h.official || h.replaced) continue;
    for (const row of h.official.result) {
      const points = h.official.tie
        ? 2
        : row.pilot === h.official.winner
          ? 3
          : row.status === "OK"
            ? 1
            : 0;
      scores.get(row.pilot).push({ points, track: h.rules.track });
    }
  }
  return Array.from(scores, ([pilot, runs]) => {
    runs.sort((a, b) => b.points - a.points);
    const keep = Math.max(0, runs.length - drop);
    return {
      pilot,
      runs,
      score: runs.slice(0, keep).reduce((s, v) => s + v.points, 0),
      keep,
    };
  }).sort((a, b) => b.score - a.score);
}
let current = null;
let judgeCode = null,
  secretaryCode = null;
export function organizer({ $, panel, download, escape, tracks, selected }) {
  const t = (ru, en) => (document.documentElement.lang === "en" ? en : ru);
  const msg = t(
    "Личный зачёт на одном устройстве. Запишите время прохождения на выбранной трассе вручную. Сохраните протокол до перезагрузки.",
    "Record local finish times manually. Save the protocol before reloading.",
  );
  const field = (key, title, min, max, value) =>
    `<label>${title}<input id="${key}" type=number min="${min}" max="${max}" required value="${value}"></label>`;
  const opt = (label, i) => `<option value="${i}">${escape(label)}</option>`;
  let clock;
  panel(
    t("Кубок класса", "Class cup"),
    `<p>${msg}</p>
  <details id="lineup"><summary>${t("Жеребьёвка · 2–16 пилотов", "Draw · 2–16 pilots")}</summary>
  <label>${t("Позывные через запятую", "Comma-separated callsigns")}<input id="playersCup" type=text maxlength=500></label>
  <p>${t("Судья задаёт код на этом устройстве для подтверждения спорных результатов. Это локальная защита от случайного ввода, без серверной проверки личности.", "The judge sets a code to confirm contested results here. This only prevents accidental input, without server authentication.")}</p>
  <label>${t("Позывной судьи", "Judge")}<input id="judgeName" maxlength=28></label>
  <label>${t("Новый код судьи, от 6 знаков", "Judge code, 6 or more characters")}<input type=password autocomplete="off" id="judgeSetup" maxlength=64></label>
  <label>${t("Позывной секретаря", "Secretary")}<input id="secretaryName" maxlength=28></label>
  <label>${t("Отдельный код секретаря, от 6 знаков", "Separate secretary code, at least 6 characters")}<input type=password id="secretarySetup" autocomplete=off maxlength=64></label>
  <button id="drawCup">${t("Новый кубок", "New cup")}</button></details>
  <div id="cupRules">
  <label>${t("Трасса", "Track")}<select id="cupTrack">${tracks.map((v, i) => opt(v.name, i)).join("")}</select></label>
  ${field("cupDuration", t("Лимит, с", "Limit, s"), 1, 600, 90)}
  ${field("cupWarm", t("Разминка, с", "Warm-up, s"), 0, 300, 15)}
  ${field("cupRest", t("Мин. перерыв, с", "Min. rest, s"), 0, 1200, 60)}
  ${field("cupDrop", t("Отбросить худшие", "Drop lowest scores"), 0, 15, 0)}
  <p id="cupNotice"></p></div>
  <output role="status" id="cupWarning"></output>
  <div id="cupTools" hidden>
  <pre style="white-space:pre-wrap" id="cupPlan"></pre>
  <label>${t("Код секретаря для изменения очереди, старта или замены кубка", "Secretary code for reordering, starting or replacing a cup")}<input type=password id="secretaryApproval" autocomplete=off maxlength=64></label>
  <button id="postponeCup">${t("Перенести следующую пару в конец", "Move next pair to the end")}</button>
  <p id="cupCountdown"></p><button id="startCup">${t("Начать разминку", "Begin warm-up")}</button>
  <div id="cupEntries" hidden>
  ${[0, 1]
    .map(
      (i) => `<fieldset><legend id="side${i}"></legend>
  <select id="state${i}" aria-label="Status"><option>OK</option><option>DNF</option><option>DQ</option></select>
  <label>${t("Время, с", "Time, s")}<input id="lap${i}" type=number min=.001 step=.001></label>
  <label>${t("Причина DNF / DQ", "DNF / DQ reason")}<input id="reason${i}" type=text maxlength=160></label></fieldset>`,
    )
    .join("")}
  <label>${t("Событие для протеста", "Appeal event")}<select id="appealEvent"></select></label>
  <label>${t("Пояснение пилота", "Pilot comment")}<input id="appealNote" type=text maxlength=160></label>
  <button id="appealCup">${t("Внести в журнал", "Log appeal")}</button><pre style="white-space:pre-wrap" id="appeals"></pre>
  <label>${t("Решение по протестам", "Decision on appeals")}<input id="ruling" type=text maxlength=160></label>
  <label><input type=checkbox id="retryTie">${t("При равенстве провести отдельный перезаезд", "Re-run a tie")}</label>
  <label>${t("Код судьи при протесте", "Judge code for appeals")}<input type=password id="judgeApproval" maxlength=64 autocomplete="off"></label>
  <button id="finishCup">${t("Утвердить результат", "Confirm result")}</button>
  </div>
  <p>${t("Очки за победу, ничью, второе место и сход", "Points for win, tie, second and no finish")} · 3 / 2 / 1 / 0</p>
  <pre id="cupScores" style="white-space:pre-wrap"></pre>
  <button id="exportCup">${t("Протокол JSON", "Protocol JSON")}</button></div>`,
    () => clearInterval(clock),
  );
  $("#cupTrack").value = String(selected);
  const warning = $("#cupWarning");
  const rules = () => {
    for (const el of document.querySelectorAll("#cupRules input"))
      requireRule(el.checkValidity());
    return {
      track: tracks[+$("#cupTrack").value].name,
      seconds: +$("#cupDuration").value,
      warm: +$("#cupWarm").value,
      rest: +$("#cupRest").value,
    };
  };
  const click = (key, fn) =>
    ($(key).onclick = () => {
      warning.textContent = "";
      try {
        fn();
      } catch {
        warning.textContent = t(
          "Проверьте состав, правила, время, причины и решение по протестам.",
          "Check roster, rules, limits, reasons and appeal decisions.",
        );
      }
    });
  const now = () => current?.heats.find((h) => !h.official);
  function tick() {
    const heat = now(),
      active = !!heat?.rules;
    const left = active
      ? Math.max(0, Math.ceil((heat.starts - Date.now()) / 1000))
      : 0;
    $("#postponeCup").hidden =
      !heat || active || current.heats.filter((x) => !x.official).length < 2;
    $("#startCup").hidden = !heat || active;
    $("#cupEntries").hidden = !active;
    $("#finishCup").disabled = !active || left > 0;
    $("#cupCountdown").textContent = active
      ? [
          heat.pair.join(" × "),
          heat.rules.track,
          heat.rules.seconds + " s",
          left ? t("Разминка ", "Warm-up ") + left + " s" : t("Старт", "Go"),
        ].join(" · ")
      : "";
  }
  function print() {
    $("#lineup").open = !current;
    $("#cupTools").hidden = !current;
    if (!current) return;
    tick();
    const next = rules(),
      plan = planning(current, next),
      heat = now();
    $("#cupNotice").textContent = heat?.rules
      ? t(
          "Сейчас действуют зафиксированные условия. Изменения трассы, лимита и разминки применятся к следующей паре.",
          "Track, limit and warm-up changes apply to the next pair.",
        )
      : "";
    $("#cupPlan").textContent = current.heats
      .map((h, i) => {
        const result = h.official?.result
          .map((r) =>
            r.ms === null ? r.status + " · " + r.reason : r.ms / 1000 + " s",
          )
          .join(" / ");
        return (
          (h === heat ? "▶ " : "") +
          "#" +
          (i + 1) +
          " · G" +
          h.round +
          " · " +
          h.pair.join(" × ") +
          " · " +
          (h.rules || next).track +
          " · " +
          (result || plan[i].slot + " s") +
          (plan[i].short.length ? " ⚠ " + plan[i].short.join(", ") : "")
        );
      })
      .join("\n");
    $("#cupScores").textContent = table(current, +$("#cupDrop").value)
      .map(
        (row) =>
          row.pilot +
          " · " +
          row.score +
          " · " +
          row.runs
            .map((v, i) => v.track + " " + (i < row.keep ? v.points : "×"))
            .join(", "),
      )
      .join("\n");
    if (heat?.rules)
      $("#appeals").textContent = heat.appeals
        .map((v) => v.pilot + " · " + v.note)
        .join("\n");
  }
  function reset() {
    const heat = now();
    if (!heat?.rules) return;
    $("#appealEvent").innerHTML = heat.pair.map(opt).join("");
    heat.pair.forEach((p, i) => {
      $("#side" + i).textContent = p;
      $("#state" + i).value = "OK";
      $("#reason" + i).value = $("#lap" + i).value = "";
    });
    $("#appealNote").value = $("#ruling").value = "";
    $("#retryTie").checked = false;
  }
  function secretary() {
    const ok =
      secretaryCode !== null && $("#secretaryApproval").value === secretaryCode;
    $("#secretaryApproval").value = "";
    if (!ok)
      warning.textContent =
        t("Нужен код секретаря · ", "Secretary approval required · ") +
        current.secretary;
    return ok;
  }
  click("#postponeCup", () => {
    const h = now();
    requireRule(
      h && !h.rules && current.heats.filter((x) => !x.official).length > 1,
    );
    if (!secretary()) return;
    current.heats.splice(current.heats.indexOf(h), 1);
    current.heats.push(h);
    current.changes.push({
      pair: [...h.pair],
      at: Date.now(),
      by: current.secretary,
    });
    print();
  });
  click("#drawCup", () => {
    requireRule(!now()?.appeals?.length);
    if (current && !secretary()) return;
    rules();
    const next = schedule(
      $("#playersCup")
        .value.split(",")
        .map((v) => v.trim()),
    );
    if (current && !confirm(t("Заменить этот кубок?", "Replace this cup?")))
      return;
    const code = $("#judgeSetup").value.trim();
    next.judge = $("#judgeName").value.trim();
    requireRule(next.judge && code.length >= 6);
    const pin = $("#secretarySetup").value.trim();
    next.secretary = $("#secretaryName").value.trim();
    requireRule(
      next.secretary &&
        next.secretary.toLowerCase() !== next.judge.toLowerCase() &&
        pin !== code &&
        pin.length >= 6,
    );
    next.changes = [];
    secretaryCode = pin;
    $("#secretarySetup").value = "";
    judgeCode = code;
    $("#judgeSetup").value = $("#judgeApproval").value = "";
    current = next;
    print();
  });
  click("#startCup", () => {
    const h = now(),
      copy = rules();
    requireRule(h && !h.rules);
    if (!secretary()) return;
    h.startedBy = current.secretary;
    h.rules = copy;
    h.starts = Date.now() + 1000 * copy.warm;
    h.appeals = [];
    reset();
    print();
  });
  click("#appealCup", () => {
    const h = now(),
      note = $("#appealNote").value.trim();
    requireRule(h?.rules && note && h.appeals.length < 16);
    const target = +$("#appealEvent").value;
    h.appeals.push({
      pilot: h.pair[target],
      note,
      time: Date.now(),
      status: $("#state" + target).value,
      seconds: $("#lap" + target).valueAsNumber || null,
    });
    $("#appealNote").value = "";
    $("#ruling").value = $("#judgeApproval").value = "";
    print();
  });
  click("#finishCup", () => {
    const h = now(),
      decision = $("#ruling").value.trim();
    rules();
    requireRule(
      h?.rules && Date.now() >= h.starts && (!h.appeals.length || decision),
    );
    const result = rank(
      h.pair,
      [0, 1].map((i) => ({
        status: $("#state" + i).value,
        time: $("#lap" + i).valueAsNumber,
        reason: $("#reason" + i).value,
      })),
      h.rules.seconds,
    );
    if (h.appeals.length) {
      const accepted =
        judgeCode !== null && $("#judgeApproval").value === judgeCode;
      $("#judgeApproval").value = "";
      if (!accepted) {
        warning.textContent =
          t("Нужно подтверждение судьи · ", "Judge confirmation required · ") +
          current.judge;
        return;
      }
    }
    h.official = {
      ...result,
      decision,
      judge: h.appeals.length ? current.judge : null,
    };
    if (result.tie && $("#retryTie").checked) {
      h.replaced = true;
      current.heats.push({
        round: h.round,
        pair: h.pair.slice(),
        repeatOf: current.heats.indexOf(h) + 1,
      });
    }
    print();
  });
  click("#exportCup", () => {
    rules();
    download(
      "cup.json",
      JSON.stringify(
        {
          ...current,
          drop: +$("#cupDrop").value,
          scores: table(current, +$("#cupDrop").value),
        },
        null,
        2,
      ),
    );
  });
  $("#cupRules").oninput = () => {
    if (!document.querySelector("#cupRules :invalid")) print();
  };
  clock = setInterval(tick, 250);
  reset();
  print();
}
