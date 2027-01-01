"""Router fixture and local replay in the Studio electronics panel."""

import json
import os
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 820})
    page.set_default_timeout(7000)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/#Flow")
    page.click("#pins")
    q = page.locator
    q("details").filter(has=q("#traceFile")).last.locator("summary").first.click()
    page.on("request", lambda r: requests.append(r.url))
    root = q("#traceFile").locator("..").locator("..")
    out = root.locator("pre")
    root.locator("input[type=number]").first.fill("0")
    q("#traceNext").click()
    expect(out).to_contain_text("2000 ms · t1 #1 ACK")
    if os.getenv("ROUTER_EXAMPLE"):
        for _ in range(2):
            q("#traceFile").set_input_files(os.environ["ROUTER_EXAMPLE"])
            expect(out).to_contain_text("lesson1 · 2 пакетов")
            expect(out).to_contain_text("2000 ms · t1 #1 TX")
        root.locator("input[type=number]").first.fill("180000")
        expect(out).to_contain_text("просрочено · удержание 23 °C")
    with page.expect_download() as d:
        q("#traceSave").click()
    archive = json.loads(d.value.path().read_text())
    assert archive["labels"] == {"t1": "S1", "t2": "S2"}
    assert not requests and not errors, (requests, errors)
    print("Studio local Router replay and export OK")
    page.set_viewport_size({"width": 780, "height": 920})
    page.evaluate("document.documentElement.style.zoom='2'")
    q("#electronicsLab summary").click()
    q("#eeTopic").select_option("rotation")
    graph = q("#eeGraph").inner_html()
    result = q("#eeResult").inner_text()
    q("#eeFields input").first.fill("1.5")
    expect(q("#eeResult")).not_to_have_text(result)
    assert graph and graph == q("#eeGraph").inner_html()
    for item in (q("#eeFields label").first, q("#eeResult")):
        item.scroll_into_view_if_needed()
        expect(item).to_be_visible()
        box = item.bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= 781, box
        assert item.evaluate(
            "n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1"
        )
    page.evaluate("document.documentElement.style.zoom='1'")
    page.evaluate("openProject(Graph.make('dev',['timer','led']),'Before')")
    page.evaluate("document.body.setAttribute('data-arena', '')")
    page.evaluate(
        "() => { window.callLab=async()=>{throw new Error('Flow.ino:2: error')} }"
    )
    page.click("#usb")
    page.evaluate("qs('#build').disabled=false")
    page.click("#build")
    expect(q("#inspectFailure")).to_be_visible()
    page.evaluate("openProject(Graph.make('dev',['button','led']),'After')")
    page.click("#usb")
    page.click("#inspectFailure")
    expect(q("#modal")).to_contain_text("timer")
    expect(q("#modal mark")).to_contain_text("2 ·")
    assert not errors, errors
    browser.close()
