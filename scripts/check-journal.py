"""Run after npm run build with Playwright and Chrome. No real save slots are used."""
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome')
    p = b.new_page(viewport=dict(width=1440, height=900))
    p.set_default_timeout(4500)
    errors = []
    p.on('pageerror', lambda e: print('ERR', e, flush=True) or errors.append(str(e)))

    def handle(r):
        path = Path('dist') / r.request.url.split('localhost/')[1].split('?')[0]
        if path.is_file():
            r.fulfill(path=path)
        else:
            r.abort()
    p.route('http://localhost/**', handle)
    p.goto('http://localhost/street.html?skipMenu')
    p.locator('.dq-hud-bar').wait_for(timeout=10000)
    def choose(label):
        p.locator('button').filter(has_text=label).first.click()
    def legacy():
        p.goto('http://localhost/index.html')
        choose('继续闯荡')
        p.locator('.fullscreen-map-shell').wait_for()
        p.wait_for_timeout(500)
    drawer=p.locator('.event-right-drawer')
    legacy()
    choose('日志 (')
    assert '流水与见闻日志' in drawer.inner_text()
    choose('收起')
    assert not drawer.count()
    choose('日志 (')
    p.keyboard.press('Escape')
    assert not drawer.count()
    choose('日志 (')
    choose('⇄')
    p.wait_for_timeout(500)
    assert not drawer.count()
    choose('总台')
    p.locator('.map-right-drawer.location-drawer').wait_for()
    p.keyboard.press('Escape')
    assert not p.locator('.location-drawer').count()
    print('journals and shop closed',flush=True)
    p.goto('http://localhost/street.html?skipMenu')
    p.locator('.dq-hud-bar').wait_for()
    p.keyboard.press('m')
    p.locator('.dq-drawer-body>.dq-primary-btn').click()
    p.locator('.dq-choice').first.wait_for()
    p.wait_for_timeout(500)
    legacy()
    drawer.wait_for()
    choose('收起')
    assert not drawer.count()
    choose('继续抉择')
    drawer.wait_for()
    p.keyboard.press('Escape')
    assert not drawer.count()
    assert p.evaluate("JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state.phase")=='event'
    assert not errors
    print('passed pending event')
