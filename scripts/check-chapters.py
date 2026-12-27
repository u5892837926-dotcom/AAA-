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
    p.clock.set_fixed_time(1800000000)
    p.add_init_script('{\n    const q=[];window.requestAnimationFrame=f=>q.push(f)\n    window.step=n=>{window.ms??=performance.now()+100;for(let i=0;i<n;i++){ms+=50;q.splice(0).forEach(f=>f(ms))}}\n    }')

    def tick(n=1):
        p.evaluate('n=>step(n)', n)
    p.goto('http://localhost/street.html?perf')
    wait = p.wait_for_timeout
    press = p.keyboard.press
    click = lambda s: p.locator(s).first.click()


    def shot(name):
        p.mouse.move(0,0)
        p.screenshot(path=out/('scene-'+name+'.png'))
        print(name,flush=True)
    def state():
        return p.evaluate('JSON.parse(localStorage.gaoqiang_life_save_auto_v1).state')
    def fixture(turn):
        # Change only the pre-roll turn and phase in this isolated Chrome context.
        # Advance through the shipped settlement and ending resolver on reload.
        p.evaluate('''turn=>{
          const env=JSON.parse(localStorage.gaoqiang_life_save_auto_v1);
          const s=env.state;
          s.phase='summary';
          s.turn=s.streetJournal.opening.turn=turn;
          localStorage.gaoqiang_life_save_auto_v1=JSON.stringify(env);
        }''',turn)
        p.reload()
        click('[data-menu-id=continue]')
        p.wait_for_selector('.dq-confirm button')
        tick(24)
        click('.dq-confirm button')
    wait(600)
    tick(5)
    click('[data-menu-id=start]')
    p.get_by_text('跳过',exact=True).click()
    tick(3)
    press('e')
    tick(3)
    assert p.locator('.dq-wipe-paper').count()
    wait(670)
    assert not p.locator('.dq-wipe').count()
    press('e')
    tick(3)
    assert p.locator('.dq-wipe-paper').count()
    wait(720)
    press('m')
    click('.dq-drawer-body>.dq-primary-btn')
    wait(555)
    shot('event')
    assert state()['phase']=='event'
    press('Escape')
    wait(1440)
    assert state()['phase']=='event'
    click('.dq-choice:enabled')
    wait(750)
    tick(22)
    click('.dq-confirm button')
    press('Escape')
    wait(1300)
    assert p.locator('.dq-calendar strong').inner_text()=='Q2'
    assert state()['streetJournal']['report']
    click('.dq-chapter-next')
    wait(220)
    assert not state()['streetJournal'].get('report')
    cash=state()['cash']
    press('g')
    click('.district-link')
    p.locator('.district-hd').wait_for(timeout=10000)
    tick(10)
    print(p.locator('.map-footer-mini').inner_text(),flush=True)
    p.get_by_text('🚪 进店',exact=True).click()
    tick(4)
    assert p.locator('.dq-wipe-paper').count()
    wait(800)
    p.get_by_text('🚪 走出建筑',exact=True).click()
    assert p.locator('.dq-wipe-paper').count()
    wait(800)
    p.locator('button').filter(has_text='返回东桥街').first.click()
    p.locator('.dq-hud-bar').wait_for(timeout=10000)
    assert state()['cash']==cash
    p.goto('http://localhost/street.html?perf')
    fixture(4)
    wait(1500)
    shot('quarter')
    assert '19岁' in p.locator('.dq-calendar h2').inner_text()
    assert p.locator('.dq-calendar strong').inner_text()=='Q1'
    click('.dq-chapter-next')
    wait(200)
    fixture(168)
    assert state()['phase']=='ended'
    print('ending',state()['endingId'],flush=True)
    p.wait_for_selector('.dq-credits .dq-chapter-next',timeout=45000)
    shot('ending')
    click('.dq-chapter-next')
    wait(300)
    assert not state()['streetJournal'].get('report')
    assert not p.locator('dialog[open]').count()
    assert not errors
