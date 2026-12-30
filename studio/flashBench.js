// Only read protection indicators. An unknown or incomplete response never
// authorizes erasing a board. ESP32 (original) lacks GET_SECURITY_INFO.
const FlashBench = (() => {
  async function check(loader) {
    if (loader.secureDownloadMode) throw Error("STOP · Secure Download");
    let count, boot;
    if (loader.chip.CHIP_NAME === "ESP32") {
      // Espressif ESP32 TRM, eFuse BLK0 RDATA0 FLASH_CRYPT_CNT [26:20],
      // RDATA6 ABS_DONE_0 / ABS_DONE_1 [4:5] (Secure Boot V1 / V2).
      const read = async (word) => {
        const value = await loader.chip.readEfuse(loader, word);
        if (
          !Number.isInteger(value) ||
          value < -2147483648 ||
          value > 0xffffffff
        )
          throw Error("STOP · eFuse");
        return value >>> 0;
      };
      count = ((await read(0)) >>> 20) & 127;
      boot = !!((await read(6)) & 0x30);
    } else {
      const info = await loader.getSecurityInfo();
      if (info?.parsedFlags?.SECURE_DOWNLOAD_ENABLE !== false)
        throw Error("STOP · Secure Download / GET_SECURITY_INFO");
      boot = info.parsedFlags.SECURE_BOOT_EN;
      count = info.flashCryptCnt;
      if (
        !Number.isInteger(count) ||
        count < 0 ||
        count > 7 ||
        typeof boot !== "boolean"
      )
        throw Error("STOP · GET_SECURITY_INFO");
    }
    if (boot) throw Error("STOP · Secure Boot");
    if (count.toString(2).split("1").length % 2 === 0)
      throw Error("STOP · Flash Encryption");
  }
  function images(revision) {
    const match = /^(\d)\.(\d{1,2})$/.exec(revision.trim());
    if (!match) return null;
    return {
      "Retro-P4-rev1.bin": +match[1] === 1,
      "Retro-P4-rev31.bin": +match[1] === 3 && +match[2] >= 1,
    };
  }
  function checkBackup(bytes, capacity) {
    if (!Number.isSafeInteger(capacity) || capacity < 1 || bytes !== capacity)
      throw Error("STOP · Backup.bin · " + bytes + " / " + capacity + " B");
  }
  function model(size, stop) {
    if (
      !Number.isInteger(size) ||
      size < 0x10000 ||
      size > 16 * 1024 * 1024 ||
      !Number.isInteger(stop) ||
      stop < 0 ||
      stop > size
    )
      throw Error("Flash · 64…16384 KiB");
    const ram = new Uint8Array(size).fill(255);
    ram.fill(0x5a, 0, stop);
    const map = [
      [0, "ROM loader image"],
      [0x8000, "Partitions"],
      [0x9000, "Data"],
      [0x10000, "App"],
    ]
      .filter(([offset]) => offset < size)
      .map(([offset, label], i, parts) => {
        const end = parts[i + 1]?.[0] ?? size;
        const done = ram.subarray(offset, end).indexOf(255);
        return {
          label,
          offset,
          size: end - offset,
          written: done < 0 ? end - offset : done,
        };
      });
    return map;
  }
  function bandwidth(baud, bytes, period) {
    if (![baud, bytes, period].every((x) => Number.isFinite(x) && x > 0))
      throw Error("UART · > 0");
    return (1000 * bytes) / period / (baud / 10);
  }
  function retro() {
    const field = qs("#p4revision");
    field.oninput = () => {
      const status = images(field.value);
      qs("#p4images").textContent = status
        ? Object.entries(status)
            .map(([name, ok]) => (ok ? "✓ " : "✕ ") + name)
            .join(" · ")
        : tr(
            "Укажите ревизию чипа, например 3.1",
            "Enter chip revision, e.g. 3.1",
          );
    };
    field.oninput();
  }
  function ui(place) {
    place.insertAdjacentHTML(
      "beforeend",
      `<details class="eng" id="flashTrial"><summary>${tr("Модель flash и расчёт UART", "Flash model and UART budget")}</summary>
      <p>${tr("Учебная разметка ESP32. Задайте размер образа и сколько успели записать до обрыва. Без USB.", "Example ESP32 layout. Set image size and how much reached flash before disconnect. No USB.")}</p>
      <div class="wrap"><label>Flash, KiB <input id="flashKiB" type="number" min="64" max="16384" value="4096"></label>
      <label>${tr("Записано", "Written")}, KiB <input id="flashCut" type="number" min="0" value="48"></label>
      ${button("flashSim", tr("Моделировать", "Simulate"))}</div><div id="flashMap" role="status"></div>
      <div class="wrap"><label>8N1, baud <input type="number" id="uartBaud" value="9600"></label><label>B <input type="number" id="uartBytes" value="12"></label>
      <label>Δt, ms <input type="number" id="uartMs" value="10"></label></div><output id="uartBudget"></output></details>`,
    );
    const n = (id) => qs("#" + id).valueAsNumber;
    const run = () => {
      try {
        qs("#flashMap").innerHTML = model(
          n("flashKiB") * 1024,
          n("flashCut") * 1024,
        )
          .map(
            (r) =>
              `<div>${r.written === r.size ? "✓" : "⚠"} 0x${r.offset.toString(16)} · ${r.label} <progress max="${r.size}" value="${r.written}"></progress> ${r.written} / ${r.size} B</div>`,
          )
          .join("");
      } catch (e) {
        qs("#flashMap").textContent = e.message;
      }
    };
    const budget = () => {
      try {
        const ratio = bandwidth(n("uartBaud"), n("uartBytes"), n("uartMs"));
        qs("#uartBudget").textContent =
          (ratio > 1 ? "⚠ " : "") +
          (ratio * 100).toFixed(1) +
          " % · " +
          n("uartBaud") / 10 +
          " B/s max";
      } catch (e) {
        qs("#uartBudget").textContent = e.message;
      }
    };
    bind("#flashSim", run);
    qs("#flashTrial").oninput = () => {
      qs("#flashMap").replaceChildren();
      budget();
    };
    run();
    budget();
  }
  return { check, images, checkBackup, model, bandwidth, retro, ui };
})();
if (typeof module !== "undefined") module.exports = FlashBench;
