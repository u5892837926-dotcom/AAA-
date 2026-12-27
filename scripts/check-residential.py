"""End-to-end verification and acceptance screenshots for residential district, home, and neighbors."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

import os
ARTIFACT_DIR = Path(os.getenv("RES_ARTIFACT_DIR", "docs/residential"))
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

    root = Path("dist")
    def handle(r):
        rel = r.request.url.split("localhost/")[1].split("?")[0]
        target = root / rel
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

    page.goto("http://localhost/street.html?perf")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=start]").first.click(force=True)
    page.wait_for_timeout(400)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click(force=True)
    page.wait_for_timeout(150)

    # Seed ample cash in browser auto save and reload so upgrade/rent flows are deterministic
    page.evaluate(
        """() => {
            const raw = localStorage.getItem('gaoqiang_life_save_auto_v1');
            if (!raw) throw new Error('missing auto save');
            const env = JSON.parse(raw);
            env.state.cash = 15000;
            env.state.clockMinutes = 720;
            env.state.flags = Array.from(new Set([...(env.state.flags || []), 'day1_started']));
            localStorage.setItem('gaoqiang_life_save_auto_v1', JSON.stringify(env));
        }"""
    )
    page.goto("http://localhost/street.html?perf")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=continue], [data-menu-id=start]").first.click(force=True)
    page.wait_for_timeout(400)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click(force=True)
    tick(4)

    # 1. Enter residential via alley portal (walk north in alley x=180)
    page.evaluate("__streetPerf.setPlayerPos(180 - 0.36 * -198, -198)")
    tick(3)
    snap = page.evaluate("__streetPerf.getReport().snapshot")
    assert snap.get("alleyPortal") is not None, snap
    page.keyboard.press("e")
    tick(4)
    snap = page.evaluate("__streetPerf.getReport().snapshot")
    assert snap.get("zone") == "residential", snap

    # 2. Verify unrented home door blocks entry
    page.evaluate("__streetPerf.setPlayerPos(180, 46)")
    tick(3)
    page.keyboard.press("e")
    tick(3)
    assert not page.evaluate("__streetPerf.getReport().snapshot.inside"), "unrented door must block entry"
    print("CHECK unrented home door blocked OK", flush=True)

    # 3. Rent from Chen at building 2
    page.evaluate("__streetPerf.setPlayerPos(-120, 46)")
    tick(3)
    page.keyboard.press("e")
    page.wait_for_timeout(200)
    assert page.locator(".dq-drawer").is_visible()
    page.locator("button").filter(has_text="定下顶楼单间").first.click(force=True)
    page.wait_for_timeout(200)
    page.keyboard.press("Escape")
    tick(4)
    print("CHECK rented room from Chen OK", flush=True)

    # 4. Residential Day & Night screenshots (tick past door notice so view is clean)
    page.evaluate("__streetPerf.setMinute(720); __streetPerf.setPlayerPos(10, 260)")
    tick(60)
    save_shot(page, tick, "res-day")

    page.evaluate("__streetPerf.setMinute(1290); __streetPerf.setPlayerPos(10, 260)")
    tick(12)
    save_shot(page, tick, "res-night")
    page.evaluate("__streetPerf.setMinute(840); __streetPerf.setPlayerPos(406, 80)")
    tick(25)
    save_shot(page, tick, "shop")

    # 5. Neighbor NPC screenshots (Qin @07:00, Mei @09:00, Ma @14:00)
    page.evaluate("__streetPerf.setMinute(420)")
    tick(6)
    page.evaluate("__streetPerf.setPlayerPos(-24, 214)")
    tick(6)
    page.keyboard.press("e")
    page.wait_for_timeout(200)
    assert "秦伯" in page.locator(".dq-drawer").inner_text()
    save_shot(page, tick, "npc-qin")
    page.keyboard.press("Escape")

    page.evaluate("__streetPerf.setMinute(540)")
    tick(6)
    page.evaluate("__streetPerf.setPlayerPos(-160, 108)")
    tick(6)
    page.keyboard.press("e")
    page.wait_for_timeout(200)
    assert "梅姨" in page.locator(".dq-drawer").inner_text()
    save_shot(page, tick, "npc-mei")
    page.keyboard.press("Escape")

    page.evaluate("__streetPerf.setMinute(840)")
    tick(6)
    page.evaluate("__streetPerf.setPlayerPos(455, 118)")
    tick(6)
    page.keyboard.press("e")
    page.wait_for_timeout(200)
    assert "马叔" in page.locator(".dq-drawer").inner_text()
    save_shot(page, tick, "npc-ma")
    page.keyboard.press("Escape")

    page.evaluate("__streetPerf.setMinute(990); __streetPerf.setPlayerPos(92, 310)")
    tick(6)
    page.keyboard.press("e")
    page.wait_for_timeout(200)
    assert "放学" in page.locator(".dq-drawer").inner_text()
    save_shot(page, tick, "school-pickup")
    page.keyboard.press("Escape")

    # 6. Enter rental home room (unlocked!) & capture Lv.1 interior
    page.evaluate("__streetPerf.setMinute(660); __streetPerf.setPlayerPos(180, 46)")
    tick(4)
    page.keyboard.press("e")
    tick(6)
    assert page.evaluate("__streetPerf.getReport().snapshot.room") == "home"
    page.evaluate("__streetPerf.setPlayerPos(0, 310)")
    tick(8)
    save_shot(page, tick, "home-before")

    # 7. Open home drawer, test actions + upgrade all 3 categories to Lv.3, capture Lv.3 interior
    page.evaluate("__streetPerf.setPlayerPos(-210, 210)")
    tick(4)
    page.keyboard.press("e")
    page.wait_for_timeout(250)
    assert page.locator(".dq-drawer").is_visible()
    page.locator("button").filter(has_text="卫生间洗澡").first.click(force=True)
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="小厨房做饭").first.click(force=True)
    page.wait_for_timeout(120)
    for level in [2, 3]:
        for kind in ["床铺", "书桌", "家电"]:
            for action in ["网购", "摆放"]:
                label = f"{action}{kind}至 Lv.{level}"
                page.locator("button").filter(has_text=label).first.click(force=True)
                page.wait_for_timeout(150)
    assert "床 Lv.3 · 书桌 Lv.3 · 家电 Lv.3" in page.locator(".dq-drawer").inner_text()
    page.keyboard.press("Escape")
    page.evaluate("__streetPerf.setPlayerPos(0, 310)")
    tick(8)
    save_shot(page, tick, "home-after")
    print("CHECK home upgrade Lv.1 -> Lv.3 OK", flush=True)

    # 8. Move out -> verify door locked again
    page.evaluate("__streetPerf.leaveHome()")
    tick(4)
    page.evaluate("__streetPerf.setPlayerPos(-120, 46)")
    tick(3)
    page.keyboard.press("e")
    page.wait_for_timeout(200)
    page.locator("button").filter(has_text="办理退租").first.click(force=True)
    page.wait_for_timeout(150)
    page.keyboard.press("Escape")
    page.evaluate("__streetPerf.setPlayerPos(180, 46)")
    tick(3)
    page.keyboard.press("e")
    tick(3)
    assert not page.evaluate("__streetPerf.getReport().snapshot.inside"), "vacated door must block entry"
    print("CHECK move-out locks home door OK", flush=True)

    # Generate an isolated save with a separately built baseline; never read user saves.
    root = Path(os.environ["BASE_DIST"])
    page.unroute("http://localhost/**", handle)
    page.route("http://localhost/**", handle)
    page.evaluate("localStorage.clear()")
    page.goto("http://localhost/street.html?skipMenu")
    page.wait_for_timeout(1500)
    key = "gaoqiang_life_save_auto_v1"
    legacy_raw = page.evaluate("key => localStorage.getItem(key)", key)
    original = json.loads(legacy_raw)["state"]
    assert "homeState" not in original
    page.unroute("http://localhost/**")
    root = Path("dist")
    page.route("http://localhost/**", handle)
    page.evaluate("(raw) => localStorage.setItem('gaoqiang_life_save_auto_v1', raw)", legacy_raw)
    page.goto("http://localhost/street.html?perf")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=continue], [data-menu-id=start]").first.click(force=True)
    page.wait_for_timeout(500)
    hud_text = page.locator(".dq-hud-bar").inner_text()
    assert f"{original['cash']:,}" in hud_text, hud_text
    print("CHECK baseline 266d239 save loaded OK:", hud_text.replace("\n", " "), flush=True)

    assert not errors, errors
    browser.close()
    print("ALL RESIDENTIAL CHECKS PASSED", flush=True)
