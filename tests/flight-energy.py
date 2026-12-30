"""Check replay tools and the energy experiment with a synthetic 36 W flight."""
import os
import json
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    p = b.new_page(viewport={"width": 1400, "height": 900})
    p.set_default_timeout(15000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.goto("http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/")
    p.wait_for_selector("#studioHome")
    p.evaluate("""()=>{
      const course={map:0,name:'Test',points:[[0,4,20]]};
      const times=[0,.013,.853,1];
      const rec={win:false,course,config:LabKit.presets[0],time:1,mode:'angle',splits:[1],
        frames:times.map(t=>[t,0,4,0,0,0,0,1,1,1,t===1?1:0]),
        data:times.map(t=>[0,0,0,0,12,3,0,1,1,1,1]),
        usedWh:.01,cellDelta:[0,.3,.2,.1],wind:0,
        marks:[{at:.1,text:"Test",audio:"data:audio/ogg;base64,AA=="}]};
      if(!LabKit.validRecord(rec)) throw Error("fixture");
      fpvSet("records",[rec,{...rec,wind:3}]);
    }""")
    p.click("#tabFPV")
    f = p.frame_locator("#flightFrame")
    q = f.locator
    q("[data-act=journal]").first.click()
    q('[data-pin-flight="0"]').click()
    expect(q('[data-pin-flight="0"]')).to_have_attribute("aria-pressed","true")
    q('[data-record="0"]').click()
    q("#analyse").click()
    q("#second").select_option("0")
    expect(q("#conditions")).to_contain_text("wind")
    for _ in range(4):
        q("#framePrev").click()
    q("#frameNext").click()
    expect(q("#sourceFrame")).to_contain_text("0.013 s")
    with p.expect_download() as d:
        q("#quietReplay").click()
    raw = d.value.path().read_bytes()
    assert json.loads(raw)["marks"]==[{"text":"Test","at":.1}]
    q("#fromSec").fill("0.1")
    q("#toSec").fill("0.3")
    q("#loopRange").click()
    p.wait_for_timeout(1200)
    assert .1 <= float(q("#seek").input_value()) <= .3
    q("#hud [data-act=exit]").click()
    q("[data-act=journal]").first.click()
    q("#replayFile").set_input_files(
        {"name":"silent.json","mimeType":"application/json","buffer":raw}
    )
    expect(q("#analyse")).to_be_visible()
    q("#hud [data-act=exit]").click()
    q("[data-act=journal]").first.click()
    q("[data-lab-flight]").first.click()
    p.click("#plots07 details summary")
    expect(p.locator("#plots07 details")).to_contain_text("0.01000 Wh · FPV 0.01000 Wh · Δ 0.00000 Wh")
    with p.expect_download() as d:
        p.click("#plots07 details button")
    assert "0.013,12,3,36" in d.value.path().read_text()
    assert not errors,errors
    b.close()
    print("Protected record, source step, loop, silent replay, conditions and flight energy OK")
