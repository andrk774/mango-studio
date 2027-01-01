"""Flow clip with timer warm-up, stylus switch, project and Retro reading."""

import os
import shutil
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1360, "height": 920})
    page.set_default_timeout(5800)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    url = "http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/"
    page.goto(url + "#Flow")
    q = page.locator
    js = page.evaluate
    js("openProject(Graph.make('dev',['analog','threshold','led']),'Steps')")
    page.click("#testFlow")
    page.get_by_text("Курсор и порог", exact=True).click()
    q("#signalCsv").fill("ms,1\n0,0\n10,980\n20,NaN\n30,80\n40,999")
    q("#signalNotes").fill("10 30 Нагрев")
    page.click("#stepSignal")
    page.click("#stepSignal")
    expect(q("#trendLine")).to_contain_text("Нагрев")
    assert q("#oscillo path").first.get_attribute("d").count("M") == 2
    page.click("#measureStart")
    page.click("#stepSignal")
    with page.expect_download() as save:
        page.click("#clipTrace")
    q("#signalCsv").fill("ms,1\n0,0")
    q("#loadClip").set_input_files(save.value.path())
    expect(q("#signalStatus")).to_contain_text("2/3 · 10 ms")
    page.click("#prevStep")
    expect(q("#signalStatus")).to_contain_text("2/3 · 10 ms")
    page.click("#modal form button")
    js("openProject(Graph.make('dev',['button','led']),'Wire')")
    js("""()=>{
      const button=qs('[data-out]')
      button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'mouse',bubbles:true}))
      button.click()
      const input=qs('[data-in]')
      input.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}))
      input.click()
    }""")
    expect(q("#wires [data-wire]")).to_have_count(1)
    assert (
        js("Number.parseFloat(getComputedStyle(qs('[data-wire]')).strokeWidth)") >= 3.5
    )
    page.get_by_text("На лист 2", exact=True).click()
    assert js("get('draft').p.nodes.some(n=>n.sheet===2)")
    page.goto(url + "#Retro")
    page.reload()
    page.get_by_text("Редактор диалогов", exact=True).click()
    area = q("details").filter(has=q("#dialogRun")).last
    area.locator("[type=range]").evaluate(
        "e=>{e.value=12;e.dispatchEvent(new Event('input'))}"
    )
    page.click("#dialogRun")
    q("#dialogChoices button").first.focus()
    page.keyboard.down("Enter")
    page.keyboard.down("Enter")
    page.keyboard.up("Enter")
    expect(area.locator(".speaker")).to_contain_text("выберем?")
    expect(q("#dialogChoices")).to_contain_text("В порт")
    assert area.locator(".speaker").evaluate(
        "e=>e.scrollWidth<=e.clientWidth && e.clientHeight>32"
    )
    assert not errors, errors
    print("Flow and Retro lesson controls OK")
    browser.close()
