"""时间系统验收：同机位四时段截图 + 闲逛流速 / 打工推进 / 背包暂停记录。
Run after npm run build with Playwright and Chrome. No real save slots are used."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path('docs/v0.1/time-system')
OUT.mkdir(parents=True, exist_ok=True)
record = {'shots': {}, 'cases': {}}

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

    def clock():
        return p.evaluate('__streetPerf.getReport().clock')

    def pose():
        return p.evaluate('__streetPerf.getReport().snapshot')

    def set_minute(m):
        p.evaluate('m=>__streetPerf.setMinute(m)', m)
        tick(2)

    p.goto('http://localhost/street.html?perf')
    wait = p.wait_for_timeout
    press = p.keyboard.press
    click = lambda s: p.locator(s).first.click()

    def walk(key, ms):
        p.keyboard.down(key)
        tick(round(ms / 50))
        p.keyboard.up(key)
        tick(9)

    def shot(name):
        p.mouse.move(10, 360)
        wait(360)
        tick(2)
        p.screenshot(path=str(OUT / (name + '.png')))
        print('shot', name, flush=True)

    wait(1300)
    tick(6)
    click('[data-menu-id=start]')
    wait(400)
    p.get_by_text('跳过', exact=True).click()
    wait(150)
    # 同一机位：站在山茶咖啡与日和面包之间，镜头固定。
    walk('d', 1000)
    tick(24)
    anchor = pose()
    print('anchor', anchor['x'], anchor['y'], flush=True)

    # ---- 四时段同机位截图 ----
    for name, minute in [('dawn', 375), ('noon', 720), ('sunset', 1100), ('night', 1290)]:
        set_minute(minute)
        tick(3)
        c = clock()
        record['shots'][name] = {
            'minute': c['minute'],
            'hhmm': c['hhmm'],
            'elevationDeg': c['elevationDeg'],
            'daylight': c['daylight'],
            'sunStrength': c['sunStrength'],
            'golden': c['golden'],
            'lightAlpha': c['lightAlpha'],
            'ambientAlpha': c['ambientAlpha'],
            'tint': c['tint'],
            'shadowDx': c['shadowDx'],
            'walkersActive': c['walkersActive'],
            'shops': c['shops'],
        }
        shot(name)
        assert pose()['x'] == anchor['x'] and pose()['y'] == anchor['y']

    # ---- 1) 街道闲逛流速：现实 30 秒 = 游戏 4 分钟（1 现实分钟 = 8 游戏分钟） ----
    set_minute(600)
    press('Shift+Digit2')  # reset exposure/debug state via existing hotkey, then exact minute
    set_minute(600)
    tick(2)
    before = clock()
    tick(600)  # 600 * 50ms = 30s real
    after = clock()
    gained = after['minute'] - before['minute']
    record['cases']['wander'] = {
        'realSeconds': 30,
        'startMinute': before['minute'],
        'endMinute': round(after['minute'], 3),
        'startHhmm': before['hhmm'],
        'endHhmm': after['hhmm'],
        'gameMinutesGained': round(gained, 3),
        'perRealMinute': round(gained * 2, 2),
        'paused': after['clockPaused'],
    }
    print('wander', record['cases']['wander'], flush=True)
    assert abs(gained - 4) < 0.05, gained

    # ---- 2) 背包暂停：打开背包 30 秒时钟不动，关闭后恢复流逝 ----
    set_minute(600)
    tick(2)
    press('4')
    tick(6)
    pausedClock = clock()
    tick(600)  # 30s real
    pausedAfter = clock()
    record['cases']['bagPause'] = {
        'clockPausedWhenOpen': pausedClock['clockPaused'],
        'realSecondsOpen': 30,
        'startMinute': pausedClock['minute'],
        'endMinute': round(pausedAfter['minute'], 3),
        'gameMinutesGained': round(pausedAfter['minute'] - pausedClock['minute'], 3),
    }
    assert pausedClock['clockPaused'] is True
    assert pausedAfter['minute'] == pausedClock['minute'], pausedAfter
    print('bagPause', record['cases']['bagPause'], flush=True)
    press('Escape')
    tick(6)
    resumed = clock()
    tick(120)  # 6s real = 0.8 game min
    resumedAfter = clock()
    record['cases']['bagPause']['resumedAfterClose'] = {
        'clockPaused': resumedAfter['clockPaused'],
        'startMinute': resumed['minute'],
        'endMinute': round(resumedAfter['minute'], 3),
        'gameMinutesGained': round(resumedAfter['minute'] - resumed['minute'], 3),
    }
    print('bagResume', record['cases']['bagPause']['resumedAfterClose'], flush=True)
    assert resumedAfter['clockPaused'] is False
    assert abs((resumedAfter['minute'] - resumed['minute']) - 0.8) < 0.05

    # ---- 3) 打工推进：山茶咖啡吧台打零工 3 小时 ----
    set_minute(600)  # 10:00
    walk('a', 1000)  # 回到山茶咖啡门口
    tick(6)
    assert pose()['entrance'] == 'camellia_cafe', pose()
    press('e')
    tick(14)
    assert pose()['inside'] and pose()['room'] == 'camellia_cafe', pose()
    walk('w', 1000)
    walk('a', 1100)
    press('e')
    tick(6)
    wait(300)
    assert p.locator('.speaker').is_visible()
    before = clock()
    hudBefore = p.locator('.dq-hud-value').first.inner_text()
    p.locator('button').filter(has_text='吧台打零工').first.click(timeout=2500)
    wait(200)
    tick(4)
    after = clock()
    hudAfter = p.locator('.dq-hud-value').first.inner_text()
    record['cases']['work'] = {
        'action': '山茶咖啡 · 吧台打零工',
        'startHhmm': before['hhmm'],
        'endHhmm': after['hhmm'],
        'gameMinutesGained': round(after['minute'] - before['minute'], 3),
        'hudBefore': hudBefore,
        'hudAfter': hudAfter,
    }
    print('work', record['cases']['work'], flush=True)
    assert 178 <= after['minute'] - before['minute'] <= 182
    assert hudAfter.startswith(after['hhmm'])

    # 打烊店铺开关（供记录）：21:30 面包店已打烊、青禾仍营业
    press('Escape')
    tick(3)
    set_minute(1290)
    c = clock()
    shops = {s['id']: s for s in c['shops']}
    record['cases']['shopHoursNight'] = {
        'hhmm': c['hhmm'],
        'rihe_bakery_open': shops['rihe_bakery']['open'],
        'rihe_bakery_light': shops['rihe_bakery']['light'],
        'qinghe_store_open': shops['qinghe_store']['open'],
        'qinghe_store_light': shops['qinghe_store']['light'],
    }
    print('shopHoursNight', record['cases']['shopHoursNight'], flush=True)
    assert shops['rihe_bakery']['open'] is False and shops['rihe_bakery']['light'] == 0
    assert shops['qinghe_store']['open'] is True and shops['qinghe_store']['light'] > 0.9

    record['errors'] = errors
    (OUT / 'record.json').write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding='utf-8')
    assert not errors, errors
    print('passed', flush=True)
    b.close()
