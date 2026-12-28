"""Capture 1440x900 live Dongqiao Street outdoor reference + all 17 zoomed-out (1.20)
paper-UI interiors and generate 17 side-by-side comparison images + warm-paper index.html.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(os.getenv("BASE_DIST", "dist")).resolve()
OUT_DIR = Path("docs/gemini-rooms")
COMPARE_DIR = OUT_DIR / "compare"
OUT_DIR.mkdir(parents=True, exist_ok=True)
COMPARE_DIR.mkdir(parents=True, exist_ok=True)

SCRATCH_DIR = Path(
    r"C:\Users\ZhuanZ1\.gemini\antigravity\brain\9e2c1535-43f0-4326-8337-ae6e9b4ecfa8\scratch"
)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

INTERIORS = json.loads(Path("public/data/interiors.json").read_text("utf-8"))
LOCATIONS = json.loads(Path("public/data/locations.json").read_text("utf-8"))
LOC_BY_ID = {l["id"]: l for l in LOCATIONS}

EXCLUDED = {"urban_village", "old_town", "night_market"}
TARGETS = [r for r in INTERIORS if r["id"] not in EXCLUDED]
NIGHT_ROOMS = {"bar", "club"}

PRIORITY = ["hospital", "bar", "delivery_hub"]
TARGETS.sort(key=lambda r: (PRIORITY.index(r["id"]) if r["id"] in PRIORITY else 99, r["id"]))


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\msyhbd.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\STKAITI.TTF",
    ):
        if Path(candidate).is_file():
            try:
                return ImageFont.truetype(candidate, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def _find_sunny_seed(turn: int) -> int:
    s = 1001
    while True:
        h = abs(math.sin(s * 0.137 + turn * 91.73) * 10000)
        if (h - math.floor(h)) >= 0.50:
            return s
        s += 1


def make_save_payload(base_env: dict, loc_id: str, map_id: str, minute: int) -> str:
    env = json.loads(json.dumps(base_env))
    state = env["state"]
    state["seed"] = _find_sunny_seed(int(state.get("turn", 1)))
    state["activeMapId"] = map_id
    state["currentLocationId"] = loc_id
    state["mapLocations"] = {**(state.get("mapLocations") or {}), map_id: loc_id}
    state["clockMinutes"] = minute
    state["phase"] = "business"
    state["interiorEventTurns"] = {loc_id: state["turn"]}
    env["savedAt"] = "2026-12-28T12:00:00.000Z"
    return json.dumps(env, ensure_ascii=False)


def build_side_by_side(ref_img: Image.Image, room_img: Image.Image, room: dict, minute: int) -> Image.Image:
    panel_w, panel_h = 960, 600
    header_h, footer_h = 44, 28
    canvas_w = panel_w * 2 + 4
    canvas_h = header_h + panel_h + footer_h
    out = Image.new("RGB", (canvas_w, canvas_h), (36, 29, 23))
    draw = ImageDraw.Draw(out)
    title_font = load_font(20)
    sub_font = load_font(13)

    left = ref_img.resize((panel_w, panel_h), Image.Resampling.LANCZOS)
    right = room_img.resize((panel_w, panel_h), Image.Resampling.LANCZOS)
    out.paste(left, (0, header_h))
    out.paste(right, (panel_w + 4, header_h))
    draw.rectangle([panel_w, 0, panel_w + 3, canvas_h], fill=(214, 164, 96))

    draw.text(
        (16, 10),
        "东桥街 · 街道 (12:00 · scale 1.9481 · 主角 84px)",
        fill=(245, 232, 202),
        font=title_font,
    )
    draw.text(
        (panel_w + 20, 10),
        f"{room['name']} [{room['id']}] ({minute // 60:02d}:00 · scale 1.2000 · 主角 84px)",
        fill=(237, 191, 104),
        font=title_font,
    )
    draw.text(
        (16, header_h + panel_h + 6),
        "沙盘斜俯视同框对比：左侧东桥街街道，右侧完整房间 + 周边（缩放 1.2000，主角大小与街道一致 84px，房间尺寸/陈设不变）",
        fill=(216, 196, 154),
        font=sub_font,
    )
    return out


def write_compare_index(entries: list[dict]) -> None:
    cards = []
    for e in entries:
        cards.append(
            f"""<article class="pair">
  <h2>{e['name']} <small>({e['id']} · {e['time']} · {e['map']})</small></h2>
  <a href="{e['compare_file']}"><img alt="{e['name']} 与东桥街街道对比" src="{e['compare_file']}"></a>
</article>"""
        )
    html = f"""<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>17间室内 vs 东桥街街道 · 并排验收对比</title>
<style>
body{{background:#241d17;color:#f5e8ca;margin:2vw;font:15px 'Microsoft YaHei',system-ui,sans-serif}}
h1{{font-family:'STKaiti','KaiTi',serif;color:#edbf68;margin:0 0 8px}}
p{{color:#d8c49a;margin:0 0 22px;line-height:1.6}}
.pair{{margin:0 0 28px;border:1px solid #625034;border-radius:7px;padding:12px;background:#2e251d}}
.pair h2{{margin:0 0 10px;font-size:18px;font-family:'STKaiti','KaiTi',serif;color:#fff0be}}
.pair h2 small{{font-family:'Microsoft YaHei',sans-serif;font-size:12px;color:#d6c096;font-weight:400}}
img{{display:block;width:100%;border-radius:4px}}
a:hover img{{outline:2px solid #edbf68}}
</style>
<h1>17间室内 × 东桥街街道 · 同框缩放并排验收对比</h1>
<p>同一构建产物、1440×900 视口。左侧为实时抓取的东桥街街道（12:00，scale 1.9481，主角 ≈ 84px），右侧为对应完整室内场景 + 周边（15 间 12:00，酒吧/会所 21:00，沙盘斜俯视 scale 1.2000，主角大小与街道一致 ≈ 84px，房间尺寸/陈设不变）。</p>
{''.join(cards)}
</html>
"""
    (COMPARE_DIR / "index.html").write_text(html, encoding="utf-8")


def main() -> None:
    assert len(TARGETS) == 17, f"Expected 17 target rooms, got {len(TARGETS)}"
    errors: list[str] = []
    console_errors: list[str] = []
    failed_requests: list[str] = []
    hashes: dict[str, str] = {}
    compare_entries: list[dict] = []

    with sync_playwright() as pw:
        exe = os.getenv("CHROMIUM")
        if not exe:
            fallback = Path(r"C:\Users\ZhuanZ1\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe")
            exe = str(fallback) if fallback.is_file() else None
        browser = pw.chromium.launch(executable_path=exe) if exe else pw.chromium.launch(channel="chrome")
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.set_default_timeout(15000)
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

        # 1. Capture live Dongqiao Street outdoor reference from the exact same dist build.
        page.goto("http://localhost/street.html?skipMenu&perf")
        page.wait_for_selector("#street-ui .paper-vitals", timeout=15000)
        page.wait_for_function("() => Boolean(window.__streetPerf)", timeout=15000)
        page.evaluate(
            """() => {
                window.__streetPerf.setMinute(720);
                window.__streetPerf.setMode(1, false, false);
            }"""
        )
        page.wait_for_timeout(1200)
        # Dismiss any intro/tracker dialog overlay if open so reference matches clean play.
        page.evaluate(
            """() => {
                document.querySelectorAll('dialog[open]').forEach(d => d.close());
            }"""
        )
        page.wait_for_timeout(200)
        ref_path = OUT_DIR / "ref-dongqiao-street.png"
        page.screenshot(path=str(ref_path))
        ref_img = Image.open(ref_path).convert("RGB")
        print(f"[REF] dongqiao_street saved to {ref_path}", flush=True)

        # 2. Create a clean isolated save via the real new-game wizard.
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
        page.wait_for_timeout(500)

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

        # 3. Capture all 17 rooms + verify full-bleed canvas and paper UI visibility.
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
            page.wait_for_timeout(300)

            enter_btn = page.locator("button").filter(has_text="进店").first
            assert enter_btn.is_visible(), f"[{rid}] missing 进店 button"
            enter_btn.click()
            page.wait_for_selector(".interior-top-bar strong", state="attached", timeout=10000)

            # Close random indoor surprise modal if it appeared.
            close_surprise = page.locator(".interior-surprise-modal button:has-text('✕')")
            if close_surprise.count() > 0 and close_surprise.first.is_visible():
                close_surprise.first.click()
                page.wait_for_timeout(150)

            # Verify legacy black topbar is hidden and paper UI is visible.
            assert not page.locator(".topbar").is_visible(), f"[{rid}] legacy .topbar is still visible!"
            for sel in (".paper-room-vitals", ".paper-room-clock", ".paper-room-note", ".paper-room-dock"):
                assert page.locator(sel).is_visible(), f"[{rid}] missing paper UI element {sel}"

            clock_text = (page.locator(".paper-room-clock").text_content() or "").strip()
            assert "小雨" not in clock_text, f"[{rid}] expected sunny weather, got clock text: {clock_text!r}"

            canvas_box = page.locator(".interior-canvas").bounding_box()
            assert canvas_box is not None, f"[{rid}] missing .interior-canvas bounding box"
            assert abs(canvas_box["x"]) < 1 and abs(canvas_box["y"]) < 1, f"[{rid}] canvas offset: {canvas_box}"
            assert abs(canvas_box["width"] - 1440) < 1 and abs(canvas_box["height"] - 900) < 1, (
                f"[{rid}] canvas size != 1440x900: {canvas_box}"
            )

            title = (page.locator(".interior-top-bar strong").text_content() or "").strip()
            assert title == room["name"], f"[{rid}] title mismatch: {title!r} != {room['name']!r}"

            page.wait_for_timeout(850)
            out_path = OUT_DIR / f"{rid}.png"
            page.screenshot(path=str(out_path))
            digest = hashlib.sha256(out_path.read_bytes()).hexdigest()
            hashes[rid] = digest

            room_img = Image.open(out_path).convert("RGB")
            compare_img = build_side_by_side(ref_img, room_img, room, minute)
            compare_file = f"{rid}-vs-street.png"
            compare_img.save(COMPARE_DIR / compare_file)
            compare_entries.append(
                {
                    "id": rid,
                    "name": room["name"],
                    "map": loc["mapId"],
                    "time": f"{minute // 60:02d}:00",
                    "compare_file": compare_file,
                }
            )
            print(
                f"[{idx:02d}/17] {rid:<18} map={loc['mapId']:<8} t={minute // 60:02}:00 title={title} sha={digest[:10]}",
                flush=True,
            )

        browser.close()

    assert len(set(hashes.values())) == 17, f"Duplicate screenshots detected: {hashes}"
    fatal_failed = [u for u in failed_requests if "fusion-pixel" not in u]
    assert not errors, f"Page errors: {errors}"
    assert not console_errors, f"Console errors: {console_errors}"
    assert not fatal_failed, f"Failed requests: {fatal_failed}"

    write_compare_index(compare_entries)

    # Save 3 crisp 2x3 review sheets of side-by-side comparisons in scratch dir.
    batch_size = 6
    tw, th = 960, 334
    for b_idx in range(0, len(compare_entries), batch_size):
        batch = compare_entries[b_idx : b_idx + batch_size]
        cols, rows = 2, (len(batch) + 1) // 2
        sheet = Image.new("RGB", (cols * tw, rows * th), (24, 19, 15))
        for i, entry in enumerate(batch):
            img = (
                Image.open(COMPARE_DIR / entry["compare_file"])
                .convert("RGB")
                .resize((tw, th), Image.Resampling.LANCZOS)
            )
            sheet.paste(img, ((i % cols) * tw, (i // cols) * th))
        sheet_path = SCRATCH_DIR / f"compare_street_sheet_{b_idx // batch_size + 1}.png"
        sheet.save(sheet_path)
        print(f"SHEET: {sheet_path}", flush=True)

    print(f"OK: 17 unique screenshots + 17 comparisons saved to {COMPARE_DIR}", flush=True)


if __name__ == "__main__":
    main()
