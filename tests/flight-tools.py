"""Browser scenarios. Run against the built FPV server with FPV_PORT set."""

import json
import os
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    p = browser.new_page(viewport={"width": 840, "height": 610})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.add_init_script(
        """
        window.mock={id:"Test HID",index:0,buttons:[{pressed:false}],connected:true,axes:[0,0,0,0]};
        Object.defineProperty(navigator,"getGamepads",{value:()=>[mock]});
    """
    )
    p.goto("http://127.0.0.1:" + os.getenv("FPV_PORT", "8791") + "/")
    p.wait_for_selector("#fly:enabled")
    click = p.click
    click("[data-act=settings]")
    p.check("#padOn")
    p.check("#steady")
    p.fill("#padLabel", "Учебный")
    p.select_option("#pauseButton", "0")
    click("details:has(#measureAxis) summary")
    p.evaluate("mock.axes=[.7,.12,.7,.12]")
    expect(p.locator("#axisStages")).to_contain_text("DZ")
    expect(p.locator("#crossTalk")).to_contain_text("12.0%")
    assert p.evaluate("stickTrace.getContext('2d').getImageData(0,0,224,224).data.some(x=>x===124)")
    p.evaluate("mock.axes=[0,0,0,0]")
    click("#save")
    click("[data-act=settings]")
    expect(p.locator("#padLabel")).to_have_value("Учебный")
    click("#save")
    click("#fly")
    expect(p.locator("#steadyFrame")).to_be_visible(timeout=15000)
    p.evaluate("mock.buttons[0].pressed=true")
    expect(p.locator("[data-act=resume]")).to_be_visible()
    click("[data-act=resume]")
    p.wait_for_timeout(500)
    expect(p.locator("[data-act=resume]")).to_be_hidden()
    p.evaluate("mock.buttons[0].pressed=false")
    assert not errors,errors
    browser.close()
    print("FPV labelled controller, diagnostics, overlay and pause edge OK")
