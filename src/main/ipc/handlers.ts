import { ipcMain, app } from 'electron'
import { IPC_CHANNELS } from '../../shared/types'
import type { PermissionType, AuthTokens, AuthUser, RecordingStartOptions } from '../../shared/types'
import type { PermissionsService } from '../services/permissions'
import type { StorageService } from '../services/storage'
import type { RecordingService } from '../services/recording'

export function registerIpcHandlers(
  permissionsService: PermissionsService,
  storageService: StorageService,
  recordingService: RecordingService
): void {
  ipcMain.handle(IPC_CHANNELS.PERMISSIONS_CHECK, async () => {
    return permissionsService.checkAll()
  })

  ipcMain.handle(
    IPC_CHANNELS.PERMISSIONS_REQUEST,
    async (_, type: PermissionType) => {
      return permissionsService.requestPermission(type)
    }
  )

  ipcMain.handle(IPC_CHANNELS.AUTH_GET_TOKEN, () => {
    return storageService.getTokens()
  })

  ipcMain.handle(IPC_CHANNELS.AUTH_SET_TOKEN, (_, tokens: AuthTokens) => {
    storageService.setTokens(tokens)
    return { success: true }
  })

  ipcMain.handle(IPC_CHANNELS.AUTH_CLEAR_TOKEN, () => {
    storageService.clearTokens()
    return { success: true }
  })

  ipcMain.handle(IPC_CHANNELS.AUTH_GET_USER, () => {
    return storageService.getUser()
  })

  ipcMain.handle(IPC_CHANNELS.AUTH_LOGIN, (_, user: AuthUser, tokens: AuthTokens) => {
    storageService.setUser(user)
    storageService.setTokens(tokens)
    return { success: true }
  })

  ipcMain.handle(IPC_CHANNELS.AUTH_LOGOUT, () => {
    storageService.clearAll()
    return { success: true }
  })

  ipcMain.handle(IPC_CHANNELS.APP_VERSION, () => {
    return app.getVersion()
  })

  ipcMain.handle(IPC_CHANNELS.APP_QUIT, () => {
    app.quit()
  })

  ipcMain.handle(
    IPC_CHANNELS.RECORDING_START,
    async (_, meetingId: string, options?: RecordingStartOptions) => {
      const serverUrl = options?.serverUrl || process.env.COLLABUTE_SERVER_URL || 'http://localhost:3000'
      const token = options?.token || process.env.COLLABUTE_AUTH_TOKEN
      const enableStreaming = options?.enableStreaming ?? !!token

      return recordingService.start(meetingId, {
        serverUrl,
        token,
        enableStreaming,
      })
    }
  )

  ipcMain.handle(IPC_CHANNELS.RECORDING_STOP, async () => {
    return recordingService.stop()
  })

  ipcMain.handle(IPC_CHANNELS.RECORDING_PAUSE, async () => {
    return recordingService.pause()
  })

  ipcMain.handle(IPC_CHANNELS.RECORDING_RESUME, async () => {
    return recordingService.resume()
  })
}
