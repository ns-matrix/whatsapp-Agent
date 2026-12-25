"""Optional UI smoke test. Requires Python Playwright and Chromium; uses isolated DB."""
import os, subprocess, tempfile, time, urllib.request, json, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
PORT=os.environ.get("UI_TEST_PORT","3047")
TOKEN="local-ui-test-only-token"
class MockLLM(BaseHTTPRequestHandler):
    def do_POST(self):
        request=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        text=request['messages'][-1]['content']
        greeting=text=='Hello'
        reply={"reply":"Welcome to Karma Fire Protection LLP! I am your AI assistant." if greeting else "I can record your quotation enquiry. Which site area?", "action":"reply", "intent":"greeting" if greeting else "quotation", "lead":not greeting, "summary":text, "details":{}}
        payload=json.dumps({"model":"mock-ui","choices":[{"message":{"content":json.dumps(reply)}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(payload)))
        self.end_headers();self.wfile.write(payload)
mock=ThreadingHTTPServer(("127.0.0.1",0),MockLLM)
threading.Thread(target=mock.serve_forever,daemon=True).start()
with tempfile.TemporaryDirectory() as temp:
    env={**os.environ,"ADMIN_TOKEN":TOKEN,"CONFIG_SECRET":"local-test-only-secret","DB_PATH":str(Path(temp)/"test.sqlite"),"PORT":PORT,"HOST":"127.0.0.1","LIVE_SEND":"false","LLM_BASE_URL":"http://127.0.0.1:"+str(mock.server_port)+"/v1","LLM_MODEL":"mock-ui","LLM_API_KEY":"","KNOWLEDGE_AUTO_SYNC":"false","QR_ENABLED":"true"}
    server=subprocess.Popen(["node","server/index.mjs"],cwd=ROOT,env=env)
    try:
        url="http://127.0.0.1:"+PORT
        for _ in range(50):
            try:
                urllib.request.urlopen(url+"/health",timeout=1)
                break
            except Exception:
                time.sleep(.2)
        with sync_playwright() as p:
            executable=os.environ.get("CHROMIUM_PATH")
            browser=p.chromium.launch(headless=True,**({"executable_path":executable} if executable else {}),args=["--no-sandbox"])
            page=browser.new_page(viewport={"width":1440,"height":1000})
            errors=[]
            page.on("pageerror",lambda err: errors.append(str(err)))
            page.goto(url)
            page.get_by_label("Admin token").fill(TOKEN)
            page.get_by_role("button",name="Access workspace").click()
            page.get_by_role("heading",name="Agent overview").wait_for()
            if os.environ.get("UI_SCREENSHOT"):
                page.screenshot(path=os.environ["UI_SCREENSHOT"],full_page=True)
            page.get_by_role("button",name="Test conversation").click()
            page.get_by_role("button",name="Hello",exact=True).click()
            page.get_by_role("button",name="Send test").click()
            page.get_by_text("Hello! I’m the Karma Fire AI assistant.",exact=False).wait_for()
            page.get_by_role("button",name="I need a quotation for 10 extinguishers").click()
            page.get_by_role("button",name="Send test").click()
            page.get_by_text("I can record your quotation request for 10 extinguishers",exact=False).wait_for()
            page.get_by_role("button",name="Leads",exact=True).click()
            page.get_by_text("I need a quotation for 10 extinguishers",exact=True).wait_for()
            page.get_by_role("combobox",name="Lead channel").select_option("sandbox")
            page.get_by_role("textbox",name="Search leads").fill("extinguishers")
            page.get_by_text("I need a quotation for 10 extinguishers",exact=True).wait_for()
            # Synthetic long QR identity, without an adapter or external delivery.
            response=page.request.post(url+"/api/qr/inbound",
                headers={"Authorization":"Bearer "+TOKEN},
                data={"id":"ui-long-id-fixture","external":"1234567890123456789012345678901234567890@lid","body":"Hello"})
            assert response.ok
            page.get_by_role("button",name="Memory",exact=True).click()
            page.get_by_role("textbox",name="Search customer").fill("12345678901234567890")
            long_contact=page.locator(".memory-list .contact").first
            long_contact.wait_for()
            long_contact.click()
            page.get_by_role("button",name="Open chat").wait_for()
            assert page.locator(".memory-list").evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
            assert long_contact.locator("b").evaluate("(el) => el.scrollWidth > el.clientWidth")
            page.get_by_role("button",name="Audit",exact=True).click()
            page.get_by_role("heading",name="Data change record").wait_for()
            page.get_by_role("button",name="Configure workflow").click()
            page.get_by_role("heading",name="Enquiry collection flow").wait_for()
            page.get_by_role("button",name="Customer profiles").click()
            page.get_by_role("button",name="Open chat").click()
            page.get_by_role("heading",name="Conversation inbox").wait_for()
            assert page.locator(".contacts").evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
            assert page.get_by_role("button",name="Send manual reply").is_disabled()
            # Conversation filter and collapsible customer inspector.
            page.get_by_role("combobox",name="Filter conversations").select_option("live")
            assert page.locator(".contact-list .avatar-sandbox").count()==0
            page.get_by_role("button",name="Hide customer details",exact=True).click()
            assert page.locator("#customer-inspector").count()==0
            page.get_by_role("button",name="Show customer details",exact=True).click()
            page.locator("#customer-inspector").wait_for()
            page.get_by_role("button",name="Notes (0) & history").click()
            page.get_by_role("heading",name="Internal notes").wait_for()
            page.get_by_role("button",name="Open chat").click()
            page.get_by_role("heading",name="Conversation inbox").wait_for()
            page.get_by_role("button",name="Reports",exact=True).click()
            page.get_by_role("heading",name="Conversation intelligence").wait_for()
            page.get_by_role("button",name="Skills",exact=True).click()
            page.get_by_role("heading",name="Agent skills").wait_for()
            page.get_by_label("Reply engine").select_option("hybrid")
            page.get_by_label("Routing method").select_option("hedge")
            page.get_by_role("button",name="Save routing").click()
            page.get_by_text("Saved",exact=True).wait_for()
            page.get_by_role("button",name="Benchmark saved models").click()
            page.get_by_text("Valid JSON",exact=True).wait_for()
            # Local CRM screens and edit/save flow (synthetic catalogue only).
            page.get_by_role("button",name="CRM",exact=True).click()
            page.get_by_role("heading",name="Customer operations").wait_for()
            page.get_by_role("tab",name="Catalogue").click()
            page.get_by_role("button",name="New",exact=True).click()
            page.get_by_label("Product / service",exact=True).fill("UI fixture product")
            page.get_by_label("Unit price (INR)",exact=True).fill("120")
            page.get_by_role("button",name="Save",exact=True).click()
            page.get_by_text("UI fixture product",exact=True).wait_for()
            page.get_by_role("tab",name="Calendar").click()
            page.get_by_role("button",name="Add resource").click()
            page.get_by_label("Person / room",exact=True).fill("UI fixture resource")
            page.get_by_role("button",name="Save",exact=True).click()
            page.get_by_text("UI fixture resource",exact=True).wait_for()
            for width in [390,768,1440]:
                page.set_viewport_size({"width":width,"height":900})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), width
            page.get_by_role("tab",name="Campaigns").click()
            page.get_by_role("button",name="New",exact=True).click()
            page.get_by_text("No opted-in QR contacts.",exact=True).wait_for()
            page.keyboard.press("Escape")
            assert page.get_by_role("dialog").count()==0
            page.get_by_role("button",name="Settings",exact=True).click()
            page.get_by_label("Base URL").fill("http://127.0.0.1:31415/v1")
            page.get_by_label("Model ID").fill("test-model")
            page.get_by_role("button",name="Save provider").click()
            page.get_by_text("Saved",exact=True).wait_for()
            page.set_viewport_size({"width":390,"height":844})
            page.get_by_role("heading",name="Agent settings").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.get_by_role("button",name="Toggle navigation").click()
            page.get_by_role("button",name="Memory",exact=True).click()
            page.get_by_role("heading",name="Customer memory").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            assert page.locator(".memory-list").evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
            page.get_by_role("button",name="Toggle navigation").click()
            page.keyboard.press("Escape")
            assert page.get_by_role("button",name="Toggle navigation").get_attribute("aria-expanded")=="false"
            # Mobile inbox is a two-step list/chat flow with a back control.
            page.get_by_role("button",name="Open chat").click()
            page.get_by_role("heading",name="Conversation inbox").wait_for()
            page.get_by_role("button",name="Back to conversations").click()
            assert page.locator(".contacts").is_visible()
            page.locator(".contact-list .contact").first.click()
            assert page.locator(".chat").is_visible()
            page.get_by_role("button",name="Show customer details",exact=True).click()
            page.locator("#customer-inspector").wait_for()
            page.get_by_role("button",name="Close customer details panel").click()
            assert page.locator("#customer-inspector").count()==0
            for width in [390,768,1024,1440]:
                page.set_viewport_size({"width":width,"height":900})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), width
            assert not errors, errors
            browser.close()
            print("PASS: login, hybrid playground, lead capture, routing, benchmark, provider settings, mobile viewport; no browser errors.")
    finally:
        server.terminate()
        server.wait(timeout=10)
        mock.shutdown();mock.server_close()
