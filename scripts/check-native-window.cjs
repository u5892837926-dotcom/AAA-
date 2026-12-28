// After npm run build: node scripts/check-native-window.cjs [isolated-old-save.json]
// Writes content captures and native DIP measurements to a new temporary directory.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const root = path.resolve(__dirname, '..');

if (!process.versions.electron) {
  // Set DQ_STRICT_DOCK=1 to require all shortcuts while the desk is open.
  assert(fs.existsSync(path.join(root, 'dist/street.html')), 'Build the game first');
  const output = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'dq-native-'));
  console.log(output);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_DEV_URL;
  for (const size of ['1180x740', '1440x900']) {
    const dir = path.join(output, size);
    fs.mkdirSync(dir);
    const child = require('node:child_process').spawnSync(
      env.CHROMIUM_ELECTRON || require('electron'),
      [__filename, '--user-data-dir=' + dir, '--mute-audio'],
      { cwd: root, windowsHide: true, stdio: 'inherit', timeout: 120000,
        env: { ...env, PORTABLE_EXECUTABLE_DIR: dir, DQ_CHECK_DIR: dir,
          DQ_FIXTURE: process.argv[2] ? path.resolve(process.argv[2]) : '' } },
    );
    if (child.error) throw child.error;
    if (child.status !== 0) process.exitCode = 1;
  }
} else {
  const { app } = require('electron');
  const dir = process.env.DQ_CHECK_DIR;
  assert(dir && process.env.PORTABLE_EXECUTABLE_DIR === dir);
  assert(process.argv.includes('--user-data-dir=' + dir));
  const [width, height] = path.basename(dir).split('x').map(Number);
  const saves = path.join(dir, 'saves');
  fs.mkdirSync(saves); // refuse any pre-existing save directory
  app.setPath('userData', dir);
  app.setPath('sessionData', dir);
  app.once('browser-window-created', (_, win) => {
    win.setFocusable(false);
    win.setOpacity(0);
    win.setIgnoreMouseEvents(true);
    win.setSkipTaskbar(true);
    win.webContents.setBackgroundThrottling(false);
    win.webContents.once('did-finish-load', () => {
      run(win).then(() => app.exit(0), err => {
        console.error(err);
        app.exit(1);
      });
    });
  });
  setTimeout(() => app.exit(2), 110000).unref();
  require('../electron/main.cjs');

  async function run(win) {
    const wc = win.webContents;
    const js = (fn, ...args) => wc.executeJavaScript('(' + fn + ')(...' + JSON.stringify(args) + ')');
    const log = [];
    assert.equal(app.getPath('userData'), dir);
    const report = data => {
      log.push(data);
      console.log(JSON.stringify(data));
      fs.writeFileSync(path.join(dir, 'measurements.json'), JSON.stringify(log, null, 2));
    };
    const until = async (fn, ...args) => {
      for (let i = 0; i < 100; i++) {
        if (await js(fn, ...args)) return;
        await wait(120);
      }
      throw Error('Timeout: ' + fn + ' ' + args + ' ' + wc.getURL());
    };
    const visible = (sel, text = '') => until((s, t) =>
      [...document.querySelectorAll(s)].some(e => e.offsetWidth && e.innerText.includes(t)), sel, text);
    const click = async (sel, text = '', index = 0) => {
      await visible(sel, text);
      await wait(260);
      const result = await js((s, t, i) => {
        const b = [...document.querySelectorAll(s)].filter(e => e.offsetWidth && e.innerText.includes(t))[i];
        b.scrollIntoView({ block: 'nearest' });
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!b.contains(hit) || b.disabled) return [b.innerText, hit?.className];
        b.click();
        return true;
      }, sel, text, index);
      assert.equal(result, true, JSON.stringify({ sel, text, result }));
    };
    const snap = async (name, selector) => {
      await wait(550);
      const result = await js(sel => {
        const all = [...document.querySelectorAll(sel)].filter(b => b.offsetWidth && !b.disabled);
        const misses = [];
        for (const b of all) {
          const r = b.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || !b.contains(hit))
            misses.push(b.title || b.innerText || b.className);
        }
        return { viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
          overflow: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
          enabled: all.length, misses };
      }, selector);
      const pic = await wc.capturePage();
      assert(!pic.isEmpty());
      fs.writeFileSync(path.join(dir, name + '.png'), pic.toPNG());
      report({ name, ...result, outer: win.getSize(), content: win.getContentSize(), capture: pic.getSize() });
      // Windows rounds the non-client border to physical pixels on fractional DPI.
      const [actualW, actualH] = win.getSize();
      assert(Math.abs(actualW - width) <= 2 && Math.abs(actualH - height) <= 2);
      assert.deepEqual(result.viewport, win.getContentSize());
      assert(result.enabled > 0);
      assert.deepEqual(result.overflow, [0, 0]);
      // The route may require scrolling. The old desk intentionally covers the dock.
      if (!['map', 'desk'].includes(name)) assert.deepEqual(result.misses, []);
      if (name === 'desk') {
        const covered = process.env.DQ_STRICT_DOCK === '1' ? [] : ['进入行动 →', '⚡ 自动推进', '🎒 背包 (B)', '📋 档案 (C)'];
        assert(result.misses.every(label => covered.includes(label)));
      }
      if (name === 'map') assert(result.misses.every(label => label.includes('经高架前往')));
    };
    assert.equal(wc.getURL(), 'app://local/street.html');
    assert.equal(await js(() => window.desktopApi.getSavesDir()), saves);
    win.setBounds({ x: 0, y: 0, width, height });
    win.showInactive();
    await visible('[data-menu-id=start]');
    await snap('title', '[data-menu-id]');
    await click('[data-menu-id=settings]');
    await snap('settings', '.dq-menu-settings button,.dq-menu-settings input');
    await click('button', '返回菜单');
    await click('[data-menu-id=start]');
    await visible('.dq-intro-skip');
    await wait(1800);
    await click('.dq-intro-skip');
    await click('.dq-intro-chip');
    const next = () => click('.dq-intro-panel .dq-primary-btn');
    await next();
    await click('[data-origin-id]');
    await next();
    await click('.dq-intro-card-compact');
    await click('.dq-intro-card-compact', '', 1);
    await click('.dq-intro-card-flaw');
    await next();
    await next();
    await wait(1300);
    if (await js(() => [...document.querySelectorAll('button')].some(b => b.offsetWidth && b.innerText === '跳过')))
      await click('button', '跳过');
    await visible('.dq-dock-btn');
    await snap('street', '.dq-dock-btn');
    const read = () => js(async () => JSON.parse(await window.desktopApi.loadSlot('auto'))?.state);
    const fresh = await read();
    assert(fresh?.flags.includes('day1_started'));
    const resume = async expected => {
      wc.reload();
      await wait(800);
      await click('[data-menu-id=continue]');
      await visible('.dq-dock-btn');
      const saved = await read();
      for (const key of ['cash', 'turn', 'flags']) assert.deepEqual(saved[key], expected[key]);
    };
    await resume(fresh);
    await click('.dq-dock-btn[title*="地图"]');
    await snap('map', '.dq-drawer button');
    await js(() => document.querySelector('.district-link').scrollIntoView({ block: 'nearest' }));
    await snap('map-scroll', '.district-link,.dq-close-btn');
    await click('.district-link');
    await wait(1000);
    await visible('.map-fab-dock');
    const buttons = '.map-hud-bottom button,.topbar button,.rpg-clock-step-btn';
    await snap('district', buttons);
    await click('.map-footer-mini button', '总台');
    await snap('desk', '.map-hud-bottom button,.location-drawer-header button');
    await click('.location-drawer-header button');
    for (const [key, label] of [['bag', '背包'], ['profile', '档案']]) {
      await click('.map-fab-dock button', label);
      await visible('.profile-tab-bar');
      await snap(key, '.profile-header-bar button');
      await click('button', '返回城市地图');
    }
    await click('button', '返回东桥街');
    await wait(1000);
    await visible('.dq-dock-btn');
    if (process.env.DQ_FIXTURE) {
      const raw = fs.readFileSync(process.env.DQ_FIXTURE, 'utf8');
      const expected = JSON.parse(raw).state;
      await js(text => window.desktopApi.saveSlot('auto', text), raw);
      await js(() => location.replace('app://local/street.html'));
      await wait(1200);
      await click('[data-menu-id=continue]');
      await visible('.dq-dock-btn');
      const saved = await read();
      for (const key of ['cash', 'turn', 'flags']) assert.deepEqual(saved[key], expected[key]);
      await snap('legacy', '.dq-dock-btn');
    }
    report({ complete: true, electron: process.versions.electron, fixture: !!process.env.DQ_FIXTURE });
  }
}