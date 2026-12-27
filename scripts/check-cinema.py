"""Run after npm run build with Playwright and Chrome. No real save slots are used."""
from playwright.sync_api import sync_playwright
from pathlib import Path

out=Path('docs/cinema')
out.mkdir(exist_ok=True)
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

    def start():
        p.goto('http://localhost/street.html')
        p.locator('[data-menu-id=start]').click()
        p.wait_for_selector('.dq-intro-stage')
    def shot(name):
        p.mouse.move(0,0)
        p.screenshot(path=out/(name + '.png'))
        print(name,flush=True)
    start()
    elapsed = p.evaluate("performance.now()")
    p.keyboard.press('Escape')
    assert p.locator('.dq-intro-skip').is_disabled()
    for i,slug in enumerate(['depart','arrive','pockets','florist','cafe','night_stall','liu','landing']):
        p.wait_for_selector('.dq-intro-stage[data-shot='+slug+']')
        p.wait_for_timeout([1850,1750,2360,2010,2350,2300,2350,1760][i])
        if i==7: assert not p.locator('.dq-intro-skip').is_visible()
        shot(str(i+1)+'-'+slug)
    p.wait_for_selector('.dq-intro-input')
    seconds = (p.evaluate("performance.now()")-elapsed)/1000
    print('seconds',seconds)
    assert 27 < seconds < 29.5
    p.locator('.dq-intro-input').fill('陈小满')
    p.keyboard.press('Enter')
    for step in ('origin','talent'):
        p.wait_for_selector('[data-step='+step+']')
        p.get_by_text('替我选一个',exact=True).click()
        p.locator('.dq-intro-actions .dq-primary-btn').click()
    p.wait_for_timeout(960)
    shot('dossier')
    p.keyboard.press('Escape')
    p.wait_for_selector('[data-step=talent]')
    start()
    p.wait_for_timeout(1610)
    p.locator('.dq-intro-skip').click()
    p.wait_for_selector('.dq-intro-input')
    assert not errors
