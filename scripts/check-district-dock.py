"""Run after npm run build. Requires Playwright and CHROMIUM or bundled Chromium."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / 'dist'


def check_dock(page):
    bar = page.locator('.map-hud-bottom')
    bar.wait_for()
    assert bar.locator('button:visible').count() >= 4
    for button in bar.locator('button:visible').all():
        assert button.evaluate("""b => {
            const r = b.getBoundingClientRect()
            return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
                b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)) &&
                b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1
        }"""), button.inner_text()
    assert bar.evaluate("""bar => {
        const box = bar.getBoundingClientRect()
        const drawer = document.querySelector('.map-right-drawer')
        return (!drawer || box.right <= drawer.getBoundingClientRect().left) &&
            [...bar.children].every(e => e.scrollWidth <= e.clientWidth + 1)
    }""")


def run(page, width, height):
    page.set_default_timeout(15000)
    page.goto('http://localhost/street.html')
    page.locator('[data-menu-id=start]').first.click()
    page.locator('.dq-intro-skip').click()
    page.locator('.dq-intro-chip').first.click()
    advance = page.locator('.dq-intro-panel .dq-primary-btn')
    advance.click()
    page.locator('[data-origin-id]').first.click()
    advance.click()
    cards = page.locator('.dq-intro-card-compact')
    cards.nth(0).click()
    cards.nth(1).click()
    page.locator('.dq-intro-card-flaw').first.click()
    advance.click()
    advance.click()
    page.wait_for_timeout(1100)
    skip = page.get_by_text('跳过', exact=True)
    if skip.is_visible():
        skip.click()
    page.keyboard.press('m')
    page.locator('.district-link').first.click()
    page.wait_for_url('**/index.html?fromStreet')
    page.locator('.map-fab-dock').wait_for()
    page.wait_for_timeout(650)
    check_dock(page)
    page.locator('.map-footer-mini button', has_text='总台').first.click()
    page.locator('.location-drawer-body').wait_for()
    page.wait_for_timeout(400)
    check_dock(page)
    page.locator('.location-drawer-header button').click()
    for label in ('背包', '档案'):
        page.locator('.map-fab-dock button', has_text=label).click()
        page.locator('.profile-tab-bar .primary').wait_for()
        page.locator('button', has_text='返回城市地图').first.click()
        page.locator('.map-fab-dock').wait_for()
    page.locator('.map-fab-dock button', has_text='进入行动').click()
    page.locator('.map-fab-dock button', has_text='结束本季').wait_for()
    check_dock(page)
    page.get_by_text('返回东桥街', exact=True).first.click()
    page.wait_for_url('**/street.html?skipMenu')
    print('PASS', width, height)


def serve(route):
    path = (DIST / route.request.url.split('localhost/', 1)[1].split('?')[0]).resolve()
    if DIST in path.parents and path.is_file():
        route.fulfill(path=path)
    else:
        route.abort()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        for w, h in [(1180, 740), (1440, 900)]:
            tab = browser.new_page(viewport=dict(width=w, height=h))
            tab.route('http://localhost/**', serve)
            run(tab, w, h)
            tab.close()
        browser.close()