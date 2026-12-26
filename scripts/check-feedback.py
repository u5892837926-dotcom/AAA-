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
    p.goto('http://localhost/street.html?perf&side')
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
    wait(850)
    tick(15)
    click('[data-menu-id=start]')
    wait(770)
    p.get_by_text('跳过',exact=True).click()
    wait(80)
    press('Shift+Digit2')
    tick(10)
    def state():
        return p.evaluate("JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state")
    def choose(text):
        p.locator('button').filter(has_text=text).first.click()
    def counter():
        press('e')
        tick(13)
        walk('d',780)
        press('e')
        wait(200)
    def leave():
        press('Escape')
        walk('a',780)
        press('e')
        tick(13)
    press('h')
    shot('guide')
    choose('追踪第一单')
    wait(80)
    assert '南风花房' in p.locator('.dq-tracker').inner_text()
    walk('a',4750)
    counter()
    start=state()
    choose('注册「城市外卖员」')
    wait(200)
    assert state()['cash']==start['cash']-300
    shot('florist')
    choose('电动车派送')
    wait(150)
    press('Escape')
    assert not p.locator('.dq-race').count()
    assert state()['stats']['energy']==start['stats']['energy']
    choose('电动车派送')
    wait(450)
    # Repeatable opening traffic for the screenshot only. Restore normal RNG before scoring.
    p.evaluate('''()=>{window.rng=Math.random; let n=0;Math.random=()=>[.85,.32,.9,.4,.45,.8][n++%6]}''')
    tick(10)
    press('w')
    press('Space')
    tick(26)
    press('Space')
    tick(3)
    shot('ride')
    p.evaluate('()=>Math.random=window.rng')
    press('s')
    for i in range(40):
        if p.locator('.minigame-report-card').count():
            break
        tick(20)
        wait(900)
    tick(20)
    shot('paid')
    choose('确认结算')
    order=state()
    print('first order',order['cash'],order['stats']['energy'],flush=True)
    assert order['stats']['energy']==start['stats']['energy']-1
    assert order['careerState']['careers']['delivery']['xp']>0
    leave()
    walk('d',9500)
    counter()
    choose('买魔瓜功能饮料')
    wait(200)
    press('Escape')
    press('4')
    click('[data-item=energy_drink]')
    shot('drink')
    choose('使用')
    wait(200)
    assert state()['stats']['energy']==order['stats']['energy']+1
    press('Escape')
    press('g')
    shot('route')
    cash=state()['cash']
    choose('产业区')
    p.locator('.district-hd').wait_for(timeout=10000)
    tick(5)
    shot('district')
    def pose():
        return p.locator('.rpg-world-canvas').evaluate('c=>JSON.parse(c.dataset.pose)')
    tick(20)
    for key,face in zip('sadw',['down','left','right','up']):
        before=pose()['point']
        p.keyboard.down(key)
        tick(3)
        after=pose()
        print(key,after,flush=True)
        assert after['moving'] and after['facing']==face
        axis=0 if key in 'ws' else 1
        assert abs(after['point'][axis]-before[axis])<0.01
        p.keyboard.up(key)
        tick(2)
        assert not pose()['moving'] and pose()['facing']==face
    walk('w',2000)
    wall=pose()['point']
    walk('w',250)
    assert pose()['point']==wall
    print('blocked at facade',wall,flush=True)
    assert not p.locator('.event-right-drawer').count()
    choose('返回东桥街')
    p.locator('.dq-hud-bar').wait_for(timeout=10000)
    tick(10)
    shot('back')
    assert not p.locator('.event-right-drawer,.location-drawer,.dq-race').count()
    assert state()['cash']==cash
    assert state()['careerState']['careers']['delivery']['xp']==order['careerState']['careers']['delivery']['xp']
    walk('a',3900)
    press('e')
    walk('w',1000)
    walk('a',1100)
    press('e')
    energy=state()['stats']['energy']
    choose('电动车派送')
    choose('跳过 · B')
    assert 'B 档' in p.locator('.ride-receipt').inner_text()
    choose('确认结算')
    wait(150)
    assert state()['stats']['energy']==energy-1
    assert not errors
    print('passed')
