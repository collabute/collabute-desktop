import { contextBridge, ipcRenderer } from "electron";
import type {
  CloudBrowserConnectResult,
  CloudBrowserStatus,
} from "../shared/cloud-browser";
import type {
  LocalAgentKind,
  LocalAgentsSettings,
  LocalAgentsState,
} from "../shared/local-agents";
import type { FlowLiveEvent, FlowLiveToken } from "../shared/flow-live";
import type {
  FlowChromeConnectResult,
  FlowChromeStatus,
} from "../shared/flow-chrome";
import { parseDictationHistory } from "../shared/dictation-history";
import {
  emptyDictationStats,
  parseDictationStats,
  type DictationStats,
} from "../shared/dictation-stats";
import {
  parseDictationDictionary,
  type DictationReplacement,
} from "../shared/dictation-dictionary";
import { parseDictationAllowance } from "../shared/dictation-allowance";
import type { SystemDictationKey } from "../shared/system-dictation-key";
import type {
  DictationHudUpdate,
  FlowStartResult,
  FlowVoiceState,
} from "../shared/types/notch";
import {
  parseAgentJobList,
  type AgentJob,
  type AgentJobAction,
} from "../shared/agent-jobs";
import { IPC_CHANNELS } from "../shared/types";
import type {
  BrowserAPI,
  BrowserState,
  FillReviewRequest,
} from "../shared/types/browser";
import type {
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
  DictationOverlayCommand,
  DictationShortcut,
  DictationHistoryEntry,
  DictationAllowance,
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
  TaskChatMessage,
  TaskChatRequest,
  TaskChatStreamEvent,
  TaskAIInsightResponse,
  TaskListChatMessage,
  TaskListChatRequest,
  TaskListChatStreamEvent,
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
  GoogleCalendarStatus,
  GoogleCalendarConnectResult,
  GoogleCalendarCallbackResult,
  OutlookCalendarStatus,
  OutlookCalendarConnectResult,
  OutlookCalendarCallbackResult,
  CaldavAccountResult,
  CaldavAccountsResult,
  CaldavCalendarChange,
  CaldavConnectInput,
  CaldavDisconnectResult,
  CaldavStatus,
  BookingProviderCallbackResult,
  BookingProviderConnectResult,
  BookingProviderStatus,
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
  DetectedActionStatus,
  LiveCueViewState,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  SuggestionModifications,
  ExternalTask,
  ExternalTasksListResponse,
  ExternalTaskSyncStatus,
  ExternalTasksSyncOptions,
  TaskProviderType,
  AssigneeSuggestion,
  IntegrationsStatusSnapshot,
  LinearIntegrationStatus,
  LinearTeam,
  LinearTeamMember,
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
  NativeNotificationEvent,
  BehaviorAdaptationProfile,
  AiBehaviorPreferences,
  UpdateAiBehaviorPreferencesInput,
  BehaviorEventInput,
  BehaviorRecordResponse,
  TrayNavigationEvent,
  VoiceConnectResult,
} from "../shared/types";

type UnsubscribeFn = () => void;

function createBookingProviderBridge(channels: {
  connect: string;
  callback: string;
  disconnect: string;
  status: string;
}) {
  return {
    connect: (): Promise<BookingProviderConnectResult> =>
      ipcRenderer.invoke(channels.connect),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(channels.disconnect),

    getStatus: (): Promise<BookingProviderStatus> =>
      ipcRenderer.invoke(channels.status),

    onCallback: (
      callback: (result: BookingProviderCallbackResult) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: BookingProviderCallbackResult
      ) => callback(result);
      ipcRenderer.on(channels.callback, handler);
      return () => ipcRenderer.removeListener(channels.callback, handler);
    },
  };
}

const collabuteAPI = {
  permissions: {
    check: (): Promise<PermissionState> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_CHECK),

    request: (type: PermissionType): Promise<PermissionStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_REQUEST, type),

    startMonitoring: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_START_MONITORING),

    stopMonitoring: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_STOP_MONITORING),

    onChanged: (callback: (state: PermissionState) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: PermissionState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.PERMISSIONS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.PERMISSIONS_CHANGED, handler);
    },
  },

  auth: {
    login: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGIN_START),

    logout: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGOUT),

    addAccount: (): Promise<{ success: boolean; error?: AccountSwitchError }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_ADD_ACCOUNT),

    listAccounts: (): Promise<StoredAccountSnapshot[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_LIST_ACCOUNTS),

    switchAccount: (
      userId: string
    ): Promise<{ success: boolean; error?: AccountSwitchError }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_SWITCH_ACCOUNT, userId),

    getToken: (): Promise<AuthTokens | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_TOKEN),

    getUser: (): Promise<AuthUser | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_USER),

    isAuthenticated: (): Promise<boolean> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_IS_AUTHENTICATED),

    validateSession: (): Promise<boolean> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_VALIDATE_SESSION),

    refreshSession: (): Promise<boolean> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_REFRESH_SESSION),

    onLogin: (callback: (data: { user: AuthUser }) => void): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: { user: AuthUser }
      ) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.AUTH_LOGIN, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AUTH_LOGIN, handler);
    },

    onUserUpdated: (
      callback: (data: { user: AuthUser }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: { user: AuthUser }
      ) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.AUTH_USER_UPDATED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.AUTH_USER_UPDATED, handler);
    },

    onAccountSwitched: (
      callback: (data: { user: AuthUser }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: { user: AuthUser }
      ) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.AUTH_ACCOUNT_SWITCHED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.AUTH_ACCOUNT_SWITCHED, handler);
    },

    onLogout: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.AUTH_LOGOUT, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.AUTH_LOGOUT, handler);
    },

    onError: (
      callback: (error: { error: string; message: string }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        error: { error: string; message: string }
      ) => callback(error);
      ipcRenderer.on(IPC_CHANNELS.AUTH_ERROR, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AUTH_ERROR, handler);
    },
  },

  recording: {
    start: (options?: RecordingStartOptions): Promise<RecordingStartResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_START, options),

    stop: (): Promise<RecordingControlResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_STOP),

    pause: (): Promise<RecordingControlResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PAUSE),

    resume: (): Promise<RecordingControlResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_RESUME),

    getState: (): Promise<RecordingState> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_GET_STATE),

    onStateChanged: (
      callback: (state: RecordingState) => void
    ): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: RecordingState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.RECORDING_STATE_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.RECORDING_STATE_CHANGED,
          handler
        );
    },

    onAudioLevel: (callback: (level: number) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, level: number) =>
        callback(level);
      ipcRenderer.on(IPC_CHANNELS.AUDIO_LEVEL, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_LEVEL, handler);
    },
  },

  speechInput: {
    start: (): Promise<SpeechInputStartResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.SPEECH_INPUT_START),

    stop: (): Promise<RecordingControlResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.SPEECH_INPUT_STOP),

    getState: (): Promise<SpeechInputState> =>
      ipcRenderer.invoke(IPC_CHANNELS.SPEECH_INPUT_GET_STATE),

    getVoiceToken: (): Promise<VoiceTranscriptionTokenResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_TRANSCRIPTION_GET_TOKEN),

    onStateChanged: (
      callback: (state: SpeechInputState) => void
    ): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: SpeechInputState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.SPEECH_INPUT_STATE_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.SPEECH_INPUT_STATE_CHANGED,
          handler
        );
    },

    onTranscript: (
      callback: (event: SpeechInputTranscriptEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: SpeechInputTranscriptEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.SPEECH_INPUT_TRANSCRIPT, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.SPEECH_INPUT_TRANSCRIPT,
          handler
        );
    },
  },

  dictation: {
    ready: (): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_READY),

    commit: (
      text: string
    ): Promise<{ success: boolean; action: "paste" | "memory" }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_COMMIT, text),

    discard: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_DISCARD),

    failed: (message: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_FAILED, message),

    /** Agent mode: hand the finished transcript to the voice agent. */
    submitAgent: (text: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_AGENT_SUBMIT, text),

    /** Agent mode: the spoken reply finished playing (or was stopped). */
    agentSpoken: (): void => {
      ipcRenderer.send(IPC_CHANNELS.VOICE_AGENT_SPOKEN);
    },

    /** Agent mode: the user talked over Sarah; her reply was stopped. */
    bargeIn: (): void => {
      ipcRenderer.send(IPC_CHANNELS.VOICE_AGENT_BARGE_IN);
    },

    liveToken: (): Promise<FlowLiveToken> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_LIVE_TOKEN),

    liveTool: (name: string, args: unknown): Promise<string> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_LIVE_TOOL, name, args),

    liveEvent: (event: FlowLiveEvent): void => {
      ipcRenderer.send(IPC_CHANNELS.VOICE_LIVE_EVENT, event);
    },

    /** Agent mode: how an integration sign-in asked for by main ended. */
    connectResult: (result: VoiceConnectResult): void => {
      ipcRenderer.send(IPC_CHANNELS.VOICE_AGENT_CONNECT_RESULT, result);
    },

    /** Live state for the notch HUD; fire-and-forget, sent many times a second. */
    hud: (update: DictationHudUpdate): void => {
      ipcRenderer.send(IPC_CHANNELS.DICTATION_HUD, update);
    },

    getShortcut: (): Promise<DictationShortcut> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_GET_SHORTCUT),

    setShortcut: (
      shortcut: DictationShortcut
    ): Promise<{
      success: boolean;
      shortcut: DictationShortcut;
      error?: string;
    }> => ipcRenderer.invoke(IPC_CHANNELS.DICTATION_SET_SHORTCUT, shortcut),

    beginCapture: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_BEGIN_CAPTURE),

    endCapture: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_END_CAPTURE),

    getHistory: (): Promise<DictationHistoryEntry[]> =>
      ipcRenderer
        .invoke(IPC_CHANNELS.DICTATION_GET_HISTORY)
        .then((entries: unknown) => parseDictationHistory(entries)),

    onHistory: (
      callback: (entries: DictationHistoryEntry[]) => void
    ): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, entries: unknown) => {
        callback(parseDictationHistory(entries));
      };
      ipcRenderer.on(IPC_CHANNELS.DICTATION_HISTORY_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.DICTATION_HISTORY_CHANGED,
          handler
        );
    },

    clearHistory: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_CLEAR_HISTORY),

    getStats: (): Promise<DictationStats> =>
      ipcRenderer
        .invoke(IPC_CHANNELS.DICTATION_GET_STATS)
        .then(
          (stats: unknown) =>
            parseDictationStats(stats) ?? emptyDictationStats()
        ),

    onStats: (callback: (stats: DictationStats) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, stats: unknown) => {
        callback(parseDictationStats(stats) ?? emptyDictationStats());
      };
      ipcRenderer.on(IPC_CHANNELS.DICTATION_STATS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.DICTATION_STATS_CHANGED,
          handler
        );
    },

    getDictionary: (): Promise<DictationReplacement[]> =>
      ipcRenderer
        .invoke(IPC_CHANNELS.DICTATION_GET_DICTIONARY)
        .then((entries: unknown) => parseDictationDictionary(entries)),

    setDictionary: (
      entries: DictationReplacement[]
    ): Promise<{ success: boolean; entries: DictationReplacement[] }> =>
      ipcRenderer
        .invoke(IPC_CHANNELS.DICTATION_SET_DICTIONARY, entries)
        .then((result: { success?: unknown; entries?: unknown } | null) => ({
          success: result?.success === true,
          entries: parseDictationDictionary(result?.entries),
        })),

    getSystemDictationKey: (): Promise<SystemDictationKey> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_GET_SYSTEM_KEY),

    openKeyboardSettings: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.DICTATION_OPEN_KEYBOARD_SETTINGS),

    getAllowance: (): Promise<DictationAllowance | null> =>
      ipcRenderer
        .invoke(IPC_CHANNELS.DICTATION_GET_ALLOWANCE)
        .then((allowance: unknown) => parseDictationAllowance(allowance)),

    onAllowance: (
      callback: (allowance: DictationAllowance) => void
    ): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, allowance: unknown) => {
        const parsed = parseDictationAllowance(allowance);
        if (parsed) callback(parsed);
      };
      ipcRenderer.on(IPC_CHANNELS.DICTATION_ALLOWANCE, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.DICTATION_ALLOWANCE, handler);
    },

    onPaywall: (callback: (reason: string) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, reason: unknown) => {
        if (typeof reason === "string") callback(reason);
      };
      ipcRenderer.on(IPC_CHANNELS.DICTATION_PAYWALL, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.DICTATION_PAYWALL, handler);
    },

    onCommand: (
      callback: (command: DictationOverlayCommand) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        command: DictationOverlayCommand
      ) => callback(command);
      ipcRenderer.on(IPC_CHANNELS.DICTATION_COMMAND, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.DICTATION_COMMAND, handler);
    },
  },

  audio: {
    listDevices: (): Promise<AudioDevice[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.AUDIO_LIST_DEVICES),
  },

  meeting: {
    getCurrent: (): Promise<Meeting | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_GET),
  },

  transcription: {
    onUpdate: (
      callback: (segment: TranscriptSegment) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        segment: TranscriptSegment
      ) => callback(segment);
      ipcRenderer.on(IPC_CHANNELS.TRANSCRIPTION_UPDATE, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TRANSCRIPTION_UPDATE, handler);
    },

    onComplete: (
      callback: (meetingId: string, title?: string) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        meetingId: string,
        title?: string
      ) => callback(meetingId, title);
      ipcRenderer.on(IPC_CHANNELS.TRANSCRIPTION_COMPLETE, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.TRANSCRIPTION_COMPLETE,
          handler
        );
    },

    onMeetingModeChanged: (
      callback: (event: MeetingModeChangedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: MeetingModeChangedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_MODE_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_MODE_CHANGED, handler);
    },

    onMeetingStatusChanged: (
      callback: (event: MeetingStatusChangedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: MeetingStatusChangedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_STATUS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_STATUS_CHANGED,
          handler
        );
    },
  },

  meetingOverview: {
    onStarted: (
      callback: (event: MeetingOverviewStartedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: MeetingOverviewStartedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_OVERVIEW_STARTED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_OVERVIEW_STARTED,
          handler
        );
    },

    onDelta: (
      callback: (event: MeetingOverviewDeltaEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: MeetingOverviewDeltaEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_OVERVIEW_DELTA, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_OVERVIEW_DELTA,
          handler
        );
    },

    onCompleted: (
      callback: (event: MeetingOverviewCompletedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: MeetingOverviewCompletedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_OVERVIEW_COMPLETED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_OVERVIEW_COMPLETED,
          handler
        );
    },

    onFailed: (
      callback: (event: MeetingOverviewFailedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: MeetingOverviewFailedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_OVERVIEW_FAILED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_OVERVIEW_FAILED,
          handler
        );
    },
  },

  qa: {
    getStatus: (meetingId: string): Promise<QAStatusResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.QA_STATUS, meetingId),

    askQuestion: (
      meetingId: string,
      request: QARequest,
      sessionId?: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.QA_ASK, meetingId, request, sessionId),

    askQuestionWithFiles: async (
      meetingId: string,
      request: QARequest,
      fileParts: Array<{
        type: "file";
        mediaType: string;
        url: string;
        filename?: string;
      }>,
      sessionId?: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.QA_ASK_WITH_FILES,
        meetingId,
        request,
        fileParts,
        sessionId
      ),

    cancel: (
      sessionId: string
    ): Promise<{ success: boolean; cancelled: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.QA_CANCEL, sessionId),

    onStream: (callback: (event: QAStreamEvent) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, event: QAStreamEvent) =>
        callback(event);
      ipcRenderer.on(IPC_CHANNELS.QA_STREAM, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.QA_STREAM, handler);
    },
  },

  browser: {
    getState: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_GET_STATE),
    onState: (callback) => {
      const handler = (_: Electron.IpcRendererEvent, state: BrowserState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.BROWSER_STATE, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.BROWSER_STATE, handler);
    },
    onRevealRequest: (callback) => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.BROWSER_REVEAL_REQUEST, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.BROWSER_REVEAL_REQUEST,
          handler
        );
    },
    setBounds: (bounds) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_SET_BOUNDS, bounds),
    navigate: (url, tabId) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_NAVIGATE, url, tabId),
    newTab: (url) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_NEW_TAB, url),
    closeTab: (tabId) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_CLOSE_TAB, tabId),
    activateTab: (tabId) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_ACTIVATE_TAB, tabId),
    back: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_BACK, tabId),
    forward: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_FORWARD, tabId),
    reload: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_RELOAD, tabId),
    stopAgent: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_STOP_AGENT),
    finishUserStep: () =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_FINISH_USER_STEP),
    takeOver: (tabId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_TAKE_OVER, tabId),
    keepControl: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_KEEP_CONTROL),
    onFillReview: (callback) => {
      const handler = (
        _: Electron.IpcRendererEvent,
        request: FillReviewRequest
      ) => callback(request);
      ipcRenderer.on(IPC_CHANNELS.BROWSER_FILL_REVIEW, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.BROWSER_FILL_REVIEW, handler);
    },
    respondFillReview: (response) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_RESPOND_FILL_REVIEW, response),
    getPendingFillReviews: () =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_GET_PENDING_FILL_REVIEWS),
    onFillReviewEnded: (callback) => {
      const handler = (_: Electron.IpcRendererEvent, reviewId: string) =>
        callback(reviewId);
      ipcRenderer.on(IPC_CHANNELS.BROWSER_FILL_REVIEW_ENDED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.BROWSER_FILL_REVIEW_ENDED,
          handler
        );
    },
  } satisfies BrowserAPI,

  documents: {
    capabilities: () => ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_CAPABILITIES),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_LIST),
    get: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_GET, id),
    getContext: (id: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_CONTEXT, id),
    upload: (input: import("../shared/types/documents").DocumentUpload) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_UPLOAD, input),
    retry: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_RETRY, id),
    update: (
      id: string,
      patch: import("../shared/types/documents").DocumentUpdate
    ) => ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_UPDATE, id, patch),
    delete: (id: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_DELETE, id),
    download: (id: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_DOWNLOAD, id),
    onUploadProgress: (
      callback: (
        progress: import("../shared/types/documents").DocumentUploadProgress
      ) => void
    ) => {
      const handler = (
        _: Electron.IpcRendererEvent,
        progress: import("../shared/types/documents").DocumentUploadProgress
      ) => callback(progress);
      ipcRenderer.on(IPC_CHANNELS.DOCUMENTS_PROGRESS, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.DOCUMENTS_PROGRESS, handler);
    },
  },
  artifacts: {
    get: (id) => ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_GET, id),
    versions: (id) => ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_VERSIONS, id),
    fetchFile: (id) =>
      ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_FETCH_FILE, id),
    setPreviewHtml: (token, html) =>
      ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_SET_PREVIEW, token, html),
    releasePreview: (token) =>
      ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_RELEASE_PREVIEW, token),
    save: (id) => ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_SAVE, id),
    open: (id) => ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_OPEN, id),
    copyImage: (id) =>
      ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_COPY_IMAGE, id),
    addToDocuments: (id) =>
      ipcRenderer.invoke(IPC_CHANNELS.ARTIFACTS_ADD_TO_DOCUMENTS, id),
  } satisfies import("../shared/types/artifacts").ArtifactsBridge,
  chat: {
    sendMessage: (
      request: ChatRequest,
      sessionId: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_SEND, request, sessionId),

    sendMessageWithFiles: async (
      request: ChatRequest,
      fileParts: Array<{
        type: "file";
        mediaType: string;
        url: string;
        filename?: string;
      }>,
      sessionId: string
    ): Promise<{ success: boolean; error?: string }> => {
      // FileParts are already data URLs from the useChat hook
      // Pass them directly to the IPC handler
      return ipcRenderer.invoke(
        IPC_CHANNELS.CHAT_SEND_WITH_FILES,
        request,
        fileParts,
        sessionId
      );
    },

    cancel: (
      sessionId: string
    ): Promise<{ success: boolean; cancelled: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_CANCEL, sessionId),

    onStream: (callback: (event: ChatStreamEvent) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, event: ChatStreamEvent) =>
        callback(event);
      ipcRenderer.on(IPC_CHANNELS.CHAT_STREAM, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.CHAT_STREAM, handler);
    },

    confirmAction: (payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }) => ipcRenderer.invoke(IPC_CHANNELS.CHAT_CONFIRM_ACTION, payload),

    listHomeSessions: (): Promise<HomeChatHistoryResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.HOME_CHAT_SESSIONS_LIST),

    getHomeSessionMessages: (
      sessionId: string
    ): Promise<HomeChatSessionMessagesResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.HOME_CHAT_SESSION_MESSAGES, sessionId),

    syncHomeSession: (
      sessionId: string,
      messages: HomeChatSyncMessage[]
    ): Promise<void> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.HOME_CHAT_SESSION_SYNC,
        sessionId,
        messages
      ),

    deleteHomeSession: (sessionId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.HOME_CHAT_SESSION_DELETE, sessionId),

    renameHomeSession: (sessionId: string, title: string): Promise<void> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.HOME_CHAT_SESSION_RENAME,
        sessionId,
        title
      ),

    deleteMeetingChat: (meetingId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_CHAT_DELETE, meetingId),
  },

  morningBriefing: {
    get: (): Promise<MorningBriefingResponse | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.MORNING_BRIEFING_GET),
  },

  dailyBriefing: {
    get: (): Promise<DailyBriefingResponse | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.DAILY_BRIEFING_GET),
  },

  proactiveDeck: {
    get: (options?: {
      refreshReason?: "calendar_check" | "manual";
    }): Promise<ProactiveDeckResponse | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.PROACTIVE_DECK_GET, options),
  },

  blockerEscalation: {
    prepare: (
      body: BlockerEscalationPrepareRequest
    ): Promise<BlockerEscalationPrepareResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.BLOCKER_ESCALATION_PREPARE, body),

    createSlackDraft: (payload: {
      sessionId: string;
      body: BlockerEscalationSlackDraftRequest;
    }): Promise<BlockerEscalationSlackDraftResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.BLOCKER_ESCALATION_SLACK_DRAFT, payload),
  },

  taskChat: {
    getInsight: (
      taskId: string,
      providerType: string
    ): Promise<TaskAIInsightResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.TASK_CHAT_INSIGHT, taskId, providerType),

    getMessages: (taskId: string): Promise<TaskChatMessage[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.TASK_CHAT_MESSAGES, taskId),

    sendMessage: (
      request: TaskChatRequest,
      sessionId?: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.TASK_CHAT_SEND, request, sessionId),

    onStream: (
      callback: (event: TaskChatStreamEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: TaskChatStreamEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.TASK_CHAT_STREAM, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TASK_CHAT_STREAM, handler);
    },

    confirmAction: (payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }): Promise<{
      success: boolean;
      result?: Record<string, unknown>;
      error?: string;
    }> => ipcRenderer.invoke(IPC_CHANNELS.TASK_CHAT_CONFIRM_ACTION, payload),
  },

  taskListChat: {
    getMessages: (): Promise<TaskListChatMessage[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.TASK_LIST_CHAT_MESSAGES),

    sendMessage: (
      request: TaskListChatRequest,
      sessionId?: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.TASK_LIST_CHAT_SEND, request, sessionId),

    onStream: (
      callback: (event: TaskListChatStreamEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: TaskListChatStreamEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.TASK_LIST_CHAT_STREAM, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TASK_LIST_CHAT_STREAM, handler);
    },

    confirmAction: (payload: {
      pendingId: string;
      confirmed: boolean;
      modifications?: Record<string, unknown>;
    }): Promise<{
      success: boolean;
      result?: Record<string, unknown>;
      error?: string;
    }> =>
      ipcRenderer.invoke(IPC_CHANNELS.TASK_LIST_CHAT_CONFIRM_ACTION, payload),
  },

  tray: {
    onStateChanged: (
      callback: (state: TrayStateInfo) => void
    ): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: TrayStateInfo) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.TRAY_STATE_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TRAY_STATE_CHANGED, handler);
    },

    onEvent: (callback: (event: TrayAnalyticsEvent) => void): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: TrayAnalyticsEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.TRAY_EVENT, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TRAY_EVENT, handler);
    },

    onStartRecording: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.TRAY_START_RECORDING, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TRAY_START_RECORDING, handler);
    },

    onStopRecording: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.TRAY_STOP_RECORDING, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TRAY_STOP_RECORDING, handler);
    },

    onNavigate: (
      callback: (event: TrayNavigationEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: TrayNavigationEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.TRAY_NAVIGATE, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TRAY_NAVIGATE, handler);
    },
  },

  meetings: {
    getUpcoming: (): Promise<UpcomingMeeting[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_UPCOMING),

    sync: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_SYNC),

    list: (query?: MeetingListQuery): Promise<MeetingListResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_LIST, query),

    getDetail: (meetingId: string): Promise<MeetingDetail> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_GET_DETAIL, meetingId),

    delete: (meetingId: string): Promise<{ success: true }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_DELETE, meetingId),

    getTranscript: (meetingId: string): Promise<MeetingTranscriptResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_GET_TRANSCRIPT, meetingId),

    getNotes: (meetingId: string): Promise<MeetingNotes> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_GET_NOTES, meetingId),

    saveNotes: (
      meetingId: string,
      request: SaveMeetingNotesRequest
    ): Promise<MeetingNotes> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_SAVE_NOTES, meetingId, request),

    syncNotes: (meetingId: string): Promise<MeetingNotes> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_SYNC_NOTES, meetingId),

    ensureFromCalendarEvent: (
      request: EnsureMeetingFromCalendarEventRequest
    ): Promise<EnsureMeetingFromCalendarEventResponse> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETINGS_ENSURE_FROM_CALENDAR_EVENT,
        request
      ),

    getMessages: (
      meetingId: string
    ): Promise<{
      messages: Array<{
        role: "user" | "assistant";
        content: string;
        createdAt: string;
      }>;
    }> => ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_GET_MESSAGES, meetingId),

    getPrepReport: (request: {
      meetingId?: string;
      calendarEventId?: string;
    }): Promise<import("../shared/types").MeetingPrepReport | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_GET_PREP_REPORT, request),

    preparePrepReport: (request: {
      calendarEventId: string;
      regenerate: boolean;
    }): Promise<import("../shared/types").MeetingPrepReport> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_PREPARE_PREP_REPORT, request),

    answerPrepQuestion: (request: {
      calendarEventId: string;
      answer: string;
    }): Promise<import("../shared/types").MeetingPrepReport> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_ANSWER_PREP_QUESTION, request),

    onPrepReady: (
      callback: (event: import("../shared/types").MeetingPrepReadyEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: import("../shared/types").MeetingPrepReadyEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.MEETING_PREP_READY, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_PREP_READY, handler);
    },

    regenerateSummary: (
      meetingId: string
    ): Promise<{ success: boolean; summary: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_REGENERATE_SUMMARY, meetingId),

    getInternalShares: (
      meetingId: string
    ): Promise<MeetingInternalShareEntry[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETINGS_GET_INTERNAL_SHARES, meetingId),

    createInternalShares: (
      meetingId: string,
      input: CreateMeetingInternalShareInput
    ): Promise<CreateMeetingInternalShareResult> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETINGS_CREATE_INTERNAL_SHARES,
        meetingId,
        input
      ),

    revokeInternalShare: (
      meetingId: string,
      input: RevokeMeetingInternalShareInput
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETINGS_REVOKE_INTERNAL_SHARE,
        meetingId,
        input
      ),

    onNotification: (
      callback: (meeting: UpcomingMeeting) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        meeting: UpcomingMeeting
      ) => callback(meeting);
      ipcRenderer.on(IPC_CHANNELS.MEETING_NOTIFICATION, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_NOTIFICATION, handler);
    },

    onStartingSoon: (
      callback: (meeting: UpcomingMeeting) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        meeting: UpcomingMeeting
      ) => callback(meeting);
      ipcRenderer.on(IPC_CHANNELS.MEETING_STARTING_SOON, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_STARTING_SOON, handler);
    },
  },

  window: {
    show: (): void => {
      void ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SHOW);
    },
    hide: (): void => {
      void ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE);
    },
    toggle: (): void => {
      void ipcRenderer.invoke(IPC_CHANNELS.WINDOW_TOGGLE);
    },
  },

  app: {
    getVersion: (): Promise<string> =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_VERSION),

    getEnvironment: () => ipcRenderer.invoke(IPC_CHANNELS.APP_ENVIRONMENT),

    quit: (): void => {
      void ipcRenderer.invoke(IPC_CHANNELS.APP_QUIT);
    },
  },

  ui: {
    getPreferences: (): Promise<UiPreferences> =>
      ipcRenderer.invoke(IPC_CHANNELS.UI_PREFERENCES_GET),

    setPreferences: (updates: Partial<UiPreferences>): Promise<UiPreferences> =>
      ipcRenderer.invoke(IPC_CHANNELS.UI_PREFERENCES_SET, updates),

    setThemeMode: (mode: ThemeMode): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.UI_THEME_SET, mode),

    dismissRecordingPill: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PILL_DISMISS),

    setRecordingPillBounds: (bounds: {
      width: number;
      height: number;
    }): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PILL_SET_BOUNDS, bounds),

    dragRecordingPill: (position: {
      x: number;
      y: number;
    }): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PILL_DRAG_MOVE, position),

    snapRecordingPill: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PILL_SNAP_EDGE),
  },

  liveCues: {
    getState: (): Promise<LiveCueViewState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_CUE_GET),

    dismiss: (persist?: boolean): Promise<LiveCueViewState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_CUE_DISMISS, persist),

    dispatch: (): Promise<DetectedActionDispatchResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_CUE_DISPATCH),

    requestCatchUp: (): Promise<LiveCueViewState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_CUE_REQUEST_CATCH_UP),

    setCollapseHeld: (held: boolean): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_CUE_SET_COLLAPSE_HELD, held),

    onChanged: (callback: (state: LiveCueViewState) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: LiveCueViewState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.LIVE_CUE_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.LIVE_CUE_CHANGED, handler);
    },
  },

  meetingCapture: {
    getAutomation: () =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_CAPTURE_AUTOMATION_GET),
    setAutomation: (input: { enabled: boolean; acceptDisclosure?: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_CAPTURE_AUTOMATION_SET, input),
    getUpcoming: () =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_CAPTURE_UPCOMING_GET),
    retry: (captureId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_CAPTURE_RETRY, captureId),
  },

  meetingPrompt: {
    startRecording: (input?: {
      eventId?: string;
      title?: string;
      meetingUrl?: string | null;
      calendarEventId?: string;
      calendarAttendees?: string[];
      sourceApp?: string;
      detectionId?: string;
      captureMode?: RecordingStartOptions["captureMode"];
      captureIdempotencyKey?: string;
    }): Promise<{
      success: boolean;
      error?: string;
      code?: string;
      meetingId?: string;
    }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_PROMPT_START_RECORDING, input),

    dismiss: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_PROMPT_DISMISS),

    showActions: (): Promise<{
      action: "start-recording" | "send-bot" | "dismiss" | "none";
    }> => ipcRenderer.invoke(IPC_CHANNELS.MEETING_PROMPT_SHOW_ACTIONS),

    onShow: (
      callback: (payload: MeetingDetectedPromptPayload) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        payload: MeetingDetectedPromptPayload
      ) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.MEETING_PROMPT_SHOW, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_PROMPT_SHOW, handler);
    },

    onHide: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.MEETING_PROMPT_HIDE, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_PROMPT_HIDE, handler);
    },
  },

  meetingEndPrompt: {
    cancel: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_END_PROMPT_CANCEL),

    onShow: (
      callback: (payload: MeetingEndedPromptPayload) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        payload: MeetingEndedPromptPayload
      ) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.MEETING_END_PROMPT_SHOW, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_END_PROMPT_SHOW,
          handler
        );
    },

    onHide: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.MEETING_END_PROMPT_HIDE, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.MEETING_END_PROMPT_HIDE,
          handler
        );
    },
  },

  network: {
    getStatus: (): Promise<boolean> =>
      ipcRenderer.invoke(IPC_CHANNELS.NETWORK_GET_STATUS),

    onStatusChange: (callback: (isOnline: boolean) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, isOnline: boolean) =>
        callback(isOnline);
      ipcRenderer.on(IPC_CHANNELS.NETWORK_STATUS, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.NETWORK_STATUS, handler);
    },
  },

  updates: {
    check: (): Promise<UpdateStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),

    download: (): Promise<UpdateActionResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DOWNLOAD),

    install: (): Promise<UpdateActionResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),

    getStatus: (): Promise<UpdateStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.UPDATE_STATUS),

    onStatusChanged: (
      callback: (status: UpdateStatus) => void
    ): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, status: UpdateStatus) =>
        callback(status);
      ipcRenderer.on(IPC_CHANNELS.UPDATE_STATUS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_STATUS_CHANGED, handler);
    },
  },

  flowChrome: {
    getStatus: (): Promise<FlowChromeStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.FLOW_CHROME_STATUS),

    connect: (): Promise<FlowChromeConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.FLOW_CHROME_CONNECT),

    onStatus: (callback: (status: FlowChromeStatus) => void): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        status: FlowChromeStatus
      ) => callback(status);
      ipcRenderer.on(IPC_CHANNELS.FLOW_CHROME_STATUS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.FLOW_CHROME_STATUS_CHANGED,
          handler
        );
    },
  },

  localAgents: {
    getState: (refresh?: boolean): Promise<LocalAgentsState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_STATE, refresh === true),
    update: (
      patch: Partial<
        Pick<LocalAgentsSettings, "disabled" | "preferred" | "autonomy">
      >
    ): Promise<LocalAgentsState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_UPDATE, patch),
    signIn: (
      id: LocalAgentKind
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_SIGN_IN, id),
    install: (id: LocalAgentKind): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_INSTALL, id),
    addProject: (): Promise<LocalAgentsState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_ADD_PROJECT),
    removeProject: (path: string): Promise<LocalAgentsState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_REMOVE_PROJECT, path),
    findProjects: (): Promise<LocalAgentsState> =>
      ipcRenderer.invoke(IPC_CHANNELS.LOCAL_AGENTS_FIND_PROJECTS),
    onChange: (callback: (state: LocalAgentsState) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: LocalAgentsState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.LOCAL_AGENTS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.LOCAL_AGENTS_CHANGED, handler);
    },
  },

  agentJobs: {
    list: (): Promise<AgentJob[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_JOBS_LIST).then(parseAgentJobList),
    act: (
      action: AgentJobAction,
      jobId: string
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_JOBS_ACT, action, jobId),
    onChange: (callback: (jobs: AgentJob[]) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, jobs: unknown) =>
        callback(parseAgentJobList(jobs));
      ipcRenderer.on(IPC_CHANNELS.AGENT_JOBS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.AGENT_JOBS_CHANGED, handler);
    },
  },

  voice: {
    getState: (): Promise<FlowVoiceState> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_GET_STATE),
    onState: (callback: (state: FlowVoiceState) => void): UnsubscribeFn => {
      const handler = (_: Electron.IpcRendererEvent, state: FlowVoiceState) =>
        callback(state);
      ipcRenderer.on(IPC_CHANNELS.VOICE_STATE_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.VOICE_STATE_CHANGED, handler);
    },
    startFlow: (): Promise<FlowStartResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_START_FLOW),
    stopFlow: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.VOICE_STOP_FLOW),
  },

  cloudBrowser: {
    getStatus: (): Promise<CloudBrowserStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_BROWSER_STATUS),

    connect: (): Promise<CloudBrowserConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_BROWSER_CONNECT),

    forget: (): Promise<CloudBrowserStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_BROWSER_FORGET),

    onStatus: (
      callback: (status: CloudBrowserStatus) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        status: CloudBrowserStatus
      ) => callback(status);
      ipcRenderer.on(IPC_CHANNELS.CLOUD_BROWSER_STATUS_CHANGED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.CLOUD_BROWSER_STATUS_CHANGED,
          handler
        );
    },
  },

  integrations: {
    connect: (
      provider: IntegrationProvider
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.INTEGRATION_CONNECT, provider),

    disconnect: (
      provider: IntegrationProvider
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.INTEGRATION_DISCONNECT, provider),

    getStatus: (provider: IntegrationProvider): Promise<IntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.INTEGRATION_STATUS, provider),

    getAllStatuses: (): Promise<IntegrationsStatusSnapshot> =>
      ipcRenderer.invoke(IPC_CHANNELS.INTEGRATIONS_ALL_STATUS),

    onCallback: (
      callback: (data: {
        provider: string;
        success: boolean;
        email?: string;
        error?: string;
      }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: {
          provider: string;
          success: boolean;
          email?: string;
          error?: string;
        }
      ) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.INTEGRATION_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.INTEGRATION_CALLBACK, handler);
    },
  },

  calendar: {
    getEvents: (hoursAhead?: number): Promise<CalendarEvent[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_EVENTS, hoursAhead),

    dismissEvent: (
      eventId: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_DISMISS_EVENT, eventId),

    onReminder: (
      callback: (reminder: CalendarEventReminder) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        reminder: CalendarEventReminder
      ) => callback(reminder);
      ipcRenderer.on(IPC_CHANNELS.CALENDAR_EVENT_REMINDER, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.CALENDAR_EVENT_REMINDER,
          handler
        );
    },
    onWatchSyncStarted: (
      callback: (event: CalendarWatchSyncStartedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: CalendarWatchSyncStartedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.CALENDAR_WATCH_SYNC_STARTED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.CALENDAR_WATCH_SYNC_STARTED,
          handler
        );
    },
    onWatchSyncCompleted: (
      callback: (event: CalendarWatchSyncCompletedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: CalendarWatchSyncCompletedEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.CALENDAR_WATCH_SYNC_COMPLETED, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.CALENDAR_WATCH_SYNC_COMPLETED,
          handler
        );
    },
  },

  notifications: {
    getSettings: (): Promise<NotificationSettings> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATION_SETTINGS_GET),

    setSettings: (
      settings: Partial<NotificationSettings>
    ): Promise<NotificationSettings> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATION_SETTINGS_SET, settings),

    show: (
      title: string,
      body: string,
      options?: { silent?: boolean }
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATION_SHOW, title, body, options),

    onClicked: (
      callback: (data: {
        type: string;
        eventId?: string;
        meetingUrl?: string;
        meetingId?: string;
      }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: {
          type: string;
          eventId?: string;
          meetingUrl?: string;
          meetingId?: string;
        }
      ) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.NOTIFICATION_CLICKED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.NOTIFICATION_CLICKED, handler);
    },

    onEvent: (
      callback: (event: NativeNotificationEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: NativeNotificationEvent
      ) => callback(event);
      ipcRenderer.on(IPC_CHANNELS.NOTIFICATION_EVENT, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.NOTIFICATION_EVENT, handler);
    },
  },

  widgets: {
    getToken: (): Promise<{
      success: boolean;
      token?: string;
      error?: string;
    }> => ipcRenderer.invoke(IPC_CHANNELS.WIDGET_TOKEN),
  },

  folders: {
    list: (): Promise<Folder[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_LIST),

    create: (data: CreateFolderRequest): Promise<Folder> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_CREATE, data),

    update: (folderId: string, data: UpdateFolderRequest): Promise<Folder> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_UPDATE, folderId, data),

    delete: (folderId: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_DELETE, folderId),

    reorder: (folderIds: string[]): Promise<Folder[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_REORDER, folderIds),

    showContextMenu: (options: {
      pinned: boolean;
    }): Promise<FolderContextMenuAction> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_SHOW_CONTEXT_MENU, options),

    addItems: (
      folderId: string,
      items: FolderItem[]
    ): Promise<{ added: number }> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_ADD_ITEMS, folderId, items),

    removeItem: (
      folderId: string,
      itemType: FolderItemType,
      itemId: string
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.FOLDERS_REMOVE_ITEM,
        folderId,
        itemType,
        itemId
      ),

    getItemFolders: (
      itemType: FolderItemType,
      itemId: string
    ): Promise<string[]> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.FOLDERS_GET_ITEM_FOLDERS,
        itemType,
        itemId
      ),

    getItems: (folderId: string): Promise<GetFolderItemsResponse | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_GET_ITEMS, folderId),
  },

  googleCalendar: {
    connect: (): Promise<GoogleCalendarConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.GOOGLE_CALENDAR_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.GOOGLE_CALENDAR_DISCONNECT),

    getStatus: (): Promise<GoogleCalendarStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.GOOGLE_CALENDAR_STATUS),

    onCallback: (
      callback: (result: GoogleCalendarCallbackResult) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: GoogleCalendarCallbackResult
      ) => callback(result);
      ipcRenderer.on(IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
          handler
        );
    },
  },

  outlookCalendar: {
    connect: (): Promise<OutlookCalendarConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.OUTLOOK_CALENDAR_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.OUTLOOK_CALENDAR_DISCONNECT),

    getStatus: (): Promise<OutlookCalendarStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.OUTLOOK_CALENDAR_STATUS),

    onCallback: (
      callback: (result: OutlookCalendarCallbackResult) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: OutlookCalendarCallbackResult
      ) => callback(result);
      ipcRenderer.on(IPC_CHANNELS.OUTLOOK_CALENDAR_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(
          IPC_CHANNELS.OUTLOOK_CALENDAR_CALLBACK,
          handler
        );
    },
  },

  caldav: {
    listAccounts: (): Promise<CaldavAccountsResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALDAV_LIST_ACCOUNTS),

    connect: (input: CaldavConnectInput): Promise<CaldavAccountResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALDAV_CONNECT, input),

    updateCalendars: (
      accountId: string,
      changes: CaldavCalendarChange[]
    ): Promise<CaldavAccountResult> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.CALDAV_UPDATE_CALENDARS,
        accountId,
        changes
      ),

    reauth: (
      accountId: string,
      password: string
    ): Promise<CaldavAccountResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALDAV_REAUTH, accountId, password),

    disconnect: (accountId: string): Promise<CaldavDisconnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALDAV_DISCONNECT, accountId),

    getStatus: (): Promise<CaldavStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.CALDAV_STATUS),
  },

  calendly: createBookingProviderBridge({
    connect: IPC_CHANNELS.CALENDLY_CONNECT,
    callback: IPC_CHANNELS.CALENDLY_CALLBACK,
    disconnect: IPC_CHANNELS.CALENDLY_DISCONNECT,
    status: IPC_CHANNELS.CALENDLY_STATUS,
  }),

  calcom: createBookingProviderBridge({
    connect: IPC_CHANNELS.CALCOM_CONNECT,
    callback: IPC_CHANNELS.CALCOM_CALLBACK,
    disconnect: IPC_CHANNELS.CALCOM_DISCONNECT,
    status: IPC_CHANNELS.CALCOM_STATUS,
  }),

  notificationPreferences: {
    get: (): Promise<NotificationPreferencesResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATION_PREFERENCES_GET),
    update: (
      input: UpdateNotificationPreferencesInput
    ): Promise<NotificationPreferencesResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATION_PREFERENCES_UPDATE, input),
  },

  inbox: {
    list: (options?: {
      unreadOnly?: boolean;
      limit?: number;
      offset?: number;
    }): Promise<InboxNotification[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.INBOX_LIST, options),

    getUnreadCount: (): Promise<number> =>
      ipcRenderer.invoke(IPC_CHANNELS.INBOX_UNREAD_COUNT),

    markRead: (notificationIds: string[]): Promise<{ updated: number }> =>
      ipcRenderer.invoke(IPC_CHANNELS.INBOX_MARK_READ, notificationIds),

    markAllRead: (): Promise<{ updated: number }> =>
      ipcRenderer.invoke(IPC_CHANNELS.INBOX_MARK_ALL_READ),

    delete: (notificationId: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.INBOX_DELETE, notificationId),

    onNewNotification: (
      callback: (notification: InboxNotification) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        notification: InboxNotification
      ) => callback(notification);
      ipcRenderer.on(IPC_CHANNELS.INBOX_ON_NEW, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.INBOX_ON_NEW, handler);
    },
  },

  schedules: {
    list: (): Promise<SchedulesListResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_LIST),

    get: (scheduleId: string): Promise<Schedule> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_GET, scheduleId),

    create: (input: CreateScheduleInput): Promise<Schedule> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_CREATE, input),

    update: (
      scheduleId: string,
      input: UpdateScheduleInput
    ): Promise<Schedule> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_UPDATE, scheduleId, input),

    delete: (scheduleId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_DELETE, scheduleId),

    listRuns: (scheduleId: string): Promise<ScheduleRunsListResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_LIST_RUNS, scheduleId),

    runNow: (scheduleId: string): Promise<ScheduleRunNowResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_RUN_NOW, scheduleId),

    cancelRun: (scheduleId: string, runId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULES_CANCEL_RUN, scheduleId, runId),
  },

  suggestions: {
    list: (options?: {
      status?: SuggestionStatus;
      meetingId?: string;
    }): Promise<TaskSuggestion[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTIONS_LIST, options),

    get: (suggestionId: string): Promise<TaskSuggestion | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTIONS_GET, suggestionId),

    getPendingCount: (): Promise<number> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTIONS_PENDING_COUNT),

    getPendingCountsByMeeting: (): Promise<PendingSuggestionCountsByMeeting> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTIONS_PENDING_COUNTS_BY_MEETING),

    approve: (
      suggestionId: string,
      modifications?: SuggestionModifications
    ): Promise<SuggestionApproveResponse> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.SUGGESTIONS_APPROVE,
        suggestionId,
        modifications
      ),

    modify: (
      suggestionId: string,
      prompt: string
    ): Promise<SuggestionModifyResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTIONS_MODIFY, suggestionId, {
        prompt,
      }),

    reject: (
      suggestionId: string,
      reason?: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTIONS_REJECT, suggestionId, reason),

    transformToUpdate: (
      suggestionId: string,
      targetExternalTaskKey: string
    ): Promise<TaskSuggestion | null> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.SUGGESTIONS_TRANSFORM,
        suggestionId,
        targetExternalTaskKey
      ),

    onCreated: (
      callback: (payload: SuggestionCreatedEvent) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        payload: SuggestionCreatedEvent
      ) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.SUGGESTION_CREATED, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.SUGGESTION_CREATED, handler);
    },
  },

  meetingActions: {
    list: (meetingId: string): Promise<MeetingActionsResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_ACTIONS_LIST, meetingId),

    detectSelection: (
      meetingId: string,
      input: DetectActionSelectionInput
    ): Promise<DetectedAction> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETING_ACTIONS_DETECT_SELECTION,
        meetingId,
        input
      ),

    dispatch: (
      meetingId: string,
      action: DetectedAction
    ): Promise<DetectedActionDispatchResponse> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETING_ACTIONS_DISPATCH,
        meetingId,
        action
      ),

    setStatus: (
      meetingId: string,
      actionId: string,
      status: DetectedActionStatus
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETING_ACTIONS_SET_STATUS,
        meetingId,
        actionId,
        status
      ),
  },

  meetingTrail: {
    get: (meetingId: string): Promise<MeetingTrailResponse | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_TRAIL_GET, meetingId),
    recordShare: (
      meetingId: string,
      share: { channel: "email"; target: string }
    ): Promise<boolean> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETING_TRAIL_RECORD_SHARE,
        meetingId,
        share
      ),
  },

  externalTasks: {
    list: (options?: {
      status?: string;
      providerType?: TaskProviderType;
      excludeCompleted?: boolean;
      limit?: number;
      offset?: number;
    }): Promise<ExternalTasksListResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.EXTERNAL_TASKS_LIST, options),

    get: (taskId: string): Promise<ExternalTask | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.EXTERNAL_TASKS_GET, taskId),

    sync: (options?: ExternalTasksSyncOptions): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.EXTERNAL_TASKS_SYNC, options),

    autoAssign: (taskId: string): Promise<AssigneeSuggestion[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.EXTERNAL_TASKS_AUTO_ASSIGN, taskId),

    update: (
      taskId: string,
      updates: Record<string, unknown>
    ): Promise<ExternalTask | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.EXTERNAL_TASKS_UPDATE, taskId, updates),

    getSyncStatus: (
      providerType?: TaskProviderType
    ): Promise<ExternalTaskSyncStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.EXTERNAL_TASKS_SYNC_STATUS, providerType),
  },

  linear: {
    getStatus: (): Promise<LinearIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_STATUS),

    connect: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_CONNECT),

    onCallback: (
      callback: (result: { success: boolean; error?: string }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: { success: boolean; error?: string }
      ) => callback(result);
      ipcRenderer.on(IPC_CHANNELS.LINEAR_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.LINEAR_CALLBACK, handler);
    },

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_DISCONNECT),

    getTeams: (): Promise<LinearTeam[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_TEAMS),

    setDefaultTeam: (teamId: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_SET_DEFAULT_TEAM, teamId),

    getTeamMembers: (): Promise<LinearTeamMember[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_TEAM_MEMBERS),

    proxyImage: (url: string): Promise<string | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.LINEAR_IMAGE_PROXY, url),
  },

  jira: {
    getStatus: (): Promise<JiraIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.JIRA_STATUS),

    connect: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.JIRA_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.JIRA_DISCONNECT),

    getProjects: (): Promise<JiraProject[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.JIRA_PROJECTS),

    setDefaultProject: (projectId: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.JIRA_SET_DEFAULT_PROJECT, projectId),

    getTeamMembers: (): Promise<JiraTeamMember[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.JIRA_TEAM_MEMBERS),
  },

  vercel: {
    getStatus: (): Promise<VercelIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.VERCEL_STATUS),

    connect: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.VERCEL_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.VERCEL_DISCONNECT),
  },

  githubMcp: {
    getStatus: (): Promise<McpProviderIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.GITHUB_MCP_STATUS),

    connect: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.GITHUB_MCP_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.GITHUB_MCP_DISCONNECT),

    listRepos: (): Promise<GithubRepoSummary[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.GITHUB_MCP_REPOS),

    listBranches: (repoFullName: string): Promise<GithubBranchSummary[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.GITHUB_MCP_BRANCHES, repoFullName),
  },

  repoBindings: {
    list: (): Promise<RepoBinding[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.REPO_BINDINGS_LIST),

    create: (input: UpsertRepoBindingInput): Promise<RepoBinding> =>
      ipcRenderer.invoke(IPC_CHANNELS.REPO_BINDINGS_CREATE, input),

    update: (id: string, input: UpsertRepoBindingInput): Promise<RepoBinding> =>
      ipcRenderer.invoke(IPC_CHANNELS.REPO_BINDINGS_UPDATE, id, input),

    delete: (id: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.REPO_BINDINGS_DELETE, id),
  },

  implementations: {
    list: (taskId: string): Promise<ImplementationListResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_LIST, taskId),

    create: (
      input: CreateImplementationInput
    ): Promise<ImplementationProposal> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_CREATE, input),

    approve: (proposalId: string): Promise<{ id: string; status: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_PROPOSALS_APPROVE, proposalId),

    rejectProposal: (
      proposalId: string
    ): Promise<{ id: string; status: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_PROPOSALS_REJECT, proposalId),

    cancel: (runId: string): Promise<{ id: string; status: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_CANCEL, runId),

    suggest: (
      taskId: string,
      repo?: string
    ): Promise<ImplementationSuggestResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_SUGGEST, taskId, repo),

    preflight: (
      input: ImplementationPreflightInput
    ): Promise<ImplementationPreflightResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_PREFLIGHT, input),

    getReview: (runId: string): Promise<ImplementationReview> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_REVIEW_GET, runId),

    review: (
      runId: string,
      input: ImplementationReviewInput
    ): Promise<ImplementationReviewResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMPLEMENTATIONS_REVIEW, runId, input),
  },

  codingAgents: {
    getStatus: (
      provider: CodingAgentProvider
    ): Promise<CodingAgentConnectionStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.CODING_AGENT_STATUS, provider),

    connect: (
      provider: CodingAgentProvider,
      input: CodingAgentConnectInput
    ): Promise<CodingAgentConnectionStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.CODING_AGENT_CONNECT, provider, input),

    disconnect: (
      provider: CodingAgentProvider
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CODING_AGENT_DISCONNECT, provider),
  },

  granola: {
    getStatus: (): Promise<GranolaConnectionStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_STATUS),

    connect: (apiKey: string): Promise<GranolaConnectionStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_CONNECT, apiKey),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_DISCONNECT),

    previewImport: (): Promise<GranolaImportPreview> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_IMPORT_PREVIEW),

    previewCsvImport: (csv: string): Promise<GranolaImportPreview> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_IMPORT_PREVIEW_CSV, csv),

    startImport: (jobId: string): Promise<GranolaImportJob> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_IMPORT_START, jobId),

    getImportStatus: (jobId: string): Promise<GranolaImportJob> =>
      ipcRenderer.invoke(IPC_CHANNELS.GRANOLA_IMPORT_STATUS, jobId),
  },

  posthogMcp: {
    getStatus: (): Promise<PosthogMcpStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.POSTHOG_MCP_STATUS),

    connect: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.POSTHOG_MCP_CONNECT),

    getProjects: (): Promise<PosthogProjectOption[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.POSTHOG_MCP_PROJECTS),

    selectProject: (projectId: string): Promise<PosthogMcpStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.POSTHOG_MCP_SELECT_PROJECT, projectId),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.POSTHOG_MCP_DISCONNECT),
  },

  notion: {
    getStatus: (): Promise<NotionIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTION_STATUS),

    connect: (): Promise<NotionConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTION_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.NOTION_DISCONNECT),

    onCallback: (
      callback: (result: {
        success: boolean;
        workspaceName?: string;
        error?: string;
      }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: { success: boolean; workspaceName?: string; error?: string }
      ) => callback(result);
      ipcRenderer.on(IPC_CHANNELS.NOTION_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.NOTION_CALLBACK, handler);
    },
  },

  slack: {
    getStatus: (): Promise<SlackIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.SLACK_STATUS),

    connect: (): Promise<SlackConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.SLACK_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SLACK_DISCONNECT),

    getChannels: (): Promise<SlackChannel[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.SLACK_CHANNELS),

    onCallback: (
      callback: (result: {
        success: boolean;
        workspaceName?: string;
        error?: string;
      }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: { success: boolean; workspaceName?: string; error?: string }
      ) => callback(result);
      ipcRenderer.on(IPC_CHANNELS.SLACK_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.SLACK_CALLBACK, handler);
    },

    // Channel Monitors API
    monitors: {
      list: (): Promise<ChannelMonitor[]> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_MONITORS_LIST),

      create: (input: {
        channelId: string;
        channelName?: string;
        filterKeywords?: string[];
      }): Promise<{
        success: boolean;
        monitor?: ChannelMonitor;
        error?: string;
      }> => ipcRenderer.invoke(IPC_CHANNELS.SLACK_MONITORS_CREATE, input),

      update: (
        id: string,
        input: {
          isActive?: boolean;
          filterKeywords?: string[];
          monitorThreads?: boolean;
        }
      ): Promise<{
        success: boolean;
        monitor?: ChannelMonitor;
        error?: string;
      }> => ipcRenderer.invoke(IPC_CHANNELS.SLACK_MONITORS_UPDATE, id, input),

      delete: (id: string): Promise<{ success: boolean }> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_MONITORS_DELETE, id),
    },

    // Suggestions API
    suggestions: {
      list: (options?: {
        status?: string;
        contextType?: string;
        contextId?: string;
        limit?: number;
        offset?: number;
      }): Promise<SlackSuggestionsListResponse> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_SUGGESTIONS_LIST, options),

      get: (suggestionId: string): Promise<SlackSuggestion | null> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_SUGGESTIONS_GET, suggestionId),

      send: (
        suggestionId: string
      ): Promise<{
        success: boolean;
        suggestion?: SlackSuggestion;
        error?: string;
      }> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_SUGGESTIONS_SEND, suggestionId),

      skip: (
        suggestionId: string
      ): Promise<{
        success: boolean;
        suggestion?: SlackSuggestion;
        error?: string;
      }> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_SUGGESTIONS_SKIP, suggestionId),

      edit: (
        suggestionId: string,
        edits: {
          message?: string;
          recipientId?: string;
          recipientName?: string;
          recipientType?: "user" | "channel";
        }
      ): Promise<{
        success: boolean;
        suggestion?: SlackSuggestion;
        error?: string;
      }> =>
        ipcRenderer.invoke(
          IPC_CHANNELS.SLACK_SUGGESTIONS_EDIT,
          suggestionId,
          edits
        ),
      snooze: (
        suggestionId: string,
        until: string
      ): Promise<{ success: boolean }> =>
        ipcRenderer.invoke(
          IPC_CHANNELS.SLACK_SUGGESTIONS_SNOOZE,
          suggestionId,
          until
        ),

      getPendingCount: (): Promise<number> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_SUGGESTIONS_PENDING_COUNT),

      onSuggestionReady: (
        callback: (payload: SlackSuggestionReadyPayload) => void
      ): UnsubscribeFn => {
        const handler = (
          _: Electron.IpcRendererEvent,
          payload: SlackSuggestionReadyPayload
        ) => callback(payload);
        ipcRenderer.on(IPC_CHANNELS.SLACK_SUGGESTION_READY, handler);
        return () =>
          ipcRenderer.removeListener(
            IPC_CHANNELS.SLACK_SUGGESTION_READY,
            handler
          );
      },
    },

    proactive: {
      getConfig: (): Promise<SlackProactiveConfig> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_PROACTIVE_CONFIG_GET),
      updateConfig: (
        updates: Partial<SlackProactiveConfig>
      ): Promise<SlackProactiveConfig> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_PROACTIVE_CONFIG_UPDATE, updates),
      run: (
        input: SlackProactiveRunInput
      ): Promise<{ success: boolean; createdSuggestionIds?: string[] }> =>
        ipcRenderer.invoke(IPC_CHANNELS.SLACK_PROACTIVE_RUN, input),
    },

    // Participant matching
    matchParticipants: (
      meetingId: string,
      participantEmails: string[]
    ): Promise<{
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
    }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.SLACK_MATCH_PARTICIPANTS,
        meetingId,
        participantEmails
      ),
  },

  teams: {
    getStatus: (): Promise<TeamsIntegrationStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAMS_STATUS),

    connect: (): Promise<TeamsConnectResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAMS_CONNECT),

    disconnect: (): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAMS_DISCONNECT),

    getTeams: (): Promise<TeamsTeamInfo[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAMS_TEAMS_LIST),

    getChannels: (teamId?: string): Promise<TeamsChannelInfo[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAMS_CHANNELS, teamId),

    onCallback: (
      callback: (result: {
        success: boolean;
        tenantName?: string;
        error?: string;
      }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        result: { success: boolean; tenantName?: string; error?: string }
      ) => callback(result);
      ipcRenderer.on(IPC_CHANNELS.TEAMS_CALLBACK, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.TEAMS_CALLBACK, handler);
    },

    // Channel Monitors API
    monitors: {
      list: (): Promise<TeamsChannelMonitor[]> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_MONITORS_LIST),

      create: (input: {
        teamId: string;
        teamName?: string;
        channelId: string;
        channelName?: string;
        filterKeywords?: string[];
      }): Promise<{
        success: boolean;
        monitor?: TeamsChannelMonitor;
        error?: string;
      }> => ipcRenderer.invoke(IPC_CHANNELS.TEAMS_MONITORS_CREATE, input),

      update: (
        id: string,
        input: {
          isActive?: boolean;
          filterKeywords?: string[];
          monitorThreads?: boolean;
        }
      ): Promise<{
        success: boolean;
        monitor?: TeamsChannelMonitor;
        error?: string;
      }> => ipcRenderer.invoke(IPC_CHANNELS.TEAMS_MONITORS_UPDATE, id, input),

      delete: (id: string): Promise<{ success: boolean }> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_MONITORS_DELETE, id),
    },

    // Suggestions API
    suggestions: {
      list: (options?: {
        status?: string;
        limit?: number;
      }): Promise<TeamsSuggestion[]> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_SUGGESTIONS_LIST, options),

      send: (
        suggestionId: string,
        messageOverride?: string
      ): Promise<{
        success: boolean;
        messageId?: string;
        error?: string;
      }> =>
        ipcRenderer.invoke(
          IPC_CHANNELS.TEAMS_SUGGESTIONS_SEND,
          suggestionId,
          messageOverride
        ),

      dismiss: (suggestionId: string): Promise<{ success: boolean }> =>
        ipcRenderer.invoke(
          IPC_CHANNELS.TEAMS_SUGGESTIONS_DISMISS,
          suggestionId
        ),

      getPendingCount: (): Promise<number> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_SUGGESTIONS_PENDING_COUNT),

      onSuggestionReady: (
        callback: (payload: TeamsSuggestionReadyPayload) => void
      ): UnsubscribeFn => {
        const handler = (
          _: Electron.IpcRendererEvent,
          payload: TeamsSuggestionReadyPayload
        ) => callback(payload);
        ipcRenderer.on(IPC_CHANNELS.TEAMS_SUGGESTION_READY, handler);
        return () =>
          ipcRenderer.removeListener(
            IPC_CHANNELS.TEAMS_SUGGESTION_READY,
            handler
          );
      },
    },

    proactive: {
      getConfig: (): Promise<TeamsProactiveConfig> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_PROACTIVE_CONFIG_GET),
      updateConfig: (
        updates: Partial<TeamsProactiveConfig>
      ): Promise<TeamsProactiveConfig> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_PROACTIVE_CONFIG_UPDATE, updates),
      run: (
        input: TeamsProactiveRunInput
      ): Promise<{ success: boolean; createdSuggestionIds?: string[] }> =>
        ipcRenderer.invoke(IPC_CHANNELS.TEAMS_PROACTIVE_RUN, input),
    },

    // Participant matching
    matchParticipants: (
      meetingId: string,
      participantEmails: string[]
    ): Promise<{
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
    }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.TEAMS_MATCH_PARTICIPANTS,
        meetingId,
        participantEmails
      ),
  },

  imessage: {
    getStatus: (): Promise<ImessageAgentStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMESSAGE_STATUS),

    createSetupCode: (): Promise<ImessageAgentSetupResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMESSAGE_SETUP_CODE),

    updateSettings: (
      updates: UpdateImessageAgentSettingsInput
    ): Promise<ImessageAgentSettings> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMESSAGE_SETTINGS_UPDATE, updates),

    disable: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.IMESSAGE_DISABLE),
  },

  shell: {
    openExternal: (url: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, url),
  },

  clipboard: {
    writeText: (text: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_WRITE_TEXT, text),
  },

  behavior: {
    recordEvents: (
      events: BehaviorEventInput[]
    ): Promise<BehaviorRecordResponse> =>
      ipcRenderer.invoke(IPC_CHANNELS.BEHAVIOR_RECORD_EVENTS, events),

    getProfile: (): Promise<BehaviorAdaptationProfile | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.BEHAVIOR_GET_PROFILE),

    getPreferences: (): Promise<AiBehaviorPreferences> =>
      ipcRenderer.invoke(IPC_CHANNELS.AI_BEHAVIOR_PREFERENCES_GET),

    updatePreferences: (
      updates: UpdateAiBehaviorPreferencesInput
    ): Promise<AiBehaviorPreferences> =>
      ipcRenderer.invoke(IPC_CHANNELS.AI_BEHAVIOR_PREFERENCES_UPDATE, updates),
  },

  posthog: {
    setSessionContext: (
      sessionId: string | null,
      distinctId: string | null
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.POSTHOG_SET_SESSION_CONTEXT,
        sessionId,
        distinctId
      ),

    log: (
      level: "trace" | "debug" | "info" | "warn" | "error" | "fatal",
      message: string,
      context?: Record<string, unknown>
    ): Promise<{ success: boolean }> =>
      ipcRenderer.invoke(IPC_CHANNELS.POSTHOG_LOG, level, message, context),
  },

  onboarding: {
    complete: (data: {
      name: string;
      companyName: string;
      role: string;
    }): Promise<{
      success: boolean;
      user?: { id: string; name: string; email: string };
      organization?: { id: string; name: string; slug: string };
      error?: string;
    }> => ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_COMPLETE, data),

    completePersonal: (data: {
      name: string;
      role: string;
    }): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_COMPLETE_PERSONAL, data),

    skip: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_SKIP),
  },

  agentAccess: {
    listMcpConnections: (): Promise<McpConnection[] | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_ACCESS_LIST_MCP_CONNECTIONS),

    revokeMcpConnection: (
      connectionId: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.AGENT_ACCESS_REVOKE_MCP_CONNECTION,
        connectionId
      ),

    listApiKeys: (): Promise<ApiKey[] | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_ACCESS_LIST_API_KEYS),

    revokeApiKey: (
      keyId: string
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_ACCESS_REVOKE_API_KEY, keyId),
  },

  referral: {
    getInfo: (): Promise<ReferralInfo | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.REFERRAL_GET_INFO),

    getHistory: (options?: {
      limit?: number;
      offset?: number;
    }): Promise<ReferralHistoryItem[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.REFERRAL_GET_HISTORY, options),

    getCreditBalance: (): Promise<CreditBalance | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.REFERRAL_CREDITS_BALANCE),

    getCreditTransactions: (options?: {
      limit?: number;
      offset?: number;
    }): Promise<CreditTransactionsResponse | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.REFERRAL_CREDITS_TRANSACTIONS, options),
  },

  billing: {
    getStatus: (): Promise<BillingStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_GET_STATUS),

    getEntitlement: (): Promise<BillingEntitlement> =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_GET_ENTITLEMENT),

    createCheckout: (options?: {
      targetTier?: BillingTier;
      billingInterval?: BillingInterval;
    }): Promise<{ url: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_CREATE_CHECKOUT, options),

    createPortal: (options?: {
      returnUrl?: string;
      targetTier?: BillingTier;
      billingInterval?: BillingInterval;
    }): Promise<{ url: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_CREATE_PORTAL, options),

    requestUpgrade: (options: {
      targetTier: BillingTier;
      feature?: string;
    }): Promise<UpgradeRequestResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_REQUEST_UPGRADE, options),

    onSuccess: (
      callback: (data: { sessionId?: string }) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: { sessionId?: string }
      ) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.BILLING_SUCCESS, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.BILLING_SUCCESS, handler);
    },

    onCancel: (callback: () => void): UnsubscribeFn => {
      const handler = () => callback();
      ipcRenderer.on(IPC_CHANNELS.BILLING_CANCEL, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.BILLING_CANCEL, handler);
    },
  },

  team: {
    listMembers: () => ipcRenderer.invoke(IPC_CHANNELS.TEAM_LIST_MEMBERS),

    listInvitations: () =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_LIST_INVITATIONS),

    sendInvitation: (email: string): Promise<TeamInvitationMutationResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_SEND_INVITATION, email),

    revokeInvitation: (invitationId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_REVOKE_INVITATION, invitationId),

    approveInvitation: (
      invitationId: string
    ): Promise<TeamInvitationMutationResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_APPROVE_INVITATION, invitationId),

    rejectInvitation: (invitationId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_REJECT_INVITATION, invitationId),

    updateMemberRole: (memberId: string, role: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_UPDATE_MEMBER_ROLE, memberId, role),

    removeMember: (memberId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.TEAM_REMOVE_MEMBER, memberId),
  },

  org: {
    getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.ORG_GET_SETTINGS),

    updateSettings: (updates: Record<string, unknown>) =>
      ipcRenderer.invoke(IPC_CHANNELS.ORG_UPDATE_SETTINGS, updates),

    getActivityLog: (options?: {
      limit?: number;
      offset?: number;
      resourceType?: string;
    }) => ipcRenderer.invoke(IPC_CHANNELS.ORG_GET_ACTIVITY_LOG, options),

    listIntegrationSettings: () =>
      ipcRenderer.invoke(IPC_CHANNELS.ORG_LIST_INTEGRATION_SETTINGS),

    updateIntegrationSettings: (
      integrationType: string,
      updates: {
        enabled?: boolean;
        allowedRoles?: string[];
        config?: Record<string, unknown>;
      }
    ) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.ORG_UPDATE_INTEGRATION_SETTINGS,
        integrationType,
        updates
      ),

    getMyPermissions: () =>
      ipcRenderer.invoke(IPC_CHANNELS.ORG_GET_MY_PERMISSIONS),
  },

  meetingShare: {
    onShareReady: (
      callback: (payload: MeetingShareReadyPayload) => void
    ): UnsubscribeFn => {
      const handler = (
        _: Electron.IpcRendererEvent,
        payload: MeetingShareReadyPayload
      ) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.MEETING_SHARE_READY, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.MEETING_SHARE_READY, handler);
    },
    shareToSlack: (
      input: string | SlackShareToRecipientInput
    ): Promise<SlackShareToRecipientResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_SHARE_TO_SLACK, input),
    shareToTeams: (
      input: TeamsShareToRecipientInput
    ): Promise<TeamsShareToRecipientResult> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_SHARE_TO_TEAMS, input),
    dismiss: (meetingId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_SHARE_DISMISS, meetingId),
    getShareLink: (meetingId: string): Promise<ShareLinkInfo | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.MEETING_GET_SHARE_LINK, meetingId),
    createShareLink: (
      meetingId: string,
      accessMode: "public" | "private" = "private"
    ): Promise<ShareLinkInfo | null> =>
      ipcRenderer.invoke(
        IPC_CHANNELS.MEETING_CREATE_SHARE_LINK,
        meetingId,
        accessMode
      ),
  },

  memory: {
    getOrgSummary: (): Promise<OrgMemorySummary | null> =>
      ipcRenderer.invoke("memory:get-org-summary"),
    search: (request: MemorySearchRequest): Promise<MemorySearchResponse> =>
      ipcRenderer.invoke("memory:search", request),
    getMeetingConnections: (
      meetingId: string
    ): Promise<MeetingConnectionsResponse | null> =>
      ipcRenderer.invoke("memory:get-meeting-connections", meetingId),
  },

  // Feedback
  feedback: {
    upload: (data: {
      sourceType: string;
      title: string;
      content: string;
      files: Array<{ name: string; data: number[]; type: string }>;
    }): Promise<{ success: boolean; id?: string; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.FEEDBACK_UPLOAD, data),

    list: (filters?: { page?: number; limit?: number; sourceType?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.FEEDBACK_LIST, filters),

    get: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.FEEDBACK_GET, id),

    search: (query: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FEEDBACK_SEARCH, query),
  },

  // Insights
  insights: {
    dashboard: () => ipcRenderer.invoke(IPC_CHANNELS.INSIGHTS_DASHBOARD),

    painPoints: (options?: { page?: number; limit?: number }) =>
      ipcRenderer.invoke(IPC_CHANNELS.INSIGHTS_PAIN_POINTS, options),

    featureRequests: (options?: { page?: number; limit?: number }) =>
      ipcRenderer.invoke(IPC_CHANNELS.INSIGHTS_FEATURE_REQUESTS, options),

    detail: (id: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.INSIGHTS_DETAIL, id),

    trends: (timeRange?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.INSIGHTS_TRENDS, timeRange),
  },

  // Recommendations
  recommendations: {
    list: (filters?: { status?: string; priority?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.RECOMMENDATIONS_LIST, filters),

    generate: () => ipcRenderer.invoke(IPC_CHANNELS.RECOMMENDATIONS_GENERATE),

    approve: (
      id: string,
      options?: {
        createTask?: boolean;
        taskTitle?: string;
        taskDescription?: string;
      }
    ) => ipcRenderer.invoke(IPC_CHANNELS.RECOMMENDATIONS_APPROVE, id, options),

    reject: (id: string, reason?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.RECOMMENDATIONS_REJECT, id, reason),
  },
};

contextBridge.exposeInMainWorld("collabute", collabuteAPI);

export type CollabuteAPI = typeof collabuteAPI;
