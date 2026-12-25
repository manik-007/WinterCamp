"""Check scroll narration on the built public pages."""
from playwright.sync_api import sync_playwright
import shutil, os
with sync_playwright() as driver:
    browser=driver.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for width in (320,1440):
        page=browser.new_page(viewport={'width':width,'height':810},reduced_motion='reduce')
        page.set_default_timeout(4500)
        page.add_init_script('''window.tracks=[]; const Original=window.Audio;
            window.Audio=class extends Original {constructor(){super();tracks.push(this)}}''')
        page.goto(os.getenv("CAMP_URL","http://localhost:4590"))
        assert page.evaluate("tracks.every(t=>t.paused)")
        page.locator('.listen').first.click()
        for i in range(6):
            page.locator('.tale').nth(i).evaluate("el=>el.scrollIntoView({block:'center'})")
            page.wait_for_function("tracks.some(t=>!t.paused && t.currentTime>0 && t.src.endsWith('story%d.mp3'))"%i)
            assert page.evaluate("tracks.filter(t=>!t.paused).length")==1
        page.click('#silence')
        page.locator('.tale').first.evaluate("el=>el.scrollIntoView({block:'center'})")
        page.wait_for_timeout(550)
        assert page.evaluate("tracks.every(t=>t.paused)")
        page.close()
        print(width,'narration passed')
