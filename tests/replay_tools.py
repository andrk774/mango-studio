"""Verify real WebGL contact thumbnails with a synthetic local flight."""

from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = browser.new_page(viewport={"width": 1100, "height": 760})
    page.set_default_timeout(45000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route(
        "**/*",
        lambda r: (
            r.fulfill(
                path=Path(__file__).resolve().parents[1] / "Mango-Studio.html",
                content_type="text/html",
            )
            if r.request.url.startswith("http://localhost:8798/")
            else r.abort()
        ),
    )
    page.goto("http://localhost:8798/")
    page.wait_for_selector("#studioHome")
    page.evaluate("""()=>{
        const rec={win:false,course:{map:0,name:'Replay',points:[[0,4,20]]},config:LabKit.presets[0],mode:'angle',time:9,splits:[9],
          frames:Array.from({length:10},(_,i)=>[i,i/2,i+4,38-i*2,0,0,0,1,1,1,i===9?1:0]),
          marks:[{at:2,text:'Prompt'}]}
        if(!LabKit.validRecord(rec)) throw Error('fixture')
        fpvSet('records',[rec])
    }""")
    page.click("#tabFPV")
    q = page.frame_locator("#flightFrame").locator
    q("[data-act=journal]").first.click()
    q("[data-record='0']").click()
    q("#analyse").click()
    q("#cuts").evaluate("e=>e.closest('details').open=true")
    q("#cuts").fill("0 1\n2 3\n5 9 0.5")
    q("#showCuts").click()
    expect(q("#contacts canvas")).to_have_count(3, timeout=30000)
    assert (
        q("#contacts canvas").evaluate_all(
            "nodes=>new Set(nodes.map(canvas=>canvas.toDataURL())).size"
        )
        == 3
    )
    q("#checkFrame").click()
    expect(q("#frameReport")).to_contain_text("Подъём")
    q("#contacts button").nth(2).click()
    expect(q("#speed")).to_contain_text("0.5×", timeout=12000)
    assert 5 <= float(q("#seek").input_value()) <= 9
    assert not errors, errors
    print(
        "Three distinct WebGL thumbnails, framing report, third cut and playback speed OK"
    )
    browser.close()
