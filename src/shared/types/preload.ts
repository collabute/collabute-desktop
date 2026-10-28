import type {
  CloudBrowserConnectResult,
  CloudBrowserStatus,
} from "../cloud-browser";
import type {
  LocalAgentKind,
  LocalAgentsSettings,
  LocalAgentsState,
} from "../local-agents";
import type { SystemDictationKey } from "../system-dictation-key";
import type { DictationStats } from "../dictation-stats";
import type { DictationReplacement } from "../dictation-dictionary";
import type {
  DictationHudUpdate,
  FlowStartResult,
  FlowVoiceState,
} from "./notch";
import type { AgentJob, AgentJobAction } from "../agent-jobs";
import type { FlowLiveEvent, FlowLiveToken } from "../flow-live";
import type { FlowChromeConnectResult, FlowChromeStatus } from "../flow-chrome";
import type {
  BookingProviderCallbackResult,
  BookingProviderConnectResult,
  BookingProviderStatus,
  CaldavAccountResult,
  CaldavAccountsResult,
  CaldavCalendarChange,
  CaldavConnectInput,
  CaldavDisconnectResult,
  CaldavStatus,
  PermissionType,
  PermissionState,
  PermissionStatus,
  AuthTokens,
  AuthUser,
  StoredAccountSnapshot,
  AccountSwitchError,
  RecordingState,
  RecordingStartOptions,
  RecordingStartResponse,
  RecordingControlResponse,
  SpeechInputState,
  SpeechInputStartResponse,
  SpeechInputTranscriptEvent,
  VoiceTranscriptionTokenResponse,
  MeetingModeChangedEvent,
  MeetingStatusChangedEvent,
  MeetingOverviewStartedEvent,
  MeetingOverviewDeltaEvent,
  MeetingOverviewCompletedEvent,
  MeetingOverviewFailedEvent,
  TranscriptSegment,
  TrayStateInfo,
  TrayAnalyticsEvent,
  UpcomingMeeting,
  Meeting,
  QARequest,
  QAStatusResponse,
  QAStreamEvent,
  ChatRequest,
  ChatStreamEvent,
  HomeChatHistoryResponse,
  HomeChatSessionMessagesResponse,
  HomeChatSyncMessage,
  AudioDevice,
  IntegrationProvider,
  IntegrationStatus,
  CalendarEvent,
  CalendarEventReminder,
  CalendarWatchSyncCompletedEvent,
  CalendarWatchSyncStartedEvent,
  UpdateActionResult,
  UpdateStatus,
  NotificationSettings,
  NotificationPreferencesResponse,
  UpdateNotificationPreferencesInput,
  UiPreferences,
  ThemeMode,
  MeetingListQuery,
  MeetingListResponse,
  MeetingDetail,
  MeetingTranscriptResponse,
  MeetingNotes,
  MeetingPrepReport,
  MeetingPrepReadyEvent,
  SaveMeetingNotesRequest,
  EnsureMeetingFromCalendarEventRequest,
  EnsureMeetingFromCalendarEventResponse,
  Folder,
  CreateFolderRequest,
  UpdateFolderRequest,
  FolderContextMenuAction,
  FolderItem,
  FolderItemType,
  GetFolderItemsResponse,
  InboxNotification,
  Schedule,
  CreateScheduleInput,
  UpdateScheduleInput,
  SchedulesListResponse,
  ScheduleRunsListResponse,
  ScheduleRunNowResponse,
  SuggestionCreatedEvent,
  SuggestionStatus,
  PendingSuggestionCountsByMeeting,
  TaskSuggestion,
  MeetingActionsResponse,
  MeetingTrailResponse,
  DetectedAction,
  DetectActionSelectionInput,
  DetectedActionDispatchResponse,
  LiveCueViewState,
  DetectedActionStatus,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  SuggestionModifications,
  ExternalTask,
  ExternalTasksListResponse,
  ExternalTaskSyncStatus,
  TaskProviderType,
  TaskAIInsightResponse,
  TaskChatMessage,
  TaskChatRequest,
  TaskChatStreamEvent,
  TaskListChatMessage,
  TaskListChatRequest,
  TaskListChatStreamEvent,
  AssigneeSuggestion,
  IntegrationsStatusSnapshot,
  LinearTeamMember,
  LinearIntegrationStatus,
  LinearTeam,
  JiraIntegrationStatus,
  JiraProject,
  JiraTeamMember,
  VercelIntegrationStatus,
  McpProviderIntegrationStatus,
  CodingAgentProvider,
  CodingAgentConnectInput,
  CodingAgentConnectionStatus,
  GranolaConnectionStatus,
  GranolaImportJob,
  GranolaImportPreview,
  CreateImplementationInput,
  GithubBranchSummary,
  GithubRepoSummary,
  ImplementationListResult,
  ImplementationPreflightInput,
  ImplementationPreflightResult,
  ImplementationProposal,
  ImplementationReview,
  ImplementationReviewInput,
  ImplementationReviewResult,
  ImplementationSuggestResult,
  RepoBinding,
  UpsertRepoBindingInput,
  PosthogMcpStatus,
  PosthogProjectOption,
  NotionIntegrationStatus,
  NotionConnectResult,
  SlackIntegrationStatus,
  SlackConnectResult,
  SlackChannel,
  ChannelMonitor,
  SlackSuggestion,
  SlackSuggestionsListResponse,
  SlackSuggestionReadyPayload,
  SlackProactiveConfig,
  SlackProactiveRunInput,
  SlackShareToRecipientInput,
  SlackShareToRecipientResult,
  ImessageAgentStatus,
  ImessageAgentSettings,
  ImessageAgentSetupResult,
  UpdateImessageAgentSettingsInput,
  TeamsIntegrationStatus,
  TeamsConnectResult,
  TeamsTeamInfo,
  TeamsChannelInfo,
  TeamsChannelMonitor,
  TeamsSuggestion,
  TeamsSuggestionReadyPayload,
  TeamsProactiveConfig,
  TeamsProactiveRunInput,
  TeamsShareToRecipientInput,
  TeamsShareToRecipientResult,
  MeetingShareReadyPayload,
  ShareLinkInfo,
  MeetingInternalShareEntry,
  CreateMeetingInternalShareInput,
  CreateMeetingInternalShareResult,
  RevokeMeetingInternalShareInput,
  TeamMember,
  TeamInvitation,
  OrgMemorySummary,
  MemorySearchRequest,
  MemorySearchResponse,
  MeetingConnectionsResponse,
  DailyBriefingResponse,
  MorningBriefingResponse,
  ProactiveDeckResponse,
  BlockerEscalationPrepareRequest,
  BlockerEscalationPrepareResponse,
  BlockerEscalationSlackDraftRequest,
  BlockerEscalationSlackDraftResponse,
  OrgSettings,
  ActivityLogEntry,
  IntegrationSettings,
  ReferralInfo,
  ReferralHistoryItem,
  CreditBalance,
  McpConnection,
  ApiKey,
  CreditTransactionsResponse,
  BillingInterval,
  BillingTier,
  BillingStatus,
  BillingEntitlement,
  UpgradeRequestResult,
  TeamInvitationMutationResult,
  MeetingDetectedPromptPayload,
  MeetingEndedPromptPayload,
  DictationOverlayCommand,
  DictationShortcut,
  DictationHistoryEntry,
  DictationAllowance,
  NativeNotificationEvent,
  BehaviorAdaptationProfile,
  AiBehaviorPreferences,
  UpdateAiBehaviorPreferencesInput,
  BehaviorEventInput,
  BehaviorRecordResponse,
  TrayNavigationEvent,
  VoiceConnectResult,
} from "./index";
import type { AppEnvironmentInfo } from "../lib/release-environment";

type UnsubscribeFn = () => void;

/** Calendly and Cal.com share one browser-OAuth bridge shape. */
export interface BookingProviderBridge {
  getStatus: () => Promise<BookingProviderStatus>;
  connect: () => Promise<BookingProviderConnectResult>;
  disconnect: () => Promise<{ success: boolean }>;
  onCallback: (
    callback: (result: BookingProviderCallbackResult) => void
  ) => UnsubscribeFn;
}

export interface CollabuteAPI {
  browser: import("./browser").BrowserAPI;
  documents: import("./documents").DocumentsBridge;
  artifacts: import("./artifacts").ArtifactsBridge;
  permissions: {
    check: () => Promise<PermissionState>;
    request: (type: PermissionType) => Promise<PermissionStatus>;
    startMonitoring: () => Promise<{ success: boolean }>;
    stopMonitoring: () => Promise<{ success: boolean }>;
    onChanged: (callback: (state: PermissionState) => void) => UnsubscribeFn;
  };

  auth: {
    login: () => Promise<{ success: boolean }>;
    logout: () => Promise<{ success: boolean }>;
    addAccount: () => Promise<{ success: boolean; error?: AccountSwitchError }>;
    listAccounts: () => Promise<StoredAccountSnapshot[]>;
    switchAccount: (
      userId: string
    ) => Promise<{ success: boolean; error?: AccountSwitchError }>;
    getToken: () => Promise<AuthTokens | null>;
    getUser: () => Promise<AuthUser | null>;
    isAuthenticated: () => Promise<boolean>;
    validateSession: () => Promise<boolean>;
    refreshSession: () => Promise<boolean>;
    onLogin: (
      callback: (data: { user: AuthUser; tokens: AuthTokens }) => void
    ) => UnsubscribeFn;
    onUserUpdated: (
      callback: (data: { user: AuthUser }) => void
    ) => UnsubscribeFn;
    onAccountSwitched: (
      callback: (data: { user: AuthUser }) => void
    ) => UnsubscribeFn;
    onLogout: (callback: () => void) => UnsubscribeFn;
    onError: (
      callback: (error: { error: string; message: string }) => void
    ) => UnsubscribeFn;
  };

  recording: {
    start: (options?: RecordingStartOptions) => Promise<RecordingStartResponse>;
    stop: () => Promise<RecordingControlResponse>;
    pause: () => Promise<RecordingControlResponse>;
    resume: () => Promise<RecordingControlResponse>;
    getState: () => Promise<RecordingState>;
    onStateChanged: (
      callback: (state: RecordingState) => void
    ) => UnsubscribeFn;
    onAudioLevel: (callback: (level: number) => void) => UnsubscribeFn;
  };

  meetingCapture: {
    getAutomation: () => Promise<{
      enabled: boolean;
      available: boolean;
      consentRequired: boolean;
      error?: string;
    }>;
    setAutomation: (input: {
      enabled: boolean;
      acceptDisclosure?: boolean;
    }) => Promise<{
      success: boolean;
      enabled?: boolean;
      consentRequired?: boolean;
      error?: string;
    }>;
    getUpcoming: () => Promise<
      Array<{
        id: string;
        meetingId: string | null;
        calendarEventId: string | null;
        status: string;
        platform: "GOOGLE_MEET" | "ZOOM";
      }>
    >;
    retry: (captureId: string) => Promise<{
      commandId: string;
      captureId: string | null;
      status: string;
      replayed: boolean;
    }>;
  };

  speechInput: {
    start: () => Promise<SpeechInputStartResponse>;
    stop: () => Promise<RecordingControlResponse>;
    getState: () => Promise<SpeechInputState>;
    onStateChanged: (
      callback: (state: SpeechInputState) => void
    ) => UnsubscribeFn;
    onTranscript: (
      callback: (event: SpeechInputTranscriptEvent) => void
    ) => UnsubscribeFn;
    getVoiceToken: () => Promise<VoiceTranscriptionTokenResponse>;
  };

  dictation: {
    ready: () => Promise<void>;
    commit: (
      text: string
    ) => Promise<{ success: boolean; action: "paste" | "memory" }>;
    discard: () => Promise<{ success: boolean }>;
    failed: (message: string) => Promise<{ success: boolean }>;
    hud: (update: DictationHudUpdate) => void;
    submitAgent: (text: string) => Promise<{ success: boolean }>;
    agentSpoken: () => void;
    connectResult: (result: VoiceConnectResult) => void;
    bargeIn: () => void;
    /** Flow Live: a short-lived token for the realtime model. */
    liveToken: () => Promise<FlowLiveToken>;
    /** Flow Live: runs a tool the model called; resolves the output it reads. */
    liveTool: (name: string, args: unknown) => Promise<string>;
    liveEvent: (event: FlowLiveEvent) => void;
    getShortcut: () => Promise<DictationShortcut>;
    setShortcut: (shortcut: DictationShortcut) => Promise<{
      success: boolean;
      shortcut: DictationShortcut;
      error?: string;
    }>;
    beginCapture: () => Promise<{ success: boolean }>;
    endCapture: () => Promise<{ success: boolean }>;
    getHistory: () => Promise<DictationHistoryEntry[]>;
    onHistory: (
      callback: (entries: DictationHistoryEntry[]) => void
    ) => UnsubscribeFn;
    /** Empties the history; word counts and time saved are kept. */
    clearHistory: () => Promise<{ success: boolean }>;
    getStats: () => Promise<DictationStats>;
    onStats: (callback: (stats: DictationStats) => void) => UnsubscribeFn;
    getDictionary: () => Promise<DictationReplacement[]>;
    /** Replaces the whole list; `entries` is what is stored after cleanup. */
    setDictionary: (
      entries: DictationReplacement[]
    ) => Promise<{ success: boolean; entries: DictationReplacement[] }>;
    getAllowance: () => Promise<DictationAllowance | null>;
    getSystemDictationKey: () => Promise<SystemDictationKey>;
    openKeyboardSettings: () => Promise<{ success: boolean }>;
    onAllowance: (
      callback: (allowance: DictationAllowance) => void
    ) => UnsubscribeFn;
    onPaywall: (callback: (reason: string) => void) => UnsubscribeFn;
    onCommand: (
      callback: (command: DictationOverlayCommand) => void
    ) => UnsubscribeFn;
  };

  audio: {
    listDevices: () => Promise<AudioDevice[]>;
  };

  meeting: {
    getCurrent: () => Promise<Meeting | null>;
  };

  transcription: {
    onUpdate: (callback: (segment: TranscriptSegment) => void) => UnsubscribeFn;
    onComplete: (
      callback: (meetingId: string, title?: string) => void
    ) => UnsubscribeFn;
    onMeetingModeChanged: (
      callback: (event: MeetingModeChangedEvent) => void
    ) => UnsubscribeFn;
    onMeetingStatusChanged: (
      callback: (event: MeetingStatusChangedEvent) => void
    ) => UnsubscribeFn;
  };

  meetingOverview: {
    onStarted: (
      callback: (event: MeetingOverviewStartedEvent) => void
    ) => UnsubscribeFn;
    onDelta: (
      callback: (event: MeetingOverviewDeltaEvent) => void
    ) => UnsubscribeFn;
    onCompleted: (
      callback: (event: MeetingOverviewCompletedEvent) => void
    ) => UnsubscribeFn;
    onFailed: (
      callback: (event: MeetingOverviewFailedEvent) => void
    ) => UnsubscribeFn;
  };

  qa: {
    getStatus: (meetingId: string) => Promise<QAStatusResponse>;
    askQuestion: (
      meetingId: string,
      request: QARequest,
      sessionId?: string
    ) => Promise<{ success: boolean; error?: string }>;
    askQuestionWithFiles: (
      meetingId: string,
      request: QARequest,
      fileParts: Array<{
        type: "file";
        mediaType: string;
        url: string;
        filename?: string;
      }>,
      sessionId?: string
    ) => Promise<{ success: boolean; error?: string }>;
    cancel: (
      sessionId: string
    ) => Promise<{ success: boolean; cancelled: boolean }>;
    onStream: (callback: (event: QAStreamEvent) => void) => UnsubscribeFn;
  };

  chat: {
    sendMessage: (
      request: ChatRequest,
      sessionId: string
    ) => Promise<{ success: boolean; error?: string }>;
    sendMessageWithFiles: (
      request: ChatRequest,
      fileParts: Array<{
        type: "file";
        mediaType: string;
        url: string;
        filename?: string;
      }>,
      sessionId: string
    ) => Promise<{ success: boolean; error?: string }>;
    cancel: (
      sessionId: string
    ) => Promise<{ success: boolean; cancelled: boolean }>;
    onStream: (callback: (event: ChatStreamEvent) => void) => UnsubscribeFn;
    confirmAction: (payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }) => Promise<{
      success: boolean;
      result?: Record<string, unknown>;
      error?: string;
    }>;
    listHomeSessions: () => Promise<HomeChatHistoryResponse>;
    getHomeSessionMessages: (
      sessionId: string
    ) => Promise<HomeChatSessionMessagesResponse>;
    syncHomeSession: (
      sessionId: string,
      messages: HomeChatSyncMessage[]
    ) => Promise<void>;
    /** Deletes the chat and everything the agent learned from it. */
    deleteHomeSession: (sessionId: string) => Promise<void>;
    renameHomeSession: (sessionId: string, title: string) => Promise<void>;
    /** Deletes the user's conversation in a meeting's chat tab. */
    deleteMeetingChat: (meetingId: string) => Promise<void>;
  };

  taskChat: {
    getInsight: (
      taskId: string,
      providerType: string
    ) => Promise<TaskAIInsightResponse>;
    getMessages: (taskId: string) => Promise<TaskChatMessage[]>;
    sendMessage: (
      request: TaskChatRequest,
      sessionId?: string
    ) => Promise<{ success: boolean; error?: string }>;
    onStream: (callback: (event: TaskChatStreamEvent) => void) => UnsubscribeFn;
    confirmAction: (payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }) => Promise<{
      success: boolean;
      result?: Record<string, unknown>;
      error?: string;
    }>;
  };

  taskListChat: {
    getMessages: () => Promise<TaskListChatMessage[]>;
    sendMessage: (
      request: TaskListChatRequest,
      sessionId?: string
    ) => Promise<{ success: boolean; error?: string }>;
    onStream: (
      callback: (event: TaskListChatStreamEvent) => void
    ) => UnsubscribeFn;
    confirmAction: (payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }) => Promise<{
      success: boolean;
      result?: Record<string, unknown>;
      error?: string;
    }>;
  };

  morningBriefing: {
    get: () => Promise<MorningBriefingResponse | null>;
  };

  dailyBriefing: {
    get: () => Promise<DailyBriefingResponse | null>;
  };

  proactiveDeck: {
    get: (options?: {
      refreshReason?: "calendar_check" | "manual";
    }) => Promise<ProactiveDeckResponse | null>;
  };

  blockerEscalation: {
    prepare: (
      body: BlockerEscalationPrepareRequest
    ) => Promise<BlockerEscalationPrepareResponse>;
    createSlackDraft: (payload: {
      sessionId: string;
      body: BlockerEscalationSlackDraftRequest;
    }) => Promise<BlockerEscalationSlackDraftResponse>;
  };

  tray: {
    onStateChanged: (callback: (state: TrayStateInfo) => void) => UnsubscribeFn;
    onEvent: (callback: (event: TrayAnalyticsEvent) => void) => UnsubscribeFn;
    onStartRecording: (callback: () => void) => UnsubscribeFn;
    onStopRecording: (callback: () => void) => UnsubscribeFn;
    onNavigate: (
      callback: (event: TrayNavigationEvent) => void
    ) => UnsubscribeFn;
  };

  meetings: {
    getUpcoming: () => Promise<UpcomingMeeting[]>;
    sync: () => Promise<{ success: boolean }>;
    list: (query?: MeetingListQuery) => Promise<MeetingListResponse>;
    getDetail: (meetingId: string) => Promise<MeetingDetail>;
    delete: (meetingId: string) => Promise<{ success: true }>;
    getTranscript: (meetingId: string) => Promise<MeetingTranscriptResponse>;
    getNotes: (meetingId: string) => Promise<MeetingNotes>;
    saveNotes: (
      meetingId: string,
      request: SaveMeetingNotesRequest
    ) => Promise<MeetingNotes>;
    syncNotes: (meetingId: string) => Promise<MeetingNotes>;
    ensureFromCalendarEvent: (
      request: EnsureMeetingFromCalendarEventRequest
    ) => Promise<EnsureMeetingFromCalendarEventResponse>;
    getMessages: (meetingId: string) => Promise<{
      messages: Array<{
        role: "user" | "assistant";
        content: string;
        createdAt: string;
      }>;
    }>;
    getPrepReport: (request: {
      meetingId?: string;
      calendarEventId?: string;
    }) => Promise<MeetingPrepReport | null>;
    preparePrepReport: (request: {
      calendarEventId: string;
      regenerate: boolean;
    }) => Promise<MeetingPrepReport>;
    answerPrepQuestion: (request: {
      calendarEventId: string;
      answer: string;
    }) => Promise<MeetingPrepReport>;
    onPrepReady: (
      callback: (event: MeetingPrepReadyEvent) => void
    ) => UnsubscribeFn;
    regenerateSummary: (
      meetingId: string
    ) => Promise<{ success: boolean; summary: string }>;
    getInternalShares: (
      meetingId: string
    ) => Promise<MeetingInternalShareEntry[]>;
    createInternalShares: (
      meetingId: string,
      input: CreateMeetingInternalShareInput
    ) => Promise<CreateMeetingInternalShareResult>;
    revokeInternalShare: (
      meetingId: string,
      input: RevokeMeetingInternalShareInput
    ) => Promise<{ success: boolean }>;
    onNotification: (
      callback: (meeting: UpcomingMeeting) => void
    ) => UnsubscribeFn;
    onStartingSoon: (
      callback: (meeting: UpcomingMeeting) => void
    ) => UnsubscribeFn;
  };

  window: {
    show: () => void;
    hide: () => void;
    toggle: () => void;
  };

  app: {
    getVersion: () => Promise<string>;
    getEnvironment: () => Promise<AppEnvironmentInfo>;
    quit: () => void;
  };

  ui: {
    getPreferences: () => Promise<UiPreferences>;
    setPreferences: (updates: Partial<UiPreferences>) => Promise<UiPreferences>;
    setThemeMode: (mode: ThemeMode) => Promise<{ success: boolean }>;
    dismissRecordingPill: () => Promise<{ success: boolean }>;
    setRecordingPillBounds: (bounds: {
      width: number;
      height: number;
    }) => Promise<{ success: boolean }>;
    dragRecordingPill: (position: {
      x: number;
      y: number;
    }) => Promise<{ success: boolean }>;
    snapRecordingPill: () => Promise<{ success: boolean }>;
  };

  liveCues: {
    getState: () => Promise<LiveCueViewState>;
    dismiss: (persist?: boolean) => Promise<LiveCueViewState>;
    dispatch: () => Promise<DetectedActionDispatchResponse>;
    requestCatchUp: () => Promise<LiveCueViewState>;
    setCollapseHeld: (held: boolean) => Promise<{ success: boolean }>;
    onChanged: (callback: (state: LiveCueViewState) => void) => UnsubscribeFn;
  };

  meetingPrompt: {
    startRecording: (input?: {
      eventId?: string;
      title?: string;
      meetingUrl?: string | null;
      sourceApp?: string;
      detectionId?: string;
      calendarEventId?: string;
      calendarAttendees?: string[];
      captureMode?: RecordingStartOptions["captureMode"];
      captureIdempotencyKey?: string;
    }) => Promise<{
      success: boolean;
      error?: string;
      code?: string;
      meetingId?: string;
    }>;
    dismiss: () => Promise<{ success: boolean }>;
    showActions: () => Promise<{
      action: "start-recording" | "send-bot" | "dismiss" | "none";
    }>;
    onShow: (
      callback: (payload: MeetingDetectedPromptPayload) => void
    ) => UnsubscribeFn;
    onHide: (callback: () => void) => UnsubscribeFn;
  };

  meetingEndPrompt: {
    cancel: () => Promise<{ success: boolean }>;
    onShow: (
      callback: (payload: MeetingEndedPromptPayload) => void
    ) => UnsubscribeFn;
    onHide: (callback: () => void) => UnsubscribeFn;
  };

  network: {
    getStatus: () => Promise<boolean>;
    onStatusChange: (callback: (isOnline: boolean) => void) => UnsubscribeFn;
  };

  updates: {
    check: () => Promise<UpdateStatus>;
    download: () => Promise<UpdateActionResult>;
    install: () => Promise<UpdateActionResult>;
    getStatus: () => Promise<UpdateStatus>;
    onStatusChanged: (
      callback: (status: UpdateStatus) => void
    ) => UnsubscribeFn;
  };

  flowChrome: {
    getStatus: () => Promise<FlowChromeStatus>;
    connect: () => Promise<FlowChromeConnectResult>;
    onStatus: (callback: (status: FlowChromeStatus) => void) => UnsubscribeFn;
  };
  /** Settings → Agents on this Mac (Codex, Claude, Grok for Flow). */
  localAgents: {
    getState: (refresh?: boolean) => Promise<LocalAgentsState>;
    update: (
      patch: Partial<
        Pick<LocalAgentsSettings, "disabled" | "preferred" | "autonomy">
      >
    ) => Promise<LocalAgentsState>;
    signIn: (
      id: LocalAgentKind
    ) => Promise<{ success: boolean; error?: string }>;
    install: (id: LocalAgentKind) => Promise<void>;
    addProject: () => Promise<LocalAgentsState>;
    removeProject: (path: string) => Promise<LocalAgentsState>;
    findProjects: () => Promise<LocalAgentsState>;
    onChange: (callback: (state: LocalAgentsState) => void) => UnsubscribeFn;
  };
  /** Flow's background jobs: Activity and Flow home. */
  agentJobs: {
    list: () => Promise<AgentJob[]>;
    act: (
      action: AgentJobAction,
      jobId: string
    ) => Promise<{ success: boolean }>;
    onChange: (callback: (jobs: AgentJob[]) => void) => UnsubscribeFn;
  };
  /** Flow's live state (the notch's, for the main window) and Talk to Flow. */
  voice: {
    getState: () => Promise<FlowVoiceState>;
    onState: (callback: (state: FlowVoiceState) => void) => UnsubscribeFn;
    startFlow: () => Promise<FlowStartResult>;
    stopFlow: () => Promise<{ success: boolean }>;
  };
  cloudBrowser: {
    getStatus: () => Promise<CloudBrowserStatus>;
    connect: () => Promise<CloudBrowserConnectResult>;
    forget: () => Promise<CloudBrowserStatus>;
    onStatus: (callback: (status: CloudBrowserStatus) => void) => UnsubscribeFn;
  };
  integrations: {
    connect: (
      provider: IntegrationProvider
    ) => Promise<{ success: boolean; error?: string }>;
    disconnect: (
      provider: IntegrationProvider
    ) => Promise<{ success: boolean; error?: string }>;
    getStatus: (provider: IntegrationProvider) => Promise<IntegrationStatus>;
    getAllStatuses: () => Promise<IntegrationsStatusSnapshot>;
    onCallback: (
      callback: (data: {
        provider: string;
        success: boolean;
        email?: string;
        error?: string;
      }) => void
    ) => UnsubscribeFn;
  };

  calendar: {
    getEvents: (hoursAhead?: number) => Promise<CalendarEvent[]>;
    dismissEvent: (
      eventId: string
    ) => Promise<{ success: boolean; error?: string }>;
    onReminder: (
      callback: (reminder: CalendarEventReminder) => void
    ) => UnsubscribeFn;
    onWatchSyncStarted: (
      callback: (event: CalendarWatchSyncStartedEvent) => void
    ) => UnsubscribeFn;
    onWatchSyncCompleted: (
      callback: (event: CalendarWatchSyncCompletedEvent) => void
    ) => UnsubscribeFn;
  };

  googleCalendar: {
    getStatus: () => Promise<{ connected: boolean; email?: string }>;
    connect: () => Promise<{
      success: boolean;
      email?: string;
      error?: string;
    }>;
    disconnect: () => Promise<{ success: boolean }>;
    onCallback: (
      callback: (result: {
        success: boolean;
        email?: string;
        error?: string;
      }) => void
    ) => UnsubscribeFn;
  };

  outlookCalendar: {
    getStatus: () => Promise<{
      connected: boolean;
      email?: string;
      needsReauth?: boolean;
    }>;
    connect: () => Promise<{
      success: boolean;
      pending?: boolean;
      email?: string;
      error?: string;
    }>;
    disconnect: () => Promise<{ success: boolean }>;
    onCallback: (
      callback: (result: {
        success: boolean;
        email?: string;
        error?: string;
      }) => void
    ) => UnsubscribeFn;
  };

  caldav: {
    listAccounts: () => Promise<CaldavAccountsResult>;
    connect: (input: CaldavConnectInput) => Promise<CaldavAccountResult>;
    updateCalendars: (
      accountId: string,
      changes: CaldavCalendarChange[]
    ) => Promise<CaldavAccountResult>;
    reauth: (
      accountId: string,
      password: string
    ) => Promise<CaldavAccountResult>;
    disconnect: (accountId: string) => Promise<CaldavDisconnectResult>;
    getStatus: () => Promise<CaldavStatus>;
  };

  calendly: BookingProviderBridge;
  calcom: BookingProviderBridge;

  notifications: {
    getSettings: () => Promise<NotificationSettings>;
    setSettings: (
      settings: Partial<NotificationSettings>
    ) => Promise<NotificationSettings>;
    show: (
      title: string,
      body: string,
      options?: { silent?: boolean }
    ) => Promise<{ success: boolean }>;
    onClicked: (
      callback: (data: {
        type: string;
        eventId?: string;
        meetingUrl?: string;
        meetingId?: string;
      }) => void
    ) => UnsubscribeFn;
    onEvent: (
      callback: (event: NativeNotificationEvent) => void
    ) => UnsubscribeFn;
  };

  widgets: {
    getToken: () => Promise<{
      success: boolean;
      token?: string;
      organizationId?: string;
      error?: string;
      code?: WidgetTokenErrorCode;
    }>;
  };

  folders: {
    list: () => Promise<Folder[]>;
    create: (data: CreateFolderRequest) => Promise<Folder>;
    update: (folderId: string, data: UpdateFolderRequest) => Promise<Folder>;
    delete: (folderId: string) => Promise<{ success: boolean }>;
    /** Saves the order of every folder, ids listed top to bottom. */
    reorder: (folderIds: string[]) => Promise<Folder[]>;
    /** Opens the native right-click menu for a folder and resolves with the pick. */
    showContextMenu: (options: {
      pinned: boolean;
    }) => Promise<FolderContextMenuAction>;
    addItems: (
      folderId: string,
      items: FolderItem[]
    ) => Promise<{ added: number }>;
    removeItem: (
      folderId: string,
      itemType: FolderItemType,
      itemId: string
    ) => Promise<{ success: boolean }>;
    getItemFolders: (
      itemType: FolderItemType,
      itemId: string
    ) => Promise<string[]>;
    getItems: (folderId: string) => Promise<GetFolderItemsResponse | null>;
  };

  notificationPreferences: {
    get: () => Promise<NotificationPreferencesResponse>;
    update: (
      input: UpdateNotificationPreferencesInput
    ) => Promise<NotificationPreferencesResponse>;
  };

  inbox: {
    list: (options?: {
      unreadOnly?: boolean;
      limit?: number;
      offset?: number;
    }) => Promise<InboxNotification[]>;
    getUnreadCount: () => Promise<number>;
    markRead: (notificationIds: string[]) => Promise<{ updated: number }>;
    markAllRead: () => Promise<{ updated: number }>;
    delete: (notificationId: string) => Promise<{ success: boolean }>;
    onNewNotification: (
      callback: (notification: InboxNotification) => void
    ) => UnsubscribeFn;
  };

  schedules: {
    list: () => Promise<SchedulesListResponse>;
    get: (scheduleId: string) => Promise<Schedule>;
    create: (input: CreateScheduleInput) => Promise<Schedule>;
    update: (
      scheduleId: string,
      input: UpdateScheduleInput
    ) => Promise<Schedule>;
    delete: (scheduleId: string) => Promise<void>;
    listRuns: (scheduleId: string) => Promise<ScheduleRunsListResponse>;
    runNow: (scheduleId: string) => Promise<ScheduleRunNowResponse>;
    /** Removes a run that is still pending/running; finished runs are refused by the gateway. */
    cancelRun: (scheduleId: string, runId: string) => Promise<void>;
  };

  suggestions: {
    list: (options?: {
      status?: SuggestionStatus;
      meetingId?: string;
    }) => Promise<TaskSuggestion[]>;
    get: (suggestionId: string) => Promise<TaskSuggestion | null>;
    getPendingCount: () => Promise<number>;
    getPendingCountsByMeeting: () => Promise<PendingSuggestionCountsByMeeting>;
    approve: (
      suggestionId: string,
      modifications?: SuggestionModifications
    ) => Promise<SuggestionApproveResponse>;
    modify: (
      suggestionId: string,
      prompt: string
    ) => Promise<SuggestionModifyResponse>;
    reject: (
      suggestionId: string,
      reason?: string
    ) => Promise<{ success: boolean; error?: string }>;
    transformToUpdate: (
      suggestionId: string,
      targetExternalTaskKey: string
    ) => Promise<TaskSuggestion | null>;
    onCreated: (
      callback: (payload: SuggestionCreatedEvent) => void
    ) => UnsubscribeFn;
  };

  meetingActions: {
    /** The pre-computed smart-action map for a meeting. */
    list: (meetingId: string) => Promise<MeetingActionsResponse>;
    /** One on-demand detection call for an arbitrary transcript selection. */
    detectSelection: (
      meetingId: string,
      input: DetectActionSelectionInput
    ) => Promise<DetectedAction>;
    /** Route an approved action to its destination pipeline. */
    dispatch: (
      meetingId: string,
      action: DetectedAction
    ) => Promise<DetectedActionDispatchResponse>;
    /** Persist a status change (dismiss / un-dismiss). */
    setStatus: (
      meetingId: string,
      actionId: string,
      status: DetectedActionStatus
    ) => Promise<{ success: boolean; error?: string }>;
  };

  meetingTrail: {
    /**
     * What happened because of a meeting. Null when the trail can't be loaded
     * (offline, signed out, or a gateway without the endpoint yet).
     */
    get: (meetingId: string) => Promise<MeetingTrailResponse | null>;
    /**
     * Note a share the server can't see (a Gmail draft opened from the app).
     * Best effort: resolves false instead of throwing.
     */
    recordShare: (
      meetingId: string,
      share: { channel: "email"; target: string }
    ) => Promise<boolean>;
  };

  externalTasks: {
    list: (options?: {
      status?: string;
      providerType?: TaskProviderType;
      excludeCompleted?: boolean;
      limit?: number;
      offset?: number;
    }) => Promise<ExternalTasksListResponse>;
    get: (taskId: string) => Promise<ExternalTask | null>;
    sync: (options?: {
      providerType?: TaskProviderType;
      fullSync?: boolean;
    }) => Promise<{ success: boolean }>;
    autoAssign: (taskId: string) => Promise<AssigneeSuggestion[]>;
    update: (
      taskId: string,
      updates: Record<string, unknown>
    ) => Promise<ExternalTask | null>;
    getSyncStatus: (
      providerType?: TaskProviderType
    ) => Promise<ExternalTaskSyncStatus>;
  };

  linear: {
    getStatus: () => Promise<LinearIntegrationStatus>;
    connect: () => Promise<{ success: boolean; error?: string }>;
    onCallback: (
      callback: (result: { success: boolean; error?: string }) => void
    ) => UnsubscribeFn;
    disconnect: () => Promise<{ success: boolean }>;
    getTeams: () => Promise<LinearTeam[]>;
    setDefaultTeam: (teamId: string) => Promise<{ success: boolean }>;
    getTeamMembers: () => Promise<LinearTeamMember[]>;
    proxyImage: (url: string) => Promise<string | null>;
  };

  jira: {
    getStatus: () => Promise<JiraIntegrationStatus>;
    connect: () => Promise<{ success: boolean; error?: string }>;
    disconnect: () => Promise<{ success: boolean }>;
    getProjects: () => Promise<JiraProject[]>;
    setDefaultProject: (projectId: string) => Promise<{ success: boolean }>;
    getTeamMembers: () => Promise<JiraTeamMember[]>;
  };

  vercel: {
    getStatus: () => Promise<VercelIntegrationStatus>;
    connect: () => Promise<{ success: boolean; error?: string }>;
    disconnect: () => Promise<{ success: boolean }>;
  };

  githubMcp: {
    getStatus: () => Promise<McpProviderIntegrationStatus>;
    connect: () => Promise<{ success: boolean; error?: string }>;
    disconnect: () => Promise<{ success: boolean }>;
    listRepos: () => Promise<GithubRepoSummary[]>;
    listBranches: (repoFullName: string) => Promise<GithubBranchSummary[]>;
  };

  repoBindings: {
    list: () => Promise<RepoBinding[]>;
    create: (input: UpsertRepoBindingInput) => Promise<RepoBinding>;
    update: (id: string, input: UpsertRepoBindingInput) => Promise<RepoBinding>;
    delete: (id: string) => Promise<{ success: boolean }>;
  };

  implementations: {
    list: (taskId: string) => Promise<ImplementationListResult>;
    create: (
      input: CreateImplementationInput
    ) => Promise<ImplementationProposal>;
    approve: (proposalId: string) => Promise<{ id: string; status: string }>;
    rejectProposal: (
      proposalId: string
    ) => Promise<{ id: string; status: string }>;
    cancel: (runId: string) => Promise<{ id: string; status: string }>;
    suggest: (
      taskId: string,
      repo?: string
    ) => Promise<ImplementationSuggestResult>;
    preflight: (
      input: ImplementationPreflightInput
    ) => Promise<ImplementationPreflightResult>;
    getReview: (runId: string) => Promise<ImplementationReview>;
    review: (
      runId: string,
      input: ImplementationReviewInput
    ) => Promise<ImplementationReviewResult>;
  };

  codingAgents: {
    getStatus: (
      provider: CodingAgentProvider
    ) => Promise<CodingAgentConnectionStatus>;
    connect: (
      provider: CodingAgentProvider,
      input: CodingAgentConnectInput
    ) => Promise<CodingAgentConnectionStatus>;
    disconnect: (
      provider: CodingAgentProvider
    ) => Promise<{ success: boolean }>;
  };

  granola: {
    getStatus: () => Promise<GranolaConnectionStatus>;
    connect: (apiKey: string) => Promise<GranolaConnectionStatus>;
    disconnect: () => Promise<{ success: boolean }>;
    previewImport: () => Promise<GranolaImportPreview>;
    previewCsvImport: (csv: string) => Promise<GranolaImportPreview>;
    startImport: (jobId: string) => Promise<GranolaImportJob>;
    getImportStatus: (jobId: string) => Promise<GranolaImportJob>;
  };

  posthogMcp: {
    getStatus: () => Promise<PosthogMcpStatus>;
    connect: () => Promise<{ success: boolean; error?: string }>;
    getProjects: () => Promise<PosthogProjectOption[]>;
    selectProject: (projectId: string) => Promise<PosthogMcpStatus>;
    disconnect: () => Promise<{ success: boolean }>;
  };

  notion: {
    getStatus: () => Promise<NotionIntegrationStatus>;
    connect: () => Promise<NotionConnectResult>;
    disconnect: () => Promise<{ success: boolean }>;
    onCallback: (
      callback: (result: {
        success: boolean;
        workspaceName?: string;
        error?: string;
      }) => void
    ) => UnsubscribeFn;
  };

  onboarding: {
    complete: (data: {
      name: string;
      companyName: string;
      role: string;
    }) => Promise<{
      success: boolean;
      user?: { id: string; name: string; email: string };
      organization?: { id: string; name: string; slug: string };
      error?: string;
    }>;
    completePersonal: (data: {
      name: string;
      role: string;
    }) => Promise<{ success: boolean; error?: string }>;
    skip: () => Promise<{ success: boolean; error?: string }>;
  };

  agentAccess: {
    listMcpConnections: () => Promise<McpConnection[] | null>;
    revokeMcpConnection: (
      connectionId: string
    ) => Promise<{ success: boolean; error?: string }>;
    listApiKeys: () => Promise<ApiKey[] | null>;
    revokeApiKey: (
      keyId: string
    ) => Promise<{ success: boolean; error?: string }>;
  };

  referral: {
    getInfo: () => Promise<ReferralInfo | null>;
    getHistory: (options?: {
      limit?: number;
      offset?: number;
    }) => Promise<ReferralHistoryItem[]>;
    getCreditBalance: () => Promise<CreditBalance | null>;
    getCreditTransactions: (options?: {
      limit?: number;
      offset?: number;
    }) => Promise<CreditTransactionsResponse | null>;
  };

  billing: {
    getStatus: () => Promise<BillingStatus>;
    getEntitlement: () => Promise<BillingEntitlement>;
    createCheckout: (options?: {
      targetTier?: BillingTier;
      billingInterval?: BillingInterval;
    }) => Promise<{ url: string }>;
    createPortal: (options?: {
      returnUrl?: string;
      targetTier?: BillingTier;
      billingInterval?: BillingInterval;
    }) => Promise<{ url: string }>;
    requestUpgrade: (options: {
      targetTier: BillingTier;
      feature?: string;
    }) => Promise<UpgradeRequestResult>;
    onSuccess: (
      callback: (data: { sessionId?: string }) => void
    ) => UnsubscribeFn;
    onCancel: (callback: () => void) => UnsubscribeFn;
  };

  team: {
    listMembers: () => Promise<TeamMember[]>;
    listInvitations: () => Promise<TeamInvitation[]>;
    sendInvitation: (email: string) => Promise<TeamInvitationMutationResult>;
    revokeInvitation: (
      invitationId: string
    ) => Promise<{ success: boolean; error?: string }>;
    approveInvitation: (
      invitationId: string
    ) => Promise<TeamInvitationMutationResult>;
    rejectInvitation: (invitationId: string) => Promise<{ success: boolean }>;
    updateMemberRole: (
      memberId: string,
      role: string
    ) => Promise<{ success: boolean }>;
    removeMember: (memberId: string) => Promise<{ success: boolean }>;
  };

  org: {
    getSettings: () => Promise<OrgSettings | null>;
    updateSettings: (updates: Partial<OrgSettings>) => Promise<OrgSettings>;
    getMyPermissions: () => Promise<{
      role: string | null;
      permissions: string[];
      organizationId: string | null;
    }>;
    getActivityLog: (options?: {
      limit?: number;
      offset?: number;
      resourceType?: string;
    }) => Promise<ActivityLogEntry[]>;
    listIntegrationSettings: () => Promise<IntegrationSettings[]>;
    updateIntegrationSettings: (
      integrationType: string,
      updates: {
        enabled?: boolean;
        allowedRoles?: string[];
        config?: Record<string, unknown>;
      }
    ) => Promise<IntegrationSettings>;
  };

  meetingShare: {
    onShareReady: (
      callback: (payload: MeetingShareReadyPayload) => void
    ) => UnsubscribeFn;
    shareToSlack: (
      input: string | SlackShareToRecipientInput
    ) => Promise<SlackShareToRecipientResult>;
    shareToTeams: (
      input: string | TeamsShareToRecipientInput
    ) => Promise<TeamsShareToRecipientResult>;
    dismiss: (meetingId: string) => Promise<void>;
    getShareLink: (meetingId: string) => Promise<ShareLinkInfo | null>;
    createShareLink: (
      meetingId: string,
      accessMode?: "public" | "private"
    ) => Promise<ShareLinkInfo | null>;
  };

  memory: {
    getOrgSummary: () => Promise<OrgMemorySummary | null>;
    search: (request: MemorySearchRequest) => Promise<MemorySearchResponse>;
    getMeetingConnections: (
      meetingId: string
    ) => Promise<MeetingConnectionsResponse | null>;
  };

  feedback: {
    upload: (data: {
      sourceType: string;
      title: string;
      content: string;
      files?: Array<{ name: string; data: number[]; type: string }>;
    }) => Promise<{ success: boolean; error?: string }>;
    list: (filters?: {
      page?: number;
      limit?: number;
      sourceType?: string;
    }) => Promise<unknown>;
    get: (id: string) => Promise<unknown>;
    search: (query: string) => Promise<unknown>;
  };

  insights: {
    dashboard: () => Promise<unknown>;
    painPoints: (options?: {
      page?: number;
      limit?: number;
    }) => Promise<unknown>;
    featureRequests: (options?: {
      page?: number;
      limit?: number;
    }) => Promise<unknown>;
    detail: (id: string) => Promise<unknown>;
    trends: (timeRange?: string) => Promise<unknown>;
  };

  recommendations: {
    list: (filters?: {
      status?: string;
      priority?: string;
    }) => Promise<unknown>;
    generate: () => Promise<unknown>;
    approve: (
      id: string,
      options?: {
        createTask?: boolean;
        taskTitle?: string;
        taskDescription?: string;
      }
    ) => Promise<unknown>;
    reject: (id: string, reason?: string) => Promise<unknown>;
  };

  shell: {
    openExternal: (url: string) => Promise<{ success: boolean }>;
  };

  clipboard: {
    writeText: (text: string) => Promise<void>;
  };

  behavior: {
    recordEvents: (
      events: BehaviorEventInput[]
    ) => Promise<BehaviorRecordResponse>;
    getProfile: () => Promise<BehaviorAdaptationProfile | null>;
    getPreferences: () => Promise<AiBehaviorPreferences>;
    updatePreferences: (
      updates: UpdateAiBehaviorPreferencesInput
    ) => Promise<AiBehaviorPreferences>;
  };

  posthog: {
    /** Set session context for linking main process logs with session replay */
    setSessionContext: (
      sessionId: string | null,
      distinctId: string | null
    ) => Promise<{ success: boolean }>;
    /** Log a message to PostHog from renderer (via main process OpenTelemetry) */
    log: (
      level: "trace" | "debug" | "info" | "warn" | "error" | "fatal",
      message: string,
      context?: Record<string, unknown>
    ) => Promise<{ success: boolean }>;
  };

  slack: {
    getStatus: () => Promise<SlackIntegrationStatus>;
    connect: () => Promise<SlackConnectResult>;
    disconnect: () => Promise<{ success: boolean }>;
    getChannels: () => Promise<SlackChannel[]>;
    onCallback: (
      callback: (result: SlackConnectResult) => void
    ) => UnsubscribeFn;
    monitors: {
      list: () => Promise<ChannelMonitor[]>;
      create: (input: {
        channelId: string;
        channelName?: string;
        filterKeywords?: string[];
      }) => Promise<{
        success: boolean;
        monitor?: ChannelMonitor;
        error?: string;
      }>;
      update: (
        id: string,
        input: {
          isActive?: boolean;
          filterKeywords?: string[];
          monitorThreads?: boolean;
        }
      ) => Promise<{
        success: boolean;
        monitor?: ChannelMonitor;
        error?: string;
      }>;
      delete: (id: string) => Promise<{ success: boolean }>;
    };
    suggestions: {
      list: (options?: {
        status?: string;
        contextType?: string;
        contextId?: string;
        limit?: number;
        offset?: number;
      }) => Promise<SlackSuggestionsListResponse>;
      get: (suggestionId: string) => Promise<SlackSuggestion | null>;
      send: (suggestionId: string) => Promise<{
        success: boolean;
        suggestion?: SlackSuggestion;
        error?: string;
      }>;
      skip: (suggestionId: string) => Promise<{
        success: boolean;
        suggestion?: SlackSuggestion;
        error?: string;
      }>;
      edit: (
        suggestionId: string,
        edits: {
          message?: string;
          recipientId?: string;
          recipientName?: string;
          recipientType?: "user" | "channel";
        }
      ) => Promise<{
        success: boolean;
        suggestion?: SlackSuggestion;
        error?: string;
      }>;
      snooze: (
        suggestionId: string,
        until: string
      ) => Promise<{ success: boolean; error?: string }>;
      getPendingCount: () => Promise<number>;
      onSuggestionReady: (
        callback: (payload: SlackSuggestionReadyPayload) => void
      ) => UnsubscribeFn;
    };
    proactive: {
      getConfig: () => Promise<SlackProactiveConfig>;
      updateConfig: (
        updates: Partial<SlackProactiveConfig>
      ) => Promise<SlackProactiveConfig>;
      run: (
        input: SlackProactiveRunInput
      ) => Promise<{ success: boolean; createdSuggestionIds?: string[] }>;
    };
    matchParticipants: (
      meetingId: string,
      participantEmails: string[]
    ) => Promise<{
      success: boolean;
      matches?: Array<{
        participantEmail: string;
        participantName: string;
        slackUserId: string | null;
        slackUserName: string | null;
        slackAvatarUrl: string | null;
        matchConfidence: "high" | "medium" | "low" | "none";
      }>;
      error?: string;
    }>;
  };

  teams: {
    getStatus: () => Promise<TeamsIntegrationStatus>;
    connect: () => Promise<TeamsConnectResult>;
    disconnect: () => Promise<{ success: boolean }>;
    getTeams: () => Promise<TeamsTeamInfo[]>;
    getChannels: (teamId?: string) => Promise<TeamsChannelInfo[]>;
    onCallback: (
      callback: (result: {
        success: boolean;
        tenantName?: string;
        error?: string;
      }) => void
    ) => UnsubscribeFn;
    monitors: {
      list: () => Promise<TeamsChannelMonitor[]>;
      create: (input: {
        teamId: string;
        teamName?: string;
        channelId: string;
        channelName?: string;
        filterKeywords?: string[];
      }) => Promise<{
        success: boolean;
        monitor?: TeamsChannelMonitor;
        error?: string;
      }>;
      update: (
        id: string,
        input: {
          isActive?: boolean;
          filterKeywords?: string[];
          monitorThreads?: boolean;
        }
      ) => Promise<{
        success: boolean;
        monitor?: TeamsChannelMonitor;
        error?: string;
      }>;
      delete: (id: string) => Promise<{ success: boolean }>;
    };
    suggestions: {
      list: (options?: {
        status?: string;
        limit?: number;
      }) => Promise<TeamsSuggestion[]>;
      send: (
        suggestionId: string,
        messageOverride?: string
      ) => Promise<{
        success: boolean;
        messageId?: string;
        error?: string;
      }>;
      dismiss: (suggestionId: string) => Promise<{ success: boolean }>;
      getPendingCount: () => Promise<number>;
      onSuggestionReady: (
        callback: (payload: TeamsSuggestionReadyPayload) => void
      ) => UnsubscribeFn;
    };
    proactive: {
      getConfig: () => Promise<TeamsProactiveConfig>;
      updateConfig: (
        updates: Partial<TeamsProactiveConfig>
      ) => Promise<TeamsProactiveConfig>;
      run: (
        input: TeamsProactiveRunInput
      ) => Promise<{ success: boolean; createdSuggestionIds?: string[] }>;
    };
    matchParticipants: (
      meetingId: string,
      participantEmails: string[]
    ) => Promise<{
      success: boolean;
      matches?: Array<{
        participantEmail: string;
        participantName: string;
        aadUserId: string | null;
        teamsUserName: string | null;
        teamsAvatarUrl: string | null;
        matchConfidence: "high" | "medium" | "low" | "none";
      }>;
      error?: string;
    }>;
  };

  imessage: {
    getStatus: () => Promise<ImessageAgentStatus>;
    createSetupCode: () => Promise<ImessageAgentSetupResult>;
    updateSettings: (
      updates: UpdateImessageAgentSettingsInput
    ) => Promise<ImessageAgentSettings>;
    disable: () => Promise<{ success: boolean; error?: string }>;
  };
}

export type WidgetTokenErrorCode =
  | "NO_ORGANIZATION"
  | "INVALID_TOKEN"
  | "NOT_AUTHENTICATED"
  | "REAUTH_REQUIRED"
  | "GATEWAY_ERROR"
  | "NETWORK_ERROR"
  | "NO_TOKEN"
  | "UNKNOWN";

declare global {
  interface Window {
    collabute: CollabuteAPI;
  }
}
