// Replay a local snapshot. It never touches the MQTT connector or a network API.
const NetworkTrace = (() => {
  function inspect(document, now, ttl, step, charge, labels = {}) {
    const fail = () => {
      throw Error("Mango Router · trace / events");
    };
    const name = (s) =>
      typeof s === "string" &&
      s.length > 0 &&
      s.length <= 80 &&
      !/[\u0000-\u001f]/.test(s);
    const valid = (n) => Number.isFinite(n) && n >= 0 && n <= 1e9;
    const ms = (n) => Math.round(n * 1e3);
    const trace = document?.trace || document;
    const { run, events, clients, allowed } = trace ?? {};
    if (
      !name(run) ||
      ![now, ttl, step, charge].every(valid) ||
      !Array.isArray(events) ||
      events.length > 2000 ||
      !Array.isArray(clients) ||
      clients.length > 100 ||
      !clients.length ||
      !clients.every(name) ||
      new Set(clients).size !== clients.length ||
      !Array.isArray(allowed) ||
      !allowed.every((c) => clients.includes(c))
    )
      fail();
    const seen = new Map(),
      clock = [],
      records = new Map(),
      slots = new Map(),
      shifted = new Map();
    const bump = (m, n) => m.set(n, (m.get(n) || 0) + 1);
    for (const packet of events) {
      const { id, seq, sent, received, interval, value, unit } = packet ?? {};
      if (
        !clients.includes(id) ||
        !Number.isSafeInteger(seq) ||
        seq < 0 ||
        !valid(sent) ||
        !valid(interval) ||
        interval < 0.001 ||
        !Number.isFinite(value) ||
        Math.abs(value) > 1e9 ||
        !name(unit) ||
        !Array.isArray(received) ||
        received.length > 100 ||
        !received.every((t) => valid(t) && t >= sent)
      )
        fail();
      const key = JSON.stringify([run, id, seq]),
        body = JSON.stringify([sent, received, interval, value, unit]);
      if (seen.has(key)) {
        if (seen.get(key) !== body) fail();
        continue;
      }
      seen.set(key, body);
      const permit = allowed.includes(id);
      const send = ms(sent);
      clock.push({
        t: send,
        id,
        seq,
        event: permit ? "TX" : "DENY",
        value,
        unit,
        interval,
      });
      if (permit && received.length)
        clock.push({
          t: ms(Math.min(...received)),
          id,
          seq,
          event: "ACK",
          value,
          unit,
          sent: send,
        });
      bump(slots, send);
      bump(shifted, send + clients.indexOf(id) * step);
    }
    clock.sort(
      (a, b) => a.t - b.t || (a.event === "ACK") - (b.event === "ACK"),
    );
    for (const action of clock) {
      if (action.t > now) break;
      const current = records.get(action.id) || {};
      if (action.event === "ACK") {
        if (!current.last || current.last.sent <= action.sent)
          current.last = action;
      } else current.tx = action;
      records.set(action.id, current);
    }
    const nodes = clients.map((id, k) => {
      const { last, tx } = records.get(id) || {};
      const label = Object.hasOwn(labels, id) ? labels[id] : "S" + (k + 1);
      if (!name(label)) fail();
      const LED = !allowed.includes(id)
        ? "отказ"
        : !last
          ? "нет данных"
          : now - last.sent > ttl
            ? "просрочено"
            : "норма";
      return {
        id,
        label,
        permit: allowed.includes(id),
        LED,
        hold: last ? last.value + " " + last.unit : "—",
        mAhHour: tx ? charge / tx.interval : 0,
      };
    });
    return {
      run,
      nodes,
      packets: seen.size,
      clock,
      peak: Math.max(0, ...slots.values()),
      staggered: Math.max(0, ...shifted.values()),
    };
  }
  function mount(place) {
    const initial = {
      run: "demo",
      clients: ["t1", "t2"],
      allowed: ["t1"],
      events: [
        {
          id: "t1",
          seq: 1,
          sent: 0,
          received: [2],
          value: 21,
          unit: "°C",
          interval: 10,
        },
        {
          id: "t2",
          seq: 1,
          sent: 0,
          received: [],
          value: 20,
          unit: "°C",
          interval: 10,
        },
      ],
    };
    const root = document.createElement("details");
    root.className = "eng";
    root.innerHTML =
      "<summary>Mango Router · " +
      tr("Сигналы без подключения", "Offline signal replay") +
      "</summary>" +
      "<p>Локальная модель. Время от старта. Заряд в мА·с на посылку. Пик измеряется по всем отправкам в одну миллисекунду за весь прогон.</p>" +
      '<label>JSON · до 1 МБ<input id="traceFile" type="file" accept=".json"></label>' +
      '<div class="wrap">' +
      ["Часы, мс", "Срок, мс", "Сдвиг стартов, мс", "Заряд, мА·с"]
        .map(
          (s, i) =>
            "<label>" +
            s +
            ' <input type="number" required min="0" step="' +
            (i === 3 ? "any" : "1") +
            '" value="' +
            [2000, 15000, 250, 2][i] +
            '"></label>',
        )
        .join("") +
      "</div>" +
      '<button type="button" id="traceNext">Следующее время</button> <button type="button" id="traceSave">Сохранить опыт JSON</button>' +
      '<pre role="status"></pre>';
    place.prepend(root);
    const file = root.querySelector("input[type=file]"),
      fields = [...root.querySelectorAll("input[type=number]")],
      out = root.querySelector("pre");
    let current = initial,
      previous,
      serial = 0;
    function draw() {
      try {
        const params = fields.map((f) =>
          f.checkValidity() ? f.valueAsNumber : NaN,
        );
        previous = inspect(current, ...params, current.labels);
        const r = previous;
        out.textContent = [
          "Контроллер · " + r.run + " · " + r.packets + " пакетов",
          ...r.nodes.map(
            (n) =>
              n.label +
              " ↔ " +
              n.id +
              " · " +
              (n.permit ? "разрешено" : "нет прав") +
              " · LED " +
              n.LED +
              " · удержание " +
              n.hold +
              " · " +
              Number(n.mAhHour.toFixed(6)) +
              " мА·ч за час",
          ),
          "Одновременно · " + r.peak + " → " + r.staggered,
          ...r.clock
            .filter((e) => e.t <= params[0])
            .map((e) => e.t + " ms · " + e.id + " #" + e.seq + " " + e.event),
        ].join("\n");
      } catch (e) {
        out.textContent = e.message;
        previous = null;
      }
    }
    file.onchange = async () => {
      const f = file.files[0],
        ticket = ++serial;
      if (!f) return;
      try {
        if (f.size > 1e6) throw Error();
        const data = JSON.parse(await f.text());
        if (serial !== ticket) return;
        inspect(data, 0, 0, 0, 0, data.labels);
        current = { trace: data.trace ?? data, labels: data.labels };
        draw();
      } catch {
        if (serial === ticket)
          out.textContent = "Ошибка JSON · предыдущая модель сохранена";
      }
    };
    fields.forEach((f) => (f.oninput = draw));
    root.querySelector("#traceNext").onclick = () => {
      fields[0].value =
        previous?.clock.find((e) => e.t > fields[0].valueAsNumber)?.t ?? 0;
      draw();
    };
    root.querySelector("#traceSave").onclick = () => {
      if (previous)
        download(
          "Mango-Trace.json",
          JSON.stringify({
            trace: current.trace ?? current,
            labels: Object.fromEntries(
              previous.nodes.map((n) => [n.id, n.label]),
            ),
            report: previous,
          }),
        );
    };
    draw();
  }
  return { inspect, mount };
})();
if (typeof module !== "undefined") module.exports = NetworkTrace;
