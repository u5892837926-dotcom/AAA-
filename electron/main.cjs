const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Exercise Start Game only in a throwaway profile, never in a player's save slot.
const smokeProfile = process.argv.includes('--smoke-test')
  ? fs.mkdtempSync(path.join(app.getPath('temp'), 'dongqiao-smoke-'))
  : null;
if (smokeProfile) app.setPath('userData', smokeProfile);

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function resolveSavesDir() {
  const baseDir =
    process.env.PORTABLE_EXECUTABLE_DIR ||
    (app.isPackaged ? path.dirname(process.execPath) : app.getAppPath());
  const preferred = path.join(baseDir, 'saves');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(app.getPath('userData'), 'saves');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function sanitizeSlot(slot) {
  if (typeof slot !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(slot)) {
    throw new Error('Invalid save slot name');
  }
  return slot;
}

function registerAppProtocol() {
  const distDir = path.resolve(__dirname, '..', 'dist');
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let relPath = decodeURIComponent(url.pathname || '/');
    if (relPath === '/' || relPath === '') relPath = '/street.html';
    const safeRel = relPath.replace(/^\/+/, '');
    const targetPath = path.resolve(distDir, safeRel);

    // Prevent directory escape outside dist/
    if (!targetPath.startsWith(distDir)) {
      return new Response('Forbidden', { status: 403 });
    }
    if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      return new Response('Not Found', { status: 404 });
    }

    const ext = path.extname(targetPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const bytes = fs.readFileSync(targetPath);
    return new Response(bytes, {
      status: 200,
      headers: { 'content-type': contentType },
    });
  });
}

function createWindow(isSmokeTest, useLegacy) {
  const win = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1180,
    minHeight: 740,
    show: !isSmokeTest,
    backgroundColor: '#332921',
    autoHideMenuBar: true,
    title: '搞钱人生 · 东桥街',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    const entryPage = useLegacy ? 'index.html' : 'street.html';
    win.loadURL(`app://local/${entryPage}`);
  }
  return win;
}

app.whenReady().then(() => {
  const isSmokeTest = process.argv.includes('--smoke-test');
  const useLegacy = process.argv.includes('--legacy');
  const savesDir = smokeProfile ? path.join(smokeProfile, 'saves') : resolveSavesDir();
  if (smokeProfile) fs.mkdirSync(savesDir, { recursive: true });
  registerAppProtocol();

  ipcMain.handle('desktop:getSavesDir', () => savesDir);

  ipcMain.handle('desktop:saveSlot', (_event, slot, rawJson) => {
    const safe = sanitizeSlot(slot);
    const filePath = path.join(savesDir, `${safe}.json`);
    fs.writeFileSync(filePath, String(rawJson), 'utf8');
    return true;
  });

  ipcMain.handle('desktop:loadSlot', (_event, slot) => {
    const safe = sanitizeSlot(slot);
    const filePath = path.join(savesDir, `${safe}.json`);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
  });

  ipcMain.handle('desktop:listSlots', () => {
    if (!fs.existsSync(savesDir)) return [];
    const entries = fs.readdirSync(savesDir).filter((f) => f.endsWith('.json'));
    return entries.map((file) => ({
      slot: file.replace(/\.json$/, ''),
      rawJson: fs.readFileSync(path.join(savesDir, file), 'utf8'),
    }));
  });

  ipcMain.handle('desktop:clearAllSlots', () => {
    if (!fs.existsSync(savesDir)) return true;
    for (const file of fs.readdirSync(savesDir)) {
      if (file.endsWith('.json')) {
        fs.unlinkSync(path.join(savesDir, file));
      }
    }
    return true;
  });

  const win = createWindow(isSmokeTest, useLegacy);

  if (isSmokeTest) {
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error('SMOKE_FAIL_LOAD:', code, desc);
      app.exit(1);
    });
    win.webContents.on('did-finish-load', async () => {
      try {
        if (useLegacy) {
          await new Promise((r) => setTimeout(r, 800));
          const res = await win.webContents.executeJavaScript(`
            (() => {
              const text = document.body.innerText;
              const hasTitle = text.includes('搞钱人生') && text.includes('新游戏');
              const hasDesktopApi = Boolean(window.desktopApi && window.desktopApi.isDesktop);
              return { mode: 'legacy', hasTitle, hasDesktopApi, titleLen: text.length };
            })()
          `);
          console.log('SMOKE_OK:', JSON.stringify({ ...res, savesDir }));
          app.exit(res.hasTitle && res.hasDesktopApi ? 0 : 1);
          return;
        }

        const res = await win.webContents.executeJavaScript(`
          (async () => {
            const deadline = Date.now() + 6000;
            let started = false;
            let last = {
              hasCanvas: false,
              hasHud: false,
              hasCashText: false,
              hasDesktopApi: false,
              loadError: false,
            };
            while (Date.now() < deadline) {
              const start = document.querySelector('.title-screen nav button:nth-child(2)');
              if (start && !started) {
                started = true;
                start.click();
              }
              const text = document.body.innerText || '';
              last = {
                hasCanvas: Boolean(document.querySelector('canvas')),
                hasHud: Boolean(document.querySelector('.dq-hud-bar')),
                hasCashText: text.includes('现金'),
                hasDesktopApi: Boolean(window.desktopApi && window.desktopApi.isDesktop),
                loadError: text.includes('东桥街状态加载失败'),
              };
              if (last.loadError) break;
              if (last.hasCanvas && last.hasHud && last.hasCashText && last.hasDesktopApi) {
                return { mode: 'street', ...last };
              }
              await new Promise((r) => setTimeout(r, 200));
            }
            return { mode: 'street', ...last };
          })()
        `);
        const ok =
          res.hasCanvas &&
          res.hasHud &&
          res.hasCashText &&
          res.hasDesktopApi &&
          !res.loadError;
        console.log('SMOKE_OK:', JSON.stringify({ ...res, savesDir }));
        app.exit(ok ? 0 : 1);
      } catch (err) {
        console.error('SMOKE_ERR:', err);
        app.exit(1);
      }
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(false, useLegacy);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
