"""Offline classroom exchange, privacy and scheduling."""
import json
import os
import shutil
from playwright.sync_api import sync_playwright, expect


def attachment(obj,name='test.json'):
    return dict(name=name, mimeType="application/json", buffer=json.dumps(obj).encode())


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = browser.new_page(viewport={"width": 1024, "height": 840})
    p.set_default_timeout(9000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto("http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/")
    q = p.locator
    p.wait_for_selector("#studioHome")
    p.evaluate("""() => {
       const p=Graph.make("dev",["button","led"]);
       p.nodes[0].note="SECRET";
       save("draft",{p,name:"PRIVATE"})
    }""")
    p.click("#lesson07")

    def download(id):
        with p.expect_download() as d:
            p.click("#"+id)
        return d.value.path().read_text()

    q("#student07").fill("PILOT_A")
    p.click("#shareLesson summary")
    q("#classAsk").fill("<script>SECRET()</script>")
    q("#showWork").check()
    q("[data-step07]").first.check()
    sample = json.loads(download("work07"))
    assert sample["consent"] and sample["question"]["node"] == sample["p"]["nodes"][0]["id"]
    assert not q("#showWork").is_checked()
    assert 'PRIVATE' not in str(sample["p"]) and 'SECRET' not in str(sample["p"])
    p.click('summary:has-text("проверить группу")')
    batch=[sample, {**sample,"id":"PILOT_B","question":None}, {**sample,"id":"PILOT_C","consent":False,"steps":[],"question":None}]
    q("#batch07").set_input_files([attachment(row,str(i)+".json") for i,row in enumerate(batch)])
    expect(q("#publicStats")).to_contain_text("Схема · 2/3")
    wall = download("classBoard")
    assert "<script>" not in wall and "&lt;script&gt;" in wall and "PILOT" not in wall
    for key in ["classGallery","classPair"]:
        poster = download(key)
        assert poster.count("<article>")==2 and "PILOT" not in poster and "SECRET" not in poster
    q("#extraId").fill("PILOT_A")
    q("#classEnd").fill("2028-04-03T18:00")
    time = json.loads(download("extraFile"))
    assert time["minutes"]==10
    q("#readExtra").set_input_files(attachment(time))
    expect(q("#personalEnd")).to_contain_text("+10 мин")
    q("#student07").fill("PILOT_D")
    q("#readExtra").set_input_files(attachment(time))
    expect(q("#answer07")).to_contain_text("формат")
    expect(q("#personalEnd")).to_be_empty()
    q("#student07").fill("PILOT_A")
    q("#feedback07").fill("Комментарий 1\nКомментарий 2")
    q("#grades07 details summary").first.click()
    q("#loadFeedback").set_input_files(attachment(json.loads(download("review070"))))
    sel = q("#advice07 select")
    sel.first.select_option(index=1)
    sel.last.select_option(index=2)
    decisions = json.loads(download("advice07 button"))
    assert [x["decision"] for x in decisions["responses"]]==["Принимаю","Отклоняю"]
    p.click("#teamTopics summary")
    p.click("#initTopics")
    q("#teamCode").fill("TEAM")
    p.click("#bookTopic")
    expect(q("#bookings")).to_contain_text("Светофор · TEAM")
    assert q("#selectTopic option").first.is_disabled()
    p.click("#bookTopic")
    expect(q("#answer07")).to_contain_text("уникальный")
    p.click("#cancelTopic")
    assert not q("#selectTopic option").first.is_disabled()
    assert not errors,errors
    browser.close()
    print("Group projects, extensions, feedback and anonymous classroom OK")
