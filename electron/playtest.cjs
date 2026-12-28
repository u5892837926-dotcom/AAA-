const fs = require('node:fs');
const path = require('node:path');

// Run before Chromium or the legacy profile is opened. Fail closed on I/O errors.
function isolateProfile(app, smoke, playtest) {
  if (!smoke && !playtest) return;
  const root = smoke
    ? fs.mkdtempSync(path.join(app.getPath('temp'), 'dongqiao-smoke-'))
    : path.join(app.getPath('appData'), 'DongqiaoPlaytest');
  const saves = path.join(root, 'saves');
  fs.mkdirSync(saves, { recursive: true });
  app.setPath('userData', root);
  app.setPath('sessionData', root);
  return saves;
}
module.exports = { isolateProfile };
