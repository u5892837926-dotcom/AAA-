"""Walk a new PC save through the first café job. Set DAYU_ROUTE=lesson for the other reply."""
from pathlib import Path
from playwright.sync_api import sync_playwright

import os
ARTIFACT_DIR = Path(os.getenv("RES_ARTIFACT_DIR","day-shots"))
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
def save_shot(page, tick, name: str):
    page.mouse.move(10, 360)
    page.wait_for_timeout(450)
    tick(4)
    out = ARTIFACT_DIR / f"{name}.jpg"
    page.screenshot(path=str(out))
    print(f"SHOT {name} -> {out}", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport=dict(width=1600, height=900))
    page.set_default_timeout(16000)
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

    page.goto("http://localhost/street.html")
    page.wait_for_timeout(2500)
    tick(6)
    page.locator("[data-menu-id=start]").first.click(force=True)
    page.locator(".dq-intro-skip").wait_for(state="visible",timeout=12000)
    page.wait_for_timeout(1800)
    page.locator(".dq-intro-skip").click(force=True)
    page.locator(".dq-intro-chip").first.click(force=True)
    def next_step():
        page.locator(".dq-intro-panel .dq-primary-btn").click(force=True)
    next_step()
    page.locator("[data-origin-id]").first.click(force=True)
    next_step()
    cards = page.locator(".dq-intro-card-compact")
    cards.nth(0).click(force=True)
    cards.nth(1).click(force=True)
    page.locator(".dq-intro-card-flaw").first.click(force=True)
    next_step()
    next_step()
    page.wait_for_timeout(1000)
    skip = page.get_by_text("跳过", exact=True)
    if skip.is_visible():
        skip.click(force=True)
    tick(6)
    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('gaoqiang_life_save_auto_v1')).state")
    start = state()["cash"]
    print("Starting cash", start, state()["flags"])
    print("Initial minute", state()["clockMinutes"])
    def walk(key, frames):
        page.keyboard.down(key)
        tick(frames)
        page.keyboard.up(key)
        page.wait_for_timeout(160)
        tick(2)
        print(key,camera()[4:6], page.locator("body").inner_text()[-55:].replace("\n"," "))
    def camera():
        return page.evaluate('window.cameraMatrix')
    street = camera()
    assert abs(street[0]-min(1600/730,900/462)) < .001, street
    if os.getenv('DAYU_ROUTE') == 'delivery':
        for key,n in [('a',59),('a',36),('w',7),('s',5),('d',11),('w',10),('e',2),('w',19),('a',18),('e',2)]:
            walk(key,n)
        save_shot(page,tick,'florist')
        def choose(label):
            page.locator('button').filter(has_text=label).first.click(force=True)
            page.wait_for_timeout(450)
            tick(3)
        choose('注册「城市外卖员」')
        rider = state()
        assert rider['cash'] == start - 300 and 'day1_job' not in rider['flags']
        choose('电动车派送')
        save_shot(page,tick,'riding')
        for i in range(65):
            if page.locator('.ride-receipt').count():
                break
            page.keyboard.press(['w','Space','s','s','w'][i%5])
            tick(14)
            page.wait_for_timeout(570)
        page.wait_for_timeout(600)
        tick(35)
        receipt = page.locator('.ride-receipt').inner_text()
        print(receipt)
        save_shot(page,tick,'delivery-receipt')
        paid = state()
        for s in (rider,paid):
            print(s['cash'],s['clockMinutes'],s['turn'],s['flags'],s['stats'],s['careerState']['careers']['delivery'])
        assert '第一份活到手' in receipt and 'day1_job' in paid['flags']
        assert 'day1_lodging' not in paid['flags'] and paid['turn'] == rider['turn']
        assert paid['clockMinutes'] == (rider['clockMinutes'] + 240) % 1440
        assert paid['stats']['energy'] == rider['stats']['energy'] - 1
        assert paid['cash'] > rider['cash']
        choose('确认结算并返回')
        assert state()['cash'] == paid['cash'] and not errors, errors
        browser.close()
        raise SystemExit(0)
    nav = os.getenv('CHECK_NAV')
    def check_route(name, text):
        if not nav:
            return
        save_shot(page,tick,name)
        rows = page.locator('.dq-track-row').all_inner_texts()
        print('NAV',name,rows)
        assert any(text in row for row in rows),text
    walk("d",14)
    walk("w",22)
    check_route("alley","按 E 进生活区")
    walk("e",2)
    check_route("residential","2 号楼")
    entry = camera()
    assert entry[0] == street[0], entry
    page.mouse.wheel(0,920)
    tick(3)
    assert camera()[0] == street[0]
    walk("w",8)
    assert camera()[5] != entry[5]
    walk("a",12)
    assert camera()[4] != entry[4]
    walk("w",7)
    walk("a",12)
    walk("w",5)
    check_route("chen","按 E 找陈姐")
    walk("e",2)
    page.locator("button").filter(has_text="定下顶楼单间").first.click(force=True)
    page.wait_for_timeout(300)
    assert state()["cash"] == start - 900
    print("Lease minute", state()["clockMinutes"])
    assert state()["clockMinutes"] == 510 + 10 + 10
    assert "day1_lodging" in state()["flags"]
    page.keyboard.press("Escape")
    save_shot(page,tick,'lease')
    if nav:
        check_route('to-exit','下方中央出口')
        page.keyboard.press('3')
        tick(5)
        save_shot(page,tick,'res-map')
        drawer = page.locator('.dq-drawer')
        print(drawer.inner_text())
        assert '当前 · 生活区' in drawer.inner_text()
        target = drawer.locator('.route-target')
        assert target.is_disabled() and '山茶咖啡' in target.inner_text()
        assert '目标 · 未到访' in target.inner_text()
        page.keyboard.press('Escape')
        tick(4)
    if os.getenv('MEI_CHOICE') in ('help', 'decline'):
        help_mei = os.environ['MEI_CHOICE'] == 'help'
        drawer = page.locator('.dq-drawer')
        def choose(label):
            drawer.locator('button').filter(has_text=label).first.click(force=True)
            page.wait_for_timeout(550)
            tick(3)
        def press(key):
            page.keyboard.press(key)
            tick(4)
        def sauce():
            return sum(i['quantity'] for i in state()['inventoryState']['items'] if i['itemId'] == 'soy_sauce')
        def reload_save():
            saved = state()
            page.reload()
            page.wait_for_timeout(2500)
            tick(6)
            page.locator('[data-menu-id=continue]').first.click(force=True)
            page.wait_for_timeout(1100)
            tick(6)
            for field in ('turn','cash','clockMinutes','neighborState','npcFavorability'):
                assert saved[field] == state()[field],field
        def return_to_mei():
            for key,n in [('d',14),('w',22),('e',2),('w',8),('a',12),('w',7),('a',12),('e',2)]:
                walk(key,n)
            assert '和梅姨搭句话' in drawer.inner_text()
        walk('s',5)
        walk('e',2)
        choose('和梅姨搭句话')
        choose('把柜子里那瓶新的' if help_mei else '说正好也没有')
        result = state()
        favor = 30 if help_mei else 20
        assert result['cash'] == start - 900 - (8 if help_mei else 0)
        assert result['npcFavorability']['neighbor_mei'] == favor
        assert '收下新酱油' not in drawer.inner_text()
        print('decision',result['neighborState'])
        save_shot(page,tick,'decision')
        press('Escape')
        press('m')
        for minute in (1010,50,530):
            choose('回屋睡一觉')
            assert state()['clockMinutes'] == minute and state()['turn'] == result['turn']
        choose('立即保存')
        reload_save()
        return_to_mei()
        print('next',state()['clockMinutes'],drawer.inner_text()[:440])
        assert ('你给的那瓶新酱油' if help_mei else '咱俩家里都没酱油') in drawer.inner_text()
        assert ('收下新酱油' in drawer.inner_text()) == help_mei
        save_shot(page,tick,'return')
        if help_mei:
            press('Escape')
            walk('e',2)
            count = sauce()
            choose('收下新酱油')
            assert sauce() == count + 1
            save_shot(page,tick,'claimed')
        choose('和梅姨搭句话')
        assert state()['npcFavorability']['neighbor_mei'] == favor
        assert state()['cash'] == result['cash']
        assert '收下新酱油' not in drawer.inner_text() and '说正好也没有' not in drawer.inner_text()
        assert state()['neighborState']['pendingFollowups'] == []
        reload_save()
        assert sauce() == int(help_mei)
        assert not errors, errors
        print('PASS',os.environ['MEI_CHOICE'],state()['turn'],state()['cash'],favor,sauce())
        browser.close()
        raise SystemExit(0)
    for key,n in [('d',12),('s',10),('d',12),('s',12),('e',2),('s',18),('a',15),('e',2),('w',19),('a',18),('e',2)]:
        walk(key,n)
        if (key,n) == ('s',12):
            check_route('exit','按 E 回东桥街')
        if (key,n) == ('s',18):
            check_route('street','山茶咖啡')
    print(page.locator('body').inner_text()[:600])
    save_shot(page,tick,'counter')
    def click(label):
        page.locator('button').filter(has_text=label).first.click(force=True)
        page.wait_for_timeout(700)
        tick(3)
        s=state()
        print(label,s['cash'],s['clockMinutes'],s['npcFavorability'],s['flags'])
    clock = state()["clockMinutes"]
    click("吧台打零工")
    save_shot(page,tick,'shift')
    print(page.locator('body').inner_text()[:650])
    before = state()
    assert before["clockMinutes"] == (clock + 180) % 1440
    assert 'day1_met' not in before['flags']
    assert before['dayuShift']['status'] == 'offered'
    assert before['npcFavorability']['old_classmate'] == 25
    assert before['cash'] > start - 900
    if nav:
        page.keyboard.press('Escape')
        tick(5)
        check_route('first-job','大宇等你回话')
        page.keyboard.press('m')
        tick(4)
        click('立即保存')
        saved = state()
        page.reload()
        page.wait_for_timeout(2500)
        tick(6)
        page.locator('[data-menu-id=continue]').first.click(force=True)
        page.wait_for_timeout(1200)
        tick(6)
        for key in ('flags','cash','clockMinutes','turn','dayuShift','chenArc'):
            assert saved[key] == state()[key],key
        check_route('reload','大宇等你回话')
        assert 'day1_lodging' in saved['flags'] and 'day1_job' in saved['flags']
        assert not errors, errors
        print('PASS NAV')
        browser.close()
        raise SystemExit(0)
    if os.getenv('CHECK_ENERGY'):
        drawer = page.locator('.dq-drawer')
        for _ in range(before['stats']['energy']):
            click('靠窗歇口气')
        zero = state()
        assert zero['stats']['energy'] == 0 and zero['partTimeCountThisTurn'] == 1
        assert '本季还可睡觉回精 2 次' in drawer.inner_text()
        assert '手动结束本季' in drawer.inner_text()
        assert '本季兼职已满' not in drawer.inner_text()
        save_shot(page,tick,'energy-zero')
        click('买杯冰美式')
        assert state()['cash'] == zero['cash'] - 180
        assert state()['stats']['energy'] == 0
        save_shot(page,tick,'energy-bag')
        click('使用背包里的冰美式咖啡')
        rested = state()
        assert rested['stats']['energy'] == 1 and rested['turn'] == zero['turn']
        assert rested['cash'] == zero['cash'] - 180
        assert '精力已用完' not in drawer.inner_text()
        save_shot(page,tick,'energy-restored')
        click('团单我来打包')
        paid = state()
        assert paid['cash'] > rested['cash'] and paid['stats']['energy'] == 0
        assert paid['partTimeCountThisTurn'] == 2 and paid['turn'] == before['turn']
        assert '本季兼职已满' in drawer.inner_text()
        save_shot(page,tick,'both-limits')
        click('买杯冰美式')
        click('使用背包里的冰美式咖啡')
        assert state()['stats']['energy'] == 1 and state()['turn'] == before['turn']
        assert '本季兼职已满' in drawer.inner_text() and '精力已用完' not in drawer.inner_text()
        assert drawer.locator('button').filter(has_text='吧台打零工').first.is_disabled()
        save_shot(page,tick,'shift-limit')
        assert not errors, errors
        browser.close()
        raise SystemExit(0)
    page.keyboard.press('Escape')
    tick(3)
    assert '大宇等你回话' in page.locator('body').inner_text()
    save_shot(page,tick,'follow-up')
    walk('e',2)
    route = os.getenv("DAYU_ROUTE","order")
    click("教我冲一杯" if route == "lesson" else "团单我来打包")
    after = state()
    assert after['dayuShift']['status'] == route
    assert 'day1_done' in after['flags']
    assert after['turn'] == before['turn']
    if route == "lesson":
        assert after['cash'] == before['cash']
        assert after['skills']['cooking'] == before['skills']['cooking'] + 1
        assert after['npcFavorability']['old_classmate'] == 31
    else:
        assert after['cash'] > before['cash'] + 300
        assert after['partTimeCountThisTurn'] == 2
        assert after['npcFavorability']['old_classmate'] == 28
    print(after['dayuShift'])
    save_shot(page,tick,route)
    if os.getenv('CHECK_DAYU_RETURN'):
        order = route == 'order'
        label = '接下楼上的回头单' if order else '独立试冲当季拼配'
        def press(key):
            page.keyboard.press(key)
            tick(4)
        press('Escape')
        press('m')
        click('结束本季 · 查看事件')
        click('确认结束本季')
        page.wait_for_timeout(2200)
        tick(6)
        print(page.locator('.dq-question').inner_text())
        page.locator('.dq-question button:enabled').first.click(force=True)
        page.wait_for_timeout(1500)
        tick(15)
        save_shot(page,tick,route+'-quarter')
        click('确认，进入下一季')
        click('翻开新一季')
        prior = state()
        assert prior['turn'] == 2 and prior['dayuShift'] == after['dayuShift']
        drawer = page.locator('.dq-drawer')
        walk('e',2)
        assert label in drawer.inner_text()
        if os.getenv('CHECK_DEFICIT'):
            assert order and prior['cash'] < 0
            def check_gap(snapshot):
                print('BALANCE', snapshot['cash'], snapshot['debt'], snapshot['clockMinutes'])
                assert f"现金回零还差 ¥{-snapshot['cash']:,} · 另计负债 ¥{snapshot['debt']:,}" in drawer.inner_text()
                coffee = drawer.locator('button').filter(has_text='买杯冰美式').first
                assert coffee.is_disabled()
                assert f"还差 ¥{180-snapshot['cash']:,}" in coffee.inner_text()
            check_gap(prior)
            assert '本店可接「' + label in drawer.inner_text()
        save_shot(page,tick,route+'-invite')
        press('Escape')
        walk('e',2)
        assert state()['cash'] == prior['cash']
        drawer.locator('button').filter(has_text=label).first.click()
        page.wait_for_timeout(800)
        tick(4)
        paid = state()
        print('RESULT',paid['dayuShift'],paid['skills']['cooking'],prior['skills']['cooking'])
        assert paid['turn'] == 2 and paid['partTimeCountThisTurn'] == int(order)
        assert paid['clockMinutes'] == prior['clockMinutes'] + (180 if order else 45)
        assert paid['cash'] - prior['cash'] == (paid['partTimeIncomeThisTurn'] if order else 0)
        assert paid['skills']['cooking'] == prior['skills']['cooking'] + int(not order)
        assert paid['dayuShift']['receipt'] == after['dayuShift']['receipt']
        assert label in paid['dayuShift']['followupReceipt']
        save_shot(page,tick,route+'-paid')
        press('Escape')
        walk('e',2)
        assert not drawer.locator('button').filter(has_text=label).count()
        if os.getenv('CHECK_DEFICIT'):
            check_gap(paid)
            assert '本店可接「吧台打零工」' in drawer.inner_text()
            previous = paid
            drawer.locator('button').filter(has_text='吧台打零工').first.click()
            page.wait_for_timeout(900)
            tick(5)
            paid = state()
            assert paid['cash'] > previous['cash'] > prior['cash']
            assert paid['turn'] == 2 and paid['debt'] == previous['debt'] == prior['debt']
            assert paid['partTimeCountThisTurn'] == 2
            check_gap(paid)
            assert '本店可接' not in drawer.inner_text()
            assert '本季兼职已满' in drawer.inner_text()
            save_shot(page,tick,'limit')
        press('Escape')
        press('m')
        click('立即保存')
        page.reload()
        page.wait_for_timeout(2500)
        tick(6)
        page.locator('[data-menu-id=continue]').first.click(force=True)
        page.wait_for_timeout(1200)
        tick(6)
        for key in ('cash','debt','turn','skills','stats','npcFavorability','dayuShift','partTimeCountThisTurn','clockMinutes'):
            assert paid[key] == state()[key],key
        assert label not in page.locator('body').inner_text()
        assert not errors, errors
        print('PASS',route)
        browser.close()
        raise SystemExit(0)
    if route == 'order':
        assert after['clockMinutes'] == (before['clockMinutes'] + 180) % 1440
        assert after['partTimeIncomeThisTurn'] == after['cash'] - (start - 900)
        click('买杯冰美式')
        spent = state()
        assert spent['cash'] == after['cash'] - 180
        assert spent['clockMinutes'] == (after['clockMinutes'] + 10) % 1440
        page.keyboard.press('Escape')
        tick(3)
        page.keyboard.press('m')
        tick(3)
        page.wait_for_timeout(3200)
        print(page.locator('body').inner_text()[-500:])
        assert '本季兼职 2/2' in page.locator('body').inner_text()
        save_shot(page,tick,'quarter-preview')
        if os.getenv('CHECK_QUARTER'):
            original = state()
            click('结束本季 · 查看事件')
            save_shot(page,tick,'confirm')
            click('取消，继续本季')
            assert state() == original
            click('结束本季 · 查看事件')
            click('确认结束本季')
            page.wait_for_timeout(2100)
            tick(6)
            assert state()['phase'] == 'event' and state()['cash'] == 2620
            save_shot(page,tick,'event')
            page.locator('.dq-question button:enabled').first.click(force=True)
            page.wait_for_timeout(1300)
            tick(15)
            saved = state()
            print('Q2',saved['cash'],saved['stats'],saved['chenArc'],saved['streetJournal']['entries'])
            save_shot(page,tick,'q1-report')
            assert saved['turn'] == 2 and saved['cash'] == 620
            assert saved['clockMinutes'] == 510 and saved['partTimeCountThisTurn'] == 0
            assert saved['dayuShift'] == after['dayuShift'] and 'day1_done' in saved['flags']
            assert saved['chenArc']['arrearsCount'] == 1
            click('确认，进入下一季')
            click('翻开新一季')
            save_shot(page,tick,'q2-goal')
            assert '找陈姐处理欠租' in page.locator('body').inner_text()
            page.keyboard.press('m')
            tick(4)
            click('立即保存')
            saved = state()
            page.reload()
            page.wait_for_timeout(2500)
            tick(6)
            page.locator('[data-menu-id=continue]').first.click(force=True)
            page.wait_for_timeout(1100)
            tick(6)
            for field in ('turn','cash','clockMinutes','partTimeCountThisTurn','dayuShift','chenArc','npcFavorability','stats','flags'):
                assert saved[field] == state()[field],field
            assert '找陈姐处理欠租' in page.locator('body').inner_text()
            for key,n in [('d',14),('w',22),('e',2),('w',8),('a',12),('w',7),('a',12),('w',5),('e',2)]:
                walk(key,n)
            save_shot(page,tick,'q2-chen')
            click('当天凑钱结清')
            assert state()['cash'] == 170 and state()['chenArc']['arrearsCount'] == 0
            page.keyboard.press('Escape')
            tick(4)
            save_shot(page,tick,'q2-paid')
            assert '找陈姐处理欠租' not in page.locator('body').inner_text()
            assert not errors, errors
            browser.close()
            raise SystemExit(0)
        if os.getenv('CHECK_NIGHT'):
            for name in ('evening','morning'):
                prev = state()
                click('回屋睡一觉')
                wake = state()
                print(name,wake['stats'],page.locator('body').inner_text()[-130:])
                assert wake['turn'] == prev['turn'] and wake['cash'] == prev['cash']
                assert wake['clockMinutes'] == (prev['clockMinutes'] + 480) % 1440
                assert wake['partTimeCountThisTurn'] == 2
                save_shot(page,tick,name)
            page.keyboard.press('Escape')
            tick(3)
            walk('e',2)
            print(page.locator('body').inner_text()[-180:])
            save_shot(page,tick,'early-shop')
            page.reload()
            page.wait_for_timeout(2500)
            tick(6)
            page.locator('[data-menu-id=continue]').first.click(force=True)
            page.wait_for_timeout(1100)
            tick(6)
            for field in ['clockMinutes','stats','cash','turn','homeState','flags']:
                assert state()[field] == wake[field], field
            save_shot(page,tick,'reloaded')
            for key,n in [('d',14),('w',22),('e',2),('w',8),('a',12)]:
                walk(key,n)
            save_shot(page,tick,'morning-neighbors')
        assert state()['turn'] == before['turn']
    assert not errors, errors
    browser.close()
