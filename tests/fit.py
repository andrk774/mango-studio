import os
import shutil
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    p=browser.new_page(viewport={"width":1050,"height":820})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto("http://127.0.0.1:"+os.getenv("MANGO_PORT","8790")+"/")
    q=p.locator
    p.click("#tabDesign")
    p.click("#caseEditor")
    p.click("#fitLab summary")
    for key in p.evaluate("[...qs('#fitTopic').options].map(o=>o.value)"):
        q("#fitTopic").select_option(key)
        text=q("#fitStatus").inner_text()
        assert text and text[0] in "✓⚠" or key=="sd" and "SD" in text,(key,text)
    for key in ("feet","rail"):
        q("#fitTopic").select_option(key)
        with p.expect_download() as d:
            p.click("#fitPart")
        assert d.value.path().stat().st_size > 100
    q("#fitTopic").select_option("push")
    q("#fitInputs input").first.fill("100")
    expect(q("#fitStatus")).to_contain_text("⚠")
    q("#fitTopic").select_option("insert")
    p.evaluate("""()=>{
      for(const [id,v] of [['W',120],['D',80],['ScreenW',56],['ScreenD',44]]){
        const el=qs('#mk'+id);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }""")
    for lcd in ["SSD1306","ST7789"]:
        q("#fitInputs select").select_option(label=lcd)
        with p.expect_download() as d:
            p.click("#fitPart")
        assert d.value.path().stat().st_size > 100
    p.click("#fabTools summary")
    q("#fabMark").fill("07")
    q("#fabMirror").check()
    q("#fabDepth").fill("78.1")
    q("[data-scale]").first.fill("102")
    expect(q("#fabInfo")).to_contain_text("122.40")
    with p.expect_download(timeout=5000) as d:
        p.click("#fabTray")
    assert d.value.path().stat().st_size > 100
    with p.expect_download() as d:
        p.click("#fabPages")
    assert "h100" in d.value.path().read_text()
    assert not errors,errors
    browser.close()
    print("Enclosure fit, feet, rail and interchangeable inserts OK")
