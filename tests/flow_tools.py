"""Extra offline interactions for editing, sensors and unpowered board checks."""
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
    q("#bbMask").check()
    q("#bbSpan").select_option("9")
    expect(q("#bbReport")).to_contain_text("1 / 1")
    click("#canvas")
    js("""()=>{
      const dataTransfer=new DataTransfer();
      dataTransfer.setData("application/x-mango-block","not");
      qs("[data-cut]").dispatchEvent(new DragEvent("drop",{dataTransfer,bubbles:true,cancelable:true}));
    }""")
    assert js("get('draft').p.nodes.at(-1).type") == "not"
    assert js("get('draft').p.edges.length") == 3
    click("#undo")
    assert js("get('draft').p.edges") == [[1, 2, 0], [2, 3, 0]]
    js("""()=>{const g=Graph.make();Graph.node(g,"button",0,300);openProject(g,"Input")}""")
    dialogs = []
    def cancel(d):
        dialogs.append(d.message)
        d.dismiss()
    page.once("dialog",cancel)
    click('[data-out="4"]')
    click('[data-in="2"]')
    assert "#1" in dialogs[0] and "#4" in dialogs[0]
    assert js("get('draft').p.edges[0]") == [1,2,0]
    click('.brick[data-id="3"] b')
    click("#onlyBranch")
    expect(q('.brick[data-id="4"]')).to_be_hidden()
    click("#onlyBranch")
    expect(q('.brick[data-id="4"]')).to_be_visible()
    click("#toolsFlow")
    click("#muteFlow")
    click("#usb")
    expect(q("#mutedWarning")).to_contain_text("#3")
    click("#canvas")
    click("#source")
    js("""()=>{const e=qs('.editor textarea'); e.value='// extra\\n'+e.value;
      const i=e.value.indexOf("digitalRead(");e.setSelectionRange(i,i);e.dispatchEvent(new Event("click"))}""")
    expect(q("#inspect")).to_contain_text("#1")
    js("""()=>{const g=Graph.make("dev",["timer","led"]);Graph.line(g,["timer","led"],1);openProject(g,"Blink")}""")
    click("#addBlock")
    click("#macro")
    page.once("dialog",lambda d:d.accept("350"))
    click("[data-macro]")
    assert js("get('draft').p.nodes.filter(n=>n.type==='timer').map(n=>n.value)") == [1000,1000,350,350]
    js("openProject(Graph.make('dev',['analog','threshold','led']),'Set')")
    click('.brick[data-id="2"] b')
    click("#toolsFlow")
    click("#nodeLibrary")
    click("#saveTemplate")
    click("#toolsFlow")
    click("#nodeLibrary")
    click("[data-template-add]")
    js("""()=>{qs('#viewport').focusNode07(4);qs('#param').value=650;qs('#param').dispatchEvent(new Event('change'));}""")
    click("#toolsFlow")
    click("#nodeLibrary")
    page.once("dialog",cancel)
    click("#syncAllTemplates")
    assert "⚠ #4" in dialogs[-1] and "650" in dialogs[-1]
    page.once("dialog",lambda d:d.accept())
    click("#syncAllTemplates")
    assert js("get('draft').p.nodes[3].value")==500
    js("""()=>{project=Flow.make();project.rules[0].op="not";saveQuick();location.hash="Quick"}""")
    click("#toFlow")
    expect(q("#canvas")).to_be_visible()
    assert js("get('draft').p.nodes.map(n=>n.type)") == ["button","not","led"]
    assert js("Graph.run(get('draft').p,{1:{pressed:true}},0)[3].y") == 0
    assert js("Graph.run(get('draft').p,{1:{pressed:false}},0)[3].y") == 1
    click("#usb")
    expect(q("#viewport")).to_contain_text("DTR/RTS")
    js("openProject(Graph.make('dev',['machine','debug']),'State')")
    click("#testFlow")
    click("#signalChecks summary")
    q("#signalCsv").fill("ms\n0\n3001")
    q("#caseName").fill("Transition")
    click("#caseSave")
    click("#testFlow")
    click("#signalChecks summary")
    click("#caseRun")
    expect(q("#caseReport")).to_contain_text("✓ #1 · S0 → S1")
    expect(q("#caseReport")).to_contain_text("⚠ #1 · S1 → S2")
    click("#modal form button")
    click("#measureFlow")
    click("#dataLab summary")
    q("#meterCsv").fill("ms,A,B\n0,1,3\n10,2,5\n20,3,9")
    q("#meterK").fill("2")
    q("#meterBias").fill("1")
    click("#dlResidual")
    expect(q("#dlStatus")).to_contain_text("20 ms · 2")
    click("#modal form button")
    js("location.hash='Lab'")
    q("#start06").wait_for(state="attached")
    js("""()=>{
      qs("#start06").closest("details").open=true;
      const port={getInfo:()=>({}),open:async()=>{},close:async()=>{},
        readable:new ReadableStream({start(c){window.feed=s=>c.enqueue(new TextEncoder().encode(s))}})};
      Object.defineProperty(navigator,"serial",{value:{requestPort:async()=>port}});
    }""")
    q("#feed06").select_option("usb")
    click("#start06")
    js(r"feed('20,45,1010,7\n20,45,1010,10\n')")
    expect(q("#seqLoss")).to_contain_text("2")
    click("#start06")
    assert not errors, errors
    print("Flow editing, templates, branch isolation, muted output, Quick and packet loss OK")
    browser.close()
