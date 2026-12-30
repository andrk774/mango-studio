"""Offline Studio UI regressions. Run against tools/serve.cjs with Playwright."""

import os
import shutil
import unittest

from playwright.sync_api import sync_playwright


BASE = "http://127.0.0.1:" + os.getenv("MANGO_PORT", "8790") + "/"


class StudioUI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=shutil.which("chromium"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page(service_workers="block")
        self.page.set_default_timeout(3500)
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("dialog", lambda d: d.accept())
        self.q, self.js = self.page.locator, self.page.evaluate
        self.page.goto(BASE + "#Library")
        self.page.wait_for_selector("#manageProjects")

    def tearDown(self):
        self.page.close()
        self.assertFalse(self.errors)

    def catalog(self):
        self.js("""()=>{
            save('gallery', ['Quartz', 'Spark', 'Delta', 'Clock', 'Lamp'].map(
                name => ({name, p: Graph.make()})));
            save('fleet', [{...currentModel(), alias:'Bird <1>'}]);
            renderAgain();
        }""")
        self.page.click("#manageProjects")

    def fail_writes(self, key):
        self.js("""key=>{
            window.writeItem ??= Storage.prototype.setItem;
            Storage.prototype.setItem = function(k,v) {
                if(k===storageKey('lab', key)) throw new DOMException('Quota', 'QuotaExceededError');
                return writeItem.call(this,k,v);
            };
        }""", key)

    def test_filtered_card_width(self):
        self.catalog()
        card = self.q("[data-doc]").first
        width = card.bounding_box()["width"]
        self.page.fill("#docSearch", "Quartz")
        self.assertEqual(self.q("[data-doc]:visible").count(), 1)
        self.assertAlmostEqual(card.bounding_box()["width"], width, delta=1)

    def test_pin_requires_saved_profile(self):
        self.catalog()
        pin = self.q("[data-pin]").first
        self.fail_writes("desk")
        pin.click()
        self.assertEqual(self.js("Catalog.state().pins ?? []"), [])
        self.assertEqual(pin.get_attribute("aria-pressed"), "false")
        self.assertIn("Закрепить", pin.inner_text())
        self.fail_writes(None)
        pin.click()
        self.assertEqual(pin.get_attribute("aria-pressed"), "true")
        self.assertIn("Открепить", pin.inner_text())
        self.js("locale='en';renderAgain()")
        self.page.click("#manageProjects")
        self.assertIn("Unpin", pin.inner_text())
        pin.click()
        self.assertIn("Pin", pin.inner_text())
        self.assertEqual(self.js("Catalog.state().pins"), [])

    def test_circuit_and_build_move_and_restore(self):
        self.catalog()
        for kind, title in [("gallery", "Quartz"), ("fleet", "Bird <1>")]:
            self.q("#docType").select_option(kind)
            card = self.q("[data-doc]").filter(has_text=title)
            before = self.js("k=>get(k)", kind)
            card.locator("[data-trash]").click()
            self.assertEqual(card.count(), 0)
            notice = self.q("#trashNotice")
            self.assertTrue(notice.is_visible())
            self.assertIn(title, notice.inner_text())
            self.assertEqual(self.q("#docType").input_value(), kind)
            self.fail_writes("bin")
            notice.get_by_role("button", name="Вернуть").click()
            self.assertEqual(self.js("k=>get(k)", kind), before[1:])
            self.assertEqual(len(self.js("get('bin')")), 1)
            self.fail_writes(None)
            notice.get_by_role("button", name="Вернуть").click()
            self.assertEqual(self.js("k=>get(k)", kind), before)
            self.assertEqual(self.js("get('bin')"), [])
            self.assertTrue(card.is_visible())

    def test_partial_writes_leave_no_orphan_or_hidden_card(self):
        self.catalog()
        before = self.js("get('gallery')")
        for failure in ["bin", "gallery"]:
            self.fail_writes(failure)
            self.q("[data-trash]").first.click()
            self.assertEqual(self.js("get('bin',[])"), [])
            self.assertEqual(self.js("get('gallery')"), before)
            self.assertEqual(self.js("localStorage.getItem(storageKey('lab','bin'))"), None)
            self.assertTrue(self.q("#toast").is_visible())
            self.assertIn("Quartz", self.q("[data-doc]").first.inner_text())

    def test_stale_view_and_unacknowledged_storage_write(self):
        self.catalog()
        self.js("""()=>{
            save('gallery', [{name:'New', p:Graph.make()}, ...get('gallery')]);
            const setItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function(k,v) {
                if(k !== storageKey("lab","gallery")) setItem.call(this,k,v);
            };
        }""")
        self.q("[data-trash]").first.click()
        self.assertEqual(self.js("get('bin',[])"), [])
        self.assertTrue(self.q("#toast").is_visible())

    def test_guest_undo_preserves_other_changes(self):
        self.js("window.guestStart=JSON.stringify(localStorage);guestStore=new Map()")
        self.catalog()
        self.js("save('gallery', [{name:'New', p:Graph.make()}, ...get('gallery')])")
        self.q("[data-trash]").first.click()
        self.assertEqual(self.js("get('bin')[0].doc.name"), "Quartz")
        self.page.click("#trashNotice button")
        self.assertEqual(self.js("get('gallery').slice(0,2).map(x=>x.name)"), ["New", "Quartz"])
        self.assertTrue(self.js("JSON.stringify(localStorage)===guestStart"))

    def test_repeated_project_pins_and_feedback_after_retry(self):
        self.catalog()
        self.js("save('gallery',[get('gallery')[0],...get('gallery')]);renderAgain()")
        self.page.click("#manageProjects")
        self.fail_writes("desk")
        self.q("[data-pin]").first.click()
        self.assertTrue(self.q("#toast").is_visible())
        self.fail_writes(None)
        self.q("[data-pin]").first.click()
        self.assertFalse(self.q("#toast").is_visible())
        self.assertEqual(self.q("[data-pin][aria-pressed=true]").count(), 2)

    def test_shelf_and_library_use_same_restore(self):
        self.catalog()
        self.page.click("#closeDocs")
        self.page.click("#removeBuild0")
        self.assertTrue(self.q("#trashNotice").is_visible())
        self.page.click("#trashNotice button")
        self.assertIn("Bird <1>", self.q("[data-drone]").inner_text())
        self.page.click("#templates")
        self.fail_writes("gallery")
        self.q("[data-erase]").first.click()
        self.assertTrue(self.q("#modal [role=alert]").is_visible())
        self.assertEqual(self.q("[data-erase]").count(), 5)
        self.fail_writes(None)
        self.q("[data-erase]").first.click()
        self.assertIn("Quartz", self.q("#modal #trashNotice").inner_text())
        self.page.click("#modal #trashNotice button")
        self.assertEqual(self.q("[data-erase]").count(), 5)

    def test_lamp_only_speaks_current_step_with_local_voice(self):
        self.page.click("#tabFlow")
        self.js("""()=>{
            window.spoken=[];
            window.voices=[{lang:'ru-RU',localService:false},{lang:'en-GB',localService:true}];
            Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
                getVoices:()=>voices,
                speak:u=>spoken.push([u.text,u.voice.lang,u.rate]),
                cancel:()=>spoken.push('stop')
            })});
            window.SpeechSynthesisUtterance = class {constructor(text){this.text=text}};
            save("prefs06",{speechRate:1.3});
        }""")
        self.page.click("#lampLesson")
        hint = self.q("#lampHint")
        self.assertIn("Нажмите", hint.inner_text())
        reader = self.q("#lampRead")
        self.assertFalse(reader.is_visible())
        self.js("voices.push({lang:'ru-RU',localService:true});speechSynthesis.dispatchEvent(new Event('voiceschanged'))")
        self.assertTrue(reader.is_visible())
        reader.click()
        self.page.click("#lampOut")
        reader.click()
        self.page.keyboard.press("Escape")
        self.page.wait_for_function("()=>spoken.at(-1)==='stop'")
        self.assertEqual(self.js("spoken"), [
            ["Нажмите на выход кнопки.", "ru-RU", 1.3], "stop",
            ["Соедините его со входом светодиода.", "ru-RU", 1.3], "stop",
        ])
        self.js("locale='en';save('prefs07',{dual:true})")
        self.page.click("#lampLesson")
        reader.click()
        self.assertEqual(self.js("spoken.at(-1)"), ["Select the button output.", "en-GB", 1.3])

    def test_wire_headers_and_tab_navigation(self):
        self.page.set_viewport_size({"width": 390, "height": 600})
        self.js("""()=>showFlowConnections(Graph.make('dev',
            ['button',...Array(18).fill('pass'),'led']),()=>{},()=>{},()=>{})""")
        self.js("qs('#modal').scrollTop=600")
        headings = self.q(".wireTable th")
        for i in (0, 1):
            self.assertGreaterEqual(headings.nth(i).bounding_box()["y"], self.q("#modal").bounding_box()["y"])
        self.q(".wireTable button").nth(33).focus()
        for key in ["Shift+Tab"] * 12 + ["Tab"] * 14:
            self.page.keyboard.press(key)
            self.assertTrue(self.js("""()=>{
                const rect=document.activeElement.getBoundingClientRect();
                return rect.top>=qs('.wireTable th').getBoundingClientRect().bottom-1 &&
                    rect.bottom<=qs('#modal').getBoundingClientRect().bottom+1;
            }"""))

    def test_dock_pressed_and_keyboard_focus(self):
        self.page.set_viewport_size({"width": 390, "height": 740})
        self.page.emulate_media(reduced_motion="reduce")
        self.js("save('prefs07',{quick:['Library','book07','Flow','Home']});renderAgain()")
        current, command = self.q("#dock07 [aria-current]"), self.q("#dock07 button")
        current.focus()
        self.page.keyboard.press("Tab")
        self.assertTrue(command.evaluate("el=>el.matches(':focus-visible')"))
        self.assertGreaterEqual(command.bounding_box()["height"], 44)
        self.assertNotEqual(command.evaluate("el=>getComputedStyle(el).outlineStyle"), "none")
        command.hover()
        self.page.mouse.down()
        self.assertNotEqual(command.evaluate("el=>getComputedStyle(el).boxShadow"), "none")
        self.assertEqual(command.evaluate("el=>getComputedStyle(el).transform"), "none")
        self.assertEqual(current.get_attribute("aria-current"), "page")


if __name__ == "__main__":
    unittest.main(verbosity=2)
