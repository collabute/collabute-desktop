import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '../shared/types'
import type {
  PermissionType,
  PermissionState,
  PermissionStatus,
  AuthTokens,
  AuthUser,
  RecordingState,
  RecordingStartOptions,
  TranscriptSegment,
  TrayStateInfo,
  UpcomingMeeting,
} from '../shared/types'

type UnsubscribeFn = () => void

const collabuteAPI = {
  permissions: {
    check: (): Promise<PermissionState> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_CHECK),
    
    request: (type: PermissionType): Promise<PermissionStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_REQUEST, type),
    
    onChanged: (callback: (state: PermissionState) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: PermissionState) => callback(state)
      ipcRenderer.on(IPC_CHANNELS.PERMISSIONS_CHANGED, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PERMISSIONS_CHANGED, handler)
    },
  },

  auth: {
    getToken: (): Promise<AuthTokens | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_TOKEN),
    
    setToken: (tokens: AuthTokens): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_SET_TOKEN, tokens),
    
    clearToken: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_CLEAR_TOKEN),
    
    getUser: (): Promise<AuthUser | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_USER),
    
    login: (user: AuthUser, tokens: AuthTokens): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGIN, user, tokens),
    
    logout: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGOUT),
  },

  recording: {
    start: (meetingId: string, options?: RecordingStartOptions): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_START, meetingId, options),
    
    stop: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_STOP),
    
    pause: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PAUSE),
    
    resume: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_RESUME),
    
    onStateChanged: (callback: (state: RecordingState) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: RecordingState) => callback(state)
      ipcRenderer.on(IPC_CHANNELS.RECORDING_STATE_CHANGED, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.RECORDING_STATE_CHANGED, handler)
    },
    
    onAudioLevel: (callback: (level: number) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, level: number) => callback(level)
      ipcRenderer.on(IPC_CHANNELS.AUDIO_LEVEL, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_LEVEL, handler)
    },
  },

  transcription: {
    onUpdate: (callback: (segment: TranscriptSegment) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, segment: TranscriptSegment) => callback(segment)
      ipcRenderer.on(IPC_CHANNELS.TRANSCRIPTION_UPDATE, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TRANSCRIPTION_UPDATE, handler)
    },
    
    onComplete: (callback: (meetingId: string) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, meetingId: string) => callback(meetingId)
      ipcRenderer.on(IPC_CHANNELS.TRANSCRIPTION_COMPLETE, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TRANSCRIPTION_COMPLETE, handler)
    },
  },

  tray: {
    onStateChanged: (callback: (state: TrayStateInfo) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: TrayStateInfo) => callback(state)
      ipcRenderer.on(IPC_CHANNELS.TRAY_STATE_CHANGED, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TRAY_STATE_CHANGED, handler)
    },
    
    onStartRecording: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback()
      ipcRenderer.on(IPC_CHANNELS.TRAY_START_RECORDING, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TRAY_START_RECORDING, handler)
    },
    
    onStopRecording: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback()
      ipcRenderer.on(IPC_CHANNELS.TRAY_STOP_RECORDING, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TRAY_STOP_RECORDING, handler)
    },
  },

  meetings: {
    getUpcoming: (): Promise<UpcomingMeeting[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_UPCOMING),
    
    sync: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_SYNC),
    
    onNotification: (callback: (meeting: UpcomingMeeting) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, meeting: UpcomingMeeting) => callback(meeting)
      ipcRenderer.on(IPC_CHANNELS.MEETING_NOTIFICATION, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MEETING_NOTIFICATION, handler)
    },
    
    onStartingSoon: (callback: (meeting: UpcomingMeeting) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, meeting: UpcomingMeeting) => callback(meeting)
      ipcRenderer.on(IPC_CHANNELS.MEETING_STARTING_SOON, handler)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MEETING_STARTING_SOON, handler)
    },
  },

  window: {
    show: (): void => ipcRenderer.send(IPC_CHANNELS.WINDOW_SHOW),
    hide: (): void => ipcRenderer.send(IPC_CHANNELS.WINDOW_HIDE),
    toggle: (): void => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE),
  },

  app: {
    getVersion: (): Promise<string> =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_VERSION),
    
    quit: (): void => ipcRenderer.send(IPC_CHANNELS.APP_QUIT),
  },
}

contextBridge.exposeInMainWorld('collabute', collabuteAPI)

export type CollabuteAPI = typeof collabuteAPI
