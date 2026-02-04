import { Tray, Menu, nativeImage, app, BrowserWindow } from 'electron'
import path from 'node:path'
import type { TrayState, TrayStateInfo } from '../../shared/types'
import { timerRegistry } from '../utils/timer-registry'

const ICON_SIZE = 22

export class TrayManager {
  private tray: Tray | null = null
  private state: TrayStateInfo = { state: 'idle', tooltip: 'Collabute' }
  private onClickCallback: () => void
  private animationInterval: NodeJS.Timeout | null = null
  private animationFrame = 0

  constructor(onClickCallback: () => void) {
    this.onClickCallback = onClickCallback
    this.createTray()
  }

  private getIconPath(iconName: string): string {
    const isDev = process.env.NODE_ENV === 'development'
    if (isDev) {
      return path.join(app.getAppPath(), 'assets', 'icons', `${iconName}.png`)
    }
    return path.join(process.resourcesPath, 'assets', 'icons', `${iconName}.png`)
  }

  private createTrayIcon(state: TrayState): Electron.NativeImage {
    const iconMap: Record<TrayState, string> = {
      'idle': 'tray-idle',
      'meeting-soon': 'tray-meeting-soon',
      'recording': 'tray-recording',
      'processing': 'tray-processing',
      'error': 'tray-error',
    }

    const iconPath = this.getIconPath(iconMap[state])
    
    try {
      const icon = nativeImage.createFromPath(iconPath)
      return icon.resize({ width: ICON_SIZE, height: ICON_SIZE })
    } catch {
      return this.createFallbackIcon(state)
    }
  }

  private createFallbackIcon(state: TrayState): Electron.NativeImage {
    const colors: Record<TrayState, string> = {
      'idle': '#666666',
      'meeting-soon': '#3B82F6',
      'recording': '#EF4444',
      'processing': '#8B5CF6',
      'error': '#F59E0B',
    }

    const size = ICON_SIZE * 2
    const canvas = `
      <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
        <circle cx="${size/2}" cy="${size/2}" r="${size/3}" fill="${colors[state]}"/>
      </svg>
    `
    return nativeImage.createFromBuffer(Buffer.from(canvas))
  }

  private createTray(): void {
    const icon = this.createTrayIcon('idle')
    this.tray = new Tray(icon)
    this.tray.setToolTip('Collabute')
    
    this.tray.on('click', () => {
      this.onClickCallback()
    })

    this.updateContextMenu()
  }

  private updateContextMenu(): void {
    if (!this.tray) return

    const menuItems: Electron.MenuItemConstructorOptions[] = []

    if (this.state.state === 'recording') {
      menuItems.push(
        { label: `Recording: ${this.state.meetingName || 'Meeting'}`, enabled: false },
        { type: 'separator' },
        { label: 'Stop Recording', click: () => this.emitStopRecording() },
        { type: 'separator' },
      )
    } else if (this.state.state === 'meeting-soon') {
      menuItems.push(
        { label: `Meeting Soon: ${this.state.meetingName}`, enabled: false },
        { label: 'Start Notes', click: () => this.emitStartRecording() },
        { type: 'separator' },
      )
    }

    menuItems.push(
      { label: 'Open Collabute', click: () => this.onClickCallback() },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    )

    const contextMenu = Menu.buildFromTemplate(menuItems)
    this.tray.setContextMenu(contextMenu)
  }

  private emitStartRecording(): void {
    const windows = BrowserWindow.getAllWindows()
    windows.forEach((win) => {
      win.webContents.send('tray:start-recording')
    })
  }

  private emitStopRecording(): void {
    const windows = BrowserWindow.getAllWindows()
    windows.forEach((win) => {
      win.webContents.send('tray:stop-recording')
    })
  }

  private startRecordingAnimation(): void {
    if (this.animationInterval) return

    this.animationInterval = timerRegistry.setInterval(() => {
      this.animationFrame = (this.animationFrame + 1) % 4
      this.updateRecordingIcon()
    }, 500)
  }

  private stopRecordingAnimation(): void {
    if (this.animationInterval) {
      timerRegistry.clearInterval(this.animationInterval)
      this.animationInterval = null
    }
    this.animationFrame = 0
  }

  private updateRecordingIcon(): void {
    if (!this.tray) return
    const icon = this.createTrayIcon('recording')
    this.tray.setImage(icon)
  }

  setState(stateInfo: TrayStateInfo): void {
    const previousState = this.state.state
    this.state = stateInfo

    if (!this.tray) return

    const icon = this.createTrayIcon(stateInfo.state)
    this.tray.setImage(icon)
    this.tray.setToolTip(stateInfo.tooltip)

    if (stateInfo.state === 'recording' && previousState !== 'recording') {
      this.startRecordingAnimation()
    } else if (stateInfo.state !== 'recording' && previousState === 'recording') {
      this.stopRecordingAnimation()
    }

    this.updateContextMenu()
  }

  getState(): TrayStateInfo {
    return this.state
  }

  destroy(): void {
    this.stopRecordingAnimation()
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}
