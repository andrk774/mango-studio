// One small, bounded truth table for the open Flow graph. Unknown inputs
// propagate through combinational logic; outputs with stored state are rejected.
const LabExercises = (() => {
  function truth(p, G) {
    const { order, links } = G.validate(p, false);
    const sensors = ["touch", "button", "expander"];
    const sources = order.filter((n) => sensors.includes(n.type)),
      outputs = order.filter((n) =>
        ["led", "expOut", "debug"].includes(n.type),
      );
    if (
      !outputs.length ||
      sources.length > 6 ||
      order.some(
        (n) =>
          ![
            ...sensors,
            "led",
            "expOut",
            "debug",
            "both",
            "either",
            "pass",
            "not",
            "value",
          ].includes(n.type) ||
          n.start !== undefined ||
          (n.type === "value" && ![0, 1].includes(n.value)),
      )
    )
      return null;
    return {
      ids: order.map((n) => n.id),
      rows: Array.from({ length: 1 << sources.length }, (_, i) => {
        const bits = new Map(sources.map((s, j) => [s.id, (i >> j) & 1]));
        return order.map((n) => {
          const [a, b] = links.get(n.id).map((id) => bits.get(id) ?? "?");
          const value = sensors.includes(n.type)
            ? bits.get(n.id)
            : n.type === "value"
              ? n.value
              : n.type === "both"
                ? a === 0 || b === 0
                  ? 0
                  : a === 1 && b === 1
                    ? 1
                    : "?"
                : n.type === "either"
                  ? a === 1 || b === 1
                    ? 1
                    : a === 0 && b === 0
                      ? 0
                      : "?"
                  : n.type === "not"
                    ? a === "?"
                      ? "?"
                      : 1 - a
                    : a;
          bits.set(n.id, value);
          return value;
        });
      }),
    };
  }
  function mount(el, p) {
    const table = truth(p, Graph);
    if (table) {
      el.insertAdjacentHTML(
        "beforeend",
        `<details class="eng" id="truthBench"><summary>${tr("Таблица истинности открытой схемы", "Truth table for this diagram")}</summary><p>${tr("Номера блоков по порядку вычисления. Знак ? означает неопределённый вход или результат.", "Block IDs in evaluation order. ? means an unknown input or output.")}</p><pre></pre></details>`,
      );
      qs("#truthBench pre").textContent = [
        table.ids.map((id) => "#" + id),
        ...table.rows,
      ]
        .map((row) => row.map((cell) => String(cell).padEnd(6)).join(""))
        .join("\n");
    }
    el.insertAdjacentHTML(
      "beforeend",
      `<details class="eng" id="buttonTest"><summary>${tr("Одиночное, двойное и долгое нажатие", "Single, double and long press")}</summary>
      <div class="wrap"><label>${tr("Окно пары", "Double ms")} <input id="pairMs" type="number" value="350" min="80" max="1000" step="1" required></label><label>${tr("Долгое, мс", "Long ms")} <input id="longMs" type="number" value="700" min="100" max="5000" required></label>
      ${button("buttonProbe", tr("Кнопка", "Push"))}</div><output id="pressLabel"></output></details>
     <details class="eng" id="ledBanner"><summary>${tr("Проверка трёх LED-панелей", "Three-panel LED test")}</summary>
     <label>${tr("Текст", "Text")} <input type="text" id="scrollWord" maxlength="40" value="Mango →"></label>
     <label>${tr("Сдвиг", "Shift")} <input id="scrollStep" type="range" min="0" max="210" value="30"></label>
     <div class="wrap">${[1, 2, 3].map((i) => `<label><input type="checkbox" data-mirror="${i}">↔ ${i}</label>`).join("")}</div>
     <canvas id="matrixCanvas" width="432" height="80" style="width:100%;max-width:432px"></canvas></details>`,
    );
    const banner = qs("#matrixCanvas").getContext("2d"),
      mirrored = all("[data-mirror]");
    const redraw = () => {
      banner.fillStyle = "#16293d";
      banner.fillRect(0, 0, 432, 80);
      banner.fillStyle = "#adf5bd";
      banner.font = "bold 46px sans-serif";
      const word = qs("#scrollWord").value + "   ";
      const dx = Math.max(banner.measureText(word).width, 64);
      mirrored.forEach((box, i) => {
        banner.save();
        banner.beginPath();
        banner.rect(i * 144 + 1, 0, 142, 80);
        banner.clip();
        if (box.checked) {
          banner.translate((2 * i + 1) * 144, 0);
          banner.scale(-1, 1);
        }
        for (let x = -(+qs("#scrollStep").value % dx); x < 432; x += dx)
          banner.fillText(word, x, 56);
        banner.restore();
      });
    };
    qs("#ledBanner").oninput = redraw;
    redraw();
    const probe = qs("#buttonProbe"),
      label = qs("#pressLabel");
    let at = null,
      pending = null;
    probe.style.touchAction = "none";
    probe.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      probe.setPointerCapture(e.pointerId);
      at = performance.now();
    };
    probe.onpointercancel = () => {
      at = null;
    };
    probe.onpointerup = (e) => {
      if (!e.isPrimary || at == null) return;
      const ms = performance.now() - at;
      at = null;
      const pair = qs("#pairMs"),
        long = qs("#longMs");
      if (!pair.checkValidity() || !long.checkValidity())
        return (label.textContent = "⚠ ms");
      if (ms >= long.valueAsNumber) {
        clearTimeout(pending);
        pending = null;
        label.textContent =
          tr("Долгое", "Long") + " · " + Math.round(ms) + " ms";
      } else if (pending !== null) {
        clearTimeout(pending);
        pending = null;
        label.textContent = tr("Двойное", "Double");
      } else {
        label.textContent = "…";
        pending = setTimeout(() => {
          pending = null;
          label.textContent = tr("Одиночное", "Single");
        }, pair.valueAsNumber);
      }
    };
    const ops = ["AND", "OR", "XOR", "NAND", "NOR", "XNOR"];
    el.insertAdjacentHTML(
      "beforeend",
      `<details class="eng" id="gateGame"><summary>${tr("Угадайте логический элемент", "Find the hidden gate")}</summary><div class="wrap"><label>A <input id="bitA" type="checkbox"></label><label>B <input id="bitB" type="checkbox"></label>${button("readGate", tr("Измерить", "Read"))}<select id="gateGuess" aria-label="Gate">${ops.map((x) => "<option>" + x + "</option>").join("")}</select>${button("guessGate", tr("Ответить", "Guess"))}${button("resetGate", tr("Новая задача", "New round"))}</div><pre id="gateLog"></pre><output id="gateStatus"></output></details>
   <details class="eng" id="reflex"><summary>${tr("Реакция на свет", "Light reaction time")}</summary><p>${tr("Нажмите при появлении сигнала. Результат включает задержки экрана и ввода.", "Press on the signal. Includes display and input latency.")}</p>${button("reflexStart", tr("Старт", "Start"))} ${button("reflexPress", tr("Нажать", "Press"))} <output id="reflexTime"></output></details>`,
    );
    let secret, rows;
    function reset() {
      rows = new Set();
      secret = Math.floor(Math.random() * ops.length);
      qs("#gateStatus").textContent = qs("#gateLog").textContent = "";
    }
    reset();
    bind("#resetGate", reset);
    bind("#readGate", () => {
      const a = +qs("#bitA").checked,
        b = +qs("#bitB").checked;
      const y = [a & b, a | b, a ^ b][secret % 3] ^ +(secret >= 3);
      rows.add(a + " " + b + " → " + y);
      qs("#gateLog").textContent = [...rows].join("\n");
    });
    bind(
      "#guessGate",
      () =>
        (qs("#gateStatus").textContent =
          ops[secret] === qs("#gateGuess").value ? "✓" : "×"),
    );
    const start = qs("#reflexStart"),
      press = qs("#reflexPress"),
      result = qs("#reflexTime");
    let timer, shown;
    const clear = () => {
      clearTimeout(timer);
      press.disabled = true;
      start.disabled = false;
      press.classList.remove("accent");
    };
    clear();
    start.onclick = () => {
      start.disabled = true;
      press.disabled = false;
      shown = null;
      result.textContent = "…";
      timer = setTimeout(
        () => {
          if (!press.isConnected || !qs("#reflex").open) return clear();
          shown = performance.now();
          result.textContent = "● " + tr("Сигнал", "Go");
          press.classList.add("accent");
        },
        800 + Math.random() * 2200,
      );
    };
    press.onclick = () => {
      result.textContent =
        shown == null
          ? tr("Фальстарт", "False start")
          : Math.round(performance.now() - shown) + " ms";
      clear();
    };
    qs("#reflex").ontoggle = (e) => {
      if (!e.target.open) {
        clear();
        result.textContent = "";
      }
    };
  }
  return { truth, mount };
})();
if (typeof module !== "undefined") module.exports = LabExercises;
