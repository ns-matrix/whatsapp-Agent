"""Optional UI smoke test. Requires Python Playwright and Chromium; uses isolated DB."""
import os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
PORT=os.environ.get("UI_TEST_PORT","3047")
TOKEN="local-ui-test-only-token"
with tempfile.TemporaryDirectory() as temp:
    env={**os.environ,"ADMIN_TOKEN":TOKEN,"CONFIG_SECRET":"local-test-only-secret","DB_PATH":str(Path(temp)/"test.sqlite"),"PORT":PORT,"HOST":"127.0.0.1","LIVE_SEND":"false","LLM_BASE_URL":"","LLM_MODEL":"","LLM_API_KEY":""}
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
            page.get_by_text("Welcome to Karma Fire Protection LLP",exact=False).wait_for()
            page.get_by_role("button",name="I need a quotation for 10 extinguishers").click()
            page.get_by_role("button",name="Send test").click()
            page.get_by_text("Thank you for contacting Karma Fire Protection LLP",exact=False).wait_for()
            page.get_by_role("button",name="Leads",exact=True).click()
            page.get_by_text("I need a quotation for 10 extinguishers",exact=True).wait_for()
            page.get_by_role("button",name="Settings",exact=True).click()
            page.get_by_label("Base URL").fill("http://127.0.0.1:31415/v1")
            page.get_by_label("Model ID").fill("test-model")
            page.get_by_role("button",name="Save provider").click()
            page.get_by_text("Saved",exact=True).wait_for()
            page.set_viewport_size({"width":390,"height":844})
            page.get_by_role("heading",name="Agent settings").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            assert not errors, errors
            browser.close()
            print("PASS: login, playground, lead capture, provider settings, mobile viewport; no browser errors.")
    finally:
        server.terminate()
        server.wait(timeout=10)
