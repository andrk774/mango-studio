"""Run with node dist/race.cjs on the local FPV_PORT."""

import json
import os
import shutil
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    p = b.new_page(viewport={"width": 800, "height": 590})
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.set_default_timeout(30000)
    p.goto("http://127.0.0.1:" + os.getenv("FPV_PORT", "8791") + "/")
    p.wait_for_selector("#fly:enabled")
    click, q = p.click, p.locator
    click("#edit")
    click("#world")
    click("details:has(#addArch) summary")
    click("#addArch")
    expect(q("#groupN")).to_contain_text("3")
    click("#pinEye")
    click("#pinEye")
    click("#tourScene")
    expect(q("#tourStep")).to_have_text("2 / 2")
    click("#lightCompare")
    expect(q("#lighting img")).to_have_count(2)
    assert q("#lighting img").first.get_attribute("src") != q(
        "#lighting img"
    ).last.get_attribute("src")
    with p.expect_download() as dl:
        click("#planSvg")
    assert "bridge" in dl.value.path().read_text()
    p.check("#bareScene")
    click("details:has(#createLayer) summary")
    p.check("#lockLayer")
    click("#addArch")
    expect(q("#hint")).to_contain_text("открытый слой")
    expect(q("#groupN")).to_contain_text("0")
    assert not errors, errors
    b.close()
    print("Scene controls OK")
