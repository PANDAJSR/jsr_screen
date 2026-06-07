import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'node:path'

const rendererUrl = process.env.ELECTRON_RENDERER_URL
let controlWindow: BrowserWindow | null = null
let exclusiveWindow: BrowserWindow | null = null
let exclusiveDisplayId: number | null = null
let exclusiveFocusInterval: NodeJS.Timeout | null = null

type DisplayInfo = {
  id: number
  label: string
  isPrimary: boolean
  bounds: Electron.Rectangle
  workArea: Electron.Rectangle
  scaleFactor: number
}

function loadRenderer(window: BrowserWindow, route = ''): void {
  if (rendererUrl) {
    window.loadURL(`${rendererUrl}${route}`)
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'), {
      query: route.startsWith('?') ? Object.fromEntries(new URLSearchParams(route.slice(1))) : undefined
    })
  }
}

function getDisplayInfo(): DisplayInfo[] {
  const primaryDisplayId = screen.getPrimaryDisplay().id

  return screen.getAllDisplays().map((display, index) => ({
    id: display.id,
    label: `显示器 ${index + 1}`,
    isPrimary: display.id === primaryDisplayId,
    bounds: display.bounds,
    workArea: display.workArea,
    scaleFactor: display.scaleFactor
  }))
}

function createControlWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    title: 'JSR Screen',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  controlWindow = mainWindow

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('closed', () => {
    controlWindow = null
  })

  loadRenderer(mainWindow)
}

function focusControlWindow(): void {
  if (!controlWindow) {
    createControlWindow()
    return
  }

  if (controlWindow.isMinimized()) {
    controlWindow.restore()
  }

  if (!controlWindow.isVisible()) {
    controlWindow.show()
  }

  controlWindow.focus()
}

function getExclusiveState(): { displayId: number | null } {
  return {
    displayId: exclusiveWindow && !exclusiveWindow.isDestroyed() ? exclusiveDisplayId : null
  }
}

function closeExclusiveWindow(): void {
  exclusiveWindow?.close()
}

function stopExclusiveFocusGuard(): void {
  if (exclusiveFocusInterval) {
    clearInterval(exclusiveFocusInterval)
    exclusiveFocusInterval = null
  }
}

function guardExclusiveFocus(window: BrowserWindow): void {
  stopExclusiveFocusGuard()

  const startedAt = Date.now()
  exclusiveFocusInterval = setInterval(() => {
    if (window.isDestroyed() || Date.now() - startedAt > 1500) {
      stopExclusiveFocusGuard()
      return
    }

    window.moveTop()
    window.focus()
  }, 100)
}

function createExclusiveWindow(displayId: number): void {
  const targetDisplay = screen.getAllDisplays().find((display) => display.id === displayId)

  if (!targetDisplay) {
    throw new Error(`Display ${displayId} was not found`)
  }

  exclusiveWindow?.close()

  const win = new BrowserWindow({
    x: targetDisplay.bounds.x,
    y: targetDisplay.bounds.y,
    width: targetDisplay.bounds.width,
    height: targetDisplay.bounds.height,
    show: false,
    frame: false,
    fullscreen: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    closable: true,
    skipTaskbar: true,
    backgroundColor: '#000000',
    title: 'JSR Screen Output',
    type: process.platform === 'darwin' ? 'panel' : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  exclusiveWindow = win
  exclusiveDisplayId = displayId

  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    win.setFullScreenable(false)
  } else {
    win.setAlwaysOnTop(true, 'screen-saver')
  }

  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => {
    win.setBounds(targetDisplay.bounds)
    win.setFullScreen(true)
    win.show()
    win.focus()
    guardExclusiveFocus(win)
    controlWindow?.webContents.send('exclusive:state-changed', getExclusiveState())
  })

  win.on('closed', () => {
    if (exclusiveWindow === win) {
      exclusiveWindow = null
      exclusiveDisplayId = null
      stopExclusiveFocusGuard()
      controlWindow?.webContents.send('exclusive:state-changed', getExclusiveState())
    }
  })

  loadRenderer(win, '?mode=exclusive')
}

app.whenReady().then(() => {
  ipcMain.handle('displays:list', () => getDisplayInfo())
  ipcMain.handle('exclusive:state', () => getExclusiveState())
  ipcMain.handle('exclusive:start', (_event, displayId: number) => {
    createExclusiveWindow(displayId)
    return getExclusiveState()
  })
  ipcMain.handle('exclusive:stop', () => {
    closeExclusiveWindow()
    return getExclusiveState()
  })

  createControlWindow()

  app.on('activate', () => {
    focusControlWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
