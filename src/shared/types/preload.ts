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
  Meeting,
  QARequest,
  QAStatusResponse,
  QAStreamEvent,
  AudioDevice,
  IntegrationProvider,
  IntegrationStatus,
  CalendarEvent,
  CalendarEventReminder,
  NotificationSettings,
} from "./index";

type UnsubscribeFn = () => void;

export interface CollabuteAPI {
  permissions: {
    check: () => Promise<PermissionState>;
    request: (type: PermissionType) => Promise<PermissionStatus>;
    onChanged: (callback: (state: PermissionState) => void) => UnsubscribeFn;
  };

  auth: {
    login: () => Promise<{ success: boolean }>;
    logout: () => Promise<{ success: boolean }>;
    getToken: () => Promise<AuthTokens | null>;
    getUser: () => Promise<AuthUser | null>;
    isAuthenticated: () => Promise<boolean>;
    validateSession: () => Promise<boolean>;
    refreshSession: () => Promise<boolean>;
    onLogin: (
      callback: (data: { user: AuthUser; tokens: AuthTokens }) => void,
    ) => UnsubscribeFn;
    onLogout: (callback: () => void) => UnsubscribeFn;
    onError: (
      callback: (error: { error: string; message: string }) => void,
    ) => UnsubscribeFn;
  };

  recording: {
    start: (
      options?: RecordingStartOptions,
    ) => Promise<{ success: boolean; meetingId?: string; error?: string }>;
    stop: () => Promise<{ success: boolean; error?: string }>;
    pause: () => Promise<{ success: boolean }>;
    resume: () => Promise<{ success: boolean }>;
    onStateChanged: (
      callback: (state: RecordingState) => void,
    ) => UnsubscribeFn;
    onAudioLevel: (callback: (level: number) => void) => UnsubscribeFn;
  };

  audio: {
    listDevices: () => Promise<AudioDevice[]>;
  };

  meeting: {
    getCurrent: () => Promise<Meeting | null>;
  };

  transcription: {
    onUpdate: (callback: (segment: TranscriptSegment) => void) => UnsubscribeFn;
    onComplete: (callback: (meetingId: string) => void) => UnsubscribeFn;
  };

  qa: {
    getStatus: (meetingId: string) => Promise<QAStatusResponse>;
    askQuestion: (
      meetingId: string,
      request: QARequest,
    ) => Promise<{ success: boolean; error?: string }>;
    onStream: (callback: (event: QAStreamEvent) => void) => UnsubscribeFn;
  };

  tray: {
    onStateChanged: (callback: (state: TrayStateInfo) => void) => UnsubscribeFn;
    onStartRecording: (callback: () => void) => UnsubscribeFn;
    onStopRecording: (callback: () => void) => UnsubscribeFn;
  };

  meetings: {
    getUpcoming: () => Promise<UpcomingMeeting[]>;
    sync: () => Promise<{ success: boolean }>;
    onNotification: (
      callback: (meeting: UpcomingMeeting) => void,
    ) => UnsubscribeFn;
    onStartingSoon: (
      callback: (meeting: UpcomingMeeting) => void,
    ) => UnsubscribeFn;
  };

  window: {
    show: () => void;
    hide: () => void;
    toggle: () => void;
  };

  app: {
    getVersion: () => Promise<string>;
    quit: () => void;
  };

  integrations: {
    connect: (
      provider: IntegrationProvider,
    ) => Promise<{ success: boolean; error?: string }>;
    disconnect: (
      provider: IntegrationProvider,
    ) => Promise<{ success: boolean; error?: string }>;
    getStatus: (provider: IntegrationProvider) => Promise<IntegrationStatus>;
    onCallback: (
      callback: (data: {
        provider: string;
        success: boolean;
        email?: string;
        error?: string;
      }) => void,
    ) => UnsubscribeFn;
  };

  calendar: {
    getEvents: (hoursAhead?: number) => Promise<CalendarEvent[]>;
    dismissEvent: (
      eventId: string,
    ) => Promise<{ success: boolean; error?: string }>;
    onReminder: (
      callback: (reminder: CalendarEventReminder) => void,
    ) => UnsubscribeFn;
  };

  notifications: {
    getSettings: () => Promise<NotificationSettings>;
    setSettings: (
      settings: Partial<NotificationSettings>,
    ) => Promise<NotificationSettings>;
    show: (
      title: string,
      body: string,
      options?: { silent?: boolean },
    ) => Promise<{ success: boolean }>;
    onClicked: (
      callback: (data: {
        type: string;
        eventId?: string;
        meetingUrl?: string;
      }) => void,
    ) => UnsubscribeFn;
  };
}

declare global {
  interface Window {
    collabute: CollabuteAPI;
  }
}
