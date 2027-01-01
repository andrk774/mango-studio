"""Run with Python + Playwright after npm run build. No network or board required."""

import json
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = browser.new_page(viewport={"width": 1360, "height": 900})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(30000)
    p.route(
        "**/*",
        lambda request: (
            request.fulfill(
                path=Path(__file__).resolve().parents[1] / "Mango-Studio.html",
                content_type="text/html",
            )
            if request.request.resource_type == "document"
            else request.abort()
        ),
    )
    p.goto("http://localhost:8798/#Flow")
    js = p.evaluate

    def file(button, name):
        js(
            "id=>{let el=document.querySelector(id);for(let p=el;p;p=p.parentNode) if(p.tagName==='DETAILS')p.open=true}",
            button,
        )
        with p.expect_download() as event:
            p.click(button)
        d = event.value
        assert d.suggested_filename == name
        return json.loads(d.path().read_text())

    js("()=>openProject(Graph.make('dev',['button','led']),'test')")
    bill = file("#estimateBank", "flow-budget.json")
    assert bill["format"] == "MangoStudio/BOM1"
    assert len(bill["items"]) == 2
    p.click("#profilesCheck summary")
    expect(p.locator("#pinReport")).to_contain_text("ADC 409")
    p.click("#pins")
    js("()=>document.querySelector('#eeTopic').closest('details').open=true")
    p.select_option("#eeTopic", "canBus")
    p.click("#canPlay")
    p.wait_for_function(
        "()=>document.querySelectorAll('#eeFields input')[9].valueAsNumber>=2"
    )
    p.click("#canPlay")
    expect(p.locator("#eeResult")).to_contain_text("◀")
    p.select_option("#eeTopic", "bridge")
    p.locator("#eeFields select").first.select_option("?")
    expect(p.locator("#eeResult")).to_contain_text("D1")
    js("()=>Classroom07.render()")
    lesson = file("#club07", "open-lesson.json")
    assert lesson["format"] == "MangoStudio/Club1"
    assert "led" in lesson["parts"]
    print("flow-budget.json, open-lesson.json OK")
    js("()=>{dismiss();measurementLab(Graph.make())}")
    p.fill("#meterCsv", "ms,A,B\n0,0.1,0.1\n1,0.1,0.1\n2,0.1,0.1")
    p.click("#dataLab summary")
    p.click("#dlRegression")
    expect(p.locator("#dlStatus")).to_contain_text("A = const")
    js("()=>{dismiss();beacons()}")
    js("()=>document.querySelector('#lightGrid').closest('details').open=true")
    p.click("#lightGrid button")
    expect(p.locator("#lightScore")).to_contain_text("2/2")
    js("()=>{dismiss();robotWorld('F')}")
    p.click("#gridRoute summary")
    p.fill("#routeSize", "2")
    p.fill("#cartStart", "0")
    p.fill("#cartGoal", "2")
    p.click("#findRoute")
    expect(p.locator("#routeReport")).to_contain_text("0 1 2")
    print("Regression, game, CAN, bridge and route OK")
    assert not errors, errors
    browser.close()
