import {app, BrowserWindow, shell} from 'electron';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startServer} from '../scripts/server.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(__dirname, '..');
const PORT = 38471;

let mainWindow = null;

async function createWindow() {
  const userDataDir = app.getPath('userData');
  process.env.APP_DATA_DIR = userDataDir;
  process.env.APP_ROOT = APP_ROOT;

  await startServer({port: PORT, rootDir: APP_ROOT, dataDir: userDataDir});

  mainWindow = new BrowserWindow({
    width: 980,
    height: 760,
    minWidth: 680,
    minHeight: 600,
    title: 'Auto Video Studio',
    backgroundColor: '#0b0f17',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  await mainWindow.loadURL(`http://127.0.0.1:${PORT}`);

  mainWindow.webContents.setWindowOpenHandler(({url}) => {
    shell.openExternal(url);
    return {action: 'deny'};
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
