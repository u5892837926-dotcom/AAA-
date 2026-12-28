import { expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../electron/main.cjs', import.meta.url));
const entry = require.resolve('./main.cjs');

// Execute the actual main-process handlers against disposable directories only.
it.each(['smoke', 'playtest', 'normal', 'fallback'])('desktop storage: %s', async mode => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-test-'));
  try {
    const legacy = path.join(root, '搞钱人生');
    fs.mkdirSync(legacy);
    const portable = path.join(root, 'portable');
    if (mode === 'fallback') fs.writeFileSync(portable, 'not a directory');
    const paths = { appData: root, temp: root };
    const handlers = {};
    let ready, url;
    const app = {
      isPackaged: true, getPath: k => paths[k], setPath: (k,v) => { paths[k] = v; },
      whenReady: () => ({ then: fn => { ready = fn; } }), on() {},
    };
    const electron = {
      app, ipcMain: { handle: (k,fn) => { handlers[k] = fn; } },
      protocol: { registerSchemesAsPrivileged() {}, handle() {} },
      BrowserWindow: class { webContents = { on() {} }; loadURL(value) { url = value; } },
    };
    vm.runInNewContext(fs.readFileSync(entry, 'utf8'), {
      __dirname: path.dirname(entry),
      require: id => id === 'electron' ? electron : id === '../package.json'
        ? { playtestProfile: mode === 'playtest' ? 'isolated' : undefined } : require(id),
      process: { argv: mode === 'smoke' ? ['--smoke-test'] : [], env: { PORTABLE_EXECUTABLE_DIR: portable } },
    });
    await ready();
    expect(url).toBe('app://local/street.html');
    const dir = handlers['desktop:getSavesDir']();
    if (mode === 'normal' || mode === 'fallback') {
      expect(paths.userData).toBe(legacy);
      expect(dir).toBe(path.join(mode === 'normal' ? portable : legacy, 'saves'));
    } else {
      if (mode === 'smoke') expect(paths.userData.startsWith(path.join(root,'dongqiao-smoke-'))).toBe(true);
      else expect(paths.userData).toBe(path.join(root,'DongqiaoPlaytest'));
      expect(paths.sessionData).toBe(paths.userData);
      expect(dir).toBe(path.join(paths.userData,'saves'));
      expect(fs.existsSync(portable)).toBe(false);
      expect(fs.readdirSync(legacy)).toEqual([]);
    }
    handlers['desktop:saveSlot'](null, 'auto', '{"cash":123}');
    expect(handlers['desktop:loadSlot'](null,'auto')).toBe('{"cash":123}');
    expect(fs.readdirSync(dir)).toEqual(['auto.json']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
