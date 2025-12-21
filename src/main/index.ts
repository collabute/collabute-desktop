import { app, BrowserWindow, screen } from 'electron'
import started from 'electron-squirrel-startup'
import path from 'node:path'
import { registerIpcHandlers } from './ipc/handlers'
import { PermissionsService } from './services/permissions'
import { StorageService } from './services/storage'
import { RecordingService } from './services/recording'
import { TrayManager } from './tray/tray-manager'

// Fix GPU crashes on macOS - must be before app ready
app.commandLine.appendSwitch('disable-gpu-sandbox')
app.commandLine.appendSwitch('ignore-gpu-blocklist')
app.commandLine.appendSwitch('disable-software-rasterizer')

if (started) {
  app.quit()
}

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string
declare const MAIN_WINDOW_VITE_NAME: string

class CollabuteApp {
  private mainWindow: BrowserWindow | null = null
  private trayManager: TrayManager | null = null
  private permissionsService: PermissionsService
  private storageService: StorageService
  private recordingService: RecordingService

  constructor() {
    this.permissionsService = new PermissionsService()
    this.storageService = new StorageService()
    this.recordingService = new RecordingService()
  }

  async initialize(): Promise<void> {
    app.on('ready', () => this.onReady())
    app.on('window-all-closed', () => this.onWindowAllClosed())
    app.on('activate', () => this.onActivate())
    app.on('before-quit', () => this.onBeforeQuit())
  }

  private async onReady(): Promise<void> {
    registerIpcHandlers(this.permissionsService, this.storageService, this.recordingService)
    this.trayManager = new TrayManager(() => this.toggleMainWindow())
    this.createMainWindow()
  }

  private createMainWindow(): void {
    const primaryDisplay = screen.getPrimaryDisplay()
    const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize

    const windowWidth = 1200
    const windowHeight = 800

    this.mainWindow = new BrowserWindow({
      width: windowWidth,
      height: windowHeight,
      x: Math.floor((screenWidth - windowWidth) / 2),
      y: Math.floor((screenHeight - windowHeight) / 2),
      minWidth: 800,
      minHeight: 600,
      titleBarStyle: 'hiddenInset',
      vibrancy: 'under-window',
      visualEffectState: 'active',
      backgroundColor: '#00000000',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL)
    } else {
      this.mainWindow.loadFile(
        path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)
      )
    }

    this.mainWindow.once('ready-to-show', () => {
      this.mainWindow?.show()
    })

    this.mainWindow.on('closed', () => {
      this.mainWindow = null
    })

    if (process.env.NODE_ENV === 'development') {
      this.mainWindow.webContents.openDevTools()
    }
  }

  private toggleMainWindow(): void {
    if (!this.mainWindow) {
      this.createMainWindow()
      return
    }

    if (this.mainWindow.isVisible()) {
      this.mainWindow.hide()
    } else {
      this.mainWindow.show()
      this.mainWindow.focus()
    }
  }

  private onWindowAllClosed(): void {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  }

  private onActivate(): void {
    if (BrowserWindow.getAllWindows().length === 0) {
      this.createMainWindow()
    }
  }

  private onBeforeQuit(): void {
    this.recordingService.destroy()
    this.trayManager?.destroy()
  }

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow
  }

  getTrayManager(): TrayManager | null {
    return this.trayManager
  }
}

const collabuteApp = new CollabuteApp()
collabuteApp.initialize()

export { collabuteApp }
