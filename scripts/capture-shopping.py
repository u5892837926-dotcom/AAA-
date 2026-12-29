"""Verify phone shopping product photos, calibrated prices, and doorstep collection in Chrome."""
from __future__ import annotations

import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(os.getenv("BASE_DIST", "dist")).resolve()
OUT_DIR = Path("docs/gemini-shopping")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def main() -> None:
    candidates = [
        os.getenv("CHROMIUM"),
        r"C:\Users\ZhuanZ1\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    exe = next((p for p in candidates if p and Path(p).is_file()), None)
    errors: list[str] = []
    console_errors: list[str] = []
    failed: list[str] = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=exe) if exe else pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: (print("PAGEERR:", e, flush=True), errors.append(str(e))))
        page.on("console", lambda m: (print("CONSOLE_ERR:", m.text, flush=True), console_errors.append(m.text)) if m.type == "error" else None)
        page.on("requestfailed", lambda r: failed.append(f"{r.url}: {r.failure}"))

        def handle(route):
            rel = route.request.url.split("localhost/", 1)[1].split("?", 1)[0]
            if "fusion-pixel.css" in rel:
                route.fulfill(status=200, content_type="text/css", body="")
                return
            target = ROOT / rel
            if target.is_file():
                route.fulfill(path=target)
            else:
                failed.append(f"404 {rel}")
                route.abort()

        page.route("http://localhost/**", handle)
        page.clock.set_fixed_time(1800000000)
        page.add_init_script(
            """{
            const q=[];window.requestAnimationFrame=f=>q.push(f);
            window.step=n=>{window.ms??=performance.now()+100;for(let i=0;i<n;i++){ms+=50;q.splice(0).forEach(f=>f(ms))}}
            }"""
        )

        def tick(n=1):
            page.evaluate("n=>step(n)", n)

        page.goto("http://localhost/street.html?perf")
        page.wait_for_timeout(1100)
        tick(6)
        page.locator("[data-menu-id=start]").first.click(force=True)
        page.wait_for_timeout(350)
        skip = page.get_by_text("跳过", exact=True)
        if skip.is_visible():
            skip.click(force=True)
        page.wait_for_timeout(200)

        # Seed ample cash and active lease in isolated localStorage save
        page.evaluate(
            """() => {
                const raw = localStorage.getItem('gaoqiang_life_save_auto_v1');
                if (!raw) throw new Error('missing auto save');
                const env = JSON.parse(raw);
                env.state.cash = 20000;
                env.state.clockMinutes = 600;
                env.state.chenArc = {
                    ...(env.state.chenArc || {
                        favorability: 50,
                        metTurn: 1,
                        workShiftsCount: 0,
                        nodesDone: [],
                        totalRentPaid: 900,
                    }),
                    stage: 'acquainted',
                    renting: true,
                    arrearsCount: 0,
                };
                env.state.flags = Array.from(new Set([...(env.state.flags || []), 'day1_started', 'day1_lodging']));
                localStorage.setItem('gaoqiang_life_save_auto_v1', JSON.stringify(env));
            }"""
        )
        page.goto("http://localhost/street.html?perf")
        page.wait_for_timeout(1100)
        tick(6)
        page.locator("[data-menu-id=continue], [data-menu-id=start]").first.click(force=True)
        page.wait_for_timeout(450)
        for _ in range(5):
            skip = page.get_by_text("跳过", exact=True)
            if skip.is_visible():
                skip.click(force=True)
                page.wait_for_timeout(200)
        tick(4)

        # Open phone -> 网购 app
        page.keyboard.press("1")
        page.wait_for_timeout(500)
        bag_tab = page.locator(".dq-app.bag").first
        bag_tab.click()
        page.wait_for_timeout(500)
        tick(2)

        # Verify all 13 currently displayed thumbnails loaded (10 items + 3 next-tier furniture)
        thumb_report = page.evaluate(
            """() => Array.from(document.querySelectorAll('.dq-shop-thumb')).map(img => ({
                alt: img.alt,
                src: img.getAttribute('src'),
                complete: img.complete,
                w: img.naturalWidth,
                h: img.naturalHeight,
            }))"""
        )
        assert len(thumb_report) == 13, f"Expected 13 shop thumbs, got {len(thumb_report)}"
        for t in thumb_report:
            assert t["complete"] and t["w"] == 160 and t["h"] == 160, f"Bad thumb: {t}"
        print(f"OK all {len(thumb_report)} shop thumbs verified 160x160", flush=True)

        # Screenshot top half (食品 + 日用品)
        page.screenshot(path=str(OUT_DIR / "shopping-top.png"))
        print("Saved shopping-top.png", flush=True)

        # Scroll to bottom half (电子产品 + 家具)
        page.evaluate("() => { const s = document.querySelector('.dq-phone .dq-scroll'); if (s) s.scrollTop = s.scrollHeight; }")
        page.wait_for_timeout(250)
        page.screenshot(path=str(OUT_DIR / "shopping-bottom.png"))
        print("Saved shopping-bottom.png", flush=True)

        # Order iced Americano coffee (verify ¥18 deducted)
        page.evaluate("() => { const s = document.querySelector('.dq-phone .dq-scroll'); if (s) s.scrollTop = 0; }")
        page.wait_for_timeout(150)
        coffee_card = page.locator(".dq-shop-card").filter(has_text="冰美式咖啡").first
        assert "¥18" in coffee_card.inner_text(), coffee_card.inner_text()
        coffee_card.locator("button").click()
        page.wait_for_timeout(250)
        after_order_cash = page.evaluate("() => JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state.cash")
        assert after_order_cash == 20000 - 18, f"Expected 19982 after ¥18 coffee, got {after_order_cash}"
        print(f"OK ordered coffee: cash={after_order_cash}", flush=True)

        # Close phone, enter residential -> home room -> wardrobe/doorstep drawer to collect
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        page.evaluate("__streetPerf.setPlayerPos(180 - 0.36 * -198, -198)")
        tick(3)
        page.keyboard.press("e")
        tick(4)
        page.evaluate("__streetPerf.setPlayerPos(180, 46)")
        tick(3)
        page.keyboard.press("e")
        tick(6)
        assert page.evaluate("__streetPerf.getReport().snapshot.room") == "home"
        page.evaluate("__streetPerf.setPlayerPos(-210, 210)")
        tick(4)
        page.keyboard.press("e")
        page.wait_for_timeout(350)
        tick(2)
        collect_btn = page.locator("button").filter(has_text="领取 冰美式咖啡").first
        assert collect_btn.is_visible(), "Expected doorstep collect button for coffee"
        page.screenshot(path=str(OUT_DIR / "doorstep-collect.png"))
        print("Saved doorstep-collect.png", flush=True)
        collect_btn.click()
        page.wait_for_timeout(250)
        parcels_left = page.evaluate("() => JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state.doorstepParcels")
        assert parcels_left == [], f"Expected empty doorstepParcels, got {parcels_left}"
        print("OK collected parcel, doorstepParcels=[]", flush=True)

        browser.close()

    assert not errors, f"Page errors: {errors}"
    assert not console_errors, f"Console errors: {console_errors}"
    assert not failed, f"Failed requests: {failed}"


if __name__ == "__main__":
    main()
