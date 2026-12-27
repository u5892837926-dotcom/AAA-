"""End-to-end verification and acceptance screenshots for residential district, home, and neighbors."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ARTIFACT_DIR = Path(r"C:\Users\ZhuanZ1\.gemini\antigravity\brain\378142a7-c807-491e-be26-07bcf57cb18c")
LEGACY_SAVE = Path(r"D:\AI\gpt\saves\auto.json")


def save_shot(page, tick, name: str):
    page.mouse.move(10, 360)
    page.wait_for_timeout(450)
    tick(4)
    out = ARTIFACT_DIR / f"{name}.png"
    page.screenshot(path=str(out))
    print(f"SHOT {name} -> {out}", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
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

    page.goto("http://localhost/street.html?perf")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=start]").first.click()
    page.wait_for_timeout(400)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click()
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
    page.locator("[data-menu-id=continue], [data-menu-id=start]").first.click()
    page.wait_for_timeout(400)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click()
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
    page.locator("button").filter(has_text="定下顶楼单间").first.click()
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
    page.locator("button").filter(has_text="卫生间洗澡").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="小厨房做饭").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="升级床铺至 Lv.2").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="升级床铺至 Lv.3").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="升级书桌至 Lv.2").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="升级书桌至 Lv.3").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="升级家电至 Lv.2").first.click()
    page.wait_for_timeout(120)
    page.locator("button").filter(has_text="升级家电至 Lv.3").first.click()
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
    page.locator("button").filter(has_text="办理退租").first.click()
    page.wait_for_timeout(150)
    page.keyboard.press("Escape")
    page.evaluate("__streetPerf.setPlayerPos(180, 46)")
    tick(3)
    page.keyboard.press("e")
    tick(3)
    assert not page.evaluate("__streetPerf.getReport().snapshot.inside"), "vacated door must block entry"
    print("CHECK move-out locks home door OK", flush=True)

    # 9. Verify real legacy v0.4.0 save loads cleanly (read-only into localStorage)
    legacy_raw = LEGACY_SAVE.read_text(encoding="utf-8")
    page.evaluate("(raw) => localStorage.setItem('gaoqiang_life_save_auto_v1', raw)", legacy_raw)
    page.goto("http://localhost/street.html?perf")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=continue], [data-menu-id=start]").first.click()
    page.wait_for_timeout(500)
    hud_text = page.locator(".dq-hud-bar").inner_text()
    assert "3,000" in hud_text, hud_text
    print("CHECK legacy v0.4.0 save loaded OK:", hud_text.replace("\n", " "), flush=True)

    assert not errors, errors
    browser.close()
    print("ALL RESIDENTIAL CHECKS PASSED", flush=True)
