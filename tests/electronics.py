"""Offline browser fixtures for the wiring, Flow and USB tabs."""
import os
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1400, "height": 940})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/#Flow")
    q = page.locator
    js = page.evaluate
    click = page.click
    click("#pins")
    click("#boardLab summary")
    click('[data-hole="A3"]')
    expect(q("#bbReport")).to_contain_text("A3 B3 C3 D3 E3")
    q("#bbText").fill("W P1 N1")
    expect(q("#bbReport")).to_contain_text("STOP")
    with page.expect_download() as dl:
        click("#bbPrint")
    content = dl.value.path().read_text()
    assert "STOP" in content and 'width="50.8mm"' in content
    click("#bbFlow")
    expect(q("#bbReport")).to_contain_text("✓ A1 · J1 · #1")
    q("#bbText").fill("W B1 G2\nW B2 G2")
    expect(q("#bbReport")).to_contain_text("✕ A2 · J2 · #2")
    q("#bbUsb").fill("P1")
    expect(q("#bbReport")).to_contain_text("USB 5 V")
    click("#bbIsolated")
    expect(q("#bbReport")).not_to_contain_text("STOP")
    click("#electronicsLab summary")
    for key in js("[...qs('#eeTopic').options].map(o=>o.value)"):
        q("#eeTopic").select_option(key)
        result = q("#eeResult").inner_text()
        assert result and "undefined" not in result and "NaN" not in result, (key,result)
    q("#eeTopic").select_option("led")
    expect(q("#eeResult")).to_contain_text("300 Ω")
    click("#canvas")
    q("#signalName").fill("A < B")
    q("#signalName").blur()
    expect(q("#wires text").first).to_contain_text("A < B")
    click("#lockPins")
    assert js("get('draft').p.nodes[0].locked")
    click("#debounce")
    js("openProject(Graph.make('dev',['analog','threshold','led']),'Edge')")
    click('.brick[data-id="2"] b')
    click("#batchEdit")
    q("[data-param]").fill("45")
    click("#applyBatch")
    assert js("get('draft').p.nodes[1].value") == 45
    click("#changeBlock")
    q("#nextBlock").select_option("not")
    click("#applyBlock")
    assert js("get('draft').p.nodes[1].type") == "not"
    click("#undo")
    click("#testFlow")
    click("#signalChecks summary")
    q("#signalCsv").fill("ms,1\n0,0\n10,100")
    q("#caseName").fill("ADC")
    click("#caseSave")
    click("#testFlow")
    click("#signalChecks summary")
    click("#caseRun")
    expect(q("#caseReport")).to_contain_text("1 / 1")
    click("#pollCheck")
    expect(q("#caseReport")).to_contain_text("⚠")
    click("#runSignal")
    q("#oscillo svg").click(position={"x": 100, "y": 12})
    expect(q("#tracePoint")).to_contain_text("#1")
    click("#modal form button")
    click("#measureFlow")
    click("#meterAlias")
    expect(q("#meterStatus")).to_contain_text("30.000 Hz")
    click("#dataLab summary")
    q("#meterCsv").fill("B;ms;A\n3;0;1,0\n5;100;2,0\n7;500;3,0")
    q("#dlY").fill("B")
    click("#dlPreview")
    expect(q("#dlStatus")).to_contain_text("✓ 3")
    click("#dlApply")
    click("#dlRegression")
    expect(q("#dlStatus")).to_contain_text("k = 2")
    expect(q("#dlPlot circle")).to_have_count(3)
    click("#dlAnalyze")
    expect(q("#dlStatus")).to_contain_text("400 ms")
    click("#modal form button")
    click("#usb")
    click("#flashTrial summary")
    expect(q("#uartBudget")).to_contain_text("⚠")
    expect(q("#flashMap")).to_contain_text("App")
    js("""()=>{
      qs("#uartStream").closest("details").open=true;
      const port={getInfo:()=>({}),open:async()=>{},close:async()=>{},
        readable:new ReadableStream({start(c){window.feed=s=>c.enqueue(new TextEncoder().encode(s))}})};
      Object.defineProperty(navigator,"serial",{value:{requestPort:async()=>port}});
      window.recorded="";
      window.showSaveFilePicker=async()=>({name:"Mock.txt",createWritable:async()=>({
        write:async chunk=>window.recorded+=new TextDecoder().decode(chunk),
        close:async()=>window.saved=true
      })});
    }""")
    q("#uartStream").check()
    click("#serial")
    page.wait_for_function("qs('#serialLabel').disabled")
    js(r"""()=>{
      feed('MANGO FLOW 2 dev stale build\n'+Graph.programId(get('draft').p)+' build\n');
      for(let i=0;i<6;i++)feed(Array.from({length:1000},(_,j)=>'v='+(i*1000+j)+'\n').join(''));
    }""")
    page.wait_for_function("recorded.includes('v=5999')")
    expect(q("#bootSeries option")).to_have_count(3)
    expect(q("#bootStatus")).to_contain_text("✓")
    click("#serial")
    page.wait_for_function("window.saved")
    assert js(r"recorded.includes('v=0\n')&&recorded.includes('v=5999\n')")
    js("location.hash='Retro'")
    q("#p4revision").fill("3.0")
    assert q("#p4images").inner_text().count("✕") == 2
    q("#p4revision").fill("3.1")
    expect(q("#p4images")).to_contain_text("✓ Retro-P4-rev31.bin")
    assert not errors, errors
    print("Wiring, print scale, lab topics, editor, scenarios, flash model and P4 compatibility OK")
    browser.close()
