"""Optional UI regression check. Run after npm run build with Playwright and Chrome installed.
Use an isolated browser context, local production assets and deterministic frame steps.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, ignore_default_args=['--hide-scrollbars'], args=['--enable-unsafe-swiftshader'])
    p = b.new_page(viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(9000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))


    def trace(r):
        f = Path('dist') / r.request.url.split('localhost/')[1].split('?')[0]
        if f.is_file():
            r.fulfill(path=f)
        else:
            r.abort()
    p.route('http://localhost/**', trace)

    # Fix the seed and step frames explicitly for hardware-independent movement.
    p.clock.set_fixed_time(1800000000)
    p.add_init_script("""
        window.framesQ = [];
        window.requestAnimationFrame = fn => framesQ.push(fn);
        window.frameStep = n => {
            window.t ??= performance.now() + 100;
            for (let i=0; i<n; i++) {
                t += 50;
                framesQ.splice(0).forEach(fn => fn(t));
            }
        };
    """)
    p.goto('http://localhost/street.html?classic')
    p.wait_for_function("document.getElementById('street-ui').innerText.length>3")
    p.wait_for_timeout(1100)


    def shot(name):
        p.mouse.move(50, 620)
        p.wait_for_timeout(530)
        p.screenshot(path='node_modules/ui-' + name + '.png')
        print(name, errors, flush=True)
    press = p.keyboard.press


    def click(selector):
        p.locator(selector).first.click(timeout=4200)


    def walk(n, key=None):
        if key:
            p.keyboard.down(key)
        p.evaluate('n=>frameStep(n)', n)
        if key:
            p.keyboard.up(key)


    def saved():
        return p.evaluate("JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state")


    def wheel(selector):
        area = p.locator(selector).first
        area.hover()
        p.mouse.wheel(0, 590)
        p.wait_for_timeout(550)
        print('scroll', selector, area.evaluate('x=>[x.scrollTop,x.clientHeight,x.scrollHeight]'), flush=True)
        assert area.evaluate('x=>x.scrollTop>0')


    def resume():
        p.reload()
        p.wait_for_function("window.framesQ.length && document.getElementById('street-ui').innerText.length>3", polling=100)
        walk(3)

    # New game, tracker, minimap and real café shift.
    walk(4)
    before = p.locator('.dq-hud-bar').inner_text()
    press('4')
    press('r')
    assert p.locator('.dq-hud-bar').inner_text() == before
    shot('hud')
    click('.dq-track-head button:last-child')
    assert not p.locator('.dq-track-row').count()
    click('.dq-track-head button:last-child')
    press('t')
    assert '工作委托' in p.locator('.dq-goals').inner_text()
    wheel('.dq-goals')
    click('.dq-goals .sub')
    click('.quest-info .dq-outline')
    walk(2)
    assert p.locator('.dq-track-row svg').count() == 2
    assert '已标记' in p.locator('.dq-toast').inner_text()
    press('e')
    walk(11, 'w')
    walk(8, 'a')
    walk(10, 'w')
    walk(23, 'a')
    walk(8)
    assert '吧台' in p.locator('.dq-prompt-pill').inner_text()
    press('e')
    walk(1)
    click('.dq-action-btn')
    assert '王婶备料' in p.locator('.dq-tracker').inner_text()
    assert saved()['wangArc']['workShiftsCount'] == 1
    press('Escape')
    press('p')
    walk(2)
    # Shared inbox, replies, wallet, and large type.
    shot('lock')
    click('.dq-app.contacts')
    assert p.locator('.dq-contact').count() >= 3
    assert p.locator('.dq-count').inner_text() == '2'
    shot('contacts')
    wheel('.dq-screen')
    click('.dq-app.contacts')
    click('.dq-contact')
    assert not p.locator('.dq-long-memory').evaluate('x=>x.open')
    shot('memory')
    click('.dq-long-memory summary')
    assert p.locator('.dq-long-memory').evaluate('x=>x.open')
    click('.dq-app.messages')
    p.locator('.dq-thread').filter(has_text='王婶').click()
    walk(2)
    p.locator('.dq-choice').filter(has_text='正向').click()
    assert p.locator('.mine').count() == 1
    assert p.locator('.dq-count').inner_text() == '1'
    click('.dq-app.wallet')
    assert '4,900' in p.locator('.dq-balance').inner_text()
    shot('wallet')
    click('.dq-app.settings')
    p.locator('.dq-slider input').last.press('End')
    p.locator('.dq-slider input').nth(3).press('End')
    click('.dq-switch input')
    p.locator('.dq-switch input').nth(1).click()
    assert p.locator('#street-ui').evaluate("x=>x.classList.contains('reduce')")
    click('.dq-app.contacts')
    assert p.locator('.dq-screen').evaluate('x=>x.scrollWidth<=x.clientWidth')
    wheel('.dq-screen')
    press('Escape')
    assert p.locator('.dq-overlay').evaluate('x=>x.inert')
    p.evaluate("localStorage.removeItem('dongqiao.display.v1')")
    resume()
    assert saved()['wangArc']['workShiftsCount'] == 1

    # Reopen the save during both mandatory screens.
    shot('tracked')
    press('t')
    click('.dq-goals .sub')
    shot('tasks')
    press('Escape')
    press('m')
    click('.dq-drawer-body>.dq-primary-btn')
    press('Escape')
    press('p')
    press('m')
    assert saved()['phase'] == 'event'
    resume()
    shot('event')
    assert saved()['phase'] == 'event' and saved()['turn'] == 1
    p.locator('.dq-choice').filter(has_text='去维修店抢修').click()
    press('Escape')
    press('t')
    press('m')
    p.wait_for_timeout(3700)
    assert p.locator('.dq-report').is_visible()
    resume()
    shot('report')
    assert p.locator('.dq-confirm').is_visible()
    click('.dq-confirm button')
    assert saved()['turn'] == 2 and (not saved()['streetJournal'].get('report'))

    # Stress scrolling with long memories in this throwaway save only.
    p.wait_for_timeout(300)
    p.evaluate("""()=>{
        const key='gaoqiang_life_save_auto_v1', data=JSON.parse(localStorage.getItem(key));
        data.state.wangArc.memoryNotes=Array.from({length:12},(_,i)=>'第'+i+'季：'+'王婶请你到店里来。'.repeat(12));
        localStorage.setItem(key,JSON.stringify(data));
        localStorage.setItem('dongqiao.display.v1',JSON.stringify({scale:120,font:21,reduced:true}));
     }""")
    resume()
    press('p')
    click('.dq-app.contacts')
    click('.dq-contact')
    click('.dq-long-memory summary')
    wheel('.dq-screen')
    area = p.locator('.dq-screen')
    assert area.evaluate('x=>x.scrollWidth<=x.clientWidth')
    area.evaluate('x=>x.scrollTop=0')
    p.wait_for_timeout(250)
    box = area.bounding_box()
    x = box['x'] + box['width'] - 7
    y = box['y'] + 23
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x, y + 150, steps=12)
    p.mouse.up()
    p.wait_for_timeout(300)
    assert area.evaluate('x=>x.scrollTop>0'), 'dragging scrollbar did not scroll'
    assert not errors, errors
    print('passed')
