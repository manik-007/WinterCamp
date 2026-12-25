"""Run after npm run build and python -m http.server 4590 -d dist."""
import os, shutil
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"),args=["--no-sandbox"])
    for w in (320, 1440):
        page=browser.new_page(viewport={"width":w,"height":900}, reduced_motion="reduce" if w==320 else "no-preference")
        page.set_default_timeout(5000)
        errors=[]
        page.on("pageerror",lambda err: errors.append(str(err)))
        page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
        page.goto(os.getenv("CAMP_URL","http://localhost:4590"))
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.click("#motion")
        page.locator(".play").first.click()
        page.locator("#answers button").first.click()
        assert "Try another" in page.inner_text("#hint")
        for i in [1,2,0,1,2]:
            page.locator("#answers button").nth(i).click()
            page.click("#forward")
        assert "passport" in page.inner_text("#quest-title")
        page.emulate_media(media="print")
        assert page.is_visible("#award")
        page.emulate_media(media="screen")
        page.keyboard.press("Escape")
        assert page.locator(".earned").count()==5
        assert not errors, errors
        print(w,"passed")
        page.close()
