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
    click('[data-menu-id=start]')
    wait(400)
    p.get_by_text('跳过',exact=True).click()
    wait(150)
    press('Shift+Digit2')
    tick(6)
    def pose():
        return p.evaluate('__streetPerf.getReport().snapshot')
    def go_x(x):
        offset=x-pose()['x']
        walk('d' if offset>0 else 'a',round(abs(offset)/9.25)*50)
        assert abs(pose()['x']-x)<6,pose()
    walk('a',5100)
    assert pose()['x']==-872,pose()
    shot('west')
    for i,name in enumerate(['flowers','books','coffee','bread','grocery','fruit']):
        x=(i-2)*360
        go_x(x)
        site=pose()['entrance']
        press('e')
        tick(3)
        assert pose()['room']==site,pose()
        walk('w',1000)
        walk('a',1100)
        print(site, pose(),flush=True)
        assert pose()['nearCafeBar']
        shot(name)
        press('e')
        assert p.locator('.speaker').is_visible()
        assert p.locator('.dq-action-btn').count()
        press('Escape')
        walk('d',1100)
        walk('s',1000)
        assert pose()['canExitCafe'],pose()
        press('e')
        tick(2)
        assert not pose()['inside'] and pose()['x']==x,pose()
        if i<5:
            go_x(x+180-.36*pose()['y'])
            walk('w',1300)
            print('alley',i,pose(),flush=True)
            assert pose()['y']==-205,pose()
            if i==2: shot('alley')
            walk('s',1100)
            assert 117<=pose()['y']<=135,pose()
    walk('d',1350)
    assert pose()['x']==1232,pose()
    shot('east')
    press('Shift+Digit4')
    tick(5)
    shot('eastnight')
    press('3')
    assert p.locator('.street-grid button').count()==6
    assert not errors
    print('passed')
