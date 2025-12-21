import { dialog, shell, systemPreferences } from 'electron'
import type { PermissionState, PermissionStatus, PermissionType } from '../../shared/types'

type MediaAccessType = 'microphone' | 'camera' | 'screen'

export class PermissionsService {
  async checkAll(): Promise<PermissionState> {
    const [microphone, screen, camera] = await Promise.all([
      this.checkPermission('microphone'),
      this.checkPermission('screen'),
      this.checkPermission('camera'),
    ])

    return {
      microphone,
      screen,
      camera,
      accessibility: this.checkAccessibility(),
    }
  }

  async checkPermission(type: PermissionType): Promise<PermissionStatus> {
    if (process.platform !== 'darwin') {
      return 'granted'
    }

    if (type === 'accessibility') {
      return this.checkAccessibility()
    }

    const status = systemPreferences.getMediaAccessStatus(type as MediaAccessType)
    return this.mapMediaAccessStatus(status)
  }

  async requestPermission(type: PermissionType): Promise<PermissionStatus> {
    if (process.platform !== 'darwin') {
      return 'granted'
    }

    if (type === 'accessibility') {
      return this.requestAccessibility()
    }

    if (type === 'screen') {
      return this.requestScreenRecording()
    }

    try {
      const granted = await systemPreferences.askForMediaAccess(type as 'microphone' | 'camera')
      return granted ? 'granted' : 'denied'
    } catch {
      return 'denied'
    }
  }

  private checkAccessibility(): PermissionStatus {
    if (process.platform !== 'darwin') {
      return 'granted'
    }

    const isTrusted = systemPreferences.isTrustedAccessibilityClient(false)
    return isTrusted ? 'granted' : 'not-determined'
  }

  private async requestAccessibility(): Promise<PermissionStatus> {
    if (process.platform !== 'darwin') {
      return 'granted'
    }

    const isTrusted = systemPreferences.isTrustedAccessibilityClient(true)

    if (!isTrusted) {
      await dialog.showMessageBox({
        type: 'info',
        title: 'Accessibility Permission Required',
        message: 'Collabute needs Accessibility permission to detect active meetings.',
        detail: 'Please enable Collabute in System Preferences → Security & Privacy → Privacy → Accessibility.',
        buttons: ['Open System Preferences', 'Later'],
      })
    }

    return isTrusted ? 'granted' : 'denied'
  }

  private async requestScreenRecording(): Promise<PermissionStatus> {
    if (process.platform !== 'darwin') {
      return 'granted'
    }

    const currentStatus = systemPreferences.getMediaAccessStatus('screen')

    if (currentStatus === 'granted') {
      return 'granted'
    }

    const { response } = await dialog.showMessageBox({
      type: 'info',
      title: 'Screen Recording Permission Required',
      message: 'Collabute needs Screen Recording permission to capture meeting audio.',
      detail: 'This allows us to record system audio from your meetings without joining as a bot.\n\nPlease enable Collabute in System Preferences → Security & Privacy → Privacy → Screen Recording.',
      buttons: ['Open System Preferences', 'Later'],
    })

    if (response === 0) {
      shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture')
    }

    return 'not-determined'
  }

  private mapMediaAccessStatus(
    status: 'not-determined' | 'granted' | 'denied' | 'restricted' | 'unknown'
  ): PermissionStatus {
    switch (status) {
      case 'granted':
        return 'granted'
      case 'denied':
        return 'denied'
      case 'restricted':
        return 'restricted'
      case 'not-determined':
        return 'not-determined'
      default:
        return 'unknown'
    }
  }

  async ensureRequiredPermissions(): Promise<{ allGranted: boolean; missing: PermissionType[] }> {
    const state = await this.checkAll()
    const missing: PermissionType[] = []

    if (state.microphone !== 'granted') {
      missing.push('microphone')
    }
    if (state.screen !== 'granted') {
      missing.push('screen')
    }

    return {
      allGranted: missing.length === 0,
      missing,
    }
  }
}
