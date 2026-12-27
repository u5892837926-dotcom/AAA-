"""Side-by-side camera checks: Dongqiao street vs residential courtyard, shop interior vs rental home.

Run after `npm run build`. Serves files from local dist only and never reads real save slots.
Set CHROMIUM to a Chrome/Chromium executable if Playwright has no bundled browser.
"""
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ARTIFACT_DIR = Path(os.getenv("CAMERA_ARTIFACT_DIR", "docs/res-camera"))
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
VIEW = dict(width=1440, height=900)
ZOOM = min(VIEW["height"] / 462, VIEW["width"] / 730)
HERO_PX = 43 * ZOOM


def save_shot(page, tick, name: str):
    page.mouse.move(10, 360)
    page.wait_for_timeout(450)
    tick(4)
    out = ARTIFACT_DIR / f"{name}.jpg"
    page.screenshot(path=str(out))
    print(f"SHOT {name} -> {out}", flush=True)


def label_font(size: int):
    for path in (
        "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/simhei.ttf",
        "C:/Windows/Fonts/simsun.ttc",
    ):
        if Path(path).is_file():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def side_by_side(left: str, right: str, captions, out: str, note: str):
    w, gap, top, bottom = 960, 16, 48, 44
    images = []
    for name in (left, right):
        img = Image.open(ARTIFACT_DIR / f"{name}.jpg").convert("RGB")
        images.append(img.resize((w, round(img.height * w / img.width)), Image.LANCZOS))
    h = images[0].height
    canvas = Image.new("RGB", (w * 2 + gap, h + top + bottom), "#241d17")
    draw = ImageDraw.Draw(canvas)
    title, small = label_font(26), label_font(19)
    for i, (img, caption) in enumerate(zip(images, captions)):
        x = i * (w + gap)
        draw.text((x + 16, 9), caption, font=title, fill="#efbf74")
        canvas.paste(img, (x, top))
    draw.text((16, h + top + 11), note, font=small, fill="#f6e4bf")
    canvas.save(ARTIFACT_DIR / out, quality=88)
    print(f"PAIR {out}", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport=VIEW)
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
        const original = CanvasRenderingContext2D.prototype.setTransform;
        CanvasRenderingContext2D.prototype.setTransform = function(...args) {
          if (this.canvas === document.querySelector('body > canvas') && args.length === 6 &&
              args[0] === args[3] && args[0] > 1 && args[1] === 0 && args[2] === 0) {
            window.cameraMatrix = args;
          }
          return original.apply(this,args);
        }
        const q=[];window.requestAnimationFrame=f=>q.push(f)
        window.step=n=>{window.ms??=performance.now()+100;for(let i=0;i<n;i++){ms+=50;q.splice(0).forEach(f=>f(ms))}}
        }"""
    )

    def tick(n=1):
        page.evaluate("n=>step(n)", n)

    def perf(code: str):
        page.evaluate(f"() => {{ {code} }}")

    def camera():
        return page.evaluate("window.cameraMatrix")

    def snap():
        return page.evaluate("__streetPerf.getReport().snapshot")

    page.goto("http://localhost/street.html?perf")
    page.wait_for_timeout(1200)
    tick(6)
    page.locator("[data-menu-id=start]").first.click(force=True)
    page.wait_for_timeout(400)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click(force=True)
    page.wait_for_timeout(150)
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

    # 1. Dongqiao street storefronts at noon, hero in front of the cafe door.
    perf("__streetPerf.setMinute(720); __streetPerf.setPlayerPos(0, 128)")
    tick(40)
    assert snap()["zone"] == "street" and not snap()["inside"], snap()
    save_shot(page, tick, "street-day")
    cam_street = camera()

    # 2. Shop interior (same room coordinates as the rental home).
    page.keyboard.press("e")
    tick(6)
    assert snap()["inside"] and snap()["room"] == "camellia_cafe", snap()
    perf("__streetPerf.setMinute(720); __streetPerf.setPlayerPos(0, 310)")
    tick(30)
    save_shot(page, tick, "shop-inside")
    cam_shop = camera()

    # 3. Back outside, then into the residential courtyard at noon.
    perf("__streetPerf.setPlayerPos(0, 512)")
    tick(3)
    page.keyboard.press("e")
    tick(6)
    assert not snap()["inside"], snap()
    perf("__streetPerf.enterResidential()")
    tick(4)
    perf("__streetPerf.setMinute(720); __streetPerf.setPlayerPos(10, 260)")
    tick(60)
    assert snap()["zone"] == "residential" and not snap()["inside"], snap()
    save_shot(page, tick, "res-day")
    cam_res = camera()

    # 4. Rent from Chen, step into the rental home and stand on the same room coordinates.
    perf("__streetPerf.setPlayerPos(-120, 46)")
    tick(3)
    page.keyboard.press("e")
    page.wait_for_timeout(250)
    page.locator("button").filter(has_text="定下顶楼单间").first.click(force=True)
    page.wait_for_timeout(300)
    page.keyboard.press("Escape")
    tick(4)
    perf("__streetPerf.setPlayerPos(180, 46)")
    tick(3)
    page.keyboard.press("e")
    tick(8)
    assert snap()["room"] == "home", snap()
    perf("__streetPerf.setMinute(720); __streetPerf.setPlayerPos(0, 310)")
    tick(30)
    save_shot(page, tick, "home-inside")
    cam_home = camera()

    for name, matrix in (
        ("street", cam_street),
        ("shop", cam_shop),
        ("residential", cam_res),
        ("home", cam_home),
    ):
        assert abs(matrix[0] - ZOOM) < 1e-6, (name, matrix)
        assert matrix[0] == matrix[3] and matrix[1] == 0 and matrix[2] == 0, (name, matrix)
    assert cam_shop[4:] == cam_home[4:], (cam_shop, cam_home)
    assert cam_res[4] == round(VIEW["width"] / 2 - ZOOM * (10 + 0.36 * 260)), cam_res
    assert cam_res[5] == round(VIEW["height"] / 2 - ZOOM * min(365, max(99, 0.62 * 260))), cam_res
    print(
        f"CHECK shared zoom {ZOOM:.4f} across street/shop/residential/home; hero {HERO_PX:.1f}px",
        flush=True,
    )
    print(f"MATRICES street={cam_street} res={cam_res} shop={cam_shop} home={cam_home}", flush=True)

    note = (
        f"同一构建、1440×900 视口、正午 12:00；固定缩放 {ZOOM:.3f}，"
        f"两幅画面主角屏幕高度同为 {HERO_PX:.0f}px。"
    )
    side_by_side(
        "street-day",
        "res-day",
        ("东桥街 · 店面街景（12:00）", "生活区 · 陈姐三栋楼与院落（12:00）"),
        "compare-street-residential.jpg",
        note,
    )
    side_by_side(
        "shop-inside",
        "home-inside",
        ("山茶咖啡 · 室内（坐标 0,310）", "出租屋 · 室内（坐标 0,310）"),
        "compare-shop-home.jpg",
        "同一室内镜头矩阵、同一房间坐标与固定缩放；两幅画面主角屏幕高度同为 "
        f"{HERO_PX:.0f}px。",
    )
    assert not errors, errors
    browser.close()
    print("ALL CAMERA COMPARISONS PASSED", flush=True)
