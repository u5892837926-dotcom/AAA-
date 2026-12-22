const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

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
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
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
    if (relPath === '/' || relPath === '') relPath = '/index.html';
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

function createWindow(isSmokeTest) {
  const win = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1180,
    minHeight: 740,
    show: !isSmokeTest,
    backgroundColor: '#090b12',
    autoHideMenuBar: true,
    title: '搞钱人生 · 像素都市生存 SLG',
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
    win.loadURL('app://local/index.html');
  }
  return win;
}

app.whenReady().then(() => {
  const isSmokeTest = process.argv.includes('--smoke-test');
  const savesDir = resolveSavesDir();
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

  const win = createWindow(isSmokeTest);

  if (isSmokeTest) {
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error('SMOKE_FAIL_LOAD:', code, desc);
      app.exit(1);
    });
    win.webContents.on('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 800));
        const res = await win.webContents.executeJavaScript(`
          (() => {
            const text = document.body.innerText;
            const hasTitle = text.includes('搞钱人生') && text.includes('新游戏');
            const hasDesktopApi = Boolean(window.desktopApi && window.desktopApi.isDesktop);
            return { hasTitle, hasDesktopApi, titleLen: text.length };
          })()
        `);
        console.log('SMOKE_OK:', JSON.stringify({ ...res, savesDir }));
        app.exit(res.hasTitle && res.hasDesktopApi ? 0 : 1);
      } catch (err) {
        console.error('SMOKE_ERR:', err);
        app.exit(1);
      }
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(false);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
