"""End-to-end verification and acceptance screenshots for the three rental furniture tiers."""
from pathlib import Path
from playwright.sync_api import sync_playwright

import os
ARTIFACT_DIR = Path(os.getenv("RES_ARTIFACT_DIR", "furniture-shots"))
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport=dict(width=2640, height=1200))
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: print("PAGEERR", e, flush=True) or errors.append(str(e)))

    root = Path(os.getenv("BASE_DIST", "dist"))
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

    # Optionally load the new build with an isolated save from the baseline.
    root = Path("dist")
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

    # 4. Enter rental home room (unlocked!) & capture Lv.1 interior
    page.evaluate("__streetPerf.setMinute(660); __streetPerf.setPlayerPos(180, 46)")
    tick(4)
    page.keyboard.press("e")
    tick(6)
    assert page.evaluate("__streetPerf.getReport().snapshot.room") == "home"
    page.evaluate("__streetPerf.setPlayerPos(0, 310)")
    tick(8)

    def capture(level, minute=660):
        page.evaluate("""m => {
          __streetPerf.setMode(1,false);
          __streetPerf.setPlayerPos(0,180);
          __streetPerf.setMinute(m);
        }""", minute)
        tick(15)
        page.wait_for_timeout(3550)
        page.evaluate("m => __streetPerf.setMinute(m)",minute)
        tick(1)
        report = page.evaluate("__streetPerf.getReport()")
        assert report["snapshot"]["room"] == "home"
        assert int(report["clock"]["minute"]) == minute
        page.screenshot(path=str(ARTIFACT_DIR / f"room-L{level}-{minute//60:02}h.png"))
        print(level,report["clock"]["hhmm"],flush=True)

    capture(1)
    for level in (2,3):
        page.evaluate("__streetPerf.setPlayerPos(-210,210)")
        tick(4)
        page.keyboard.press("e")
        page.wait_for_timeout(250)
        for kind in ["床铺", "书桌", "家电"]:
            for action in ["网购", "摆放"]:
                label = f"{action}{kind}至 Lv.{level}"
                page.locator("button").filter(has_text=label).first.click(force=True)
                page.wait_for_timeout(150)
        assert f"床 Lv.{level} · 书桌 Lv.{level} · 家电 Lv.{level}" in page.locator(".dq-drawer").inner_text()
        page.keyboard.press("Escape")
        capture(level)
    for minute in (480,960,1260):
        capture(3,minute)
    assert not errors,errors
    browser.close()
