const LessonTools = (() => {
  function next(samples, current, key, threshold) {
    const n = samples.findIndex((s, i) =>
      threshold === undefined
        ? i > current &&
          (current < 0 || s.values[key] !== samples[current].values[key])
        : s.values[key] > threshold,
    );
    return n < 0 ? null : n;
  }
  function index(samples, cursor, step) {
    return Math.min(samples.length - 1, Math.max(0, cursor + step));
  }
  function bus(values, ids) {
    if (
      ids.length > 24 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !Object.hasOwn(values, id))
    )
      return "—";
    return ids.map((id) => +!!values[id]).join("");
  }
  function notes(code, sourceMap, id, only) {
    let stage = "Настройки и начальные значения";
    return code.split("\n").flatMap((row, i) => {
      if (row.startsWith("void setup")) stage = "Выполняется один раз";
      if (row.startsWith("void loop")) stage = "Повторяется в цикле";
      const matches =
        sourceMap[i] === id || new RegExp("\\bv" + id + "\\b").test(row);
      if (!row.trim() || (only && !matches)) return [];
      const type = /^\s*(?:constexpr |long |uint32_t )/.test(row)
        ? "объявление"
        : new RegExp("\\bv" + id + "\\s*=(?!=)").test(row)
          ? "запись"
          : "чтение";
      return [{ number: i + 1, row, stage, mark: matches ? type : "" }];
    });
  }
  function changes(old, edited) {
    const rows = old.split("\n");
    return edited
      .split("\n")
      .flatMap((row, i) => (rows[i] !== row ? [rows[i] + " → " + row] : []))
      .join("\n");
  }
  function speech(s) {
    return s.replace(
      /(^|[^a-zа-яё])(мВ|МВ|mV|MV)(?=$|[^a-zа-яё])/giu,
      (all, start, unit) =>
        start +
        ({
          мВ: "милливольт",
          МВ: "мегавольт",
          mV: "millivolts",
          MV: "megavolts",
        }[unit] || unit),
    );
  }
  const parts = (s) =>
    Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s),
      (a) => a.segment,
    );
  function story(source) {
    const scenes = JSON.parse(source);
    if (!Array.isArray(scenes) || !scenes.length || scenes.length > 100)
      throw Error("1…100 сцен");
    const id = (s) => typeof s === "string" && /^[\p{L}0-9_-]{1,50}$/u.test(s);
    const map = new Map();
    for (const scene of scenes) {
      if (
        !id(scene?.id) ||
        map.has(scene.id) ||
        typeof scene.text !== "string" ||
        scene.text.length > 1000 ||
        typeof scene.actor !== "string" ||
        !Array.isArray(scene.choices) ||
        scene.choices.length > 8 ||
        (scene.item && !id(scene.item))
      )
        throw Error("Проверьте сцену, текст и идентификатор");
      map.set(scene.id, scene);
    }
    for (const scene of scenes) {
      if (scene.auto && (!map.has(scene.auto) || scene.choices.length))
        throw Error("Автопереход или выбор");
      for (const c of scene.choices)
        if (
          !map.has(c?.to) ||
          typeof c?.label !== "string" ||
          !c.label ||
          (c.needs && !id(c.needs))
        )
          throw Error("Проверьте вариант ответа");
      let node = scene;
      const seen = new Set();
      while (node.auto) {
        if (seen.has(node.id))
          throw Error("Цикл · добавьте точку остановки в " + node.id);
        seen.add(node.id);
        node = map.get(node.auto);
      }
    }
    const start = map.has("start") ? "start" : scenes[0].id;
    const queue = new Set([start]);
    for (const key of queue) {
      const s = map.get(key);
      if (s.auto) queue.add(s.auto);
      s.choices.forEach((c) => queue.add(c.to));
    }
    const unreachable = scenes
      .filter((s) => !queue.has(s.id) && !s.auto && !s.choices.length)
      .map((s) => s.id);
    const items = new Set(),
      history = [];
    function go(key) {
      let node = map.get(key);
      while (node) {
        if (node.item) items.add(node.item);
        history.push(node.actor + " · " + node.text);
        if (!node.auto) break;
        node = map.get(node.auto);
      }
      if (history.length > 200) history.splice(0, history.length - 200);
      return {
        ...node,
        options: node.choices.filter((c) => !c.needs || items.has(c.needs)),
      };
    }
    return { map, history, go, start, unreachable };
  }
  function editor(container) {
    const area = document.createElement("details");
    area.className = "info";
    area.innerHTML =
      '<summary>Редактор диалогов</summary><p>У сцены есть id, говорящий actor, реплика text и варианты choices. Для автоперехода укажите auto, для предмета item, для условия needs.</p><textarea maxlength="32000" rows="7" aria-label="JSON"></textarea><div class="wrap"><button id="dialogRun">С начала</button><button id="dialogExport">JSON</button><label>Сразу <input type="checkbox"></label><label>Ширина <input type="range" min="12" max="50" value="30"></label></div><output role="status"></output><p class="speaker"></p><div class="wrap" id="dialogChoices"></div><details><summary>История</summary><pre></pre></details>';
    container.append(area);
    const get = (q) => area.querySelector(q);
    const source = get("textarea"),
      error = get("output"),
      text = get(".speaker"),
      fast = get("[type=checkbox]"),
      buttons = get("#dialogChoices");
    source.value = JSON.stringify(
      [
        {
          id: "start",
          actor: "Лина",
          text: "Станция впереди. Какой путь выберем?",
          choices: [
            { label: "В порт", to: "port" },
            { label: "За картой", to: "map" },
            { label: "В горы", to: "ridge", needs: "карта" },
          ],
        },
        {
          id: "map",
          actor: "Ты",
          text: "Карта найдена",
          item: "карта",
          choices: [{ label: "Вернуться", to: "start" }],
        },
        {
          id: "port",
          actor: "Лина",
          text: "На пристани уже ждут",
          choices: [],
        },
        {
          id: "ridge",
          actor: "Лина",
          text: "Тропа на карте привела на вершину",
          choices: [],
        },
      ],
      null,
      2,
    );
    let timer, line;
    get("[type=range]").oninput = (e) =>
      (text.style.maxWidth = e.target.value + "ch");
    text.style.cssText = "max-width:30ch;overflow-wrap:anywhere";
    function finish() {
      clearInterval(timer);
      text.textContent = line || "";
    }
    fast.onchange = () => {
      if (fast.checked) finish();
    };
    function show(game, id) {
      clearInterval(timer);
      const scene = game.go(id);
      get("pre").textContent = game.history.join("\n");
      line = game.history.at(-1);
      buttons.replaceChildren();
      const choice = (label, click) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = click;
        buttons.append(b);
      };
      if (fast.checked) finish();
      else {
        text.textContent = "";
        const segments = parts(line);
        let i = 0;
        timer = setInterval(() => {
          if (!area.isConnected || i >= segments.length) return finish();
          text.textContent += segments[i++];
        }, 35);
        choice("Раскрыть текст", finish);
      }
      scene.options.forEach((c) => choice(c.label, () => show(game, c.to)));
    }
    const parse = () => {
      try {
        const game = story(source.value);
        error.textContent = game.unreachable.length
          ? "Недостижимые концовки · " + game.unreachable.join(", ")
          : "✓";
        return game;
      } catch (e) {
        error.textContent = e.message;
      }
    };
    get("#dialogRun").onclick = () => {
      const game = parse();
      if (game) show(game, game.start);
    };
    get("#dialogExport").onclick = () => {
      if (parse()) download("Dialog.json", source.value);
    };
  }
  // One snapshot per tab. Keep source and wiring offline, never persist compiler logs.
  let lastFailure;
  function capture(p, source) {
    const { nodes, edges, board } = p;
    return Object.freeze({
      at: Date.now(),
      source,
      wiring: JSON.stringify({ board, nodes, edges }, null, 2),
    });
  }
  function failure(snapshot, message) {
    if (snapshot && /Flow\.ino:\d+:/.test(message)) {
      const lines = [
        ...new Set(
          Array.from(message.matchAll(/Flow\.ino:(\d+):/g), (m) =>
            Number(m[1]),
          ),
        ),
      ];
      lastFailure = Object.freeze({ ...snapshot, lines: Object.freeze(lines) });
    }
    return lastFailure;
  }
  function explanation(graph, p) {
    const usage = new Map();
    graph.compile(p, [], usage);
    const lines = graph.validate(p).order.map((n) => {
      const desc = graph.def[n.type][2];
      const sources = p.edges
        .filter((e) => e[1] === n.id)
        .sort((a, b) => a[2] - b[2])
        .map((e) => "#" + e[0]);
      const target = "#" + n.id + " · " + desc + " · ";
      const x = sources[0];
      const conditions = {
        threshold: x + " не меньше " + n.value,
        stateIs: x + " равен " + n.value,
        not: x + " выключен",
        both: "все входы включены",
        either: "хотя бы один вход включён",
        led: x + " включён",
      };
      if (conditions[n.type])
        return (
          target + "Если " + conditions[n.type] + ", включить, иначе выключить."
        );
      if (n.type === "reserve")
        return (
          target +
          "Если возраст " +
          x +
          " меньше " +
          n.value +
          " мс, взять " +
          x +
          ", иначе взять " +
          sources[1] +
          "."
        );
      if (n.type === "timer")
        return (
          target + "Менять сигнал на противоположный каждые " + n.value + " мс."
        );
      return (
        target +
        (sources.length ? "Входы " + sources.join(", ") : "Получить сигнал") +
        (graph.def[n.type][4]
          ? " · " + n.value + " " + graph.def[n.type][4]
          : "")
      );
    });
    return { lines, usage };
  }
  function glossary(nodes) {
    const terms = new Map();
    for (const n of nodes) {
      if (n.pins.length) terms.set("GPIO", "программируемый контакт");
      if (["analog", "ads"].includes(n.type))
        terms.set("ADC", "преобразование напряжения в число");
      if (["pwm", "ramp"].includes(n.type))
        terms.set("PWM", "изменение средней мощности длительностью импульса");
      if (
        [
          "touch",
          "expander",
          "expOut",
          "oled",
          "hour",
          "pressure",
          "ads",
          "lux",
        ].includes(n.type)
      )
        terms.set("I²C", "шина данных и тактирования");
      if (n.type === "hour") terms.set("RTC", "часы реального времени");
      if (n.type === "led") terms.set("LED", "светодиод");
      if (n.type === "debug") terms.set("USB", "последовательная шина");
    }
    return [...terms].map(([k, v]) => k + " · " + v).join("\n");
  }
  function describeTrace(samples, id) {
    const desc = [];
    let prev = null,
      sign = 0;
    for (const sample of samples) {
      if (sample.faults.includes(id) || sample.stale.includes(id)) {
        if (prev !== null) desc.push("пропуск");
        prev = null;
        sign = 0;
        continue;
      }
      const value = sample.values[id];
      if (prev === null) desc.push(value);
      else if (value !== prev) {
        const direction = Math.sign(value - prev);
        const mark =
          (direction > 0 ? "рост до " : "спад до ") +
          value +
          " · " +
          sample.t +
          " ms";
        if (direction !== sign) desc.push(mark);
        else desc[desc.length - 1] = mark;
        sign = direction;
      }
      prev = value;
    }
    return desc.join(" → ");
  }
  function interval(text, t) {
    const sections = text
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const m = line.match(/^(\d+)\s+(\d+)\s+(.{1,100})$/);
        if (!m || +m[1] >= +m[2])
          throw Error("Подпись · начало конец описание");
        return { start: +m[1], end: +m[2], name: m[3] };
      });
    return sections
      .filter((s) => s.start <= t && t < s.end)
      .map((s) => s.name)
      .join(" · ");
  }
  function clip(csv, index, until, sections) {
    const [header, ...points] = csv
      .trim()
      .split(/\r?\n/)
      .filter((s) => s.trim());
    if (index < 0 || until < index || until >= points.length)
      throw Error("Выберите границы");
    return {
      kind: "mango-signal/1",
      csv: [header, ...points.slice(0, until + 1)].join("\n"),
      index,
      sections,
    };
  }
  function tracks(table, dial, ticks, radius) {
    const r = radius ?? 35;
    if (
      !Number.isFinite(r) ||
      r <= 0 ||
      !Number.isSafeInteger(ticks) ||
      ticks < 1 ||
      ticks > 512
    )
      throw Error("Диск");
    const shape = (deg, dist) =>
      [
        50 + dist * Math.sin((Math.PI * deg) / 180),
        50 - dist * Math.cos((Math.PI * deg) / 180),
      ].join(" ");
    const paths = [];
    for (let i = 0; i < ticks; i++)
      paths.push(
        '<path data-division="' +
          i +
          '" stroke="#142b3d" stroke-width=".55" d="M50 1v4" transform="rotate(' +
          (i * 360) / ticks +
          ' 50 50)"/>',
      );
    for (const [index, bits] of (table || []).entries()) {
      const start = (index * 360) / table.length,
        end = ((index + 1) * 360) / table.length;
      [...bits].forEach((v, j) => {
        const ri = 8 + 12 * j,
          ro = ri + 11;
        paths.push(
          '<path data-bit="' +
            v +
            '" fill="' +
            (v === "1" ? "#0c4960" : "#ddf8f0") +
            '" d="M' +
            shape(start, ri) +
            " A" +
            ri +
            " " +
            ri +
            " 0 0 1 " +
            shape(end, ri) +
            " L" +
            shape(end, ro) +
            " A" +
            ro +
            " " +
            ro +
            " 0 0 0 " +
            shape(start, ro) +
            'Z"/>',
        );
      });
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      2 * r +
      'mm" height="' +
      2 * r +
      'mm" viewBox="0 0 100 100"><circle cx="50" cy="50" r="49.7" fill="#fff" stroke="#142b3d" stroke-width=".6"/>' +
      paths.join("") +
      '<path stroke="#e85839" stroke-width="1" d="M50 50L' +
      shape(dial, 47) +
      '"/></svg>'
    );
  }
  // Одна строка на узел и по одному ответвлению на каждую связь.
  // Избегаем наложений и пересечений даже при перекрытии блоков в редакторе.
  function relief(p) {
    let y=5;
    const marks=[];
    for(const n of p.nodes){
      const targets=p.edges.filter(e=>e[0]===n.id);
      const mid=y+8*Math.max(1,targets.length);
      const type=String(n.type).replace(/[^a-zA-Z0-9_]/g,"").slice(0,14);
      marks.push(`<rect x="5" y="${mid-5}" width="46" height="10" rx="2"/><text x="8" y="${mid+1.3}">${Number(n.id)} ${type}</text>`);
      targets.forEach(([,dest,port],i)=>{
        const h=y+8+i*16;
        marks.push(`<path d="M51 ${mid}H64V${h}H112"/><path fill="black" d="M112 ${h-3}l5 3-5 3Z"/><rect x="120" y="${h-5}" width="30" height="10"/><text x="123" y="${h+1.3}">${Number(dest)} / ${Number(port)+1}</text>`);
        for(let j=0;j<=port&&j<8;j++) marks.push(`<circle cx="${72+5*j}" cy="${h-3}" r="1" fill="black"/>`);
      });
      y+=16*Math.max(1,targets.length)+4;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="155mm" height="${y}mm" viewBox="0 0 155 ${y}"><title>Слева источник, справа номер приёмника и вход. Точки обозначают вход.</title><g stroke="black" stroke-width="1" fill="none" font-size="3.6" font-family="monospace">${marks.join("").replaceAll("<text ",'<text stroke="none" fill="black" ')}</g></svg>`;
  }
  return {
    explanation,
    glossary,
    relief,
    describeTrace,
    interval,
    clip,
    tracks,
    capture,
    failure,
    index,
    next,
    notes,
    changes,
    speech,
    parts,
    story,
    editor,
    bus,
  };
})();
if (typeof module !== "undefined") module.exports = LessonTools;
