import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs/promises'
import { safeExportName, spliceJpegExif } from './jpeg-exif'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

function createWindow() {
  win = new BrowserWindow({
    // Windows 窗口/任务栏图标仅支持 ico/png;dev 与打包(public → dist)统一从 VITE_PUBLIC 取
    icon: path.join(process.env.VITE_PUBLIC, 'icon.ico'),
    title: 'LensMark',
    width: 1360,
    height: 850,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(() => {
  // 移除默认菜单(File/Edit/View…);macOS 的菜单栏承担系统级快捷键,保留默认
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
  }
  createWindow()
})

/* ==== IPC ==== */

ipcMain.handle('dialog:pick-dir', async () => {
  const win = BrowserWindow.getAllWindows()[0]
  const res = await dialog.showOpenDialog(win, {
    title: 'LensMark',
    properties: ['openDirectory', 'createDirectory'],
  })
  return res.canceled ? null : res.filePaths[0]
})

interface ExportSaveArgs {
  buffer: ArrayBuffer
  /** 原始文件字节(JPEG 源才回写 EXIF) */
  exifSource: ArrayBuffer | null
  dir: string
  filename: string
}

ipcMain.handle('export:save', async (_event, args: ExportSaveArgs) => {
  const target = path.join(args.dir, safeExportName(args.filename))
  let data: Buffer = Buffer.from(args.buffer)
  let exifWritten = false
  if (args.exifSource !== null) {
    const spliced = spliceJpegExif(data, Buffer.from(args.exifSource))
    data = spliced.data
    exifWritten = spliced.exifWritten
  }
  await fs.writeFile(target, data)
  return { path: target, exifWritten }
})

ipcMain.handle('app:version', () => app.getVersion())

/* ==== 用户字体(userData/fonts)==== */

interface FontSaveArgs {
  name: string
  buffer: ArrayBuffer
}

function fontsDir(): string {
  return path.join(app.getPath('userData'), 'fonts')
}

function fontFamilyFromName(name: string): string {
  const base = safeExportName(name).replace(/\.[^.]+$/, '').trim()
  return 'user-' + (base || 'font')
}

ipcMain.handle('fonts:list', async () => {
  await fs.mkdir(fontsDir(), { recursive: true })
  const names = await fs.readdir(fontsDir())
  return names
    .filter((n) => /\.(ttf|otf|woff2?|ttc)$/i.test(n))
    .map((name) => ({ name, family: fontFamilyFromName(name) }))
})

ipcMain.handle('fonts:read', async (_event, args: { name: string }) => {
  const target = path.join(fontsDir(), safeExportName(args.name))
  const buf = await fs.readFile(target)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
})

ipcMain.handle('fonts:save', async (_event, args: FontSaveArgs) => {
  const name = safeExportName(args.name)
  await fs.mkdir(fontsDir(), { recursive: true })
  await fs.writeFile(path.join(fontsDir(), name), Buffer.from(args.buffer))
  return { name, family: fontFamilyFromName(name) }
})

ipcMain.handle('fonts:delete', async (_event, args: { name: string }) => {
  const target = path.join(fontsDir(), safeExportName(args.name))
  await fs.rm(target, { force: true })
  return true
})

/* ==== 配置导出 ==== */

ipcMain.handle('config:export', async (_event, args: { defaultName: string; content: string }) => {
  const win = BrowserWindow.getAllWindows()[0]
  const res = await dialog.showSaveDialog(win, {
    title: 'LensMark',
    defaultPath: args.defaultName,
    filters: [{ name: 'LensMark Config', extensions: ['json'] }],
  })
  if (res.canceled || !res.filePath) return null
  await fs.writeFile(res.filePath, args.content, 'utf8')
  return res.filePath
})

/** 仅放行 https 外链,防任意协议注入 */
ipcMain.handle('shell:open-external', (_event, url: string) => {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false
  return shell.openExternal(url).then(
    () => true,
    () => false,
  )
})
