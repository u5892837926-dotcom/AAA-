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
    p.clock.set_fixed_time(1800000000)
    p.add_init_script('{\n    const q=[];window.requestAnimationFrame=f=>q.push(f)\n    window.step=n=>{window.ms??=performance.now()+100;for(let i=0;i<n;i++){ms+=50;q.splice(0).forEach(f=>f(ms))}}\n    }')

    def tick(n=1):
        p.evaluate('n=>step(n)', n)
    p.goto('http://localhost/street.html?perf')
    wait = p.wait_for_timeout
    press = p.keyboard.press
    click = lambda s: p.locator(s).first.click()

    def shot(name):
        p.mouse.move(10, 360)
        wait(520)
        tick(2)
        p.screenshot(path='node_modules/s-' + name + '.png')
        print(name, flush=True)

    def walk(key, ms):
        p.keyboard.down(key)
        tick(round(ms / 50))
        p.keyboard.up(key)
        tick(9)
    wait(1300)
    tick(6)
    shot('title')
    click('[data-menu-id=start]')
    wait(400)
    p.get_by_text('跳过',exact=True).click()
    wait(120)
    press('Shift+Digit2')
    tick(4)
    shot('noon')
    press('Shift+Digit4')
    tick(4)
    shot('dusk')
    press('Shift+r')
    tick(57)
    shot('rain')
    assert p.evaluate('__streetPerf.getReport().umbrellaHero')==1
    press('Shift+r')
    tick(14)
    press('Shift+Digit2')
    press('e')
    tick(10)
    shot('cafe')
    press('e')
    tick(10)
    walk('d',3900)
    press('e')
    tick(5)
    shot('shop')
    before=p.locator('.speaker p').inner_text()
    press('Space')
    assert before!=p.locator('.speaker p').inner_text()
    def choose(label):
        p.locator('button').filter(has_text=label).first.click(timeout=2500)
        wait(160)
    choose('买魔瓜功能饮料')
    choose('买魔瓜功能饮料')
    press('Escape')
    press('4')
    shot('bag')
    assert p.locator('.pack-slot').count()==12
    click('[data-item=energy_drink]')
    shot('detail')
    choose('使用')
    shot('used')
    assert '×1' in p.locator('[data-item=energy_drink]').inner_text()
    press('Escape')
    press('e')
    choose('背包扩格')
    press('Escape')
    press('4')
    shot('expanded')
    assert p.locator('.pack-slot').count()==16
    p.mouse.click(10,20)
    assert p.locator('.dq-overlay.off').count()
    walk('a',1950)
    press('e')
    shot('wang')
    assert '王婶' in p.locator('.speaker').inner_text()
    press('Escape')
    walk('a',5850)
    press('e')
    choose('注册「城市外卖员」')
    choose('电动车派送')
    choose('跳过 · B')
    tick(22)
    assert 'B 档' in p.locator('.ride-receipt').inner_text()
    shot('receipt')
    choose('确认结算')
    press('Escape')
    press('m')
    click('.dq-drawer-body>.dq-primary-btn')
    wait(350)
    click('.dq-choice:enabled')
    wait(350)
    tick(22)
    shot('quarter')
    click('.dq-confirm button')
    assert not errors
