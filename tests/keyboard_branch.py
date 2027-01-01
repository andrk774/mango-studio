"""Check keyboard navigation and a predicted write on a branching Flow graph."""

import os
import shutil

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1380, "height": 920})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.set_default_timeout(4000)
    page.goto("http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/#Flow")
    page.wait_for_selector("#viewport")
    page.evaluate("""()=>{
      const p=Graph.make("dev");
      const light=Graph.node(p,"led",560,360);
      p.edges.push([2,light.id,0]);
      Graph.compile(p);
      openProject(p,"Fork");
    }""")
    for dest in [3, 4]:
        page.evaluate("document.querySelector('#viewport').focusNode07(1)")
        page.locator("#inspect button").filter(has_text="→ #2").press("Enter")
        expect(page.locator("#inspect strong").first).to_contain_text("#2")
        options = page.locator("#inspect button").filter(has_text="→ #")
        expect(options).to_have_count(2)
        options.first.focus()
        if dest == 4:
            page.keyboard.press("Tab")
        page.keyboard.press("Enter")
        expect(page.locator("#inspect strong").first).to_contain_text("#" + str(dest))
        expect(page.locator('#world [data-id="' + str(dest) + '"]')).to_be_focused()
    page.click("#source")
    page.get_by_text("Тетрадь прогноза", exact=True).click()
    page.select_option("#lineStudy", "2")
    for prediction, expected in [("0", "совпало"), ("1", "проверьте условие")]:
        page.fill("#lineForecast", prediction)
        page.click("#lineStep")
        expect(page.locator("details:has(#lineStep) [role=status]")).to_contain_text(
            expected
        )
    page.click("#toolsFlow")
    with page.expect_download() as download:
        page.click("#reliefExport")
    svg = download.value.path().read_text()
    assert "<svg" in svg and "</svg>" in svg
    assert not errors, errors
    browser.close()
    print("PASS keyboard fork 1 → 2 → 3/4 and sketch predictions")
