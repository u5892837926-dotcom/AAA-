"""Capture 1440x900 acceptance screenshots for all 17 redesigned interiors."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

ROOT = Path(os.getenv("BASE_DIST", "dist")).resolve()
OUT_DIR = Path("docs/gemini-rooms")
OUT_DIR.mkdir(parents=True, exist_ok=True)
OVERVIEW_PATH = Path(
    r"C:\Users\ZhuanZ1\.gemini\antigravity\brain\9e2c1535-43f0-4326-8337-ae6e9b4ecfa8\scratch\rooms_overview.png"
)
OVERVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)

INTERIORS = json.loads(Path("public/data/interiors.json").read_text("utf-8"))
LOCATIONS = json.loads(Path("public/data/locations.json").read_text("utf-8"))
LOC_BY_ID = {l["id"]: l for l in LOCATIONS}

EXCLUDED = {"urban_village", "old_town", "night_market"}
TARGETS = [r for r in INTERIORS if r["id"] not in EXCLUDED]
NIGHT_ROOMS = {"bar", "club"}

# Put priority rooms first so logs highlight them immediately.
PRIORITY = ["hospital", "bar", "delivery_hub"]
TARGETS.sort(key=lambda r: (PRIORITY.index(r["id"]) if r["id"] in PRIORITY else 99, r["id"]))


def make_save_payload(base_env: dict, loc_id: str, map_id: str, minute: int) -> str:
    env = json.loads(json.dumps(base_env))
    state = env["state"]
    state["activeMapId"] = map_id
    state["currentLocationId"] = loc_id
    state["mapLocations"] = {**(state.get("mapLocations") or {}), map_id: loc_id}
    state["clockMinutes"] = minute
    state["phase"] = "business"
    state["interiorEventTurns"] = {loc_id: state["turn"]}
    env["savedAt"] = "2026-12-28T12:00:00.000Z"
    return json.dumps(env, ensure_ascii=False)


def main() -> None:
    assert len(TARGETS) == 17, f"Expected 17 target rooms, got {len(TARGETS)}"
    errors: list[str] = []
    console_errors: list[str] = []
    failed_requests: list[str] = []
    hashes: dict[str, str] = {}

    with sync_playwright() as pw:
        exe = os.getenv("CHROMIUM")
        if not exe:
            fallback = Path(r"C:\Users\ZhuanZ1\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe")
            exe = str(fallback) if fallback.is_file() else None
        browser = pw.chromium.launch(executable_path=exe) if exe else pw.chromium.launch(channel="chrome")
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda msg: console_errors.append(msg.text)
            if msg.type == "error"
            else None,
        )
        page.on(
            "requestfailed",
            lambda req: failed_requests.append(f"{req.url}: {req.failure}"),
        )

        def handle(route):
            url_path = route.request.url.split("localhost/", 1)[1].split("?", 1)[0]
            if "fusion-pixel.css" in url_path:
                route.fulfill(status=200, content_type="text/css", body="")
                return
            target = ROOT / url_path
            if target.is_file():
                route.fulfill(path=target)
            else:
                failed_requests.append(f"404 {url_path}")
                route.abort()

        page.route("http://localhost/**", handle)

        # Create a clean isolated save via the real new-game wizard.
        page.goto("http://localhost/index.html")
        page.wait_for_load_state("networkidle")
        page.locator("button").filter(has_text="新游戏").first.click()
        page.wait_for_timeout(300)
        for _ in range(8):
            start_btn = page.locator("button").filter(has_text="确认开局").first
            if start_btn.is_visible():
                start_btn.click()
                break
            next_btn = page.locator("button").filter(has_text="下一步").first
            if next_btn.is_visible():
                next_btn.click()
                page.wait_for_timeout(200)
                continue
            page.wait_for_timeout(200)
        page.wait_for_selector(".city-map-frame", timeout=10000)
        page.wait_for_timeout(600)

        # Trigger an explicit manual save or read auto save if present; fallback to slot1.
        base_raw = page.evaluate(
            """() => {
                for (const k of ['gaoqiang_life_save_auto_v1','gaoqiang_life_save_slot1_v1']) {
                    const v = localStorage.getItem(k);
                    if (v) return v;
                }
                return null;
            }"""
        )
        if not base_raw:
            page.locator("button").filter(has_text="存档").first.click()
            page.wait_for_timeout(300)
            page.locator("button").filter(has_text="保存").first.click()
            page.wait_for_timeout(300)
            base_raw = page.evaluate(
                """() => {
                    for (const k of ['gaoqiang_life_save_auto_v1','gaoqiang_life_save_slot1_v1','gaoqiang_life_save_slot2_v1']) {
                        const v = localStorage.getItem(k);
                        if (v) return v;
                    }
                    return null;
                }"""
            )
        assert base_raw, "Failed to initialize isolated save in localStorage"
        base_env = json.loads(base_raw)

        for idx, room in enumerate(TARGETS, 1):
            rid = room["id"]
            loc = LOC_BY_ID[rid]
            minute = 21 * 60 if rid in NIGHT_ROOMS else 12 * 60
            payload = make_save_payload(base_env, rid, loc["mapId"], minute)

            page.evaluate(
                """(raw) => {
                    localStorage.setItem('gaoqiang_life_save_auto_v1', raw);
                }""",
                payload,
            )
            page.goto("http://localhost/index.html")
            page.wait_for_selector("button:has-text('继续闯荡')", timeout=10000)
            page.locator("button").filter(has_text="继续闯荡").first.click()
            page.wait_for_selector(".city-map-frame", timeout=10000)
            page.wait_for_timeout(350)

            enter_btn = page.locator("button").filter(has_text="进店").first
            assert enter_btn.is_visible(), f"[{rid}] missing 进店 button"
            enter_btn.click()
            page.wait_for_selector(".interior-top-bar strong", state="attached", timeout=10000)

            # Close random indoor surprise modal if it appeared.
            close_surprise = page.locator(".interior-surprise-modal button:has-text('✕')")
            if close_surprise.count() > 0 and close_surprise.first.is_visible():
                close_surprise.first.click()
                page.wait_for_timeout(150)

            title = (page.locator(".interior-top-bar strong").text_content() or "").strip()
            assert title == room["name"], f"[{rid}] title mismatch: {title!r} != {room['name']!r}"

            # Allow camera smoothing and sprites/textures to settle.
            page.wait_for_timeout(750)
            out_path = OUT_DIR / f"{rid}.png"
            page.screenshot(path=str(out_path))
            digest = hashlib.sha256(out_path.read_bytes()).hexdigest()
            hashes[rid] = digest
            print(f"[{idx:02d}/17] {rid:<18} map={loc['mapId']:<8} t={minute//60:02}:00 title={title} sha={digest[:10]}", flush=True)

        browser.close()

    assert len(set(hashes.values())) == 17, f"Duplicate screenshots detected: {hashes}"
    # Ignore benign missing fusion-pixel.css font if not bundled in dev/dist.
    fatal_failed = [u for u in failed_requests if "fusion-pixel" not in u]
    assert not errors, f"Page errors: {errors}"
    assert not console_errors, f"Console errors: {console_errors}"
    assert not fatal_failed, f"Failed requests: {fatal_failed}"

    # Build 5x4 contact sheet in scratch dir for quick sanity check.
    cols, rows = 5, 4
    tw, th = 360, 225
    sheet = Image.new("RGB", (cols * tw, rows * th), (15, 20, 28))
    draw = ImageDraw.Draw(sheet)
    for i, room in enumerate(TARGETS):
        img = Image.open(OUT_DIR / f"{room['id']}.png").convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
        x, y = (i % cols) * tw, (i // cols) * th
        sheet.paste(img, (x, y))
        draw.rectangle([x, y, x + 180, y + 20], fill=(10, 14, 22))
        draw.text((x + 6, y + 4), room["id"], fill=(254, 240, 138))
    sheet.save(OVERVIEW_PATH)
    print(f"OK: 17 unique screenshots saved to {OUT_DIR}, overview at {OVERVIEW_PATH}")


if __name__ == "__main__":
    main()
