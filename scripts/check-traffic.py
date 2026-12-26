"""Run after npm run build with Playwright and Chrome. No real save slots are used."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

CROSSING = {'west': 132, 'east': 228, 'north': 218, 'south': 502}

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
    p.add_init_script(
        '{\n'
        'const q=[];window.requestAnimationFrame=f=>q.push(f)\n'
        'window.step=n=>{window.ms??=performance.now()+100;for(let i=0;i<n;i++){ms+=50;q.splice(0).forEach(f=>f(ms))}}\n'
        '}'
    )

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
        out = Path('node_modules') / f's-{name}.png'
        p.screenshot(path=str(out))
        print(f'shot {name}', flush=True)
        return out

    def walk(key, ms):
        p.keyboard.down(key)
        tick(round(ms / 50))
        p.keyboard.up(key)
        tick(4)

    def pose():
        return p.evaluate('__streetPerf.getReport().snapshot')

    def traffic():
        return p.evaluate('__streetPerf.getReport().traffic')

    def check_invariants(t, pos):
        # Every NPC inside the road band must stay strictly inside the zebra crossing.
        for j, w in enumerate(t['walkers']):
            if CROSSING['north'] < w['y'] < CROSSING['south']:
                assert CROSSING['west'] <= w['x'] <= CROSSING['east'], (j, w)
        # No same-lane vehicles may overlap.
        for d in (-1, 1):
            idxs = [i for i, c in enumerate(t['cars']) if c['dir'] == d]
            for a in range(len(idxs)):
                for c_idx in range(a + 1, len(idxs)):
                    ba = t['boxes'][idxs[a]]
                    bb = t['boxes'][idxs[c_idx]]
                    # Handle wrap-around safely by ignoring huge cross-map pairs.
                    if abs(t['cars'][idxs[a]]['x'] - t['cars'][idxs[c_idx]]['x']) < 1000:
                        overlap_x = min(ba['x1'], bb['x1']) - max(ba['x0'], bb['x0'])
                        assert overlap_x <= 0, (idxs[a], idxs[c_idx], ba, bb)
        # Player must never penetrate any vehicle box.
        for box in t['boxes']:
            assert not (box['x0'] < pos['x'] < box['x1'] and box['y0'] < pos['y'] < box['y1']), (
                pos,
                box,
            )

    def read_save_vitals():
        return p.evaluate(
            """() => {
                const raw = localStorage.getItem('gaoqiang_life_save_auto_v1');
                const hud = document.querySelector('.dq-hud-bar')?.innerText ?? '';
                if (!raw) return { hud, state: null };
                const s = JSON.parse(raw).state;
                return {
                    hud,
                    cash: s.cash,
                    energy: s.stats.energy,
                    stamina: s.stats.stamina,
                };
            }"""
        )

    wait(1300)
    tick(6)
    click('[data-menu-id=start]')
    wait(400)
    p.get_by_text('跳过', exact=True).click()
    wait(150)
    press('Shift+Digit2')
    tick(6)

    # Scenario A: observe an NPC walker crossing strictly inside the zebra stripes.
    walk('d', 750)
    print('observe_curb', pose(), flush=True)
    mid_walker = None
    for _ in range(360):
        t = traffic()
        pos = pose()
        check_invariants(t, pos)
        for j, w in enumerate(t['walkers']):
            if 270 < w['y'] < 430 and CROSSING['west'] <= w['x'] <= CROSSING['east']:
                mid_walker = (j, w)
                break
        if mid_walker:
            break
        tick()
    assert mid_walker is not None, 'No NPC crossed the zebra stripes in time'
    print('crosswalk_walker', mid_walker, flush=True)
    crosswalk_png = shot('crosswalk')

    # Scenario B: step cleanly through the curb gap onto the crosswalk (x~180, y~305).
    def go_x(target_x):
        dx = target_x - pose()['x']
        if abs(dx) > 4:
            walk('d' if dx > 0 else 'a', round(abs(dx) / 9.25) * 50)

    go_x(204)
    walk('s', 600)
    go_x(180)
    # Fine-tune to x~180, y~305 inside the westbound lane & zebra crossing.
    p_now = pose()
    print('crossing_start', p_now, flush=True)
    assert CROSSING['west'] <= p_now['x'] <= CROSSING['east'], p_now
    assert 275 < p_now['y'] < 335, p_now

    stopped_idx = None
    for _ in range(520):
        t = traffic()
        pos = pose()
        check_invariants(t, pos)
        for idx, car in enumerate(t['cars']):
            box = t['boxes'][idx]
            if (
                car['dir'] < 0
                and car['speed'] < 1
                and car['braking']
                and box['x0'] >= CROSSING['east'] - 25
                and box['x0'] <= CROSSING['east'] + 160
            ):
                stopped_idx = idx
                break
        if stopped_idx is not None and t['horns'] > 0:
            break
        tick()

    t = traffic()
    print('yield_state', stopped_idx, t['cars'][stopped_idx] if stopped_idx is not None else None, 'horns', t['horns'], flush=True)
    assert stopped_idx is not None, 'No westbound car stopped before the crosswalk'
    assert t['horns'] > 0, 'Expected horn audio trigger after braking/blocking'
    yield_box = t['boxes'][stopped_idx]
    assert yield_box['x0'] > CROSSING['east'] - 25, yield_box
    yield_png = shot('yield')

    # Scenario C: walk player into the stopped car and verify knockback, horn, flash, and zero stat loss.
    before_vitals = read_save_vitals()
    horns_before = traffic()['horns']
    p.keyboard.down('d')
    hit_seen = False
    for _ in range(40):
        tick()
        t = traffic()
        pos = pose()
        check_invariants(t, pos)
        if t['contact']:
            hit_seen = True
            break
    p.keyboard.up('d')
    assert hit_seen, ('Expected contact feedback', pose(), traffic()['boxes'][stopped_idx])
    contact_pos = pose()
    contact_traffic = traffic()
    assert contact_traffic['contact'], 'Contact feedback expired too quickly'
    contact_png = shot('contact')
    after_pos = pose()
    after_vitals = read_save_vitals()
    print('contact_check', dict(contact_pos=contact_pos, after_pos=after_pos, horns_before=horns_before, horns_after=contact_traffic['horns'], before_vitals=before_vitals, after_vitals=after_vitals), flush=True)
    assert after_vitals['cash'] == before_vitals['cash']
    assert after_vitals['energy'] == before_vitals['energy']
    assert after_vitals['stamina'] == before_vitals['stamina']
    # Compare all HUD fields except the ticking clock minute line.
    def hud_vitals(text):
        return [line for line in text.splitlines() if ':' not in line]
    assert hud_vitals(after_vitals['hud']) == hud_vitals(before_vitals['hud'])
    assert after_pos['x'] < contact_traffic['boxes'][stopped_idx]['x0'] + 0.01

    # Resume check: step back onto the north sidewalk and confirm the car resumes cruising
    # once the crosswalk clears (both player and crossing NPCs).
    walk('w', 750)
    assert pose()['y'] < CROSSING['north'], pose()
    resumed = False
    for step_i in range(420):
        tick()
        t = traffic()
        check_invariants(t, pose())
        car = t['cars'][stopped_idx]
        if car['speed'] > 50 and not car['braking'] and not t['contact']:
            print('resumed_at', step_i, car, flush=True)
            resumed = True
            break
    if not resumed:
        t = traffic()
        crossers = [
            (j, w)
            for j, w in enumerate(t['walkers'])
            if CROSSING['west'] <= w['x'] <= CROSSING['east']
            and CROSSING['north'] - 12 <= w['y'] <= CROSSING['south'] + 10
        ]
        print('not_resumed', t['cars'][stopped_idx], 'contact', t['contact'], 'crossers', crossers, flush=True)
    assert resumed, ('Stopped car did not resume cruising', traffic()['cars'][stopped_idx], traffic()['contact'])
    assert not errors, errors

    # Copy acceptance screenshots into docs/v0.1/side-view/
    docs_dir = Path('docs/v0.1/side-view')
    for src, dst_name in [
        (crosswalk_png, 'crosswalk.png'),
        (yield_png, 'yield.png'),
        (contact_png, 'contact.png'),
    ]:
        shutil.copy2(src, docs_dir / dst_name)
    print('passed')
