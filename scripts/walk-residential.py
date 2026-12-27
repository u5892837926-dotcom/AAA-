"""End-to-end verification and acceptance screenshots for residential district, home, and neighbors."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

import os
ARTIFACT_DIR = Path("docs/residential")
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
def save_shot(page, tick, name: str):
    page.mouse.move(10, 360)
    page.wait_for_timeout(450)
    tick(4)
    out = ARTIFACT_DIR / f"{name}.jpg"
    page.screenshot(path=str(out))
    print(f"SHOT {name} -> {out}", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport=dict(width=1440, height=900))
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: print("PAGEERR", e, flush=True) or errors.append(str(e)))

    def handle(r):
        rel = r.request.url.split("localhost/")[1].split("?")[0]
        target = Path("dist") / rel
        if target.is_file():
            r.fulfill(path=target)
        else:
            r.abort()

    page.route("http://localhost/**", handle)
    page.clock.set_fixed_time(1800000000)
    page.add_init_script(
        """{
        const q=[];window.requestAnimationFrame=f=>q.push(f)
        window.step=n=>{window.ms??=performance.now()+100;for(let i=0;i<n;i++){ms+=50;q.splice(0).forEach(f=>f(ms))}}
        }"""
    )

    def tick(n=1):
        page.evaluate("n=>step(n)", n)

    page.goto("http://localhost/street.html")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=start]").first.click(force=True)
    page.locator(".dq-intro-skip").wait_for(state="visible",timeout=12000)
    page.wait_for_timeout(1800)
    page.locator(".dq-intro-skip").click(force=True)
    page.locator(".dq-intro-chip").first.click(force=True)
    def next_step():
        page.locator(".dq-intro-panel .dq-primary-btn").click(force=True)
    next_step()
    page.locator("[data-origin-id]").first.click(force=True)
    next_step()
    cards = page.locator(".dq-intro-card-compact")
    cards.nth(0).click(force=True)
    cards.nth(1).click(force=True)
    page.locator(".dq-intro-card-flaw").first.click(force=True)
    next_step()
    next_step()
    page.wait_for_timeout(1000)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click(force=True)
    tick(6)
    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state")
    start = state()["cash"]
    print("Starting cash", start, state()["flags"])
    def walk(key, frames):
        page.keyboard.down(key)
        tick(frames)
        page.keyboard.up(key)
        page.wait_for_timeout(160)
        tick(2)
        print(key, page.locator("body").inner_text()[-105:])
    walk("d",14)
    walk("w",22)
    walk("e",2)
    walk("w",8)
    walk("a",12)
    walk("w",7)
    walk("a",12)
    walk("w",5)
    walk("e",2)
    page.locator("button").filter(has_text="定下顶楼单间").first.click(force=True)
    page.wait_for_timeout(300)
    assert state()["cash"] == start - 900
    assert "day1_lodging" in state()["flags"]
    page.keyboard.press("Escape")
    walk("d",32)
    walk("e",3)
    tick(12)
    assert "走出出租屋" in page.locator("body").inner_text()
    save_shot(page,tick,"walk-in")
    assert not errors, errors
