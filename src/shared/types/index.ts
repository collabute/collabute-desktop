export type PermissionType = 'microphone' | 'screen' | 'camera' | 'accessibility'

export type PermissionStatus = 'granted' | 'denied' | 'not-determined' | 'restricted' | 'unknown'

export interface PermissionState {
  microphone: PermissionStatus
  screen: PermissionStatus
  camera: PermissionStatus
  accessibility: PermissionStatus
}

export type TrayState = 'idle' | 'meeting-soon' | 'recording' | 'processing' | 'error'

export interface TrayStateInfo {
  state: TrayState
  tooltip: string
  meetingName?: string
  elapsedTime?: number
  errorMessage?: string
}

export type RecordingStatus = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping' | 'processing'

export interface RecordingState {
  status: RecordingStatus
  meetingId: string | null
  meetingName: string | null
  startTime: number | null
  elapsedSeconds: number
  isPaused: boolean
  audioLevel: number
}

export interface RecordingConfig {
  sampleRate: number
  channels: number
  chunkIntervalMs: number
}

export interface RecordingStartOptions {
  serverUrl?: string
  token?: string
  enableStreaming?: boolean
}

export enum MeetingSource {
  MANUAL = 'MANUAL',
  GOOGLE_MEET = 'GOOGLE_MEET',
  ZOOM = 'ZOOM',
}

export enum MeetingStatus {
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface Meeting {
  id: string
  title: string | null
  source: MeetingSource
  externalId: string | null
  meetingUrl: string | null
  status: MeetingStatus
  scheduledStart: string | null
  scheduledEnd: string | null
  actualStart: string | null
  actualEnd: string | null
  createdAt: string
  updatedAt: string
}

export interface UpcomingMeeting extends Meeting {
  minutesUntilStart: number
  isStartingSoon: boolean
}

export type SpeakerLabel = 'me' | 'them' | 'unknown'

export interface TranscriptSegment {
  id: string
  text: string
  speaker: SpeakerLabel
  startTime: number
  endTime: number
  confidence: number
  isFinal: boolean
}

export interface AuthTokens {
  accessToken: string
  expiresIn: number
}

export interface AuthUser {
  id: string
  email: string
  name: string | null
  organizationId: string | null
}

export interface AuthResponse {
  user: AuthUser
  tokens: AuthTokens
}

export interface AudioChunkMetadata {
  sequenceNumber: number
  startTime: number
  endTime: number
  duration: number
}

export const IPC_CHANNELS = {
  RECORDING_START: 'recording:start',
  RECORDING_STOP: 'recording:stop',
  RECORDING_PAUSE: 'recording:pause',
  RECORDING_RESUME: 'recording:resume',
  RECORDING_STATE_CHANGED: 'recording:state-changed',
  
  AUDIO_LEVEL: 'audio:level',
  AUDIO_CHUNK: 'audio:chunk',
  
  PERMISSIONS_CHECK: 'permissions:check',
  PERMISSIONS_REQUEST: 'permissions:request',
  PERMISSIONS_CHANGED: 'permissions:changed',
  
  TRAY_STATE_CHANGED: 'tray:state-changed',
  TRAY_CLICKED: 'tray:clicked',
  TRAY_START_RECORDING: 'tray:start-recording',
  TRAY_STOP_RECORDING: 'tray:stop-recording',
  
  CALENDAR_SYNC: 'calendar:sync',
  CALENDAR_UPCOMING: 'calendar:upcoming',
  MEETING_NOTIFICATION: 'meeting:notification',
  MEETING_STARTING_SOON: 'meeting:starting-soon',
  
  TRANSCRIPTION_UPDATE: 'transcription:update',
  TRANSCRIPTION_COMPLETE: 'transcription:complete',
  
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_GET_TOKEN: 'auth:get-token',
  AUTH_SET_TOKEN: 'auth:set-token',
  AUTH_CLEAR_TOKEN: 'auth:clear-token',
  AUTH_GET_USER: 'auth:get-user',
  
  WINDOW_SHOW: 'window:show',
  WINDOW_HIDE: 'window:hide',
  WINDOW_TOGGLE: 'window:toggle',
  
  APP_VERSION: 'app:version',
  APP_QUIT: 'app:quit',
} as const

export type IpcChannel = typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS]

export const WS_EVENTS = {
  CLIENT: {
    AUTHENTICATE: 'authenticate',
    MEETING_JOIN: 'meeting:join',
    MEETING_LEAVE: 'meeting:leave',
  },
  SERVER: {
    MEETING_STARTED: 'meeting:started',
    MEETING_ENDED: 'meeting:ended',
    AUDIO_CHUNK_RECEIVED: 'audio:chunk_received',
    TRANSCRIPTION_PROGRESS: 'transcription:progress',
    TRANSCRIPTION_COMPLETE: 'transcription:complete',
    REALTIME_TRANSCRIPT: 'realtime:transcript',
    TASK_EXTRACTED: 'task:extracted',
    ERROR: 'error',
  },
} as const

export interface ApiConfig {
  baseUrl: string
  wsUrl: string
}

export interface StorageKeys {
  accessToken: string
  refreshToken: string
  user: string
}
