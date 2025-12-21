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
} from './index'

type UnsubscribeFn = () => void

export interface CollabuteAPI {
  permissions: {
    check: () => Promise<PermissionState>
    request: (type: PermissionType) => Promise<PermissionStatus>
    onChanged: (callback: (state: PermissionState) => void) => UnsubscribeFn
  }

  auth: {
    getToken: () => Promise<AuthTokens | null>
    setToken: (tokens: AuthTokens) => Promise<{ success: boolean }>
    clearToken: () => Promise<{ success: boolean }>
    getUser: () => Promise<AuthUser | null>
    login: (user: AuthUser, tokens: AuthTokens) => Promise<{ success: boolean }>
    logout: () => Promise<{ success: boolean }>
  }

  recording: {
    start: (meetingId: string, options?: RecordingStartOptions) => Promise<{ success: boolean }>
    stop: () => Promise<{ success: boolean }>
    pause: () => Promise<{ success: boolean }>
    resume: () => Promise<{ success: boolean }>
    onStateChanged: (callback: (state: RecordingState) => void) => UnsubscribeFn
    onAudioLevel: (callback: (level: number) => void) => UnsubscribeFn
  }

  transcription: {
    onUpdate: (callback: (segment: TranscriptSegment) => void) => UnsubscribeFn
    onComplete: (callback: (meetingId: string) => void) => UnsubscribeFn
  }

  tray: {
    onStateChanged: (callback: (state: TrayStateInfo) => void) => UnsubscribeFn
    onStartRecording: (callback: () => void) => UnsubscribeFn
    onStopRecording: (callback: () => void) => UnsubscribeFn
  }

  meetings: {
    getUpcoming: () => Promise<UpcomingMeeting[]>
    sync: () => Promise<{ success: boolean }>
    onNotification: (callback: (meeting: UpcomingMeeting) => void) => UnsubscribeFn
    onStartingSoon: (callback: (meeting: UpcomingMeeting) => void) => UnsubscribeFn
  }

  window: {
    show: () => void
    hide: () => void
    toggle: () => void
  }

  app: {
    getVersion: () => Promise<string>
    quit: () => void
  }
}

declare global {
  interface Window {
    collabute: CollabuteAPI
  }
}
