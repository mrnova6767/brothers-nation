// Brothers Nation for Windows: a small app window that shows the live Brothers Nation site.
// It always shows the newest version of the site, so the app itself never needs re-downloading.
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('node:path');

const HOME = 'https://mrnova6767.github.io/brothers-nation/';
const START = HOME + '?app=1'; // "?app=1" tells the site it is running inside this app

// Look like a normal Chrome browser so news sites serve their photos.
app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|brothers-nation-desktop|BrothersNation)\/\S+/gi, '');

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 880,
    minWidth: 360,
    minHeight: 520,
    backgroundColor: '#070b1d',
    title: 'Brothers Nation',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });

  const inApp = url => url.startsWith(HOME);
  const openOutside = url => { if (/^https?:\/\//.test(url)) shell.openExternal(url); };

  // Story links ("Read full story") open in the normal browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!inApp(url)) { e.preventDefault(); openOutside(url); } });

  // F5 or Ctrl+R reloads the app.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r'))) {
      e.preventDefault();
      win.loadURL(START);
    }
  });

  // No internet and nothing saved yet: show a simple "try again" page.
  win.webContents.on('did-fail-load', (e, code, desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3) win.loadFile(path.join(__dirname, 'offline.html'));
  });

  win.on('page-title-updated', e => e.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadURL(START);
}

// Only one copy of the app at a time; opening it again just brings the window forward.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
