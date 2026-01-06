export type PermissionType =
  | "microphone"
  | "screen"
  | "camera"
  | "accessibility"
  | "notifications";

export type PermissionStatus =
  | "granted"
  | "denied"
  | "not-determined"
  | "restricted"
  | "unknown";

export interface PermissionState {
  microphone: PermissionStatus;
  screen: PermissionStatus;
  camera: PermissionStatus;
  accessibility: PermissionStatus;
  notifications: PermissionStatus;
}

export type TrayState =
  | "idle"
  | "meeting-soon"
  | "recording"
  | "processing"
  | "error";

export interface TrayStateInfo {
  state: TrayState;
  tooltip: string;
  meetingName?: string;
  elapsedTime?: number;
  errorMessage?: string;
}

export type RecordingStatus =
  | "idle"
  | "starting"
  | "recording"
  | "paused"
  | "stopping"
  | "processing";

export interface RecordingState {
  status: RecordingStatus;
  meetingId: string | null;
  meetingName: string | null;
  startTime: number | null;
  elapsedSeconds: number;
  isPaused: boolean;
  audioLevel: number;
}

export interface RecordingConfig {
  sampleRate: number;
  channels: number;
  chunkIntervalMs: number;
}

export interface CaptureConfig {
  sampleRate?: number;
  chunkDurationMs?: number;
  captureSystemAudio?: boolean;
  captureMicrophone?: boolean;
  microphoneDeviceId?: string;
}

export interface RecordingStartOptions {
  title?: string;
  serverUrl?: string;
  token?: string;
  enableStreaming?: boolean;
  captureConfig?: CaptureConfig;
}

// API Types aligned with backend (uppercase enums to match Prisma schema)
export type MeetingSource = "MANUAL" | "GOOGLE_MEET" | "ZOOM";

export type MeetingStatus =
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export interface CreateMeetingRequest {
  title: string;
  source: MeetingSource;
  scheduledStartAt?: string;
  externalMeetingId?: string;
}

export interface Meeting {
  id: string;
  title: string;
  status: MeetingStatus;
  source: MeetingSource;
  organizationId: string;
  externalMeetingId?: string;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface StartMeetingResponse {
  id: string;
  status: "IN_PROGRESS";
  startedAt: string;
}

export interface EndMeetingResponse {
  id: string;
  status: "PROCESSING";
  endedAt: string;
}

export interface AddParticipantRequest {
  displayName: string;
  email?: string;
}

export interface Participant {
  id: string;
  displayName: string;
  email?: string;
  meetingId: string;
}

export interface UpcomingMeeting extends Meeting {
  minutesUntilStart: number;
  isStartingSoon: boolean;
}

export type SpeakerLabel = "me" | "unknown" | `them-${number}`;

// Aligned with backend transcript:realtime event
export interface TranscriptSegment {
  id: string;
  meetingId: string;
  text: string;
  speaker: SpeakerLabel;
  startTime: number;
  endTime: number;
  confidence: number;
  isFinal: boolean;
  source: "microphone" | "system";
}

// Audio chunk payload aligned with backend AudioChunkSchema
export interface AudioChunkPayload {
  meetingId: string;
  sequenceNumber: number; // 0, 1, 2, ...
  source: "microphone" | "system";
  timestamp: number; // Date.now()
  duration: number; // chunk duration in seconds
  sampleRate: number; // 16000
  channels: number; // 1
  samples: number; // number of samples
  data: string; // base64 encoded Float32Array
}

export interface AudioDevice {
  id: string;
  name: string;
  isInput: boolean;
}

export interface AuthTokens {
  accessToken: string;
  expiresIn: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  organizationId: string | null;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

// Q&A Types
export interface QARequest {
  question: string;
  contextMinutes?: number;
}

export interface QAStatusResponse {
  available: boolean;
  rateLimitRemaining: number;
  transcriptAvailable: boolean;
}

export type QAStreamEventType = "chunk" | "done" | "error";

export interface QAStreamEvent {
  type: QAStreamEventType;
  content?: string;
  error?: string;
}

export const IPC_CHANNELS = {
  // Meeting lifecycle
  MEETING_CREATE: "meeting:create",
  MEETING_START: "meeting:start",
  MEETING_END: "meeting:end",
  MEETING_ADD_PARTICIPANT: "meeting:add-participant",
  MEETING_GET: "meeting:get",

  // Recording (audio capture control)
  RECORDING_START: "recording:start",
  RECORDING_STOP: "recording:stop",
  RECORDING_PAUSE: "recording:pause",
  RECORDING_RESUME: "recording:resume",
  RECORDING_STATE_CHANGED: "recording:state-changed",

  // Audio
  AUDIO_LEVEL: "audio:level",
  AUDIO_CHUNK: "audio:chunk",
  AUDIO_LIST_DEVICES: "audio:list-devices",

  // Permissions
  PERMISSIONS_CHECK: "permissions:check",
  PERMISSIONS_REQUEST: "permissions:request",
  PERMISSIONS_CHANGED: "permissions:changed",

  // Tray
  TRAY_STATE_CHANGED: "tray:state-changed",
  TRAY_CLICKED: "tray:clicked",
  TRAY_START_RECORDING: "tray:start-recording",
  TRAY_STOP_RECORDING: "tray:stop-recording",

  // Calendar
  CALENDAR_SYNC: "calendar:sync",
  CALENDAR_UPCOMING: "calendar:upcoming",
  MEETING_NOTIFICATION: "meeting:notification",
  MEETING_STARTING_SOON: "meeting:starting-soon",

  // Transcription
  TRANSCRIPTION_UPDATE: "transcription:update",
  TRANSCRIPTION_COMPLETE: "transcription:complete",

  // Q&A
  QA_ASK: "qa:ask",
  QA_STREAM: "qa:stream",
  QA_STATUS: "qa:status",

  // Auth
  AUTH_LOGIN: "auth:login",
  AUTH_LOGIN_START: "auth:login-start",
  AUTH_LOGOUT: "auth:logout",
  AUTH_GET_TOKEN: "auth:get-token",
  AUTH_SET_TOKEN: "auth:set-token",
  AUTH_CLEAR_TOKEN: "auth:clear-token",
  AUTH_GET_USER: "auth:get-user",
  AUTH_IS_AUTHENTICATED: "auth:is-authenticated",
  AUTH_VALIDATE_SESSION: "auth:validate-session",
  AUTH_REFRESH_SESSION: "auth:refresh-session",
  AUTH_ERROR: "auth:error",

  // Window
  WINDOW_SHOW: "window:show",
  WINDOW_HIDE: "window:hide",
  WINDOW_TOGGLE: "window:toggle",

  // App
  APP_VERSION: "app:version",
  APP_QUIT: "app:quit",

  // Integrations
  INTEGRATION_CONNECT: "integration:connect",
  INTEGRATION_DISCONNECT: "integration:disconnect",
  INTEGRATION_STATUS: "integration:status",
  INTEGRATION_CALLBACK: "integration:callback",

  // Calendar Events
  CALENDAR_EVENTS: "calendar:events",
  CALENDAR_EVENT_REMINDER: "calendar:event-reminder",
  CALENDAR_DISMISS_EVENT: "calendar:dismiss-event",

  // Notifications
  NOTIFICATION_SHOW: "notification:show",
  NOTIFICATION_CLICKED: "notification:clicked",
  NOTIFICATION_SETTINGS_GET: "notification:settings:get",
  NOTIFICATION_SETTINGS_SET: "notification:settings:set",
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

// WebSocket events aligned with backend
export const WS_EVENTS = {
  CLIENT: {
    AUTHENTICATE: "authenticate",
    MEETING_JOIN: "meeting:join",
    MEETING_LEAVE: "meeting:leave",
    AUDIO_CHUNK: "audio:chunk",
    AUDIO_END: "audio:end",
    USER_SUBSCRIBE: "user:subscribe",
  },
  SERVER: {
    MEETING_JOINED: "meeting:joined",
    TRANSCRIPT_REALTIME: "transcript:realtime",
    CALENDAR_EVENT_REMINDER: "calendar:event-reminder",
    ERROR: "error",
  },
} as const;

export interface ApiConfig {
  baseUrl: string;
  wsUrl: string;
}

// Integration Types
export type IntegrationProvider =
  | "google-calendar"
  | "slack"
  | "linear"
  | "zoom"
  | "outlook"
  | "notion";

export interface IntegrationCodeResponse {
  code: string;
  expiresIn: number;
  connectUrl: string;
}

export type TokenSource = "workos" | "direct";

export interface IntegrationStatus {
  connected: boolean;
  email: string | null;
  scopes: string[];
  lastSyncedAt: string | null;
  error: string | null;
  tokenSource?: TokenSource | null;
}

export interface CalendarEventReminder {
  eventId: string;
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  minutesUntil: number;
  reminderType: "10min" | "1min";
}

export interface CalendarEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  attendees: string[];
}

// Notification settings
export interface NotificationSettings {
  enabled: boolean;
  sound: boolean;
  meetingReminders: boolean;
  reminderMinutesBefore: number[];
}
