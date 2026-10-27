import { registerDocumentHandlers } from "./documents";
import { registerArtifactHandlers } from "./artifacts";
import { registerBrowserHandlers } from "./browser";
import {
  normalizeBookingProviderStatus,
  normalizeCaldavStatus,
  registerCalendarProviderHandlers,
} from "./calendar-providers";
import { browserService } from "../services/browser/browser-service";
import { ClientToolExecutor } from "../services/browser/client-tool-executor";
import { ChatToolBridge } from "../services/browser/chat-tool-bridge";
import { readPrepReportResponse } from "./prep-report-fetch";
import { fetchMeetingTrail, recordMeetingShare } from "./meeting-trail-fetch";
import { app, BrowserWindow, clipboard, Menu, net } from "electron";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  DEFAULT_DICTATION_SHORTCUT,
  normalizeDictationShortcut,
} from "../../shared/dictation-shortcut";
import {
  IMESSAGE_AGENT_TONES,
  IPC_CHANNELS,
  normalizeVoiceRepliesMode,
  normalizeVoiceLanguage,
} from "../../shared/types";
import { deepLinkUrl } from "../../shared/deep-link";
import { resolveAppEnvironmentInfo } from "../../shared/lib/release-environment";
import { getPublicUpdateError } from "../lib/get-public-update-error";
import { collectPendingSuggestionCountsByMeeting } from "../lib/pending-suggestion-counts";
import type {
  PermissionType,
  RecordingStartOptions,
  QARequest,
  QAStreamEvent,
  ChatRequest,
  ChatStreamEvent,
  TaskChatRequest,
  TaskChatStreamEvent,
  TaskListChatRequest,
  TaskListChatStreamEvent,
  IntegrationProvider,
  NotificationSettings,
  NotificationPreferencesResponse,
  UpdateNotificationPreferencesInput,
  ThemeMode,
  UiPreferences,
  MeetingListQuery,
  MeetingListResponse,
  Meeting,
  MeetingDetail,
  MeetingTranscriptResponse,
  MeetingNotes,
  MeetingPrepReport,
  MeetingSource,
  SaveMeetingNotesRequest,
  EnsureMeetingFromCalendarEventRequest,
  EnsureMeetingFromCalendarEventResponse,
  MeetingInternalShareEntry,
  CreateMeetingInternalShareInput,
  CreateMeetingInternalShareResult,
  RevokeMeetingInternalShareInput,
  Folder,
  CreateFolderRequest,
  UpdateFolderRequest,
  FolderContextMenuAction,
  FolderItem,
  FolderItemType,
  GetFolderItemsResponse,
  GoogleCalendarStatus,
  GoogleCalendarConnectResult,
  OutlookCalendarStatus,
  OutlookCalendarConnectResult,
  InboxNotification,
  InboxListResponse,
  InboxUnreadCountResponse,
  Schedule,
  CreateScheduleInput,
  UpdateScheduleInput,
  SchedulesListResponse,
  ScheduleRunsListResponse,
  ScheduleRunNowResponse,
  InferredLabel,
  TaskSuggestion,
  MeetingActionsResponse,
  MeetingTrailResponse,
  DetectedAction,
  DetectActionSelectionInput,
  DetectedActionDispatchResponse,
  DetectedActionStatus,
  LiveCueViewState,
  SuggestionStatus,
  SuggestionsListResponse,
  SuggestionsPendingCountResponse,
  PendingSuggestionCountsByMeeting,
  SuggestionApproveResponse,
  SuggestionModifyRequest,
  SuggestionModifyResponse,
  SuggestionModifications,
  ExternalTask,
  ExternalTasksListResponse,
  ExternalTaskSyncStatus,
  ExternalTasksApiError,
  TaskProviderType,
  LinearTeamMember,
  JiraTeamMember,
  AssigneeSuggestion,
  VercelIntegrationStatus,
  ImessageAgentSettings,
  ImessageAgentStatus,
  ImessageAgentTone,
  ImessageAgentSetupResult,
  PendingImessageSetup,
  UpdateImessageAgentSettingsInput,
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
  JiraIntegrationStatus,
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
  BillingInterval,
  BillingTier,
  BehaviorAdaptationProfile,
  AiBehaviorPreferences,
  UpdateAiBehaviorPreferencesInput,
  BehaviorEventInput,
  BehaviorRecordResponse,
  HomeChatSyncMessage,
  VoiceTranscriptionTokenResponse,
} from "../../shared/types";

type TaskSuggestionWire = Omit<TaskSuggestion, "inferredLabels"> & {
  confidence?: unknown;
  confidenceFactors?: unknown;
  inferredLabels?: Array<InferredLabel & { confidence?: unknown }> | null;
};

type AssigneeSuggestionWire = AssigneeSuggestion & {
  confidence?: unknown;
};

import type { PermissionsService } from "../services/permissions";
import type { StorageService } from "../services/storage";
import type { RecordingService } from "../services/recording";
import type { SpeechInputService } from "../services/speech-input";
import type { AuthService } from "../services/auth";
import type { DesktopCaptureOrchestrator } from "../services/desktop-capture-orchestrator";
import { createFetchWithAuthRetry } from "../lib/fetch-with-auth-retry";
import { requestImessageAgentStatus } from "../lib/request-imessage-agent-status";
import { requestSetLinearDefaultTeam } from "../lib/linear-set-default-team";
import {
  createJsonStatusFetcher,
  pollIntegrationStatus,
} from "../lib/poll-integration-status";
import { readIntegrationApiError } from "../lib/read-integration-api-error";
import type { NotificationService } from "../services/notification.service";
import type { NetworkMonitor } from "../services/network-monitor";
import {
  createDefaultBillingEntitlement,
  createDefaultBillingStatus,
  normalizeBillingEntitlement,
  normalizeBillingStatus,
  normalizeTeamBillingError,
} from "../../shared/lib/billing";
import {
  assertCreateImplementationInput,
  assertImplementationPreflightInput,
  assertImplementationReviewInput,
  codingAgentLabel,
  disconnectedCodingAgentStatus,
  isCodingAgentProvider,
  isRepoFullName,
  parseCodingAgentConnectionStatus,
  parseGithubBranchSummaries,
  parseGithubRepoSummaries,
  parseCancelImplementationResult,
  parseImplementationListResult,
  parseImplementationPreflightResult,
  parseImplementationProposal,
  parseImplementationReview,
  parseImplementationReviewResult,
  parseImplementationSuggestResult,
} from "../../shared/lib/implementation";
import {
  assertUpsertRepoBindingInput,
  parseRepoBinding,
  parseRepoBindings,
} from "../../shared/lib/repo-binding";
import {
  applyOrganizationOnboardingResult,
  applyPersonalOnboardingResult,
  type OnboardingCompleteResult,
  type PersonalOnboardingCompleteResult,
} from "../../shared/lib/onboarding";
import { QAClient } from "../services/api/qa-client";
import { MeetingApiClient } from "../services/api/meeting-api-client";
import { ChatClient } from "../services/api/chat-client";
import { ChatRequestRegistry } from "../services/api/chat-request-registry";
import { TaskChatClient } from "../services/api/task-chat-client";
import { TaskListChatClient } from "../services/api/task-list-chat-client";
import { OAuthCallbackServer } from "../services/oauth-callback-server";
import { ipcHandlerRegistry } from "../utils/ipc-handler-registry";
import { safeOpenExternal } from "../utils/safe-open-external";
import { createOAuthState } from "../utils/oauth-state-store";
import { updaterService } from "../services/updater";
import {
  DEFAULT_APP_LANGUAGE,
  normalizeAppLanguage,
} from "../../shared/i18n/languages";
import { posthogLogger } from "../services/posthog-logger";
import {
  MeetingNotesStore,
  mergeMeetingNotesByUpdatedAt,
} from "../services/meeting-notes-store";
import { tMain } from "../i18n";
import { createSpareTokens } from "../services/voice/spare-token";
import type { ApiFetch } from "../lib/fetch-with-auth-retry";

/** Electron's pooled fetch: keeps the connection to the API warm between calls. */
const pooledApiFetch: ApiFetch = (input, init) => net.fetch(input, init);

function isRecordingBlockingAccountSwitch(status: string): boolean {
  return (
    status === "starting" ||
    status === "recording" ||
    status === "paused" ||
    status === "stopping"
  );
}

export function registerIpcHandlers(
  permissionsService: PermissionsService,
  storageService: StorageService,
  recordingService: RecordingService,
  speechInputService: SpeechInputService,
  authService: AuthService,
  desktopCaptureOrchestrator: DesktopCaptureOrchestrator,
  notificationService: NotificationService,
  networkMonitor: NetworkMonitor,
  options?: {
    onUiPreferencesChanged?: (preferences: UiPreferences) => void;
    onThemeModeChanged?: (mode: ThemeMode) => void;
    onRecordingPillDismiss?: () => void;
    onRecordingPillSetBounds?: (bounds: {
      width: number;
      height: number;
    }) => void;
    onRecordingPillDragMove?: (position: { x: number; y: number }) => void;
    onRecordingPillSnapEdge?: () => void;
    onLiveCueGet?: () => LiveCueViewState;
    onLiveCueDismiss?: (persist?: boolean) => LiveCueViewState;
    onLiveCueRequestCatchUp?: () => LiveCueViewState;
    onLiveCueSetCollapseHeld?: (held: boolean) => void;
    onLiveCueDispatch?: () =>
      | Promise<DetectedActionDispatchResponse>
      | DetectedActionDispatchResponse;
    onMeetingPromptStartRecording?: (input?: {
      eventId?: string;
      title?: string;
      meetingUrl?: string | null;
      sourceApp?: string;
      detectionId?: string;
      calendarEventId?: string;
      calendarAttendees?: string[];
      captureMode?: RecordingStartOptions["captureMode"];
      captureIdempotencyKey?: string;
    }) =>
      | Promise<{
          success: boolean;
          error?: string;
          code?: string;
          meetingId?: string;
        }>
      | { success: boolean; error?: string; code?: string; meetingId?: string };
    onMeetingPromptDismiss?: () => void;
    onMeetingEndPromptCancel?: () => void;
    onWindowShow?: () => void;
    onWindowHide?: () => void;
    onWindowToggle?: () => void;
  }
): void {
  registerDocumentHandlers(ipcHandlerRegistry, authService, () =>
    storageService.getResolvedApiUrl()
  );
  registerArtifactHandlers(ipcHandlerRegistry, authService, () =>
    storageService.getResolvedApiUrl()
  );
  const activeChatRequests = new ChatRequestRegistry();
  const activeQaRequests = new ChatRequestRegistry();
  const UI_PREFERENCES_KEY = "ui_preferences";
  const DEFAULT_UI_PREFERENCES: UiPreferences = {
    recordingPillEnabled: true,
    autoStartRecordingEnabled: false,
    meetingBotAutoCaptureEnabled: false,
    recordingPillEdge: "bottom",
    meetingDetailSplitNotesTranscript: false,
    hideToTrayOnClose: true,
    dictationShortcut: DEFAULT_DICTATION_SHORTCUT,
    browserAgentEnabled: false,
    language: DEFAULT_APP_LANGUAGE,
    voiceReplies: "always",
    voiceLanguage: "app",
  };
  const getResponseErrorMessage = async (
    response: Response,
    fallback: string
  ): Promise<string> => {
    const body = await response.text();
    if (!body.trim()) return fallback;

    try {
      const parsed = JSON.parse(body) as {
        message?: unknown;
        error?: unknown;
      };
      if (
        parsed.error &&
        typeof parsed.error === "object" &&
        "message" in parsed.error &&
        typeof parsed.error.message === "string"
      ) {
        return parsed.error.message;
      }

      if (typeof parsed.message === "string") {
        return parsed.message;
      }

      if (typeof parsed.error === "string") {
        return parsed.error;
      }

      return fallback;
    } catch {
      return body.length <= 200 ? body : fallback;
    }
  };

  const parseUiPreferences = (raw: string | null): UiPreferences => {
    if (!raw) return DEFAULT_UI_PREFERENCES;
    try {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      return {
        recordingPillEnabled:
          parsed.recordingPillEnabled ??
          DEFAULT_UI_PREFERENCES.recordingPillEnabled,
        autoStartRecordingEnabled:
          parsed.autoStartRecordingEnabled ??
          DEFAULT_UI_PREFERENCES.autoStartRecordingEnabled,
        meetingBotAutoCaptureEnabled:
          parsed.meetingBotAutoCaptureEnabled ??
          DEFAULT_UI_PREFERENCES.meetingBotAutoCaptureEnabled,
        recordingPillEdge:
          parsed.recordingPillEdge === "top" ||
          parsed.recordingPillEdge === "left" ||
          parsed.recordingPillEdge === "right"
            ? parsed.recordingPillEdge
            : "bottom",
        meetingDetailSplitNotesTranscript:
          parsed.meetingDetailSplitNotesTranscript ??
          DEFAULT_UI_PREFERENCES.meetingDetailSplitNotesTranscript,
        hideToTrayOnClose:
          parsed.hideToTrayOnClose ?? DEFAULT_UI_PREFERENCES.hideToTrayOnClose,
        dictationShortcut: normalizeDictationShortcut(parsed.dictationShortcut),
        browserAgentEnabled:
          parsed.browserAgentEnabled ??
          DEFAULT_UI_PREFERENCES.browserAgentEnabled,
        language: normalizeAppLanguage(parsed.language),
        voiceReplies: normalizeVoiceRepliesMode(parsed.voiceReplies),
        voiceLanguage: normalizeVoiceLanguage(parsed.voiceLanguage),
      };
    } catch {
      return DEFAULT_UI_PREFERENCES;
    }
  };

  const isBrowserAgentEnabled = () =>
    parseUiPreferences(storageService.getSecure(UI_PREFERENCES_KEY))
      .browserAgentEnabled;
  const browserToolExecutor = new ClientToolExecutor(
    browserService,
    isBrowserAgentEnabled
  );
  const chatToolBridge = new ChatToolBridge({
    executor: browserToolExecutor,
    service: browserService,
    isEnabled: isBrowserAgentEnabled,
    fetchWithAuth: createFetchWithAuthRetry(authService, pooledApiFetch),
    baseUrl: () => storageService.getResolvedApiUrl(),
  });
  registerBrowserHandlers(
    ipcHandlerRegistry,
    browserService,
    browserToolExecutor
  );

  const createMeetingCaptureClient = async (): Promise<MeetingApiClient> => {
    const token = await authService.getFreshAccessToken();
    if (!token) {
      throw new Error("Please sign in to manage automatic meeting bots.");
    }

    return new MeetingApiClient({
      baseUrl: storageService.getResolvedApiUrl(),
      token,
    });
  };

  const isOffline = () => !networkMonitor.isOnline();
  const warnOffline = (label: string) => {
    console.warn(`[IPC] Offline: ${label}`);
  };
  const fetchWithAuthRetry = createFetchWithAuthRetry(authService, pooledApiFetch);
  registerCalendarProviderHandlers({
    registry: ipcHandlerRegistry,
    auth: authService,
    baseUrl: () => storageService.getResolvedApiUrl(),
    isOffline,
    warnOffline,
  });
  const ensureOnlineOrThrow = (label: string) => {
    if (!networkMonitor.isOnline()) {
      warnOffline(label);
      throw new Error("Offline");
    }
  };

  type ParsedApiErrorDetails = {
    code?: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };

  const appendRequestIdToMessage = (
    message: string,
    requestId?: string
  ): string =>
    requestId && !message.includes("Request ID:")
      ? `${message} Request ID: ${requestId}`
      : message;

  const createTraceableError = (
    message: string,
    details?: Omit<ParsedApiErrorDetails, "message"> & { status?: number }
  ): Error => {
    const error = new Error(
      appendRequestIdToMessage(message, details?.requestId)
    ) as Error & {
      code?: string;
      details?: unknown;
      requestId?: string;
      status?: number;
    };

    error.code = details?.code;
    error.details = details?.details;
    error.requestId = details?.requestId;
    error.status = details?.status;

    return error;
  };

  const parseApiErrorDetails = async (
    response: Response
  ): Promise<ParsedApiErrorDetails> => {
    const fallback =
      response.status >= 500
        ? "Something went wrong. Please try again in a moment."
        : "Something went wrong. Please try again.";
    const responseRequestId = response.headers.get("x-request-id") ?? undefined;

    try {
      const raw = await response.text();
      const parsed = raw
        ? (JSON.parse(raw) as {
            requestId?: string;
            code?: string;
            message?: string | { code?: string; message?: string };
            details?: unknown;
            error?: {
              code?: string;
              message?: string;
              details?: unknown;
            };
          })
        : {};

      const messageCandidate =
        typeof parsed.message === "string"
          ? parsed.message
          : (parsed.message?.message ?? parsed.error?.message);

      const technical =
        typeof messageCandidate === "string" &&
        /^(Error:\s*\d{3}|Failed query|duplicate key|constraint|ECONNREFUSED|ETIMEDOUT)/i.test(
          messageCandidate
        );

      return {
        code:
          typeof parsed.code === "string"
            ? parsed.code
            : typeof parsed.message === "object" &&
                parsed.message &&
                typeof parsed.message.code === "string"
              ? parsed.message.code
              : parsed.error?.code,
        message:
          typeof messageCandidate === "string" &&
          messageCandidate.trim().length > 0
            ? technical
              ? fallback
              : messageCandidate
            : fallback,
        requestId:
          responseRequestId ??
          (typeof parsed.requestId === "string" ? parsed.requestId : undefined),
        details: parsed.details ?? parsed.error?.details,
      };
    } catch {
      return {
        message: fallback,
        requestId: responseRequestId,
      };
    }
  };

  /** Parse API error response; gateway returns { error: { message } } or { message }. Never expose raw "Error: 500". */
  const parseApiError = async (response: Response): Promise<string> => {
    const details = await parseApiErrorDetails(response);
    return details.message;
  };

  const meetingNotesStore = new MeetingNotesStore(
    join(app.getPath("userData"), "meeting-notes.json")
  );
  const CALENDAR_EVENT_MEETING_MAP_KEY = "calendar_event_meeting_map_v1";

  const parseCalendarEventMeetingMap = (
    raw: string | null
  ): Record<string, string> => {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return Object.fromEntries(
        Object.entries(parsed).filter(
          ([eventId, meetingId]) =>
            typeof eventId === "string" &&
            eventId.trim().length > 0 &&
            typeof meetingId === "string" &&
            meetingId.trim().length > 0
        )
      ) as Record<string, string>;
    } catch {
      return {};
    }
  };

  const getCalendarEventMeetingMap = (): Record<string, string> =>
    parseCalendarEventMeetingMap(
      storageService.getSecure(CALENDAR_EVENT_MEETING_MAP_KEY)
    );

  const setCalendarEventMeetingMap = (map: Record<string, string>): void => {
    storageService.setSecure(
      CALENDAR_EVENT_MEETING_MAP_KEY,
      JSON.stringify(map)
    );
  };

  const saveCalendarEventMeetingMapping = (
    eventId: string,
    meetingId: string
  ): void => {
    const map = getCalendarEventMeetingMap();
    map[eventId] = meetingId;
    setCalendarEventMeetingMap(map);
  };

  const isNotesEndpointUnsupported = (status: number): boolean =>
    status === 404 || status === 405 || status === 501;

  const normalizeIsoTimestamp = (
    value: string | null | undefined,
    fallback: string
  ): string => {
    const parsed = Date.parse(value ?? "");
    if (Number.isNaN(parsed) || parsed <= 0) return fallback;
    return new Date(parsed).toISOString();
  };

  const toMeetingNotesResponse = (
    meetingId: string,
    payload: unknown
  ): MeetingNotes => {
    const unwrapped =
      payload && typeof payload === "object" && "data" in payload
        ? (payload as { data: unknown }).data
        : payload;
    const note = (unwrapped ?? {}) as Partial<MeetingNotes>;
    const updatedAt = normalizeIsoTimestamp(
      note.updatedAt,
      new Date().toISOString()
    );
    return {
      meetingId,
      content: typeof note.content === "string" ? note.content : "",
      updatedAt,
      lastSyncedAt: note.lastSyncedAt ?? null,
      syncState: "synced",
      remoteSupported: true,
    };
  };

  const pushMeetingNotesToBackend = async (
    meetingId: string,
    note: Pick<MeetingNotes, "content" | "updatedAt">
  ): Promise<
    | { kind: "ok"; value: MeetingNotes }
    | { kind: "unsupported" }
    | { kind: "error" }
  > => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return { kind: "error" };
    }

    try {
      const response = await fetch(
        `${serverUrl}/api/meetings/${meetingId}/notes`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            content: note.content,
            updatedAt: note.updatedAt,
          }),
        }
      );

      if (isNotesEndpointUnsupported(response.status)) {
        return { kind: "unsupported" };
      }

      if (!response.ok) {
        console.error("[Meetings] Error saving notes:", response.status);
        return { kind: "error" };
      }

      const json = await response.json().catch(() => null);
      return { kind: "ok", value: toMeetingNotesResponse(meetingId, json) };
    } catch (error) {
      console.error("[Meetings] Error saving notes:", error);
      return { kind: "error" };
    }
  };

  const parseMeetingFromApiPayload = (payload: unknown): Meeting | null => {
    const unwrapped =
      payload && typeof payload === "object" && "data" in payload
        ? (payload as { data: unknown }).data
        : payload;
    if (!unwrapped || typeof unwrapped !== "object") return null;
    const maybeMeeting = unwrapped as Partial<Meeting>;
    if (
      typeof maybeMeeting.id !== "string" ||
      maybeMeeting.id.trim().length === 0
    ) {
      return null;
    }
    return maybeMeeting as Meeting;
  };

  const inferMeetingSourceFromUrl = (
    meetingUrl: string | null
  ): MeetingSource => {
    if (!meetingUrl) return "MANUAL";
    try {
      const host = new URL(meetingUrl).hostname.toLowerCase();
      if (host.includes("meet.google.com")) return "GOOGLE_MEET";
      if (host.includes("zoom.us")) return "ZOOM";
      return "MANUAL";
    } catch {
      return "MANUAL";
    }
  };

  const fetchMeetingNotesFromBackend = async (
    meetingId: string
  ): Promise<
    | { kind: "ok"; value: MeetingNotes }
    | { kind: "unsupported" }
    | { kind: "error" }
  > => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return { kind: "error" };
    }

    try {
      const response = await fetch(
        `${serverUrl}/api/meetings/${meetingId}/notes`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (isNotesEndpointUnsupported(response.status)) {
        return { kind: "unsupported" };
      }

      if (!response.ok) {
        console.error("[Meetings] Error fetching notes:", response.status);
        return { kind: "error" };
      }

      const json = await response.json().catch(() => null);
      return { kind: "ok", value: toMeetingNotesResponse(meetingId, json) };
    } catch (error) {
      console.error("[Meetings] Error fetching notes:", error);
      return { kind: "error" };
    }
  };
  // Permission handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.PERMISSIONS_CHECK,
    async () => {
      return permissionsService.checkAll();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.PERMISSIONS_REQUEST,
    async (_, type: PermissionType) => {
      console.log("[IPC] PERMISSIONS_REQUEST received for type:", type);
      const result = await permissionsService.requestPermission(type);
      console.log("[IPC] PERMISSIONS_REQUEST result:", result);
      return result;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.PERMISSIONS_START_MONITORING,
    () => {
      permissionsService.startMonitoring();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.PERMISSIONS_STOP_MONITORING,
    () => {
      permissionsService.stopMonitoring();
      return { success: true };
    }
  );

  // Clipboard (main process — reliable in Electron)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CLIPBOARD_WRITE_TEXT,
    (_, text: string) => {
      clipboard.writeText(text);
    }
  );

  // Auth handlers
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.AUTH_GET_TOKEN, () => {
    return authService.getTokens();
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.AUTH_GET_USER, () => {
    return authService.getCurrentUser();
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AUTH_LOGIN_START,
    async () => {
      await authService.login();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AUTH_ADD_ACCOUNT,
    async () => {
      if (
        isRecordingBlockingAccountSwitch(recordingService.getState().status)
      ) {
        return { success: false, error: "recording_active" as const };
      }
      await authService.addAccount();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.AUTH_LIST_ACCOUNTS, () => {
    return authService.listAccounts();
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AUTH_SWITCH_ACCOUNT,
    (_, userId: string) => {
      if (
        isRecordingBlockingAccountSwitch(recordingService.getState().status)
      ) {
        return { success: false, error: "recording_active" as const };
      }
      return authService.switchAccount(userId);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AUTH_VALIDATE_SESSION,
    async () => {
      return authService.validateSession();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AUTH_REFRESH_SESSION,
    async () => {
      return authService.refreshSession();
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.AUTH_LOGOUT, async () => {
    await authService.logout();
    return { success: true };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.AUTH_IS_AUTHENTICATED, () => {
    return authService.isAuthenticated();
  });

  // App handlers
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.APP_VERSION, () => {
    return app.getVersion();
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.APP_ENVIRONMENT, () => {
    return resolveAppEnvironmentInfo({
      releaseEnvironment: process.env.COLLABUTE_RELEASE_ENV,
      productName: process.env.COLLABUTE_PRODUCT_NAME ?? app.getName(),
      apiUrl: storageService.getResolvedApiUrl(),
    });
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.APP_QUIT, () => {
    app.quit();
    return { success: true };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.WINDOW_SHOW, () => {
    options?.onWindowShow?.();
    return { success: true };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.WINDOW_HIDE, () => {
    options?.onWindowHide?.();
    return { success: true };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.WINDOW_TOGGLE, () => {
    options?.onWindowToggle?.();
    return { success: true };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.UI_PREFERENCES_GET, () => {
    return parseUiPreferences(storageService.getSecure(UI_PREFERENCES_KEY));
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.UI_PREFERENCES_SET,
    (_, updates: Partial<UiPreferences>) => {
      const current = parseUiPreferences(
        storageService.getSecure(UI_PREFERENCES_KEY)
      );
      const next: UiPreferences = {
        ...current,
        ...updates,
        language:
          updates.language === undefined
            ? current.language
            : normalizeAppLanguage(updates.language),
        recordingPillEdge:
          updates.recordingPillEdge === undefined
            ? current.recordingPillEdge
            : updates.recordingPillEdge,
        voiceReplies:
          updates.voiceReplies === undefined
            ? current.voiceReplies
            : normalizeVoiceRepliesMode(updates.voiceReplies),
        voiceLanguage:
          updates.voiceLanguage === undefined
            ? current.voiceLanguage
            : normalizeVoiceLanguage(updates.voiceLanguage),
      };
      storageService.setSecure(UI_PREFERENCES_KEY, JSON.stringify(next));
      options?.onUiPreferencesChanged?.(next);
      return next;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_CAPTURE_AUTOMATION_GET,
    async () => {
      const preferences = parseUiPreferences(
        storageService.getSecure(UI_PREFERENCES_KEY)
      );

      try {
        const client = await createMeetingCaptureClient();
        const readiness = await client.getMeetingCaptureReadiness();
        const available =
          readiness.rolloutEnabled &&
          readiness.permissionGranted &&
          readiness.entitlement === "ALLOWED";

        return {
          enabled: preferences.meetingBotAutoCaptureEnabled,
          available,
          consentRequired: readiness.consentRequired,
        };
      } catch (error) {
        return {
          enabled: preferences.meetingBotAutoCaptureEnabled,
          available: false,
          consentRequired: false,
          error:
            error instanceof Error
              ? error.message
              : "Meeting bot automation is unavailable.",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_CAPTURE_AUTOMATION_SET,
    async (_, input: { enabled?: unknown; acceptDisclosure?: unknown }) => {
      if (typeof input?.enabled !== "boolean") {
        return {
          success: false,
          error: "A valid automation preference is required.",
        };
      }

      try {
        const client = await createMeetingCaptureClient();

        if (input.enabled) {
          const readiness = await client.getMeetingCaptureReadiness();
          if (
            !readiness.rolloutEnabled ||
            !readiness.permissionGranted ||
            readiness.entitlement !== "ALLOWED"
          ) {
            return {
              success: false,
              error:
                "Meeting bot automation is not available for this account.",
            };
          }

          if (readiness.consentRequired) {
            if (input.acceptDisclosure !== true) {
              return { success: false, consentRequired: true };
            }
            await client.acceptMeetingCaptureDisclosure(
              `desktop:meeting-bot-consent:${randomUUID()}`
            );
          }
        }

        const policy = await client.getMeetingCapturePolicy();
        await client.updateMeetingCapturePolicy(
          policy.effective,
          input.enabled ? "ALL_ELIGIBLE" : "DISABLED"
        );

        const current = parseUiPreferences(
          storageService.getSecure(UI_PREFERENCES_KEY)
        );
        const next: UiPreferences = {
          ...current,
          meetingBotAutoCaptureEnabled: input.enabled,
          // A user must deliberately choose one capture path. Turning bots on
          // disables local automatic recording before the preference is stored.
          autoStartRecordingEnabled: input.enabled
            ? false
            : current.autoStartRecordingEnabled,
        };
        storageService.setSecure(UI_PREFERENCES_KEY, JSON.stringify(next));
        options?.onUiPreferencesChanged?.(next);
        return { success: true, enabled: next.meetingBotAutoCaptureEnabled };
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Unable to update meeting bot automation.",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_CAPTURE_UPCOMING_GET,
    async () => {
      const client = await createMeetingCaptureClient();
      return client.listUpcomingMeetingBotCaptures();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_CAPTURE_RETRY,
    async (_, captureId: string) => {
      if (!captureId?.trim()) throw new Error("A capture id is required.");
      const client = await createMeetingCaptureClient();
      return client.retryMeetingBot(
        captureId,
        `desktop:bot-retry:${captureId}:${randomUUID()}`
      );
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.UI_THEME_SET, (_, mode) => {
    if (mode !== "system" && mode !== "light" && mode !== "dark") {
      throw new Error("Invalid theme mode");
    }

    options?.onThemeModeChanged?.(mode);
    return { success: true };
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_PILL_DISMISS,
    () => {
      options?.onRecordingPillDismiss?.();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_PILL_SET_BOUNDS,
    (_, bounds: { width: number; height: number }) => {
      options?.onRecordingPillSetBounds?.(bounds);
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_PILL_DRAG_MOVE,
    (_, position: { x: number; y: number }) => {
      options?.onRecordingPillDragMove?.(position);
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_PILL_SNAP_EDGE,
    () => {
      options?.onRecordingPillSnapEdge?.();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.LIVE_CUE_GET, () => {
    return (
      options?.onLiveCueGet?.() ?? {
        cue: null,
        canRequestCatchUp: false,
        feedback: null,
        edge: "bottom" as const,
      }
    );
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LIVE_CUE_DISMISS,
    (_, persist?: boolean) => {
      return (
        options?.onLiveCueDismiss?.(persist) ?? {
          cue: null,
          canRequestCatchUp: false,
          feedback: null,
          edge: "bottom" as const,
        }
      );
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LIVE_CUE_REQUEST_CATCH_UP,
    () => {
      return (
        options?.onLiveCueRequestCatchUp?.() ?? {
          cue: null,
          canRequestCatchUp: false,
          feedback: null,
          edge: "bottom" as const,
        }
      );
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.LIVE_CUE_DISPATCH, () => {
    return (
      options?.onLiveCueDispatch?.() ?? {
        success: false,
        status: "PENDING" as const,
        error: "Live cues are unavailable",
      }
    );
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LIVE_CUE_SET_COLLAPSE_HELD,
    (_, held: boolean) => {
      options?.onLiveCueSetCollapseHeld?.(held);
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_PROMPT_START_RECORDING,
    async (
      _,
      input?: {
        eventId?: string;
        title?: string;
        meetingUrl?: string | null;
        sourceApp?: string;
        detectionId?: string;
        calendarEventId?: string;
        calendarAttendees?: string[];
        captureMode?: RecordingStartOptions["captureMode"];
        captureIdempotencyKey?: string;
      }
    ) => {
      if (!options?.onMeetingPromptStartRecording) {
        return { success: false, error: "Meeting prompt handler unavailable." };
      }
      return options.onMeetingPromptStartRecording(input);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_PROMPT_DISMISS,
    () => {
      options?.onMeetingPromptDismiss?.();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_END_PROMPT_CANCEL,
    () => {
      options?.onMeetingEndPromptCancel?.();
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_PROMPT_SHOW_ACTIONS,
    async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      return await new Promise<{
        action: "start-recording" | "send-bot" | "dismiss" | "none";
      }>((resolve) => {
        let settled = false;
        const finish = (
          action: "start-recording" | "send-bot" | "dismiss" | "none"
        ) => {
          if (settled) return;
          settled = true;
          resolve({ action });
        };

        const menu = Menu.buildFromTemplate([
          {
            label: tMain("Take Notes"),
            click: () => finish("start-recording"),
          },
          {
            label: tMain("Send meeting notetaker"),
            click: () => finish("send-bot"),
          },
          {
            label: tMain("Dismiss"),
            click: () => finish("dismiss"),
          },
        ]);

        menu.popup({
          window: window ?? undefined,
          callback: () => finish("none"),
        });
      });
    }
  );

  // Update handlers
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.UPDATE_CHECK, async () => {
    try {
      // In-app checks render errors inline; native dialogs are for the menu bar path.
      return await updaterService.checkForUpdates(true);
    } catch (error) {
      console.error("[Updater] Unexpected check failure:", error);
      return {
        status: "error",
        error: getPublicUpdateError(error),
        failedAction: "check",
      };
    }
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.UPDATE_DOWNLOAD, async () => {
    return updaterService.downloadUpdate("app");
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.UPDATE_INSTALL, () => {
    return updaterService.quitAndInstall("app");
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.UPDATE_STATUS, () => {
    return updaterService.getStatus();
  });

  // Recording handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_START,
    async (_, recordingOptions?: RecordingStartOptions) => {
      const preferences = parseUiPreferences(
        storageService.getSecure(UI_PREFERENCES_KEY)
      );
      const shouldUseMeetingBot =
        recordingOptions?.captureMode === "BOT" ||
        (preferences.meetingBotAutoCaptureEnabled &&
          Boolean(recordingOptions?.meetingUrl));

      if (shouldUseMeetingBot) {
        if (!options?.onMeetingPromptStartRecording) {
          return {
            success: false,
            code: "BOT_RESERVATION_UNAVAILABLE",
            error:
              "Meeting bot capture is not available in this version of Collabute.",
          };
        }
        return options.onMeetingPromptStartRecording({
          title: recordingOptions?.title,
          meetingUrl: recordingOptions?.meetingUrl,
          calendarEventId: recordingOptions?.calendarEventId,
          calendarAttendees: recordingOptions?.calendarAttendees,
          captureMode: "BOT",
          captureIdempotencyKey:
            recordingOptions?.captureIdempotencyKey ??
            (recordingOptions?.calendarEventId
              ? `desktop:bot:${recordingOptions.calendarEventId}`
              : undefined),
        });
      }

      if (preferences.meetingBotAutoCaptureEnabled) {
        return {
          success: false,
          code: "LOCAL_CAPTURE_DISABLED",
          error:
            "Add a Google Meet or Zoom link to send the meeting notetaker.",
        };
      }

      return desktopCaptureOrchestrator.start({
        origin: "MANUAL",
        requestedMode: recordingOptions?.captureMode,
        idempotencyKey: recordingOptions?.captureIdempotencyKey,
        startLocal: async (transport) => {
          const serverUrl =
            recordingOptions?.serverUrl ?? storageService.getResolvedApiUrl();
          const enableStreaming = recordingOptions?.enableStreaming ?? true;
          const token =
            recordingOptions?.token ??
            (await authService.getFreshAccessToken()) ??
            undefined;

          if (enableStreaming && !token) {
            return {
              success: false,
              error: "Please sign in to start recording meetings.",
              code: "AUTH_REQUIRED",
            };
          }

          return recordingService.start({
            title: recordingOptions?.title,
            captureConfig: recordingOptions?.captureConfig,
            serverUrl,
            wsUrl: recordingOptions?.wsUrl ?? storageService.getResolvedWsUrl(),
            token,
            getToken: recordingOptions?.token
              ? undefined
              : ({ forceRefresh }) =>
                  authService.getFreshAccessToken({ forceRefresh }),
            enableStreaming,
            calendarEventId: recordingOptions?.calendarEventId,
            meetingUrl: recordingOptions?.meetingUrl,
            calendarAttendees: recordingOptions?.calendarAttendees,
            calendarAttendeeDetails: recordingOptions?.calendarAttendeeDetails,
            calendarCounterpartEmail:
              recordingOptions?.calendarCounterpartEmail,
            twoAttendeeSpeakerAttribution:
              recordingOptions?.twoAttendeeSpeakerAttribution,
            idempotencyKey: transport.idempotencyKey,
          });
        },
      });
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.RECORDING_STOP, async () => {
    return recordingService.stop();
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.RECORDING_PAUSE, async () => {
    return recordingService.pause();
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_RESUME,
    async () => {
      return recordingService.resume();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECORDING_GET_STATE,
    async () => {
      return recordingService.getState();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SPEECH_INPUT_START,
    async () => {
      return speechInputService.start();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SPEECH_INPUT_STOP,
    async () => {
      return speechInputService.stop();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SPEECH_INPUT_GET_STATE,
    async () => {
      return speechInputService.getState();
    }
  );

  const mintVoiceToken = async (
    baseUrl: string
  ): Promise<VoiceTranscriptionTokenResponse> => {
    const accessToken =
      (await authService.getFreshAccessToken()) ??
      authService.getTokens()?.accessToken;
    if (!accessToken) {
      throw new Error("AUTHENTICATION_REQUIRED");
    }

    // net.fetch keeps the connection to the API warm between calls; Node's
    // fetch opened a new one (~0.5s of TCP and TLS) every time.
    const response = await net.fetch(`${baseUrl}/api/ai/voice-token`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const body = (await response.json().catch(() => null)) as {
      token?: string;
      url?: string;
      model?: string;
      expiresAt?: number;
      code?: string;
      error?: string | { code?: string; message?: string };
      message?: string;
    } | null;

    if (
      !response.ok ||
      !body?.token ||
      !body.url ||
      !body.model ||
      !body.model.includes("/")
    ) {
      const nested =
        body?.error && typeof body.error === "object" ? body.error : null;
      const code =
        body?.code ??
        nested?.code ??
        (typeof body?.error === "string" ? body.error : undefined) ??
        nested?.message ??
        body?.message ??
        "VOICE_TRANSCRIPTION_UNAVAILABLE";
      console.error(
        "[voice-transcription] Token mint failed:",
        response.status,
        code,
        body
      );
      throw new Error(String(code));
    }

    return {
      token: body.token,
      url: body.url,
      model: body.model,
      expiresAt: body.expiresAt,
    };
  };
  const voiceTokens = createSpareTokens({
    mint: mintVoiceToken,
    // Tokens live five minutes; leave room for a long dictation.
    maxAgeMs: 3 * 60_000,
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.VOICE_TRANSCRIPTION_GET_TOKEN,
    async () =>
      voiceTokens.take(storageService.getResolvedApiUrl().replace(/\/$/, ""))
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.MEETING_GET, async () => {
    return recordingService.getCurrentMeeting();
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AUDIO_LIST_DEVICES,
    async () => {
      return recordingService.listAudioDevices();
    }
  );

  // Meeting list & detail handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_LIST,
    async (_, query?: MeetingListQuery): Promise<MeetingListResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        // Offline: return empty; renderer serves its persisted cache.
        warnOffline("MEETINGS_LIST");
        return {
          meetings: [],
          total: 0,
          page: query?.page ?? 1,
          limit: query?.limit ?? 20,
          totalPages: 0,
        };
      }

      const params = new URLSearchParams();
      if (query?.page) params.set("page", query.page.toString());
      if (query?.limit) params.set("limit", query.limit.toString());
      if (query?.status) params.set("status", query.status);

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/meetings?${params.toString()}`
      );

      if (!response.ok) {
        console.error("[Meetings] Error fetching list:", response.status);
        throw new Error(`Meetings list fetch failed: ${response.status}`);
      }

      return (await response.json()) as MeetingListResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_GET_DETAIL,
    async (_, meetingId: string): Promise<MeetingDetail | null> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        warnOffline("MEETINGS_GET_DETAIL");
        throw new Error("Offline");
      }

      try {
        const response = await fetchWithAuthRetry(
          `${serverUrl}/api/meetings/${meetingId}`
        );

        if (response.status === 404) {
          return null;
        }

        if (!response.ok) {
          console.error("[Meetings] Error fetching detail:", response.status);
          throw new Error(`Meeting detail fetch failed: ${response.status}`);
        }

        return (await response.json()) as MeetingDetail;
      } catch (error) {
        console.error("[Meetings] Error fetching detail:", error);
        throw error instanceof Error ? error : new Error(String(error));
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_DELETE,
    async (_, meetingId: string): Promise<{ success: true }> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        warnOffline("MEETINGS_DELETE");
        throw new Error("Connect to the internet to delete this meeting.");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/meetings/${encodeURIComponent(meetingId)}`,
        { method: "DELETE" }
      );

      // Deletion is idempotent from the UI's perspective. If another client or
      // a previous retry already removed it, keep the optimistic UI resolved.
      if (response.status === 404) {
        return { success: true };
      }

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          message?: string | string[];
          error?: { message?: string | string[] };
        } | null;
        const rawMessage = payload?.message ?? payload?.error?.message;
        const message = Array.isArray(rawMessage)
          ? rawMessage.join(" ")
          : rawMessage;
        console.error("[Meetings] Error deleting meeting:", response.status);
        throw new Error(
          message || `Meeting deletion failed: ${response.status}`
        );
      }

      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_ENSURE_FROM_CALENDAR_EVENT,
    async (
      _,
      request: EnsureMeetingFromCalendarEventRequest
    ): Promise<EnsureMeetingFromCalendarEventResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      const eventId = request.eventId?.trim();

      if (!eventId) {
        throw new Error("Calendar event id is required");
      }

      if (!tokens?.accessToken) {
        throw new Error("No access token");
      }

      if (isOffline()) {
        warnOffline("MEETINGS_ENSURE_FROM_CALENDAR_EVENT");
        const map = getCalendarEventMeetingMap();
        const cachedMeetingId = map[eventId];
        if (cachedMeetingId) {
          return { meetingId: cachedMeetingId };
        }
        throw new Error("Offline");
      }

      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
        "Content-Type": "application/json",
      };

      const map = getCalendarEventMeetingMap();
      const cachedMeetingId = map[eventId];
      if (cachedMeetingId) {
        return { meetingId: cachedMeetingId };
      }

      const createResponse = await fetch(`${serverUrl}/api/meetings`, {
        method: "POST",
        headers: {
          ...headers,
          "idempotency-key": `desktop:calendar-meeting:${eventId}`,
        },
        body: JSON.stringify({
          title: request.title?.trim() || "Untitled Meeting",
          source: inferMeetingSourceFromUrl(request.meetingUrl),
          scheduledStart: request.startTime,
          ...(request.endTime ? { scheduledEnd: request.endTime } : {}),
          externalId: eventId,
          ...(request.meetingUrl ? { meetingUrl: request.meetingUrl } : {}),
        }),
      });

      if (createResponse.ok) {
        const createdMeeting = parseMeetingFromApiPayload(
          await createResponse.json()
        );
        if (!createdMeeting?.id) {
          throw new Error(
            "Meeting creation succeeded but returned invalid payload"
          );
        }
        saveCalendarEventMeetingMapping(eventId, createdMeeting.id);
        return { meetingId: createdMeeting.id };
      }

      if (
        createResponse.status === 400 ||
        createResponse.status === 409 ||
        createResponse.status >= 500
      ) {
        const listResponse = await fetch(
          `${serverUrl}/api/meetings?page=1&limit=100`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (listResponse.ok) {
          const listPayload =
            (await listResponse.json()) as MeetingListResponse;
          const matchedMeeting = listPayload.meetings.find(
            (meeting) =>
              meeting.externalId === eventId ||
              ((meeting.scheduledStart ?? "") === request.startTime &&
                (meeting.title ?? "").trim() === (request.title ?? "").trim())
          );
          if (matchedMeeting?.id) {
            saveCalendarEventMeetingMapping(eventId, matchedMeeting.id);
            return { meetingId: matchedMeeting.id };
          }
        }
      }

      const createErrorMessage = await parseApiError(createResponse);
      throw new Error(createErrorMessage);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_GET_TRANSCRIPT,
    async (_, meetingId: string): Promise<MeetingTranscriptResponse | null> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        // Offline: return empty; renderer serves its persisted cache.
        warnOffline("MEETINGS_GET_TRANSCRIPT");
        return null;
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/meetings/${meetingId}/transcript`
      );

      if (response.status === 404) return null;
      if (!response.ok) {
        console.error("[Meetings] Error fetching transcript:", response.status);
        throw new Error(`Meeting transcript fetch failed: ${response.status}`);
      }

      return (await response.json()) as MeetingTranscriptResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_GET_NOTES,
    async (_, meetingId: string): Promise<MeetingNotes> => {
      return meetingNotesStore.get(meetingId);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_SAVE_NOTES,
    async (
      _,
      meetingId: string,
      request: SaveMeetingNotesRequest
    ): Promise<MeetingNotes> => {
      const nowIso = new Date().toISOString();
      const localNote = await meetingNotesStore.save(meetingId, {
        content: request.content ?? "",
        updatedAt: normalizeIsoTimestamp(request.updatedAt, nowIso),
        syncState: "pending",
      });

      const tokens = authService.getTokens();
      if (isOffline() || !tokens?.accessToken) {
        return {
          ...localNote,
          syncState: "pending",
        };
      }

      const pushResult = await pushMeetingNotesToBackend(meetingId, {
        content: localNote.content,
        updatedAt: localNote.updatedAt,
      });

      if (pushResult.kind === "unsupported") {
        return meetingNotesStore.save(meetingId, {
          content: localNote.content,
          updatedAt: localNote.updatedAt,
          lastSyncedAt: localNote.lastSyncedAt,
          remoteSupported: false,
          syncState: "local_only",
        });
      }

      if (pushResult.kind === "error") {
        return {
          ...localNote,
          syncState: "error",
        };
      }

      const merged = mergeMeetingNotesByUpdatedAt(localNote, pushResult.value);
      return meetingNotesStore.save(meetingId, {
        content: merged.content,
        updatedAt: merged.updatedAt,
        lastSyncedAt: new Date().toISOString(),
        remoteSupported: true,
        syncState: "synced",
      });
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_SYNC_NOTES,
    async (_, meetingId: string): Promise<MeetingNotes> => {
      const localNote = await meetingNotesStore.get(meetingId);
      const tokens = authService.getTokens();

      if (isOffline() || !tokens?.accessToken) {
        return {
          ...localNote,
          syncState: "pending",
        };
      }

      const remoteResult = await fetchMeetingNotesFromBackend(meetingId);
      if (remoteResult.kind === "unsupported") {
        return meetingNotesStore.save(meetingId, {
          content: localNote.content,
          updatedAt: localNote.updatedAt,
          lastSyncedAt: localNote.lastSyncedAt,
          remoteSupported: false,
          syncState: "local_only",
        });
      }

      if (remoteResult.kind === "error") {
        return {
          ...localNote,
          syncState: "error",
        };
      }

      const localTs = Date.parse(localNote.updatedAt);
      const remoteTs = Date.parse(remoteResult.value.updatedAt);
      const normalizedLocalTs = Number.isNaN(localTs) ? 0 : localTs;
      const normalizedRemoteTs = Number.isNaN(remoteTs) ? 0 : remoteTs;
      const merged = mergeMeetingNotesByUpdatedAt(
        localNote,
        remoteResult.value
      );

      if (normalizedRemoteTs > normalizedLocalTs) {
        return meetingNotesStore.save(meetingId, {
          content: merged.content,
          updatedAt: merged.updatedAt,
          lastSyncedAt: new Date().toISOString(),
          remoteSupported: true,
          syncState: "synced",
        });
      }

      if (normalizedLocalTs > normalizedRemoteTs) {
        const pushResult = await pushMeetingNotesToBackend(meetingId, {
          content: localNote.content,
          updatedAt: localNote.updatedAt,
        });

        if (pushResult.kind === "unsupported") {
          return meetingNotesStore.save(meetingId, {
            content: localNote.content,
            updatedAt: localNote.updatedAt,
            lastSyncedAt: localNote.lastSyncedAt,
            remoteSupported: false,
            syncState: "local_only",
          });
        }

        if (pushResult.kind === "error") {
          return {
            ...localNote,
            syncState: "error",
          };
        }
      }

      return meetingNotesStore.save(meetingId, {
        content: merged.content,
        updatedAt: merged.updatedAt,
        lastSyncedAt: new Date().toISOString(),
        remoteSupported: true,
        syncState: "synced",
      });
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_GET_MESSAGES,
    async (
      _,
      meetingId: string
    ): Promise<{
      messages: Array<{
        role: "user" | "assistant";
        content: string;
        createdAt: string;
      }>;
    } | null> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        // Offline: return empty; renderer serves its persisted cache.
        warnOffline("MEETINGS_GET_MESSAGES");
        return { messages: [] };
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/meetings/${meetingId}/qa/messages`
      );

      if (!response.ok) {
        console.error("[Meetings] Error fetching messages:", response.status);
        throw new Error(`Meeting messages fetch failed: ${response.status}`);
      }

      return (await response.json()) as {
        messages: Array<{
          role: "user" | "assistant";
          content: string;
          createdAt: string;
        }>;
      };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_GET_PREP_REPORT,
    async (
      _,
      request: { meetingId?: string; calendarEventId?: string }
    ): Promise<MeetingPrepReport | null> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        warnOffline("MEETINGS_GET_PREP_REPORT");
        throw new Error("Offline");
      }

      const load = async (url: string): Promise<MeetingPrepReport | null> => {
        const response = await fetchWithAuthRetry(url);
        const body = response.ok
          ? ((await response.json()) as { report?: MeetingPrepReport | null })
          : {};
        return readPrepReportResponse(response.ok, response.status, body);
      };

      if (request.calendarEventId) {
        const byEvent = await load(
          `${serverUrl}/api/calendar/events/${encodeURIComponent(request.calendarEventId)}/prep-report`
        );
        if (byEvent) return byEvent;
      }

      if (request.meetingId) {
        return load(
          `${serverUrl}/api/meetings/${encodeURIComponent(request.meetingId)}/prep-report`
        );
      }

      return null;
    }
  );

  const writePrepReport = async (
    label: string,
    path: string,
    method: "POST" | "PUT",
    body: Record<string, unknown>
  ): Promise<MeetingPrepReport> => {
    ensureOnlineOrThrow(label);
    const response = await fetchWithAuthRetry(
      `${storageService.getResolvedApiUrl()}${path}`,
      {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
    if (!response.ok) {
      const apiError = await parseApiErrorDetails(response);
      throw createTraceableError(apiError.message, {
        ...apiError,
        status: response.status,
      });
    }
    const { report } = (await response.json()) as { report: MeetingPrepReport };
    return report;
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_PREPARE_PREP_REPORT,
    async (
      _,
      request: { calendarEventId: string; regenerate: boolean }
    ): Promise<MeetingPrepReport> =>
      writePrepReport(
        "MEETINGS_PREPARE_PREP_REPORT",
        `/api/calendar/events/${encodeURIComponent(request.calendarEventId)}/prep-report`,
        "POST",
        { regenerate: request.regenerate }
      )
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_ANSWER_PREP_QUESTION,
    async (
      _,
      request: { calendarEventId: string; answer: string }
    ): Promise<MeetingPrepReport> =>
      writePrepReport(
        "MEETINGS_ANSWER_PREP_QUESTION",
        `/api/calendar/events/${encodeURIComponent(request.calendarEventId)}/prep-report/answer`,
        "PUT",
        { answer: request.answer }
      )
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_REGENERATE_SUMMARY,
    async (
      _,
      meetingId: string
    ): Promise<{ success: boolean; summary: string } | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("MEETINGS_REGENERATE_SUMMARY");
        return { success: false, summary: "" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/regenerate-summary`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          console.error(
            "[Meetings] Error regenerating summary:",
            response.status
          );
          return { success: false, summary: "" };
        }

        return (await response.json()) as { success: boolean; summary: string };
      } catch (error) {
        console.error("[Meetings] Error regenerating summary:", error);
        return { success: false, summary: "" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_GET_INTERNAL_SHARES,
    async (_, meetingId: string): Promise<MeetingInternalShareEntry[]> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        // Offline: return empty; renderer serves its persisted cache.
        warnOffline("MEETINGS_GET_INTERNAL_SHARES");
        return [];
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/meetings/${meetingId}/internal-shares`
      );

      if (!response.ok) {
        console.error(
          "[Meetings] Error fetching internal shares:",
          response.status
        );
        throw new Error(
          `Meeting internal shares fetch failed: ${response.status}`
        );
      }

      return (await response.json()) as MeetingInternalShareEntry[];
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_CREATE_INTERNAL_SHARES,
    async (
      _,
      meetingId: string,
      input: CreateMeetingInternalShareInput
    ): Promise<CreateMeetingInternalShareResult> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("No access token");
      }

      ensureOnlineOrThrow("MEETINGS_CREATE_INTERNAL_SHARES");

      const response = await fetch(
        `${serverUrl}/api/meetings/${meetingId}/internal-shares`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        }
      );

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as CreateMeetingInternalShareResult;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETINGS_REVOKE_INTERNAL_SHARE,
    async (
      _,
      meetingId: string,
      input: RevokeMeetingInternalShareInput
    ): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("No access token");
      }

      ensureOnlineOrThrow("MEETINGS_REVOKE_INTERNAL_SHARE");

      const response = await fetch(
        `${serverUrl}/api/meetings/${meetingId}/internal-shares/revoke`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        }
      );

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return { success: true };
    }
  );

  // Q&A handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.QA_STATUS,
    async (_, meetingId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return {
          available: false,
          rateLimitRemaining: 0,
          transcriptAvailable: false,
        };
      }

      if (isOffline()) {
        warnOffline("QA_STATUS");
        return {
          available: false,
          rateLimitRemaining: 0,
          transcriptAvailable: false,
        };
      }

      const qaClient = new QAClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      try {
        return await qaClient.getStatus(meetingId);
      } catch (error) {
        console.error("[QA] Error getting status:", error);
        throw error;
      }
    }
  );

  // Meeting chat streams keep running after the IPC call returns, so the
  // controller stays registered until the stream ends or the user stops it.
  const runQaStream = async (
    sender: Electron.WebContents,
    sessionId: string | undefined,
    logLabel: string,
    start: (
      onEvent: (streamEvent: QAStreamEvent) => void,
      signal: AbortSignal
    ) => Promise<unknown>
  ): Promise<{ success: boolean; error?: string }> => {
    const controller = new AbortController();
    const senderId = sender.id;
    if (sessionId) activeQaRequests.register(senderId, sessionId, controller);
    const complete = () => {
      if (sessionId) {
        activeQaRequests.complete(senderId, sessionId, controller);
      }
    };

    try {
      await start((streamEvent) => {
        if (streamEvent.type === "done" || streamEvent.type === "error") {
          complete();
        }
        if (controller.signal.aborted || sender.isDestroyed()) return;
        sender.send(IPC_CHANNELS.QA_STREAM, { ...streamEvent, sessionId });
      }, controller.signal);
      return { success: true };
    } catch (error) {
      complete();
      if (controller.signal.aborted) return { success: true };
      console.error(logLabel, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.QA_CANCEL,
    (event, sessionId: string) => {
      if (!sessionId) {
        return { success: false, cancelled: false };
      }

      const cancelled = activeQaRequests.cancel(event.sender.id, sessionId);
      return { success: true, cancelled };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.QA_ASK,
    async (
      event,
      meetingId: string,
      request: QARequest,
      sessionId?: string
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("QA_ASK");
        return { success: false, error: "Offline" };
      }

      const qaClient = new QAClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return runQaStream(
        event.sender,
        sessionId,
        "[QA] Error:",
        (onEvent, signal) =>
          qaClient.askQuestion(meetingId, request, onEvent, signal)
      );
    }
  );

  // Q&A handler with file attachments (using data URLs)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.QA_ASK_WITH_FILES,
    async (
      event,
      meetingId: string,
      request: QARequest,
      fileParts: Array<{
        type: "file";
        mediaType: string;
        url: string;
        filename?: string;
      }>,
      sessionId?: string
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("QA_ASK_WITH_FILES");
        return { success: false, error: "Offline" };
      }

      const qaClient = new QAClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return runQaStream(
        event.sender,
        sessionId,
        "[QA] Error with files:",
        (onEvent, signal) =>
          qaClient.askQuestionWithFiles(
            meetingId,
            request,
            fileParts,
            onEvent,
            signal
          )
      );
    }
  );

  // General Chat handler (context-aware AI chat)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CHAT_SEND,
    async (event, request: ChatRequest, sessionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!sessionId) {
        return { success: false, error: "Chat session ID is required" };
      }

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("CHAT_SEND");
        return { success: false, error: "Offline" };
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;
      const controller = new AbortController();
      const senderId = sender.id;
      activeChatRequests.register(senderId, sessionId, controller);
      const cancelWhenDestroyed = () => {
        activeChatRequests.cancelSender(senderId);
      };
      sender.once("destroyed", cancelWhenDestroyed);
      // Browser tool calls run here in main; the event still reaches the UI.
      const clientTools = chatToolBridge.observe(
        request.conversationId ?? sessionId,
        controller.signal,
        () => {
          if (!sender.isDestroyed()) {
            sender.send(IPC_CHANNELS.CHAT_STREAM, {
              type: "keepalive",
              sessionId,
            });
          }
        }
      );

      void chatClient
        .sendMessage(
          chatToolBridge.decorateRequest(request),
          (streamEvent: ChatStreamEvent) => {
            clientTools.onEvent(streamEvent);
            if (sender.isDestroyed()) return;
            sender.send(IPC_CHANNELS.CHAT_STREAM, {
              ...streamEvent,
              sessionId,
            });
          },
          controller.signal
        )
        .catch((error) => {
          if (controller.signal.aborted) return;
          console.error("[Chat] Stream error:", error);
          if (!sender.isDestroyed()) {
            sender.send(IPC_CHANNELS.CHAT_STREAM, {
              type: "error",
              sessionId,
              error: error instanceof Error ? error.message : "Unknown error",
            });
          }
        })
        .finally(() => {
          // Done, error, or abort: the server no longer waits on browser calls.
          clientTools.end();
          sender.removeListener("destroyed", cancelWhenDestroyed);
          activeChatRequests.complete(senderId, sessionId, controller);
        });

      return { success: true };
    }
  );

  // Chat handler with file attachments (using data URLs)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CHAT_SEND_WITH_FILES,
    async (
      event,
      request: ChatRequest,
      fileParts: Array<{
        type: "file";
        mediaType: string;
        url: string;
        filename?: string;
      }>,
      sessionId: string
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!sessionId) {
        return { success: false, error: "Chat session ID is required" };
      }

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("CHAT_SEND_WITH_FILES");
        return { success: false, error: "Offline" };
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;
      const controller = new AbortController();
      const senderId = sender.id;
      activeChatRequests.register(senderId, sessionId, controller);
      const cancelWhenDestroyed = () => {
        activeChatRequests.cancelSender(senderId);
      };
      sender.once("destroyed", cancelWhenDestroyed);
      // Browser tool calls run here in main; the event still reaches the UI.
      const clientTools = chatToolBridge.observe(
        request.conversationId ?? sessionId,
        controller.signal,
        () => {
          if (!sender.isDestroyed()) {
            sender.send(IPC_CHANNELS.CHAT_STREAM, {
              type: "keepalive",
              sessionId,
            });
          }
        }
      );

      // Pass file parts directly to the ChatClient. Startup happens in the
      // background so the renderer remains responsive before response headers.
      void chatClient
        .sendMessageWithFiles(
          chatToolBridge.decorateRequest(request),
          fileParts,
          (streamEvent: ChatStreamEvent) => {
            clientTools.onEvent(streamEvent);
            if (sender.isDestroyed()) return;
            sender.send(IPC_CHANNELS.CHAT_STREAM, {
              ...streamEvent,
              sessionId,
            });
          },
          controller.signal
        )
        .catch((error) => {
          if (controller.signal.aborted) return;
          console.error("[Chat] File stream error:", error);
          if (!sender.isDestroyed()) {
            sender.send(IPC_CHANNELS.CHAT_STREAM, {
              type: "error",
              sessionId,
              error: error instanceof Error ? error.message : "Unknown error",
            });
          }
        })
        .finally(() => {
          // Done, error, or abort: the server no longer waits on browser calls.
          clientTools.end();
          sender.removeListener("destroyed", cancelWhenDestroyed);
          activeChatRequests.complete(senderId, sessionId, controller);
        });

      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CHAT_CANCEL,
    (event, sessionId: string) => {
      if (!sessionId) {
        return { success: false, cancelled: false };
      }

      const cancelled = activeChatRequests.cancel(event.sender.id, sessionId);
      return { success: true, cancelled };
    }
  );

  // Chat confirm action (human-in-the-loop for task create/update/assign)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CHAT_CONFIRM_ACTION,
    async (
      _,
      payload: {
        pendingId: string;
        confirmed: boolean;
        modifications?: Record<string, unknown>;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("CHAT_CONFIRM_ACTION");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetchWithAuthRetry(
          `${serverUrl}/api/chat/confirm-action`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pendingId: payload.pendingId,
              confirmed: payload.confirmed,
              modifications: payload.modifications ?? {},
            }),
          }
        );

        const rawBody = await response.text();
        let data: Record<string, unknown> = {};
        if (rawBody) {
          try {
            const parsed = JSON.parse(rawBody) as unknown;
            if (parsed && typeof parsed === "object") {
              data = parsed as Record<string, unknown>;
            } else {
              data = { message: String(parsed) };
            }
          } catch {
            data = { message: rawBody };
          }
        }

        const extractErrorMessage = (
          body: Record<string, unknown>
        ): string | undefined => {
          if (typeof body.error === "string" && body.error.trim().length > 0) {
            return body.error;
          }
          if (
            typeof body.message === "string" &&
            body.message.trim().length > 0
          ) {
            return body.message;
          }
          if (Array.isArray(body.message)) {
            const msg = body.message
              .filter((m): m is string => typeof m === "string")
              .join("; ");
            if (msg.trim().length > 0) return msg;
          }
          return undefined;
        };

        const extractErrorCode = (
          body: Record<string, unknown>
        ): string | undefined => {
          const candidate =
            typeof body.errorCode === "string"
              ? body.errorCode
              : typeof body.code === "string"
                ? body.code
                : typeof body.reason === "string"
                  ? body.reason
                  : undefined;
          return candidate?.trim() || undefined;
        };

        if (!response.ok) {
          console.error(
            "[Chat] Confirm action HTTP error:",
            response.status,
            rawBody
          );
          const parsedError = extractErrorMessage(data);
          return {
            success: false,
            error:
              parsedError ?? `Failed to confirm action (${response.status})`,
            result: data,
          };
        }

        const executionError = extractErrorMessage(data);
        const executionErrorCode = extractErrorCode(data);

        if (
          (data.type === "task_executed" ||
            data.type === "bulk_task_executed") &&
          executionError
        ) {
          let taskError = executionError;

          if (
            !executionErrorCode &&
            /failed to (create|update|assign)/i.test(taskError)
          ) {
            try {
              const linearStatusResponse = await fetchWithAuthRetry(
                `${serverUrl}/api/linear/status`,
                { method: "GET" }
              );
              const linearStatusRaw = await linearStatusResponse.text();
              let linearStatus: Record<string, unknown> = {};
              try {
                linearStatus = linearStatusRaw
                  ? (JSON.parse(linearStatusRaw) as Record<string, unknown>)
                  : {};
              } catch {
                linearStatus = {};
              }

              const teamMembersResponse = await fetchWithAuthRetry(
                `${serverUrl}/api/linear/team-members`,
                { method: "GET" }
              );

              if (!teamMembersResponse.ok) {
                const teamMembersRaw = await teamMembersResponse.text();
                const statusNote =
                  linearStatus.connected === true && linearStatus.teamId
                    ? "Gateway sees Linear connected with a default team, but task-service rejected the request."
                    : "Linear is not fully configured.";
                taskError =
                  `${statusNote} ` +
                  `Team-members check failed (${teamMembersResponse.status}). ` +
                  "Reconnect Linear in Settings > Connectors and try again.";
                console.error(
                  "[Chat] Linear diagnostics failed:",
                  teamMembersResponse.status,
                  teamMembersRaw
                );
              }
            } catch (diagnosticError) {
              console.error(
                "[Chat] Failed to run Linear diagnostics for confirm-action:",
                diagnosticError
              );
            }
          }

          return {
            success: false,
            error: taskError,
            result: {
              ...data,
              ...(executionErrorCode ? { errorCode: executionErrorCode } : {}),
            },
          };
        }

        return { success: true, result: data };
      } catch (error) {
        console.error("[Chat] Confirm action error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.HOME_CHAT_SESSIONS_LIST,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("HOME_CHAT_SESSIONS_LIST");
        return { sessions: [], meetingChats: [] };
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return await chatClient.listHomeSessions();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.HOME_CHAT_SESSION_MESSAGES,
    async (_, sessionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("HOME_CHAT_SESSION_MESSAGES");
        return { sessionId, messages: [] };
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return await chatClient.getHomeSessionMessages(sessionId);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.HOME_CHAT_SESSION_SYNC,
    async (_, sessionId: string, messages: HomeChatSyncMessage[]) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("HOME_CHAT_SESSION_SYNC");
        return;
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      await chatClient.syncHomeSession(sessionId, messages);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.HOME_CHAT_SESSION_DELETE,
    async (_, sessionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("HOME_CHAT_SESSION_DELETE");
        throw new Error("Offline");
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      await chatClient.deleteHomeSession(sessionId);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.HOME_CHAT_SESSION_RENAME,
    async (_, sessionId: string, title: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("HOME_CHAT_SESSION_RENAME");
        throw new Error("Offline");
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      await chatClient.renameHomeSession(sessionId, title);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_CHAT_DELETE,
    async (_, meetingId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("MEETING_CHAT_DELETE");
        throw new Error("Offline");
      }

      const chatClient = new ChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      await chatClient.deleteMeetingChat(meetingId);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.DAILY_BRIEFING_GET,
    async (): Promise<DailyBriefingResponse | null> => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("DAILY_BRIEFING_GET");
        return null;
      }

      const serverUrl = storageService.getResolvedApiUrl();
      const response = await fetch(`${serverUrl}/api/insights/daily-briefing`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          "X-Collabute-Timezone":
            Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          "X-Collabute-UI-Layout": "bento-grid",
        },
      });

      if (response.status === 204 || response.status === 403) {
        return null;
      }

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as DailyBriefingResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.PROACTIVE_DECK_GET,
    async (
      _,
      options?: { refreshReason?: "calendar_check" | "manual" }
    ): Promise<ProactiveDeckResponse | null> => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("PROACTIVE_DECK_GET");
        return null;
      }

      const serverUrl = storageService.getResolvedApiUrl();
      const params = new URLSearchParams();
      if (options?.refreshReason) {
        params.set("refreshReason", options.refreshReason);
      }
      const query = params.toString();
      const response = await fetch(
        `${serverUrl}/api/insights/proactive-deck${query ? `?${query}` : ""}`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "X-Collabute-Timezone":
              Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            "X-Collabute-UI-Layout": "mixed-list",
          },
        }
      );

      if (response.status === 204 || response.status === 403) {
        return null;
      }

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as ProactiveDeckResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BLOCKER_ESCALATION_PREPARE,
    async (_, body: BlockerEscalationPrepareRequest) => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("BLOCKER_ESCALATION_PREPARE");
        throw new Error("Offline");
      }

      const serverUrl = storageService.getResolvedApiUrl();
      const response = await fetch(
        `${serverUrl}/api/insights/blocker-escalation/prepare`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as BlockerEscalationPrepareResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BLOCKER_ESCALATION_SLACK_DRAFT,
    async (
      _,
      payload: { sessionId: string; body: BlockerEscalationSlackDraftRequest }
    ) => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("BLOCKER_ESCALATION_SLACK_DRAFT");
        throw new Error("Offline");
      }

      const serverUrl = storageService.getResolvedApiUrl();
      const response = await fetch(
        `${serverUrl}/api/insights/blocker-escalation/${payload.sessionId}/slack-draft`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload.body),
        }
      );

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as BlockerEscalationSlackDraftResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MORNING_BRIEFING_GET,
    async (): Promise<MorningBriefingResponse | null> => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("MORNING_BRIEFING_GET");
        return null;
      }

      const serverUrl = storageService.getResolvedApiUrl();
      const response = await fetch(
        `${serverUrl}/api/insights/morning-briefing`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "X-Collabute-Timezone":
              Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            "X-Collabute-UI-Layout": "bento-grid",
          },
        }
      );

      if (response.status === 403) {
        return null;
      }

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as MorningBriefingResponse;
    }
  );

  // Task AI Insight handler
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_CHAT_INSIGHT,
    async (_, taskId: string, providerType: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("TASK_CHAT_INSIGHT");
        throw new Error("Offline");
      }

      const taskChatClient = new TaskChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return await taskChatClient.getInsight(taskId, providerType);
    }
  );

  // Task AI Chat messages handler
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_CHAT_MESSAGES,
    async (_, taskId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("TASK_CHAT_MESSAGES");
        return [];
      }

      const taskChatClient = new TaskChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return await taskChatClient.getMessages(taskId);
    }
  );

  // Task AI Chat stream handler
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_CHAT_SEND,
    async (event, request: TaskChatRequest, sessionId?: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TASK_CHAT_SEND");
        return { success: false, error: "Offline" };
      }

      const taskChatClient = new TaskChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;

      try {
        await taskChatClient.sendMessage(
          request,
          (streamEvent: TaskChatStreamEvent) => {
            sender.send(IPC_CHANNELS.TASK_CHAT_STREAM, {
              ...streamEvent,
              sessionId,
            });
          }
        );
        return { success: true };
      } catch (error) {
        console.error("[TaskChat] Error:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  // Task AI Chat confirm action
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_CHAT_CONFIRM_ACTION,
    async (
      _,
      payload: {
        pendingId: string;
        confirmed: boolean;
        modifications?: Record<string, unknown>;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      let tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TASK_CHAT_CONFIRM_ACTION");
        return { success: false, error: "Offline" };
      }

      for (let attempt = 0; attempt < 2; attempt++) {
        const client = new TaskChatClient({
          baseUrl: serverUrl,
          token: tokens!.accessToken,
        });

        try {
          const result = await client.confirmAction(payload);
          if (
            !result.success &&
            result.error?.includes("401") &&
            attempt === 0
          ) {
            const refreshed = await authService.refreshSession();
            if (refreshed) {
              tokens = authService.getTokens();
              if (tokens?.accessToken) continue;
            }
          }
          return result;
        } catch (error) {
          if (attempt === 0) {
            const refreshed = await authService.refreshSession();
            if (refreshed) {
              tokens = authService.getTokens();
              if (tokens?.accessToken) continue;
            }
          }
          console.error("[TaskChat] Confirm action error:", error);
          return {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          };
        }
      }

      return { success: false, error: "Authentication failed" };
    }
  );

  // Task List AI Chat handlers (task-list-level co-pilot)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_LIST_CHAT_MESSAGES,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("TASK_LIST_CHAT_MESSAGES");
        return [];
      }

      const client = new TaskListChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });

      return await client.getMessages();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_LIST_CHAT_SEND,
    async (event, request: TaskListChatRequest, sessionId?: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TASK_LIST_CHAT_SEND");
        return { success: false, error: "Offline" };
      }

      const client = new TaskListChatClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const sender = event.sender;

      try {
        await client.sendMessage(
          request,
          (streamEvent: TaskListChatStreamEvent) => {
            sender.send(IPC_CHANNELS.TASK_LIST_CHAT_STREAM, {
              ...streamEvent,
              sessionId,
            });
          }
        );
        return { success: true };
      } catch (error) {
        const errorMsg =
          error instanceof Error
            ? error.message
            : typeof error === "string"
              ? error
              : "Unknown error";
        console.error("[TaskListChat] Error:", errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Task List AI Chat confirm action
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TASK_LIST_CHAT_CONFIRM_ACTION,
    async (
      _,
      payload: {
        pendingId: string;
        confirmed: boolean;
        modifications?: Record<string, unknown>;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      let tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TASK_LIST_CHAT_CONFIRM_ACTION");
        return { success: false, error: "Offline" };
      }

      for (let attempt = 0; attempt < 2; attempt++) {
        const client = new TaskListChatClient({
          baseUrl: serverUrl,
          token: tokens!.accessToken,
        });

        try {
          const result = await client.confirmAction(payload);
          if (
            !result.success &&
            result.error?.includes("401") &&
            attempt === 0
          ) {
            const refreshed = await authService.refreshSession();
            if (refreshed) {
              tokens = authService.getTokens();
              if (tokens?.accessToken) continue;
            }
          }
          return result;
        } catch (error) {
          if (attempt === 0) {
            const refreshed = await authService.refreshSession();
            if (refreshed) {
              tokens = authService.getTokens();
              if (tokens?.accessToken) continue;
            }
          }
          console.error("[TaskListChat] Confirm action error:", error);
          return {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          };
        }
      }

      return { success: false, error: "Authentication failed" };
    }
  );

  // Integration handlers (deprecated - use Pipes widget)
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INTEGRATION_CONNECT,
    async (_, provider: IntegrationProvider) => {
      if (provider === "google-calendar") {
        return {
          success: false,
          error: "Google Calendar is now managed via Settings > Connectors",
        };
      }
      return { success: false, error: `Unknown provider: ${provider}` };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INTEGRATION_DISCONNECT,
    async (_, provider: IntegrationProvider) => {
      if (provider === "google-calendar") {
        return {
          success: false,
          error: "Google Calendar is now managed via Settings > Connectors",
        };
      }
      return { success: false, error: `Unknown provider: ${provider}` };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INTEGRATION_STATUS,
    async (_, provider: IntegrationProvider) => {
      if (provider === "google-calendar") {
        return {
          connected: false,
          email: null,
          scopes: [],
          lastSyncedAt: null,
          error: null,
        };
      }
      return {
        connected: false,
        email: null,
        scopes: [],
        lastSyncedAt: null,
        error: `Unknown provider: ${provider}`,
      };
    }
  );

  // Calendar event handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CALENDAR_EVENTS,
    async (_, hoursAhead?: number) => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        // Offline: return empty; renderer serves its persisted cache.
        warnOffline("CALENDAR_EVENTS");
        return [];
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/calendar/events?hoursAhead=${hoursAhead ?? 24}`
      );

      if (!response.ok) {
        console.error("[Calendar] Error fetching events:", response.status);
        throw new Error(`Calendar events fetch failed: ${response.status}`);
      }

      const data = (await response.json()) as { events: unknown[] };
      return data.events ?? [];
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CALENDAR_DISMISS_EVENT,
    async (_, eventId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("CALENDAR_DISMISS_EVENT");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/calendar/events/${eventId}/dismiss`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );
        return { success: response.ok };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Calendar] Error dismissing event:", message);
        return { success: false, error: message };
      }
    }
  );

  // Notification handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.NOTIFICATION_SETTINGS_GET,
    async () => {
      return await notificationService.getSettings();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.NOTIFICATION_SETTINGS_SET,
    async (_, settings: Partial<NotificationSettings>) => {
      return await notificationService.setSettings(settings);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.NOTIFICATION_SHOW,
    async (_, title: string, body: string, options?: { silent?: boolean }) => {
      notificationService.showNotification(title, body, options);
      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.NOTIFICATION_PREFERENCES_GET,
    async (): Promise<NotificationPreferencesResponse> => {
      ensureOnlineOrThrow("NOTIFICATION_PREFERENCES_GET");
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      const response = await fetch(
        `${serverUrl}/api/notification-preferences`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as NotificationPreferencesResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.NOTIFICATION_PREFERENCES_UPDATE,
    async (
      _,
      input: UpdateNotificationPreferencesInput
    ): Promise<NotificationPreferencesResponse> => {
      ensureOnlineOrThrow("NOTIFICATION_PREFERENCES_UPDATE");
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      const response = await fetch(
        `${serverUrl}/api/notification-preferences`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(input),
        }
      );

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as NotificationPreferencesResponse;
    }
  );

  // Widget token handler
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.WIDGET_TOKEN, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return {
        success: false,
        error: "Not authenticated",
        code: "NOT_AUTHENTICATED",
      };
    }

    if (isOffline()) {
      warnOffline("WIDGET_TOKEN");
      return {
        success: false,
        error: "Offline",
        code: "NETWORK_ERROR",
      };
    }

    try {
      const response = await fetch(`${serverUrl}/api/widgets/token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Gateway error: ${response.status}`,
          code: "GATEWAY_ERROR",
        };
      }

      const data = (await response.json()) as {
        token?: string;
        organizationId?: string;
        error?: string;
        code?: string;
        message?: string;
      };

      if (data.error || data.code) {
        return {
          success: false,
          error: data.message ?? data.error ?? "Unknown error",
          code: data.code ?? "UNKNOWN",
        };
      }

      if (!data.token) {
        return { success: false, error: "No token received", code: "NO_TOKEN" };
      }

      return {
        success: true,
        token: data.token,
        organizationId: data.organizationId,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("[Widget] Error fetching token:", message);
      return { success: false, error: message, code: "NETWORK_ERROR" };
    }
  });

  // Folders handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_LIST,
    async (): Promise<Folder[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("FOLDERS_LIST");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/folders`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          console.error("[Folders] Error fetching list:", response.status);
          return [];
        }

        const data = (await response.json()) as { folders: Folder[] };
        return data.folders ?? [];
      } catch (error) {
        console.error("[Folders] Error fetching list:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_CREATE,
    async (_, data: CreateFolderRequest): Promise<Folder | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("FOLDERS_CREATE");

      try {
        const response = await fetch(`${serverUrl}/api/folders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        return (await response.json()) as Folder;
      } catch (error) {
        console.error("[Folders] Error creating folder:", error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_UPDATE,
    async (
      _,
      folderId: string,
      data: UpdateFolderRequest
    ): Promise<Folder | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("FOLDERS_UPDATE");

      try {
        const response = await fetch(`${serverUrl}/api/folders/${folderId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        return (await response.json()) as Folder;
      } catch (error) {
        console.error("[Folders] Error updating folder:", error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_DELETE,
    async (_, folderId: string): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("FOLDERS_DELETE");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/folders/${folderId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        return { success: response.ok || response.status === 204 };
      } catch (error) {
        console.error("[Folders] Error deleting folder:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_REORDER,
    async (_, folderIds: string[]): Promise<Folder[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("FOLDERS_REORDER");

      try {
        const response = await fetch(`${serverUrl}/api/folders/order`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify({ folderIds }),
        });

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        const data = (await response.json()) as { folders: Folder[] };
        return data.folders ?? [];
      } catch (error) {
        console.error("[Folders] Error reordering folders:", error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_SHOW_CONTEXT_MENU,
    async (event, options: { pinned: boolean }) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      return await new Promise<FolderContextMenuAction>((resolve) => {
        let settled = false;
        const finish = (action: FolderContextMenuAction) => {
          if (settled) return;
          settled = true;
          resolve(action);
        };

        const menu = Menu.buildFromTemplate([
          { label: tMain("Edit Folder…"), click: () => finish("edit") },
          {
            label: options?.pinned
              ? tMain("Unpin Folder")
              : tMain("Pin Folder"),
            click: () => finish(options?.pinned ? "unpin" : "pin"),
          },
          { type: "separator" },
          { label: tMain("Delete Folder…"), click: () => finish("delete") },
        ]);

        // The close callback can run before the picked item's click does,
        // so give the click a moment to land first.
        menu.popup({
          window: window ?? undefined,
          callback: () => setTimeout(() => finish("none"), 100),
        });
      });
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_ADD_ITEMS,
    async (
      _,
      folderId: string,
      items: FolderItem[]
    ): Promise<{ added: number }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("FOLDERS_ADD_ITEMS");

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/${folderId}/items`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ items }),
          }
        );

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          throw new Error(errorData.message ?? `Error: ${response.status}`);
        }

        return (await response.json()) as { added: number };
      } catch (error) {
        console.error("[Folders] Error adding items:", error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_REMOVE_ITEM,
    async (
      _,
      folderId: string,
      itemType: FolderItemType,
      itemId: string
    ): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("FOLDERS_REMOVE_ITEM");
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/${folderId}/items/${itemId}?type=${itemType}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok || response.status === 204 };
      } catch (error) {
        console.error("[Folders] Error removing item:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_GET_ITEM_FOLDERS,
    async (_, itemType: FolderItemType, itemId: string): Promise<string[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("FOLDERS_GET_ITEM_FOLDERS");
        return [];
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/items/${itemType}/${itemId}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          console.error(
            "[Folders] Error fetching item folders:",
            response.status
          );
          return [];
        }

        const data = (await response.json()) as { folderIds: string[] };
        return data.folderIds ?? [];
      } catch (error) {
        console.error("[Folders] Error fetching item folders:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FOLDERS_GET_ITEMS,
    async (_, folderId: string): Promise<GetFolderItemsResponse | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("FOLDERS_GET_ITEMS");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/folders/${folderId}/items`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          console.error(
            "[Folders] Error fetching folder items:",
            response.status
          );
          return null;
        }

        return (await response.json()) as GetFolderItemsResponse;
      } catch (error) {
        console.error("[Folders] Error fetching folder items:", error);
        return null;
      }
    }
  );

  // Google Calendar OAuth handlers
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GOOGLE_CALENDAR_CONNECT,
    async (): Promise<GoogleCalendarConnectResult> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("GOOGLE_CALENDAR_CONNECT");
        return { success: false, error: "Offline" };
      }

      const oauthServer = new OAuthCallbackServer({ provider: "google" });

      try {
        // Start local callback server
        const redirectUri = await oauthServer.start();
        console.log("[GoogleCalendar] Started callback server:", redirectUri);

        // Get OAuth URL from gateway with our local redirect
        const authUrlResponse = await fetch(
          `${serverUrl}/api/google-oauth/auth-url`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ redirectUri }),
          }
        );

        if (!authUrlResponse.ok) {
          const errorMessage = await getResponseErrorMessage(
            authUrlResponse,
            `Error: ${authUrlResponse.status}`
          );
          oauthServer.stop();
          return {
            success: false,
            error: errorMessage,
          };
        }

        const authUrlData = (await authUrlResponse.json()) as {
          url: string;
          state?: string;
        };

        // Open OAuth URL in system browser
        if (!(await safeOpenExternal(authUrlData.url))) {
          oauthServer.stop();
          return { success: false, error: "Blocked unsafe OAuth URL" };
        }

        // Wait for callback (with 5 minute timeout)
        const callbackResult = await oauthServer.waitForCallback(5 * 60 * 1000);
        console.log("[GoogleCalendar] Received callback with code");

        // Reject mismatched state to prevent cross-flow code injection on the
        // loopback port (CSRF). Only enforced when the gateway returned a state.
        if (authUrlData.state && callbackResult.state !== authUrlData.state) {
          oauthServer.stop();
          return { success: false, error: "OAuth state mismatch" };
        }

        // Exchange code for tokens via gateway
        const callbackResponse = await fetch(
          `${serverUrl}/api/google-oauth/callback`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({
              code: callbackResult.code,
              redirectUri,
            }),
          }
        );

        if (!callbackResponse.ok) {
          const errorText = await callbackResponse.text();
          console.error("[GoogleCalendar] Callback error:", errorText);
          return { success: false, error: `Failed to exchange code` };
        }

        const result = (await callbackResponse.json()) as {
          success: boolean;
          email?: string;
          error?: string;
        };

        if (result.success) {
          // Notify renderer of successful connection
          const mainWindow = BrowserWindow.getAllWindows()[0];
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK, {
              success: true,
              email: result.email,
            });
          }

          // Kick off an initial sync in the background so UI confirmation is not blocked.
          void fetch(`${serverUrl}/api/calendar/sync`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }).catch((syncError) => {
            console.warn(
              "[GoogleCalendar] Initial sync after connect failed:",
              syncError
            );
          });

          return { success: true, email: result.email };
        }

        return { success: false, error: result.error ?? "Unknown error" };
      } catch (error) {
        oauthServer.stop();
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[GoogleCalendar] Error during OAuth:", message);

        // Notify renderer of failure
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK, {
            success: false,
            error: message,
          });
        }

        return { success: false, error: message };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GOOGLE_CALENDAR_STATUS,
    async (): Promise<GoogleCalendarStatus> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { connected: false };
      }

      if (isOffline()) {
        warnOffline("GOOGLE_CALENDAR_STATUS");
        return { connected: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/google-oauth/status`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return { connected: false };
        }

        return (await response.json()) as GoogleCalendarStatus;
      } catch (error) {
        console.error("[GoogleCalendar] Error getting status:", error);
        return { connected: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GOOGLE_CALENDAR_DISCONNECT,
    async (): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("GOOGLE_CALENDAR_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/google-oauth/disconnect`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok };
      } catch (error) {
        console.error("[GoogleCalendar] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.OUTLOOK_CALENDAR_CONNECT,
    async (): Promise<OutlookCalendarConnectResult> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("OUTLOOK_CALENDAR_CONNECT");
        return { success: false, error: "Offline" };
      }

      try {
        // Generate a state nonce and embed it in the completion deep link so it
        // round-trips back to handleOutlookOAuthComplete for CSRF validation.
        const state = createOAuthState("outlook");
        const returnUri = `${deepLinkUrl(
          "integrations/outlook/complete"
        )}?state=${encodeURIComponent(state)}`;

        const authUrlResponse = await fetch(
          `${serverUrl}/api/microsoft-oauth/auth-url`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({
              returnUri,
            }),
          }
        );

        if (!authUrlResponse.ok) {
          const errorMessage = await getResponseErrorMessage(
            authUrlResponse,
            `Error: ${authUrlResponse.status}`
          );
          return {
            success: false,
            error: errorMessage,
          };
        }

        const authUrlData = (await authUrlResponse.json()) as {
          url: string;
          state?: string;
        };
        if (!(await safeOpenExternal(authUrlData.url))) {
          return { success: false, error: "Blocked unsafe OAuth URL" };
        }

        return { success: true, pending: true };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[OutlookCalendar] Error during OAuth:", message);

        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.OUTLOOK_CALENDAR_CALLBACK, {
            success: false,
            error: message,
          });
        }

        return { success: false, error: message };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.OUTLOOK_CALENDAR_STATUS,
    async (): Promise<OutlookCalendarStatus> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { connected: false };
      }

      if (isOffline()) {
        warnOffline("OUTLOOK_CALENDAR_STATUS");
        return { connected: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/microsoft-oauth/status`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return { connected: false };
        }

        return (await response.json()) as OutlookCalendarStatus;
      } catch (error) {
        console.error("[OutlookCalendar] Error getting status:", error);
        return { connected: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.OUTLOOK_CALENDAR_DISCONNECT,
    async (): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("OUTLOOK_CALENDAR_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/microsoft-oauth/disconnect`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok };
      } catch (error) {
        console.error("[OutlookCalendar] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  // ============================================
  // Inbox handlers (user notifications)
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INBOX_LIST,
    async (
      _,
      options?: { unreadOnly?: boolean; limit?: number; offset?: number }
    ): Promise<InboxNotification[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("INBOX_LIST");
        return [];
      }

      try {
        const params = new URLSearchParams();
        if (options?.unreadOnly) params.set("unreadOnly", "true");
        if (options?.limit) params.set("limit", options.limit.toString());
        if (options?.offset) params.set("offset", options.offset.toString());

        const response = await fetch(
          `${serverUrl}/api/inbox?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          console.error("[Inbox] Error fetching list:", response.status);
          return [];
        }

        const data = (await response.json()) as InboxListResponse;
        return data.notifications ?? [];
      } catch (error) {
        console.error("[Inbox] Error fetching list:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INBOX_UNREAD_COUNT,
    async (): Promise<number> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return 0;
      }

      if (isOffline()) {
        warnOffline("INBOX_UNREAD_COUNT");
        return 0;
      }

      try {
        const response = await fetch(`${serverUrl}/api/inbox/unread-count`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return 0;
        }

        const data = (await response.json()) as InboxUnreadCountResponse;
        return data.count ?? 0;
      } catch (error) {
        console.error("[Inbox] Error fetching unread count:", error);
        return 0;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INBOX_MARK_READ,
    async (_, notificationIds: string[]): Promise<{ updated: number }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { updated: 0 };
      }

      if (isOffline()) {
        warnOffline("INBOX_MARK_READ");
        return { updated: 0 };
      }

      try {
        const response = await fetch(`${serverUrl}/api/inbox/mark-read`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify({ notificationIds }),
        });

        if (!response.ok) {
          return { updated: 0 };
        }

        return (await response.json()) as { updated: number };
      } catch (error) {
        console.error("[Inbox] Error marking as read:", error);
        return { updated: 0 };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INBOX_MARK_ALL_READ,
    async (): Promise<{ updated: number }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { updated: 0 };
      }

      if (isOffline()) {
        warnOffline("INBOX_MARK_ALL_READ");
        return { updated: 0 };
      }

      try {
        const response = await fetch(`${serverUrl}/api/inbox/mark-all-read`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return { updated: 0 };
        }

        return (await response.json()) as { updated: number };
      } catch (error) {
        console.error("[Inbox] Error marking all as read:", error);
        return { updated: 0 };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INBOX_DELETE,
    async (_, notificationId: string): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("INBOX_DELETE");
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/inbox/${notificationId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok || response.status === 204 };
      } catch (error) {
        console.error("[Inbox] Error deleting notification:", error);
        return { success: false };
      }
    }
  );

  // ============================================
  // Schedules / Automations handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_LIST,
    async (): Promise<SchedulesListResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { schedules: [] };
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_LIST");
        return { schedules: [] };
      }

      const response = await fetchWithAuthRetry(`${serverUrl}/api/schedules`);
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          body || `Failed to list schedules (${response.status})`
        );
      }

      const data = (await response.json()) as SchedulesListResponse;
      return { schedules: data.schedules ?? [] };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_GET,
    async (_, scheduleId: string): Promise<Schedule> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_GET");
        throw new Error("Offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/schedules/${encodeURIComponent(scheduleId)}`
      );
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(body || `Failed to get schedule (${response.status})`);
      }

      return (await response.json()) as Schedule;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_CREATE,
    async (_, input: CreateScheduleInput): Promise<Schedule> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_CREATE");
        throw new Error("Offline");
      }

      const response = await fetchWithAuthRetry(`${serverUrl}/api/schedules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          body || `Failed to create schedule (${response.status})`
        );
      }

      return (await response.json()) as Schedule;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_UPDATE,
    async (
      _,
      scheduleId: string,
      input: UpdateScheduleInput
    ): Promise<Schedule> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_UPDATE");
        throw new Error("Offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/schedules/${encodeURIComponent(scheduleId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }
      );
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          body || `Failed to update schedule (${response.status})`
        );
      }

      return (await response.json()) as Schedule;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_DELETE,
    async (_, scheduleId: string): Promise<void> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_DELETE");
        throw new Error("Offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/schedules/${encodeURIComponent(scheduleId)}`,
        { method: "DELETE" }
      );
      if (!response.ok && response.status !== 204) {
        const body = await response.text().catch(() => "");
        throw new Error(
          body || `Failed to delete schedule (${response.status})`
        );
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_LIST_RUNS,
    async (_, scheduleId: string): Promise<ScheduleRunsListResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { runs: [] };
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_LIST_RUNS");
        return { runs: [] };
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/schedules/${encodeURIComponent(scheduleId)}/runs`
      );
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          body || `Failed to list schedule runs (${response.status})`
        );
      }

      const data = (await response.json()) as ScheduleRunsListResponse;
      return { runs: data.runs ?? [] };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_RUN_NOW,
    async (_, scheduleId: string): Promise<ScheduleRunNowResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_RUN_NOW");
        throw new Error("Offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/schedules/${encodeURIComponent(scheduleId)}/run`,
        { method: "POST" }
      );
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(body || `Failed to run schedule (${response.status})`);
      }

      return (await response.json()) as ScheduleRunNowResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SCHEDULES_CANCEL_RUN,
    async (_, scheduleId: string, runId: string): Promise<void> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SCHEDULES_CANCEL_RUN");
        throw new Error("Offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/schedules/${encodeURIComponent(scheduleId)}/runs/${encodeURIComponent(runId)}`,
        { method: "DELETE" }
      );
      if (!response.ok && response.status !== 204) {
        const body = await response.text().catch(() => "");
        throw new Error(
          body || `Failed to cancel schedule run (${response.status})`
        );
      }
    }
  );

  // ============================================
  // Suggestions handlers (AI task suggestions)
  // ============================================

  const PLACEHOLDER_TEXT_VALUES = new Set(["<unknown>", "unknown", "n/a"]);

  const normalizeDisplayText = (
    value: string | null | undefined
  ): string | undefined => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    if (PLACEHOLDER_TEXT_VALUES.has(trimmed.toLowerCase())) return undefined;
    return trimmed;
  };

  const normalizeSuggestion = (
    suggestion: TaskSuggestionWire
  ): TaskSuggestion => {
    const {
      confidence: _confidence,
      confidenceFactors: _confidenceFactors,
      ...suggestionWithoutConfidence
    } = suggestion;
    const inferredLabels =
      suggestion.inferredLabels
        ?.map((label) => {
          const normalizedValue = normalizeDisplayText(label.value);
          if (!normalizedValue) return null;
          return { type: label.type, value: normalizedValue };
        })
        .filter((label): label is NonNullable<typeof label> =>
          Boolean(label)
        ) ?? undefined;

    return {
      ...suggestionWithoutConfidence,
      suggestedAssigneeName: normalizeDisplayText(
        suggestion.suggestedAssigneeName
      ),
      inferredLabels: inferredLabels?.length ? inferredLabels : undefined,
    };
  };

  const normalizeSuggestions = (
    suggestions: TaskSuggestionWire[]
  ): TaskSuggestion[] => suggestions.map(normalizeSuggestion);

  const unwrapSuggestionResponse = (
    data: unknown
  ): TaskSuggestionWire | null => {
    if (!data || typeof data !== "object") {
      return null;
    }

    if ("suggestion" in data) {
      return (
        (data as { suggestion?: TaskSuggestionWire | null }).suggestion ?? null
      );
    }

    return data as TaskSuggestionWire;
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_LIST,
    async (
      _,
      options?: { status?: SuggestionStatus; meetingId?: string }
    ): Promise<TaskSuggestion[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_LIST");
        return [];
      }

      try {
        const params = new URLSearchParams();
        if (options?.status) params.set("status", options.status);
        if (options?.meetingId) params.set("meetingId", options.meetingId);

        const response = await fetch(
          `${serverUrl}/api/suggestions?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          console.error("[Suggestions] Error response:", await response.text());
          return [];
        }

        const data = (await response.json()) as SuggestionsListResponse;
        return normalizeSuggestions(
          (data.suggestions ?? []) as TaskSuggestionWire[]
        );
      } catch (error) {
        console.error("[Suggestions] Error fetching list:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_PENDING_COUNT,
    async (): Promise<number> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return 0;
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_PENDING_COUNT");
        return 0;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/suggestions/pending-count`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return 0;
        }

        const data = (await response.json()) as SuggestionsPendingCountResponse;
        return data.count ?? 0;
      } catch (error) {
        console.error("[Suggestions] Error fetching pending count:", error);
        return 0;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_PENDING_COUNTS_BY_MEETING,
    async (): Promise<PendingSuggestionCountsByMeeting> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_PENDING_COUNTS_BY_MEETING");
        throw new Error("Offline");
      }

      return collectPendingSuggestionCountsByMeeting(
        async ({ limit, offset }) => {
          const params = new URLSearchParams({
            status: "PENDING",
            limit: limit.toString(),
            offset: offset.toString(),
          });
          const response = await fetchWithAuthRetry(
            `${serverUrl}/api/suggestions?${params.toString()}`
          );

          if (!response.ok) {
            throw new Error(
              `Pending meeting suggestion count fetch failed: ${response.status}`
            );
          }

          const data = (await response.json()) as SuggestionsListResponse;
          return data.suggestions ?? [];
        }
      );
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_APPROVE,
    async (
      _,
      suggestionId: string,
      modifications?: SuggestionModifications
    ): Promise<SuggestionApproveResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { result: { success: false, error: "Not authenticated" } };
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_APPROVE");
        return { result: { success: false, error: "Offline" } };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/suggestions/${suggestionId}/approve`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ modifications }),
          }
        );

        if (!response.ok) {
          return {
            result: {
              success: false,
              error: await parseApiError(response),
            },
          };
        }

        return (await response.json()) as SuggestionApproveResponse;
      } catch (error) {
        console.error("[Suggestions] Error approving:", error);
        return {
          result: {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          },
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_MODIFY,
    async (
      _,
      suggestionId: string,
      request: SuggestionModifyRequest
    ): Promise<SuggestionModifyResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_MODIFY");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/suggestions/${suggestionId}/modify`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify(request),
          }
        );

        if (!response.ok) {
          return { success: false, error: await parseApiError(response) };
        }

        const payload = (await response.json()) as {
          suggestion?: unknown;
          clarification?: {
            type: "assignee_not_in_linear";
            requestedName: string;
            message: string;
          };
        };
        const suggestion = unwrapSuggestionResponse(payload);

        // A clarification (e.g. assignee not in Linear) is a valid success
        // outcome even when no updated suggestion is returned.
        if (!suggestion && !payload.clarification) {
          return { success: false, error: "No updated suggestion returned" };
        }

        return {
          success: true,
          suggestion: suggestion ? normalizeSuggestion(suggestion) : null,
          clarification: payload.clarification,
        };
      } catch (error) {
        console.error("[Suggestions] Error modifying:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_REJECT,
    async (
      _,
      suggestionId: string,
      reason?: string
    ): Promise<{ success: boolean; error?: string }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_REJECT");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/suggestions/${suggestionId}/reject`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify(reason ? { reason } : {}),
          }
        );

        if (!response.ok) {
          return {
            success: false,
            error: await parseApiError(response),
          };
        }

        return { success: true };
      } catch (error) {
        console.error("[Suggestions] Error rejecting:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_GET,
    async (_, suggestionId: string): Promise<TaskSuggestion | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_GET");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/suggestions/${suggestionId}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return null;
        }

        const suggestion = unwrapSuggestionResponse(await response.json());
        if (!suggestion) {
          return null;
        }
        return normalizeSuggestion(suggestion);
      } catch (error) {
        console.error("[Suggestions] Error fetching:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SUGGESTIONS_TRANSFORM,
    async (
      _,
      suggestionId: string,
      targetExternalTaskKey: string
    ): Promise<TaskSuggestion | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("SUGGESTIONS_TRANSFORM");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/suggestions/${suggestionId}/transform`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ targetExternalTaskKey }),
          }
        );

        if (!response.ok) {
          console.error(
            "[Suggestions] Error transforming:",
            await response.text()
          );
          return null;
        }

        const data = await response.json();
        if (!data?.suggestion) {
          return null;
        }
        return normalizeSuggestion(data.suggestion as TaskSuggestionWire);
      } catch (error) {
        console.error("[Suggestions] Error transforming:", error);
        return null;
      }
    }
  );

  // ============================================
  // Smart action layer (meeting action map)
  // ============================================
  // Backend lives in meeting-service: a post-meeting Haiku pass populates
  // the action map; these handlers proxy the gateway. All fail soft so the
  // UI degrades gracefully while the backend endpoints are rolled out.

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_ACTIONS_LIST,
    async (_, meetingId: string): Promise<MeetingActionsResponse> => {
      const empty: MeetingActionsResponse = {
        meetingId,
        actions: [],
        detectedAt: null,
        model: null,
      };
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      if (!tokens?.accessToken || isOffline()) {
        if (isOffline()) warnOffline("MEETING_ACTIONS_LIST");
        return empty;
      }
      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/actions`,
          { headers: { Authorization: `Bearer ${tokens.accessToken}` } }
        );
        if (!response.ok) {
          console.error("[MeetingActions] list error:", await response.text());
          return empty;
        }
        return (await response.json()) as MeetingActionsResponse;
      } catch (error) {
        console.error("[MeetingActions] list error:", error);
        return empty;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_ACTIONS_DETECT_SELECTION,
    async (
      _,
      meetingId: string,
      input: DetectActionSelectionInput
    ): Promise<DetectedAction> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }
      const response = await fetch(
        `${serverUrl}/api/meetings/${meetingId}/actions/detect`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        }
      );
      if (!response.ok) {
        throw new Error(
          `Detection failed: ${response.status} ${await response.text()}`
        );
      }
      return (await response.json()) as DetectedAction;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_ACTIONS_DISPATCH,
    async (
      _,
      meetingId: string,
      action: DetectedAction
    ): Promise<DetectedActionDispatchResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        return {
          success: false,
          status: "PENDING",
          error: "Not authenticated",
        };
      }
      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/actions/${action.id}/dispatch`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ action }),
          }
        );
        if (!response.ok) {
          return {
            success: false,
            status: "PENDING",
            error: await response.text(),
          };
        }
        return (await response.json()) as DetectedActionDispatchResponse;
      } catch (error) {
        return {
          success: false,
          status: "PENDING",
          error: error instanceof Error ? error.message : "Dispatch failed",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_ACTIONS_SET_STATUS,
    async (
      _,
      meetingId: string,
      actionId: string,
      status: DetectedActionStatus
    ): Promise<{ success: boolean; error?: string }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      if (!tokens?.accessToken || isOffline()) {
        if (isOffline()) warnOffline("MEETING_ACTIONS_SET_STATUS");
        return { success: false, error: "Not connected" };
      }
      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/actions/${actionId}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ status }),
          }
        );
        if (!response.ok) {
          const error = await response.text();
          console.error("[MeetingActions] setStatus error:", error);
          return { success: false, error };
        }
        return { success: true };
      } catch (error) {
        console.error("[MeetingActions] setStatus error:", error);
        return {
          success: false,
          error:
            error instanceof Error ? error.message : "Status update failed",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_TRAIL_GET,
    async (_, meetingId: string): Promise<MeetingTrailResponse | null> => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken || isOffline()) return null;
      return fetchMeetingTrail({
        serverUrl: storageService.getResolvedApiUrl(),
        accessToken: tokens.accessToken,
        meetingId,
      });
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_TRAIL_RECORD_SHARE,
    async (
      _,
      meetingId: string,
      share: { channel: "email"; target: string }
    ): Promise<boolean> => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken || isOffline()) return false;
      return recordMeetingShare({
        serverUrl: storageService.getResolvedApiUrl(),
        accessToken: tokens.accessToken,
        meetingId,
        share,
      });
    }
  );

  // ============================================
  // External Tasks handlers (Linear, Jira, etc.)
  // ============================================

  /** Parse external-task API errors and preserve optional machine-readable code. */
  const parseExternalTasksError = (body: string): ExternalTasksApiError => {
    try {
      const parsed = JSON.parse(body) as {
        code?: string;
        message?: string | { code?: string; message?: string };
        error?: { code?: string; message?: string };
      };

      if (typeof parsed.message === "string") {
        return {
          code: (parsed.code ??
            parsed.error?.code) as ExternalTasksApiError["code"],
          message: parsed.message,
        };
      }

      if (parsed.message && typeof parsed.message === "object") {
        return {
          code: (parsed.message.code ??
            parsed.code ??
            parsed.error?.code) as ExternalTasksApiError["code"],
          message: parsed.message.message ?? parsed.error?.message,
        };
      }

      return {
        code: (parsed.code ??
          parsed.error?.code) as ExternalTasksApiError["code"],
        message: parsed.error?.message,
      };
    } catch {
      return {};
    }
  };

  const formatExternalTasksErrorMessage = (
    body: string,
    fallback: string
  ): string => {
    const parsed = parseExternalTasksError(body);
    const message = parsed.message ?? fallback;
    return parsed.code ? `[${parsed.code}] ${message}` : message;
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.EXTERNAL_TASKS_LIST,
    async (
      _,
      options?: {
        status?: string;
        providerType?: TaskProviderType;
        excludeCompleted?: boolean;
        limit?: number;
        offset?: number;
      }
    ): Promise<ExternalTasksListResponse> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { tasks: [], total: 0 };
      }

      if (isOffline()) {
        warnOffline("EXTERNAL_TASKS_LIST");
        return { tasks: [], total: 0 };
      }

      const params = new URLSearchParams();
      if (options?.status) params.set("status", options.status);
      if (options?.providerType)
        params.set("providerType", options.providerType);
      if (options?.excludeCompleted) params.set("excludeCompleted", "true");
      if (options?.limit !== undefined)
        params.set("limit", String(options.limit));
      if (options?.offset !== undefined)
        params.set("offset", String(options.offset));

      const url = `${serverUrl}/api/external-tasks?${params.toString()}`;

      const response = await fetchWithAuthRetry(url);

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        const message = formatExternalTasksErrorMessage(
          errorBody,
          `Failed to fetch tasks (${response.status})`
        );
        console.error("[ExternalTasks] Error response:", message);
        throw new Error(message);
      }

      const data = (await response.json()) as ExternalTasksListResponse;
      return {
        tasks: data.tasks ?? [],
        total: data.total ?? data.tasks?.length ?? 0,
      };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.EXTERNAL_TASKS_GET,
    async (_, taskId: string): Promise<ExternalTask | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("EXTERNAL_TASKS_GET");
        return null;
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/external-tasks/${taskId}`
      );

      if (!response.ok) {
        if (response.status === 404) return null;
        const errorBody = await response.text().catch(() => "");
        const message = formatExternalTasksErrorMessage(
          errorBody,
          `Failed to fetch task (${response.status})`
        );
        throw new Error(message);
      }

      const payload = (await response.json()) as
        | ExternalTask
        | { task?: ExternalTask | null };

      // Backend responses can be either a raw task object or wrapped as { task }.
      if (payload && typeof payload === "object" && "task" in payload) {
        return payload.task ?? null;
      }

      return payload as ExternalTask;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.EXTERNAL_TASKS_SYNC,
    async (
      _,
      options?: { providerType?: string; fullSync?: boolean }
    ): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("EXTERNAL_TASKS_SYNC");
        throw new Error("Cannot sync while offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/external-tasks/sync`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fullSync: options?.fullSync ?? false,
            ...(options?.providerType && {
              providerType: options.providerType,
            }),
          }),
        }
      );

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        const message = formatExternalTasksErrorMessage(
          errorBody,
          `Sync failed (${response.status})`
        );
        console.error("[ExternalTasks] Sync error:", message);
        throw new Error(message);
      }

      const data = await response.json();

      // Backend now returns { status: 'queued' } — treat as success
      if (data?.status === "queued") {
        return { success: true };
      }

      return { success: true };
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.EXTERNAL_TASKS_AUTO_ASSIGN,
    async (_, taskId: string): Promise<AssigneeSuggestion[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("EXTERNAL_TASKS_AUTO_ASSIGN");
        return [];
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/external-tasks/${taskId}/auto-assign`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        const message = formatExternalTasksErrorMessage(
          errorBody,
          `Auto-assign failed (${response.status})`
        );
        console.error("[ExternalTasks] Auto-assign error:", message);
        throw new Error(message);
      }

      const data = (await response.json()) as {
        suggestions?: AssigneeSuggestionWire[];
      };
      return (data.suggestions ?? []).map((suggestion): AssigneeSuggestion => {
        const { confidence: _confidence, ...suggestionWithoutConfidence } =
          suggestion;
        return suggestionWithoutConfidence;
      });
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.EXTERNAL_TASKS_UPDATE,
    async (
      _,
      taskId: string,
      updates: Record<string, unknown>
    ): Promise<ExternalTask | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("EXTERNAL_TASKS_UPDATE");
        throw new Error("Cannot update while offline");
      }

      const response = await fetchWithAuthRetry(
        `${serverUrl}/api/external-tasks/${taskId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(updates),
        }
      );

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        const message = formatExternalTasksErrorMessage(
          errorBody,
          `Failed to update task (${response.status})`
        );
        console.error("[ExternalTasks] Update error:", message);
        throw new Error(message);
      }

      const data = (await response.json()) as { task: ExternalTask };
      return data.task ?? null;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.EXTERNAL_TASKS_SYNC_STATUS,
    async (
      _,
      providerType?: TaskProviderType
    ): Promise<ExternalTaskSyncStatus> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      const emptyStatus = (
        type: TaskProviderType = "LINEAR"
      ): ExternalTaskSyncStatus => ({
        inProgress: false,
        syncStartedAt: null,
        lastSyncedAt: null,
        lastSyncError: null,
        syncEnabled: false,
        providerType: type,
      });

      if (!tokens?.accessToken) {
        return emptyStatus(providerType);
      }

      if (isOffline()) {
        return emptyStatus(providerType);
      }

      try {
        const params = new URLSearchParams();
        if (providerType) params.set("providerType", providerType);
        const query = params.toString();
        const response = await fetchWithAuthRetry(
          `${serverUrl}/api/external-tasks/sync-status${query ? `?${query}` : ""}`
        );

        if (!response.ok) {
          return emptyStatus(providerType);
        }

        return (await response.json()) as ExternalTaskSyncStatus;
      } catch {
        return emptyStatus(providerType);
      }
    }
  );

  const DEFAULT_IMESSAGE_AGENT_SETTINGS: ImessageAgentSettings = {
    meetingPrepEnabled: true,
    followUpsEnabled: true,
    afterMeetingAnnouncementsEnabled: true,
    quietHoursEnabled: false,
    quietHoursStart: "18:00",
    quietHoursEnd: "08:00",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
    tone: "funny",
  };

  const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

  const pick = (record: Record<string, unknown>, keys: string[]): unknown => {
    for (const key of keys) {
      if (record[key] !== undefined) return record[key];
    }
    return undefined;
  };

  const normalizeString = (
    value: unknown,
    fallback: string | null = null
  ): string | null =>
    typeof value === "string" && value.trim().length > 0 ? value : fallback;

  const normalizeBoolean = (value: unknown, fallback: boolean): boolean =>
    typeof value === "boolean" ? value : fallback;

  const normalizeNumber = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;

  const normalizeImessageTone = (value: unknown): ImessageAgentTone =>
    typeof value === "string" &&
    (IMESSAGE_AGENT_TONES as readonly string[]).includes(value)
      ? (value as ImessageAgentTone)
      : DEFAULT_IMESSAGE_AGENT_SETTINGS.tone;

  const normalizeImessageAgentSettings = (
    value: unknown
  ): ImessageAgentSettings => {
    const record = isRecord(value) ? value : {};
    const quietHours = isRecord(pick(record, ["quietHours", "quiet_hours"]))
      ? (pick(record, ["quietHours", "quiet_hours"]) as Record<string, unknown>)
      : {};

    return {
      meetingPrepEnabled: normalizeBoolean(
        pick(record, [
          "meetingPrepEnabled",
          "meetingPrep",
          "meeting_prep_enabled",
          "meeting_prep",
        ]),
        DEFAULT_IMESSAGE_AGENT_SETTINGS.meetingPrepEnabled
      ),
      followUpsEnabled: normalizeBoolean(
        pick(record, [
          "followUpsEnabled",
          "followUps",
          "follow_ups_enabled",
          "follow_ups",
        ]),
        DEFAULT_IMESSAGE_AGENT_SETTINGS.followUpsEnabled
      ),
      afterMeetingAnnouncementsEnabled: normalizeBoolean(
        pick(record, [
          "afterMeetingAnnouncementsEnabled",
          "afterMeetingAnnouncements",
          "after_meeting_announcements_enabled",
          "after_meeting_announcements",
        ]),
        DEFAULT_IMESSAGE_AGENT_SETTINGS.afterMeetingAnnouncementsEnabled
      ),
      quietHoursEnabled: normalizeBoolean(
        pick(record, ["quietHoursEnabled", "quiet_hours_enabled"]) ??
          pick(quietHours, ["enabled"]),
        DEFAULT_IMESSAGE_AGENT_SETTINGS.quietHoursEnabled
      ),
      quietHoursStart:
        normalizeString(
          pick(record, ["quietHoursStart", "quiet_hours_start"]) ??
            pick(quietHours, ["start"]),
          DEFAULT_IMESSAGE_AGENT_SETTINGS.quietHoursStart
        ) ?? DEFAULT_IMESSAGE_AGENT_SETTINGS.quietHoursStart,
      quietHoursEnd:
        normalizeString(
          pick(record, ["quietHoursEnd", "quiet_hours_end"]) ??
            pick(quietHours, ["end"]),
          DEFAULT_IMESSAGE_AGENT_SETTINGS.quietHoursEnd
        ) ?? DEFAULT_IMESSAGE_AGENT_SETTINGS.quietHoursEnd,
      timezone: normalizeString(
        pick(record, ["timezone", "quietHoursTimezone"]) ??
          pick(quietHours, ["timezone"]),
        DEFAULT_IMESSAGE_AGENT_SETTINGS.timezone
      ),
      tone: normalizeImessageTone(pick(record, ["tone", "messageTone"])),
    };
  };

  const normalizeImessagePendingSetup = (
    value: unknown
  ): PendingImessageSetup | null => {
    if (!isRecord(value)) return null;
    const code = normalizeString(
      pick(value, ["code", "setupCode", "verificationCode"])
    );
    if (!code) return null;
    return {
      code,
      setupPhoneNumber: normalizeString(
        pick(value, [
          "setupPhoneNumber",
          "setup_phone_number",
          "phoneNumber",
          "phone_number",
        ])
      ),
      setupUrl: normalizeString(pick(value, ["setupUrl", "setup_url"])),
      expiresAt: normalizeString(pick(value, ["expiresAt", "expires_at"])),
    };
  };

  const normalizeImessageAgentStatus = (
    value: unknown
  ): ImessageAgentStatus => {
    const record = isRecord(value) ? value : {};
    const rawStatus = normalizeString(pick(record, ["status", "state"]));
    const connected = normalizeBoolean(
      pick(record, ["connected", "isConnected", "verified", "isVerified"]),
      rawStatus === "active" || rawStatus === "connected"
    );
    const enabled = normalizeBoolean(
      pick(record, ["enabled", "isEnabled"]),
      connected || rawStatus === "pending_setup" || rawStatus === "pending"
    );
    const status: ImessageAgentStatus["status"] =
      rawStatus === "active" || rawStatus === "connected"
        ? "active"
        : rawStatus === "pending_setup" || rawStatus === "pending"
          ? "pending_setup"
          : rawStatus === "error"
            ? "error"
            : rawStatus === "disabled"
              ? "disabled"
              : connected
                ? "active"
                : enabled
                  ? "pending_setup"
                  : "disabled";
    const settingsSource =
      pick(record, ["settings", "preferences", "config"]) ?? {};

    return {
      connected,
      enabled,
      status,
      phoneNumber: normalizeString(
        pick(record, ["phoneNumber", "phone_number"])
      ),
      appleIdEmail: normalizeString(
        pick(record, ["appleIdEmail", "apple_id_email", "appleId"])
      ),
      deviceName: normalizeString(pick(record, ["deviceName", "device_name"])),
      lastSeenAt: normalizeString(
        pick(record, ["lastSeenAt", "last_seen_at", "lastValidatedAt"])
      ),
      verifiedAt: normalizeString(
        pick(record, ["verifiedAt", "verified_at", "connectedAt"])
      ),
      settings: normalizeImessageAgentSettings(settingsSource),
      pendingSetup: normalizeImessagePendingSetup(
        pick(record, ["pendingSetup", "pending_setup", "setupCode"])
      ),
      error: normalizeString(
        pick(record, ["error", "lastError", "last_error"])
      ),
    };
  };

  const disconnectedImessageAgentStatus = (): ImessageAgentStatus =>
    normalizeImessageAgentStatus({
      connected: false,
      enabled: false,
      status: "disabled",
      settings: DEFAULT_IMESSAGE_AGENT_SETTINGS,
    });

  const normalizeImessageSetupResult = (
    value: unknown
  ): ImessageAgentSetupResult => {
    const record = isRecord(value) ? value : {};
    const setupRecord = isRecord(pick(record, ["setupCode", "setup_code"]))
      ? (pick(record, ["setupCode", "setup_code"]) as Record<string, unknown>)
      : record;
    const code =
      normalizeString(
        pick(setupRecord, ["code", "setupCode", "verificationCode"])
      ) ?? undefined;

    return {
      success: normalizeBoolean(pick(record, ["success"]), Boolean(code)),
      code,
      expiresAt: normalizeString(
        pick(setupRecord, ["expiresAt", "expires_at"])
      ),
      expiresInSeconds: normalizeNumber(
        pick(setupRecord, ["expiresInSeconds", "expiresIn", "expires_in"])
      ),
      instructions: normalizeString(
        pick(setupRecord, ["instructions", "instruction"])
      ),
      setupPhoneNumber: normalizeString(
        pick(setupRecord, [
          "setupPhoneNumber",
          "setup_phone_number",
          "phoneNumber",
          "phone_number",
        ])
      ),
      setupUrl: normalizeString(pick(setupRecord, ["setupUrl", "setup_url"])),
      verificationId: normalizeString(
        pick(setupRecord, ["verificationId", "verification_id", "id"])
      ),
      error:
        normalizeString(pick(record, ["error", "message"])) ??
        (code ? undefined : "No setup code received"),
    };
  };

  const getImessageAgentStatus = async (): Promise<ImessageAgentStatus> => {
    const serverUrl = storageService.getResolvedApiUrl();
    ensureOnlineOrThrow("IMESSAGE_STATUS");

    try {
      return await requestImessageAgentStatus({
        serverUrl,
        fetchImpl: fetchWithAuthRetry,
        normalizeStatus: normalizeImessageAgentStatus,
        parseError: parseApiError,
      });
    } catch (error) {
      console.error("[iMessage] Error fetching status:", error);
      throw error;
    }
  };

  // ============================================
  // Linear Integration handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INTEGRATIONS_ALL_STATUS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      const disconnectedStatus = {
        google: { connected: false } as GoogleCalendarStatus,
        outlook: { connected: false } as OutlookCalendarStatus,
        caldav: normalizeCaldavStatus(null),
        calendly: normalizeBookingProviderStatus(null),
        calcom: normalizeBookingProviderStatus(null),
        linear: {
          connected: false,
          teamId: null as string | null,
          teamName: null as string | null,
          lastSyncedAt: null as string | null,
        },
        jira: {
          connected: false,
          cloudId: null as string | null,
          siteUrl: null as string | null,
          siteName: null as string | null,
          projectId: null as string | null,
          projectName: null as string | null,
          lastSyncedAt: null as string | null,
        } as JiraIntegrationStatus,
        slack: {
          connected: false,
          workspaceName: null as string | null,
          workspaceId: null as string | null,
          installedAt: null as string | null,
        },
        teams: {
          connected: false,
          tenantName: null as string | null,
          tenantId: null as string | null,
          installedAt: null as string | null,
        },
        imessage: disconnectedImessageAgentStatus(),
        vercel: {
          connected: false,
          accountName: null as string | null,
          accountEmail: null as string | null,
          scope: null as string[] | null,
          capabilities: null as {
            billingRead: boolean;
            runtimeLogsRead: boolean;
            deploymentsRead: boolean;
          } | null,
          expiresAt: null as string | null,
          installedAt: null as string | null,
        } as VercelIntegrationStatus,
        github: {
          connected: false,
          provider: "github",
          displayName: null,
          host: null,
          organizationId: null,
          projectId: null,
          scopes: [],
          status: "disconnected",
          lastValidatedAt: null,
          lastValidationError: null,
          connectedBy: null,
          expiresAt: null,
          allowedResources: {},
        } as McpProviderIntegrationStatus,
        posthog: {
          connected: false,
          status: "disconnected",
          connectedUser: null,
          organizationId: null,
          organizationName: null,
          projectId: null,
          projectName: null,
          lastValidationError: null,
          availableProjects: [],
        } as PosthogMcpStatus,
        notion: {
          connected: false,
          workspaceName: null as string | null,
          workspaceIcon: null as string | null,
        },
      };

      if (!tokens?.accessToken) {
        return disconnectedStatus;
      }

      if (isOffline()) {
        warnOffline("INTEGRATIONS_ALL_STATUS");
        return disconnectedStatus;
      }

      const headers = {
        Authorization: `Bearer ${tokens.accessToken}`,
      };

      try {
        const [
          googleResult,
          outlookResult,
          linearResult,
          jiraResult,
          slackResult,
          teamsResult,
          imessageResult,
          vercelResult,
          posthogResult,
          githubResult,
          notionResult,
          caldavResult,
          calendlyResult,
          calcomResult,
        // net.fetch shares one warm connection; 14 Node fetches each opened their own.
        ] = await Promise.allSettled([
          net.fetch(`${serverUrl}/api/google-oauth/status`, { headers }),
          net.fetch(`${serverUrl}/api/microsoft-oauth/status`, { headers }),
          net.fetch(`${serverUrl}/api/linear/status`, { headers }),
          net.fetch(`${serverUrl}/api/jira/status`, { headers }),
          net.fetch(`${serverUrl}/api/slack/status`, { headers }),
          net.fetch(`${serverUrl}/api/teams/status`, { headers }),
          net.fetch(`${serverUrl}/api/imessage/status`, { headers }),
          net.fetch(`${serverUrl}/api/vercel/status`, { headers }),
          net.fetch(`${serverUrl}/api/posthog/status`, { headers }),
          net.fetch(`${serverUrl}/api/github/status`, { headers }),
          net.fetch(`${serverUrl}/api/notion/status`, { headers }),
          net.fetch(`${serverUrl}/api/caldav/status`, { headers }),
          net.fetch(`${serverUrl}/api/calendly-oauth/status`, { headers }),
          net.fetch(`${serverUrl}/api/calcom-oauth/status`, { headers }),
        ]);

        const google = { ...disconnectedStatus.google };
        const outlook = { ...disconnectedStatus.outlook };
        let caldav = { ...disconnectedStatus.caldav };
        let calendly = { ...disconnectedStatus.calendly };
        let calcom = { ...disconnectedStatus.calcom };
        const linear = { ...disconnectedStatus.linear };
        const jira = { ...disconnectedStatus.jira };
        const slack = { ...disconnectedStatus.slack };
        const teams = { ...disconnectedStatus.teams };
        let imessage = { ...disconnectedStatus.imessage };
        const vercel = { ...disconnectedStatus.vercel };
        const github = { ...disconnectedStatus.github };
        const posthog = { ...disconnectedStatus.posthog };
        const notion = { ...disconnectedStatus.notion };

        if (googleResult.status === "fulfilled" && googleResult.value.ok) {
          const googleData =
            (await googleResult.value.json()) as GoogleCalendarStatus;
          google.connected = googleData.connected;
          google.email = googleData.email;
        }

        if (outlookResult.status === "fulfilled" && outlookResult.value.ok) {
          const outlookData =
            (await outlookResult.value.json()) as OutlookCalendarStatus;
          outlook.connected = outlookData.connected;
          outlook.email = outlookData.email;
          outlook.needsReauth = outlookData.needsReauth;
        }

        if (caldavResult.status === "fulfilled" && caldavResult.value.ok) {
          caldav = normalizeCaldavStatus(await caldavResult.value.json());
        }

        if (calendlyResult.status === "fulfilled" && calendlyResult.value.ok) {
          calendly = normalizeBookingProviderStatus(
            await calendlyResult.value.json()
          );
        }

        if (calcomResult.status === "fulfilled" && calcomResult.value.ok) {
          calcom = normalizeBookingProviderStatus(
            await calcomResult.value.json()
          );
        }

        if (linearResult.status === "fulfilled" && linearResult.value.ok) {
          const linearData = (await linearResult.value.json()) as {
            isConnected: boolean;
            defaultTeamId?: string;
            defaultTeamName?: string;
            lastSyncedAt?: string | null;
            lastSyncError?: string | null;
          };
          linear.connected = linearData.isConnected;
          linear.teamId = linearData.defaultTeamId ?? null;
          linear.teamName = linearData.defaultTeamName ?? null;
          linear.lastSyncedAt = linearData.isConnected
            ? (linearData.lastSyncedAt ?? null)
            : null;
        }

        if (jiraResult.status === "fulfilled" && jiraResult.value.ok) {
          const jiraData = (await jiraResult.value.json()) as {
            isConnected: boolean;
            cloudId?: string;
            siteUrl?: string;
            siteName?: string;
            defaultProjectId?: string;
            defaultProjectName?: string;
            lastSyncedAt?: string | null;
            lastSyncError?: string | null;
          };
          jira.connected = jiraData.isConnected;
          jira.cloudId = jiraData.cloudId ?? null;
          jira.siteUrl = jiraData.siteUrl ?? null;
          jira.siteName = jiraData.siteName ?? null;
          jira.projectId = jiraData.defaultProjectId ?? null;
          jira.projectName = jiraData.defaultProjectName ?? null;
          jira.lastSyncedAt = jiraData.isConnected
            ? (jiraData.lastSyncedAt ?? null)
            : null;
        }

        if (slackResult.status === "fulfilled" && slackResult.value.ok) {
          const slackData = (await slackResult.value.json()) as {
            connected: boolean;
            workspaceName?: string;
            workspaceId?: string;
            installedAt?: string;
          };
          slack.connected = slackData.connected ?? false;
          slack.workspaceName = slackData.workspaceName ?? null;
          slack.workspaceId = slackData.workspaceId ?? null;
          slack.installedAt = slackData.installedAt ?? null;
        }

        if (teamsResult.status === "fulfilled" && teamsResult.value.ok) {
          const teamsData = (await teamsResult.value.json()) as {
            connected: boolean;
            tenantName?: string | null;
            tenantId?: string | null;
            installedAt?: string | null;
          };
          teams.connected = teamsData.connected ?? false;
          teams.tenantName = teamsData.tenantName ?? null;
          teams.tenantId = teamsData.tenantId ?? null;
          teams.installedAt = teamsData.installedAt ?? null;
        }

        if (imessageResult.status === "fulfilled" && imessageResult.value.ok) {
          imessage = normalizeImessageAgentStatus(
            await imessageResult.value.json()
          );
        }

        if (vercelResult.status === "fulfilled" && vercelResult.value.ok) {
          const vercelData = (await vercelResult.value.json()) as {
            isConnected: boolean;
            accountName?: string;
            accountEmail?: string;
            scope?: string[];
            capabilities?: {
              billingRead?: boolean;
              runtimeLogsRead?: boolean;
              deploymentsRead?: boolean;
            };
            expiresAt?: string;
            installedAt?: string;
          };
          vercel.connected = vercelData.isConnected ?? false;
          vercel.accountName = vercelData.accountName ?? null;
          vercel.accountEmail = vercelData.accountEmail ?? null;
          vercel.scope = Array.isArray(vercelData.scope)
            ? vercelData.scope
            : null;
          vercel.capabilities = vercelData.capabilities
            ? {
                billingRead: vercelData.capabilities.billingRead === true,
                runtimeLogsRead:
                  vercelData.capabilities.runtimeLogsRead === true,
                deploymentsRead:
                  vercelData.capabilities.deploymentsRead === true,
              }
            : null;
          vercel.expiresAt = vercelData.expiresAt ?? null;
          vercel.installedAt = vercelData.installedAt ?? null;
        }

        if (posthogResult.status === "fulfilled" && posthogResult.value.ok) {
          Object.assign(
            posthog,
            (await posthogResult.value.json()) as PosthogMcpStatus
          );
        }

        if (githubResult.status === "fulfilled" && githubResult.value.ok) {
          const githubData =
            (await githubResult.value.json()) as McpProviderIntegrationStatus & {
              isConnected?: boolean;
              accountLogin?: string | null;
            };
          Object.assign(github, {
            ...githubData,
            connected:
              githubData.connected === true || githubData.isConnected === true,
            displayName:
              githubData.displayName ?? githubData.accountLogin ?? null,
          });
        }

        if (notionResult.status === "fulfilled" && notionResult.value.ok) {
          const notionData = (await notionResult.value.json()) as {
            connected: boolean;
            workspaceName?: string;
            workspaceIcon?: string;
          };
          notion.connected = notionData.connected ?? false;
          notion.workspaceName = notionData.workspaceName ?? null;
          notion.workspaceIcon = notionData.workspaceIcon ?? null;
        }

        return {
          google,
          outlook,
          caldav,
          calendly,
          calcom,
          linear,
          jira,
          slack,
          teams,
          imessage,
          vercel,
          github,
          posthog,
          notion,
        };
      } catch (error) {
        console.error("[Integrations] Error fetching all statuses:", error);
        return disconnectedStatus;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.IMESSAGE_STATUS, () =>
    getImessageAgentStatus()
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMESSAGE_SETUP_CODE,
    async (): Promise<ImessageAgentSetupResult> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("IMESSAGE_SETUP_CODE");
        throw new Error("Offline");
      }

      try {
        const response = await fetch(`${serverUrl}/api/imessage/setup-code`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return {
            success: false,
            error: await parseApiError(response),
          };
        }

        return normalizeImessageSetupResult(await response.json());
      } catch (error) {
        console.error("[iMessage] Error creating setup code:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMESSAGE_SETTINGS_UPDATE,
    async (
      _,
      updates: UpdateImessageAgentSettingsInput
    ): Promise<ImessageAgentSettings> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("IMESSAGE_SETTINGS_UPDATE");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/imessage/settings`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      const data = await response.json().catch(() => null);
      if (!data) {
        return (await getImessageAgentStatus()).settings;
      }

      if (isRecord(data) && isRecord(data.settings)) {
        return normalizeImessageAgentSettings(data.settings);
      }

      if (isRecord(data) && isRecord(data.status)) {
        return normalizeImessageAgentStatus(data.status).settings;
      }

      return normalizeImessageAgentSettings(data);
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMESSAGE_DISABLE,
    async (): Promise<{ success: boolean; error?: string }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("IMESSAGE_DISABLE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(`${serverUrl}/api/imessage/disable`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return { success: false, error: await parseApiError(response) };
        }

        const data = (await response.json().catch(() => null)) as {
          success?: boolean;
          error?: string;
          message?: string;
        } | null;
        if (data?.success === false) {
          return {
            success: false,
            error: data.error ?? data.message ?? "Failed to disable iMessage",
          };
        }

        return { success: true };
      } catch (error) {
        console.error("[iMessage] Error disabling agent:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.VERCEL_STATUS,
    async (): Promise<VercelIntegrationStatus> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return {
          connected: false,
          accountName: null,
          accountEmail: null,
          scope: null,
          capabilities: null,
          expiresAt: null,
          installedAt: null,
        };
      }

      if (isOffline()) {
        warnOffline("VERCEL_STATUS");
        return {
          connected: false,
          accountName: null,
          accountEmail: null,
          scope: null,
          capabilities: null,
          expiresAt: null,
          installedAt: null,
        };
      }

      try {
        const response = await fetch(`${serverUrl}/api/vercel/status`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return {
            connected: false,
            accountName: null,
            accountEmail: null,
            scope: null,
            capabilities: null,
            expiresAt: null,
            installedAt: null,
          };
        }

        const data = (await response.json()) as {
          isConnected: boolean;
          accountName?: string;
          accountEmail?: string;
          scope?: string[];
          capabilities?: {
            billingRead?: boolean;
            runtimeLogsRead?: boolean;
            deploymentsRead?: boolean;
          };
          expiresAt?: string;
          installedAt?: string;
        };

        return {
          connected: data.isConnected ?? false,
          accountName: data.accountName ?? null,
          accountEmail: data.accountEmail ?? null,
          scope: Array.isArray(data.scope) ? data.scope : null,
          capabilities: data.capabilities
            ? {
                billingRead: data.capabilities.billingRead === true,
                runtimeLogsRead: data.capabilities.runtimeLogsRead === true,
                deploymentsRead: data.capabilities.deploymentsRead === true,
              }
            : null,
          expiresAt: data.expiresAt ?? null,
          installedAt: data.installedAt ?? null,
        };
      } catch (error) {
        console.error("[Vercel] Error fetching status:", error);
        return {
          connected: false,
          accountName: null,
          accountEmail: null,
          scope: null,
          capabilities: null,
          expiresAt: null,
          installedAt: null,
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.VERCEL_CONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    if (isOffline()) {
      warnOffline("VERCEL_CONNECT");
      throw new Error("Offline");
    }

    try {
      const oauthController = new AbortController();
      const oauthTimeoutId = setTimeout(() => oauthController.abort(), 30_000);
      const response = await fetch(`${serverUrl}/api/vercel/oauth/url`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        signal: oauthController.signal,
      }).finally(() => clearTimeout(oauthTimeoutId));

      if (!response.ok) {
        const text = await response.text();
        console.error("[Vercel] OAuth URL error:", text);
        return { success: false, error: `Error: ${response.status}` };
      }

      const data = (await response.json()) as { url?: string };
      if (!data.url) {
        return { success: false, error: "No OAuth URL received" };
      }

      if (!(await safeOpenExternal(data.url))) {
        return { success: false, error: "Blocked unsafe OAuth URL" };
      }

      const status = await pollIntegrationStatus({
        maxDurationMs: 2 * 60 * 1000,
        fetchStatus: createJsonStatusFetcher<{ isConnected?: boolean }>(
          `${serverUrl}/api/vercel/status`,
          tokens.accessToken
        ),
        isConnected: (s) => !!s.isConnected,
      });

      if (status) {
        await authService.refreshSession();
        return { success: true };
      }

      return {
        success: false,
        error:
          "Connection timed out. Complete the Vercel install flow in your browser, then try Connect again.",
      };
    } catch (error) {
      console.error("[Vercel] Error connecting:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.VERCEL_DISCONNECT,
    async (): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("VERCEL_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/vercel/disconnect`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });
        return { success: response.ok };
      } catch (error) {
        console.error("[Vercel] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  const disconnectedMcpProviderStatus = (
    provider: "github"
  ): McpProviderIntegrationStatus => ({
    connected: false,
    provider,
    displayName: null,
    host: null,
    organizationId: null,
    projectId: null,
    scopes: [],
    status: "disconnected",
    lastValidatedAt: null,
    lastValidationError: null,
    connectedBy: null,
    expiresAt: null,
    allowedResources: {},
  });

  const disconnectedPosthogMcpStatus = (): PosthogMcpStatus => ({
    connected: false,
    status: "disconnected",
    connectedUser: null,
    organizationId: null,
    organizationName: null,
    projectId: null,
    projectName: null,
    lastValidationError: null,
    availableProjects: [],
  });

  const getMcpProviderStatus = async (
    provider: "github"
  ): Promise<McpProviderIntegrationStatus> => {
    const serverUrl = storageService.getResolvedApiUrl();
    if (!authService.getTokens()?.accessToken) {
      return disconnectedMcpProviderStatus(provider);
    }
    if (isOffline()) {
      warnOffline(`${provider.toUpperCase()}_MCP_STATUS`);
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(`${serverUrl}/api/github/status`);
    // 403 means this role can't use GitHub. Anything else is a failed check,
    // which must not read as "not connected" and send the user to reconnect.
    if (response.status === 403) {
      return disconnectedMcpProviderStatus(provider);
    }
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const data = (await response.json()) as McpProviderIntegrationStatus & {
      isConnected?: boolean;
      accountLogin?: string | null;
    };
    return {
      ...disconnectedMcpProviderStatus(provider),
      ...data,
      connected: data.connected === true || data.isConnected === true,
      displayName: data.displayName ?? data.accountLogin ?? null,
    };
  };

  const getCodingAgentStatus = async (
    provider: CodingAgentProvider
  ): Promise<CodingAgentConnectionStatus> => {
    if (!isCodingAgentProvider(provider)) {
      throw new Error("Invalid coding agent");
    }
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline(`${provider.toUpperCase()}_STATUS`);
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/coding-agents/${provider}/status`
    );
    // 403 means this role can't use the agent. Anything else is a failed
    // check, which must not read as "not connected".
    if (response.status === 403) {
      return disconnectedCodingAgentStatus(provider);
    }
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseCodingAgentConnectionStatus(await response.json(), provider);
  };

  const connectCodingAgent = async (
    provider: CodingAgentProvider,
    input: CodingAgentConnectInput
  ): Promise<CodingAgentConnectionStatus> => {
    if (!isCodingAgentProvider(provider)) {
      throw new Error("Invalid coding agent");
    }
    const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
    if (!apiKey) {
      throw new Error("API key is required");
    }
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline(`${provider.toUpperCase()}_CONNECT`);
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/coding-agents/${provider}/connect`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey,
          ...(typeof input.displayName === "string"
            ? { displayName: input.displayName }
            : {}),
          ...(typeof input.isDefault === "boolean"
            ? { isDefault: input.isDefault }
            : {}),
        }),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return (await response.json()) as CodingAgentConnectionStatus;
  };

  // Throws on failure so the renderer's mutation rejects and can undo its
  // optimistic "disconnected" state.
  const disconnectCodingAgent = async (
    provider: CodingAgentProvider
  ): Promise<{ success: boolean }> => {
    if (!isCodingAgentProvider(provider)) {
      throw new Error("Invalid coding agent");
    }
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline(`${provider.toUpperCase()}_DISCONNECT`);
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/coding-agents/${provider}/disconnect`,
      {
        method: "POST",
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const data = (await response.json().catch(() => null)) as {
      success?: unknown;
      error?: { message?: unknown };
    } | null;
    if (data?.success === false) {
      const message =
        typeof data.error?.message === "string" && data.error.message.trim()
          ? data.error.message.trim()
          : `Couldn't disconnect ${codingAgentLabel(provider)}.`;
      throw new Error(message);
    }
    return { success: true };
  };

  const getPosthogMcpStatus = async (): Promise<PosthogMcpStatus> => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();
    if (!tokens?.accessToken || isOffline()) {
      if (isOffline()) warnOffline("POSTHOG_MCP_STATUS");
      return disconnectedPosthogMcpStatus();
    }

    try {
      const response = await fetch(`${serverUrl}/api/posthog/status`, {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      });
      if (!response.ok) return disconnectedPosthogMcpStatus();
      return (await response.json()) as PosthogMcpStatus;
    } catch (error) {
      console.error("[PostHog] Error fetching MCP status:", error);
      return disconnectedPosthogMcpStatus();
    }
  };

  const connectPosthogMcp = async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();
    if (!tokens?.accessToken) throw new Error("Not authenticated");
    if (isOffline()) {
      warnOffline("POSTHOG_MCP_CONNECT");
      throw new Error("Offline");
    }

    try {
      const response = await fetch(
        `${serverUrl}/api/posthog/oauth/url?returnTo=desktop`,
        {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        }
      );
      if (!response.ok) {
        return { success: false, error: await parseApiError(response) };
      }
      const data = (await response.json()) as { url?: string };
      if (!data.url) return { success: false, error: "No OAuth URL received" };
      if (!(await safeOpenExternal(data.url))) {
        return { success: false, error: "Blocked unsafe OAuth URL" };
      }

      const status = await pollIntegrationStatus({
        maxDurationMs: 2 * 60 * 1000,
        fetchStatus: () => getPosthogMcpStatus(),
        isConnected: (s) => s.status === "connected",
      });

      if (status) {
        await authService.refreshSession();
        return { success: true };
      }

      return {
        success: false,
        error:
          "Connection timed out. Complete the PostHog sign-in flow in your browser, then try again.",
      };
    } catch (error) {
      console.error("[PostHog] Error connecting MCP:", error);
      return {
        success: false,
        error: "Failed to start PostHog connection. Please try again.",
      };
    }
  };

  const getPosthogProjects = async (): Promise<PosthogProjectOption[]> => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();
    if (!tokens?.accessToken) throw new Error("Not authenticated");
    if (isOffline()) {
      warnOffline("POSTHOG_MCP_PROJECTS");
      throw new Error("Offline");
    }
    const response = await fetch(`${serverUrl}/api/posthog/projects`, {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return (await response.json()) as PosthogProjectOption[];
  };

  const selectPosthogProject = async (
    projectId: string
  ): Promise<PosthogMcpStatus> => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();
    if (!tokens?.accessToken) throw new Error("Not authenticated");
    const response = await fetch(`${serverUrl}/api/posthog/select-project`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ projectId }),
    });
    if (!response.ok) {
      throw new Error(
        (await response.text()) || "Failed to select PostHog project"
      );
    }
    return (await response.json()) as PosthogMcpStatus;
  };

  const disconnectPosthogMcp = async (): Promise<{ success: boolean }> => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();
    if (!tokens?.accessToken) return { success: false };
    if (isOffline()) {
      warnOffline("POSTHOG_MCP_DISCONNECT");
      return { success: false };
    }
    try {
      const response = await fetch(`${serverUrl}/api/posthog/disconnect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      });
      return { success: response.ok };
    } catch (error) {
      console.error("[PostHog] Error disconnecting MCP:", error);
      return { success: false };
    }
  };

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.GITHUB_MCP_STATUS, () =>
    getMcpProviderStatus("github")
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GITHUB_MCP_CONNECT,
    async (): Promise<{ success: boolean; error?: string }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("GITHUB_MCP_CONNECT");
        throw new Error("Offline");
      }

      try {
        const oauthController = new AbortController();
        const oauthTimeoutId = setTimeout(
          () => oauthController.abort(),
          30_000
        );
        const response = await fetch(
          `${serverUrl}/api/github/oauth/url?returnTo=desktop`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            signal: oauthController.signal,
          }
        ).finally(() => clearTimeout(oauthTimeoutId));

        if (!response.ok) {
          const text = await response.text();
          console.error("[GitHub] OAuth URL error:", text);
          return { success: false, error: `Error: ${response.status}` };
        }

        const data = (await response.json()) as { url?: string };
        if (!data.url) {
          return { success: false, error: "No OAuth URL received" };
        }

        if (!(await safeOpenExternal(data.url))) {
          return { success: false, error: "Blocked unsafe OAuth URL" };
        }

        const status = await pollIntegrationStatus({
          maxDurationMs: 2 * 60 * 1000,
          fetchStatus: createJsonStatusFetcher<{
            isConnected?: boolean;
            connected?: boolean;
          }>(`${serverUrl}/api/github/status`, tokens.accessToken),
          isConnected: (s) => !!s.isConnected || !!s.connected,
        });

        if (status) {
          await authService.refreshSession();
          return { success: true };
        }

        return {
          success: false,
          error:
            "Connection timed out. Complete the GitHub App install in your browser, then try Connect again.",
        };
      } catch (error) {
        console.error("[GitHub] Error connecting:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GITHUB_MCP_DISCONNECT,
    async (): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("GITHUB_MCP_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/github/disconnect`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });
        return { success: response.ok };
      } catch (error) {
        console.error("[GitHub] Error disconnecting:", error);
        return { success: false };
      }
    }
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CODING_AGENT_STATUS,
    (_event, provider: CodingAgentProvider) => getCodingAgentStatus(provider)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CODING_AGENT_CONNECT,
    (_event, provider: CodingAgentProvider, input: CodingAgentConnectInput) =>
      connectCodingAgent(provider, input)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.CODING_AGENT_DISCONNECT,
    (_event, provider: CodingAgentProvider) => disconnectCodingAgent(provider)
  );

  // Granola → company brain import. Gateway owns the key, the job, and ingestion.
  const granolaRequest = async <T>(
    path: string,
    label: string,
    init?: RequestInit
  ): Promise<T> => {
    if (isOffline()) {
      warnOffline(`GRANOLA_${label}`);
      throw new Error("Offline");
    }
    const serverUrl = storageService.getResolvedApiUrl();
    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/granola${path}`,
      init
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return (await response.json()) as T;
  };

  const granolaJson = (body: unknown): RequestInit => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.GRANOLA_STATUS, () =>
    granolaRequest<GranolaConnectionStatus>("/status", "STATUS")
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GRANOLA_CONNECT,
    (_event, apiKey: string) => {
      const trimmed = typeof apiKey === "string" ? apiKey.trim() : "";
      if (!trimmed) throw new Error("API key is required");
      return granolaRequest<GranolaConnectionStatus>(
        "/connect",
        "CONNECT",
        granolaJson({ apiKey: trimmed })
      );
    }
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.GRANOLA_DISCONNECT, () =>
    granolaRequest<{ success: boolean }>("/connect", "DISCONNECT", {
      method: "DELETE",
    })
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.GRANOLA_IMPORT_PREVIEW, () =>
    granolaRequest<GranolaImportPreview>("/import/preview", "PREVIEW", {
      method: "POST",
    })
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GRANOLA_IMPORT_PREVIEW_CSV,
    (_event, csv: string) => {
      if (typeof csv !== "string" || !csv.trim()) {
        throw new Error("CSV file is empty");
      }
      return granolaRequest<GranolaImportPreview>(
        "/import/preview-csv",
        "PREVIEW_CSV",
        granolaJson({ csv })
      );
    }
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GRANOLA_IMPORT_START,
    (_event, jobId: string) =>
      granolaRequest<GranolaImportJob>(
        `/import/${encodeURIComponent(jobId)}/start`,
        "IMPORT_START",
        { method: "POST" }
      )
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GRANOLA_IMPORT_STATUS,
    (_event, jobId: string) =>
      granolaRequest<GranolaImportJob>(
        `/import/${encodeURIComponent(jobId)}`,
        "IMPORT_STATUS"
      )
  );

  const listGithubRepos = async (): Promise<GithubRepoSummary[]> => {
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("GITHUB_REPOS");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(`${serverUrl}/api/github/repos`);
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseGithubRepoSummaries(await response.json());
  };

  const listGithubBranches = async (
    repoFullName: string
  ): Promise<GithubBranchSummary[]> => {
    const repo = typeof repoFullName === "string" ? repoFullName.trim() : "";
    if (!isRepoFullName(repo)) {
      throw new Error("Use owner/name.");
    }
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("GITHUB_BRANCHES");
      throw new Error("Offline");
    }

    const params = new URLSearchParams({ repo });
    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/github/branches?${params.toString()}`
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseGithubBranchSummaries(await response.json());
  };

  const listImplementations = async (
    taskId: string
  ): Promise<ImplementationListResult> => {
    const trimmedTaskId = typeof taskId === "string" ? taskId.trim() : "";
    if (!trimmedTaskId) throw new Error("taskId is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_LIST");
      throw new Error("Offline");
    }

    const params = new URLSearchParams({ taskId: trimmedTaskId });
    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations?${params.toString()}`
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseImplementationListResult(await response.json(), trimmedTaskId);
  };

  const createImplementation = async (
    input: CreateImplementationInput
  ): Promise<ImplementationProposal> => {
    const body = assertCreateImplementationInput(input);
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_CREATE");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseImplementationProposal(await response.json());
  };

  const cancelImplementation = async (
    runId: string
  ): Promise<{ id: string; status: string }> => {
    const trimmedRunId = typeof runId === "string" ? runId.trim() : "";
    if (!trimmedRunId) throw new Error("runId is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_CANCEL");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations/${encodeURIComponent(trimmedRunId)}/cancel`,
      {
        method: "POST",
      }
    );
    // The gateway explains a refused stop (already finished, not started yet,
    // Cursor disconnected); show its message as-is.
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseCancelImplementationResult(await response.json(), trimmedRunId);
  };

  const suggestImplementation = async (
    taskId: string,
    repo?: string
  ): Promise<ImplementationSuggestResult> => {
    const trimmedTaskId = typeof taskId === "string" ? taskId.trim() : "";
    if (!trimmedTaskId) throw new Error("taskId is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_SUGGEST");
      throw new Error("Offline");
    }

    const params = new URLSearchParams({ taskId: trimmedTaskId });
    const trimmedRepo = typeof repo === "string" ? repo.trim() : "";
    if (trimmedRepo) params.set("repo", trimmedRepo);
    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations/suggest?${params.toString()}`
    );
    if (response.status === 404) {
      return parseImplementationSuggestResult({});
    }
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseImplementationSuggestResult(await response.json());
  };

  const preflightImplementation = async (
    input: ImplementationPreflightInput
  ): Promise<ImplementationPreflightResult> => {
    const body = assertImplementationPreflightInput(input);
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_PREFLIGHT");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations/preflight`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseImplementationPreflightResult(await response.json());
  };

  const getImplementationReview = async (
    runId: string
  ): Promise<ImplementationReview> => {
    const trimmedRunId = typeof runId === "string" ? runId.trim() : "";
    if (!trimmedRunId) throw new Error("runId is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_REVIEW_GET");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations/${encodeURIComponent(trimmedRunId)}/review`
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const parsed = parseImplementationReview(await response.json());
    if (!parsed) {
      throw new Error("Unexpected review response");
    }
    return parsed;
  };

  const reviewImplementation = async (
    runId: string,
    input: ImplementationReviewInput
  ): Promise<ImplementationReviewResult> => {
    const trimmedRunId = typeof runId === "string" ? runId.trim() : "";
    if (!trimmedRunId) throw new Error("runId is required");
    const body = assertImplementationReviewInput(input);
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("IMPLEMENTATIONS_REVIEW");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/implementations/${encodeURIComponent(trimmedRunId)}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseImplementationReviewResult(await response.json());
  };

  const listRepoBindings = async (): Promise<RepoBinding[]> => {
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("REPO_BINDINGS_LIST");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(`${serverUrl}/api/repo-bindings`);
    if (response.status === 404) {
      return [];
    }
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseRepoBindings(await response.json());
  };

  const createRepoBinding = async (
    input: UpsertRepoBindingInput
  ): Promise<RepoBinding> => {
    const body = assertUpsertRepoBindingInput(input);
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("REPO_BINDINGS_CREATE");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/repo-bindings`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const parsed = parseRepoBinding(await response.json());
    if (!parsed) {
      throw new Error("Unexpected repository default response");
    }
    return parsed;
  };

  const updateRepoBinding = async (
    id: string,
    input: UpsertRepoBindingInput
  ): Promise<RepoBinding> => {
    const trimmedId = typeof id === "string" ? id.trim() : "";
    if (!trimmedId) throw new Error("id is required");
    const body = assertUpsertRepoBindingInput(input);
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("REPO_BINDINGS_UPDATE");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/repo-bindings/${encodeURIComponent(trimmedId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const parsed = parseRepoBinding(await response.json());
    if (!parsed) {
      throw new Error("Unexpected repository default response");
    }
    return parsed;
  };

  const deleteRepoBinding = async (
    id: string
  ): Promise<{ success: boolean }> => {
    const trimmedId = typeof id === "string" ? id.trim() : "";
    if (!trimmedId) throw new Error("id is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("REPO_BINDINGS_DELETE");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/repo-bindings/${encodeURIComponent(trimmedId)}`,
      {
        method: "DELETE",
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return { success: true };
  };

  const approveAgentProposal = async (
    proposalId: string
  ): Promise<{ id: string; status: string }> => {
    const trimmedProposalId =
      typeof proposalId === "string" ? proposalId.trim() : "";
    if (!trimmedProposalId) throw new Error("proposalId is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("AGENT_PROPOSALS_APPROVE");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/agent-proposals/${encodeURIComponent(trimmedProposalId)}/approve`,
      {
        method: "POST",
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const data = (await response.json()) as { id?: unknown; status?: unknown };
    return {
      id: typeof data.id === "string" ? data.id : trimmedProposalId,
      status: typeof data.status === "string" ? data.status : "approved",
    };
  };

  const rejectAgentProposal = async (
    proposalId: string
  ): Promise<{ id: string; status: string }> => {
    const trimmedProposalId =
      typeof proposalId === "string" ? proposalId.trim() : "";
    if (!trimmedProposalId) throw new Error("proposalId is required");
    const serverUrl = storageService.getResolvedApiUrl();
    if (isOffline()) {
      warnOffline("AGENT_PROPOSALS_REJECT");
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(
      `${serverUrl}/api/agent-proposals/${encodeURIComponent(trimmedProposalId)}/reject`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reason: "Dismissed" }),
      }
    );
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    const data = (await response.json()) as { id?: unknown; status?: unknown };
    return {
      id: typeof data.id === "string" ? data.id : trimmedProposalId,
      status: typeof data.status === "string" ? data.status : "rejected",
    };
  };

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.GITHUB_MCP_REPOS, () =>
    listGithubRepos()
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.GITHUB_MCP_BRANCHES,
    (_event, repoFullName: string) => listGithubBranches(repoFullName)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_LIST,
    (_event, taskId: string) => listImplementations(taskId)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_CREATE,
    (_event, input: CreateImplementationInput) => createImplementation(input)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_CANCEL,
    (_event, runId: string) => cancelImplementation(runId)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_SUGGEST,
    (_event, taskId: string, repo?: string) =>
      suggestImplementation(taskId, repo)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_PREFLIGHT,
    (_event, input: ImplementationPreflightInput) =>
      preflightImplementation(input)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_REVIEW_GET,
    (_event, runId: string) => getImplementationReview(runId)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.IMPLEMENTATIONS_REVIEW,
    (_event, runId: string, input: ImplementationReviewInput) =>
      reviewImplementation(runId, input)
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.REPO_BINDINGS_LIST, () =>
    listRepoBindings()
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REPO_BINDINGS_CREATE,
    (_event, input: UpsertRepoBindingInput) => createRepoBinding(input)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REPO_BINDINGS_UPDATE,
    (_event, id: string, input: UpsertRepoBindingInput) =>
      updateRepoBinding(id, input)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REPO_BINDINGS_DELETE,
    (_event, id: string) => deleteRepoBinding(id)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AGENT_PROPOSALS_APPROVE,
    (_event, proposalId: string) => approveAgentProposal(proposalId)
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AGENT_PROPOSALS_REJECT,
    (_event, proposalId: string) => rejectAgentProposal(proposalId)
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.POSTHOG_MCP_STATUS, () =>
    getPosthogMcpStatus()
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.POSTHOG_MCP_CONNECT, () =>
    connectPosthogMcp()
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.POSTHOG_MCP_PROJECTS, () =>
    getPosthogProjects()
  );
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.POSTHOG_MCP_SELECT_PROJECT,
    (_event, projectId: string) => selectPosthogProject(projectId)
  );
  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.POSTHOG_MCP_DISCONNECT, () =>
    disconnectPosthogMcp()
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.LINEAR_STATUS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    // Truly logged out — safe to report disconnected (not a transient failure).
    if (!tokens?.accessToken) {
      return {
        connected: false,
        teamId: null,
        teamName: null,
        lastSyncedAt: null,
      };
    }

    if (isOffline()) {
      warnOffline("LINEAR_STATUS");
      // Throw so React Query does not cache a false-negative as success.
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(`${serverUrl}/api/linear/status`);

    if (!response.ok) {
      console.error("[Linear] Error fetching status:", response.status);
      throw new Error(`Linear status fetch failed: ${response.status}`);
    }

    // Transform backend response (isConnected) to desktop format (connected)
    const data = (await response.json()) as {
      isConnected: boolean;
      organizationName?: string;
      defaultTeamId?: string;
      defaultTeamName?: string;
      lastSyncedAt?: string | null;
    };

    return {
      connected: data.isConnected,
      teamId: data.defaultTeamId ?? null,
      teamName: data.defaultTeamName ?? null,
      lastSyncedAt: data.lastSyncedAt ?? null,
    };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.LINEAR_CONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    if (isOffline()) {
      warnOffline("LINEAR_CONNECT");
      throw new Error("Offline");
    }

    try {
      // Get OAuth URL from the API (returns JSON with url)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30_000);
      const response = await fetch(
        `${serverUrl}/api/linear/oauth/url?returnTo=desktop`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          signal: controller.signal,
        }
      );
      clearTimeout(timeoutId);

      if (!response.ok) {
        const message = await readIntegrationApiError(
          response,
          "Linear connection failed"
        );
        console.error("[Linear] OAuth error:", message);
        throw new Error(message);
      }

      const data = (await response.json()) as { url: string };

      if (!data.url) {
        throw new Error("No OAuth URL received");
      }

      // Open browser for OAuth
      if (!(await safeOpenExternal(data.url))) {
        throw new Error("Blocked unsafe OAuth URL");
      }

      // Poll for connection status (user completing OAuth in browser)
      const maxAttempts = 60; // 60 seconds timeout
      const pollInterval = 1000; // 1 second

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, pollInterval));

        try {
          const pollController = new AbortController();
          const pollTimeoutId = setTimeout(() => pollController.abort(), 5_000);
          const statusResponse = await fetch(`${serverUrl}/api/linear/status`, {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            signal: pollController.signal,
          });
          clearTimeout(pollTimeoutId);

          if (statusResponse.ok) {
            const status = (await statusResponse.json()) as {
              isConnected?: boolean;
            };
            if (status.isConnected) {
              console.log("[Linear] OAuth completed successfully");
              // Refresh session so org context is available for subsequent requests
              await authService.refreshSession();
              return { success: true };
            }
          }
        } catch {
          // Continue polling on error
        }
      }

      // Timeout - user didn't complete OAuth in time
      throw new Error("OAuth timeout - please try again");
    } catch (error) {
      console.error("[Linear] Error connecting:", error);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error instanceof Error ? error : new Error("Unknown error");
    }
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LINEAR_DISCONNECT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("LINEAR_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/linear/disconnect`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        return { success: response.ok };
      } catch (error) {
        console.error("[Linear] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.LINEAR_TEAMS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return [];
    }

    if (isOffline()) {
      warnOffline("LINEAR_TEAMS");
      return [];
    }

    const maxRetries = 3;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        // First sync teams from Linear
        const syncResponse = await fetch(`${serverUrl}/api/linear/teams/sync`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        // Retry on 400 (org context may not be ready yet)
        if (syncResponse.status === 400 && attempt < maxRetries - 1) {
          console.warn(
            `[Linear] Teams sync returned 400, retrying (${attempt + 1}/${maxRetries})...`
          );
          await new Promise((r) => setTimeout(r, 2_000 + attempt * 1_000));
          continue;
        }

        if (!syncResponse.ok) {
          const syncError = await parseApiError(syncResponse);
          throw new Error(`[LINEAR_TEAMS_${syncResponse.status}] ${syncError}`);
        }

        // Then fetch the teams list
        const response = await fetch(`${serverUrl}/api/linear/teams`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (response.ok) {
          const teams = await response.json();
          console.log("[Linear] Fetched teams:", teams);
          return teams;
        }

        // Retry on 400 (org context may not be ready yet)
        if (response.status === 400 && attempt < maxRetries - 1) {
          console.warn(
            `[Linear] Teams returned 400, retrying (${attempt + 1}/${maxRetries})...`
          );
          await new Promise((r) => setTimeout(r, 2_000 + attempt * 1_000));
          continue;
        }

        const errorMessage = await parseApiError(response);
        throw new Error(`[LINEAR_TEAMS_${response.status}] ${errorMessage}`);
      } catch (error) {
        if (attempt < maxRetries - 1) {
          console.warn(
            `[Linear] Teams fetch error, retrying (${attempt + 1}/${maxRetries})...`
          );
          await new Promise((r) => setTimeout(r, 2_000 + attempt * 1_000));
          continue;
        }
        console.error("[Linear] Error fetching teams:", error);
        throw error instanceof Error
          ? error
          : new Error("Failed to fetch teams");
      }
    }

    throw new Error("Failed to fetch teams");
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LINEAR_SET_DEFAULT_TEAM,
    async (_, teamId: string): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        warnOffline("LINEAR_SET_DEFAULT_TEAM");
        throw new Error("Cannot set default team while offline");
      }

      const result = await requestSetLinearDefaultTeam({
        serverUrl,
        teamId,
        fetchImpl: fetchWithAuthRetry,
      });
      console.log("[Linear] Default team set to:", teamId);
      return result;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LINEAR_TEAM_MEMBERS,
    async (): Promise<LinearTeamMember[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();
      const requestId = `desktop_linear_team_members_${randomUUID()}`;

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("LINEAR_TEAM_MEMBERS");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/linear/team-members`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "X-Request-ID": requestId,
          },
        });

        if (!response.ok) {
          const apiError = await parseApiErrorDetails(response);
          const resolvedRequestId = apiError.requestId ?? requestId;
          console.error("[Linear] Error fetching team members:", {
            status: response.status,
            code: apiError.code,
            message: apiError.message,
            requestId: resolvedRequestId,
            details: apiError.details,
          });
          throw createTraceableError(apiError.message, {
            code: apiError.code,
            details: apiError.details,
            requestId: resolvedRequestId,
            status: response.status,
          });
        }

        return (await response.json()) as LinearTeamMember[];
      } catch (error) {
        if (error instanceof Error) {
          console.error("[Linear] Error fetching team members:", {
            message: error.message,
            requestId:
              "requestId" in error && typeof error.requestId === "string"
                ? error.requestId
                : requestId,
          });
          throw error;
        }

        console.error("[Linear] Error fetching team members:", {
          error,
          requestId,
        });
        throw createTraceableError("Failed to fetch Linear team members.", {
          requestId,
        });
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.LINEAR_IMAGE_PROXY,
    async (_event: unknown, url: string): Promise<string | null> => {
      if (!url || !url.startsWith("https://uploads.linear.app/")) {
        return null;
      }

      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken || isOffline()) {
        return null;
      }

      try {
        const proxyUrl = `${serverUrl}/api/linear/image-proxy?url=${encodeURIComponent(url)}`;
        console.log("[LinearImageProxy] Fetching:", proxyUrl);

        const response = await fetch(proxyUrl, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          const body = await response.text().catch(() => "");
          console.error(
            "[LinearImageProxy] Failed:",
            response.status,
            body.slice(0, 200)
          );
          return null;
        }

        const contentType = response.headers.get("content-type") ?? "image/png";
        const buffer = Buffer.from(await response.arrayBuffer());
        console.log(
          "[LinearImageProxy] Success:",
          contentType,
          buffer.length,
          "bytes"
        );
        return `data:${contentType};base64,${buffer.toString("base64")}`;
      } catch (error) {
        console.error("[LinearImageProxy] Error:", error);
        return null;
      }
    }
  );

  // ============================================
  // Jira Integration handlers
  // ============================================

  const JIRA_DISCONNECTED_STATUS = {
    connected: false,
    cloudId: null,
    siteUrl: null,
    siteName: null,
    projectId: null,
    projectName: null,
    lastSyncedAt: null,
  } as const;

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.JIRA_STATUS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    // Truly logged out — safe to report disconnected (not a transient failure).
    if (!tokens?.accessToken) {
      return JIRA_DISCONNECTED_STATUS;
    }

    if (isOffline()) {
      warnOffline("JIRA_STATUS");
      // Throw so React Query does not cache a false-negative as success.
      throw new Error("Offline");
    }

    const response = await fetchWithAuthRetry(`${serverUrl}/api/jira/status`);

    if (!response.ok) {
      console.error("[Jira] Error fetching status:", response.status);
      throw new Error(`Jira status fetch failed: ${response.status}`);
    }

    const data = (await response.json()) as {
      isConnected: boolean;
      cloudId?: string;
      siteUrl?: string;
      siteName?: string;
      defaultProjectId?: string;
      defaultProjectName?: string;
      lastSyncedAt?: string | null;
    };

    return {
      connected: data.isConnected,
      cloudId: data.cloudId ?? null,
      siteUrl: data.siteUrl ?? null,
      siteName: data.siteName ?? null,
      projectId: data.defaultProjectId ?? null,
      projectName: data.defaultProjectName ?? null,
      lastSyncedAt: data.lastSyncedAt ?? null,
    };
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.JIRA_CONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    if (isOffline()) {
      warnOffline("JIRA_CONNECT");
      throw new Error("Offline");
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30_000);
      const response = await fetch(`${serverUrl}/api/jira/oauth/url`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const text = await response.text();
        console.error("[Jira] OAuth error:", text);
        throw new Error(`Error: ${response.status}`);
      }

      const data = (await response.json()) as { url: string };

      if (!data.url) {
        throw new Error("No OAuth URL received");
      }

      if (!(await safeOpenExternal(data.url))) {
        throw new Error("Blocked unsafe OAuth URL");
      }

      // Poll for connection status
      const maxAttempts = 60;
      const pollInterval = 1000;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, pollInterval));

        try {
          const pollController = new AbortController();
          const pollTimeoutId = setTimeout(() => pollController.abort(), 5_000);
          const statusResponse = await fetch(`${serverUrl}/api/jira/status`, {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            signal: pollController.signal,
          });
          clearTimeout(pollTimeoutId);

          if (statusResponse.ok) {
            const status = (await statusResponse.json()) as {
              isConnected?: boolean;
            };
            if (status.isConnected) {
              console.log("[Jira] OAuth completed successfully");
              await authService.refreshSession();
              return { success: true };
            }
          }
        } catch {
          // Continue polling on error
        }
      }

      throw new Error("OAuth timeout - please try again");
    } catch (error) {
      console.error("[Jira] Error connecting:", error);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error instanceof Error ? error : new Error("Unknown error");
    }
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.JIRA_DISCONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return { success: false };
    }

    if (isOffline()) {
      warnOffline("JIRA_DISCONNECT");
      return { success: false };
    }

    try {
      const response = await fetch(`${serverUrl}/api/jira/disconnect`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      return { success: response.ok };
    } catch (error) {
      console.error("[Jira] Error disconnecting:", error);
      return { success: false };
    }
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.JIRA_PROJECTS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return [];
    }

    if (isOffline()) {
      warnOffline("JIRA_PROJECTS");
      return [];
    }

    try {
      const syncResponse = await fetch(`${serverUrl}/api/jira/projects/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!syncResponse.ok) {
        const syncError = await parseApiError(syncResponse);
        throw new Error(`[JIRA_PROJECTS_${syncResponse.status}] ${syncError}`);
      }

      const response = await fetch(`${serverUrl}/api/jira/projects`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (response.ok) {
        const projects = await response.json();
        return projects;
      }

      const errorMessage = await parseApiError(response);
      throw new Error(`[JIRA_PROJECTS_${response.status}] ${errorMessage}`);
    } catch (error) {
      console.error("[Jira] Error fetching projects:", error);
      throw error instanceof Error
        ? error
        : new Error("Failed to fetch projects");
    }
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.JIRA_SET_DEFAULT_PROJECT,
    async (_, projectId: string): Promise<{ success: boolean }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("JIRA_SET_DEFAULT_PROJECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/jira/default-project`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify({ projectId }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error("[Jira] Error setting default project:", errorText);
          return { success: false };
        }

        return { success: true };
      } catch (error) {
        console.error("[Jira] Error setting default project:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.JIRA_TEAM_MEMBERS,
    async (): Promise<JiraTeamMember[]> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("JIRA_TEAM_MEMBERS");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/jira/members`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          console.error("[Jira] Error fetching members:", response.status);
          return [];
        }

        return (await response.json()) as JiraTeamMember[];
      } catch (error) {
        console.error("[Jira] Error fetching members:", error);
        return [];
      }
    }
  );

  // ============================================
  // Slack Integration handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.SLACK_STATUS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return {
        connected: false,
        workspaceName: null,
        workspaceId: null,
        installedAt: null,
      };
    }

    if (isOffline()) {
      warnOffline("SLACK_STATUS");
      return {
        connected: false,
        workspaceName: null,
        workspaceId: null,
        installedAt: null,
      };
    }

    try {
      // Gateway proxies to communication-service
      const response = await fetch(`${serverUrl}/api/slack/status`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        return {
          connected: false,
          workspaceName: null,
          workspaceId: null,
          installedAt: null,
        };
      }

      const data = (await response.json()) as {
        connected: boolean;
        workspaceName?: string;
        workspaceId?: string;
        installedAt?: string;
      };

      return {
        connected: data.connected ?? false,
        workspaceName: data.workspaceName ?? null,
        workspaceId: data.workspaceId ?? null,
        installedAt: data.installedAt ?? null,
      };
    } catch (error) {
      console.error("[Slack] Error fetching status:", error);
      return {
        connected: false,
        workspaceName: null,
        workspaceId: null,
        installedAt: null,
      };
    }
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.NOTION_STATUS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    const disconnected = {
      connected: false,
      workspaceName: null,
      workspaceIcon: null,
    };

    if (!tokens?.accessToken) {
      return disconnected;
    }

    if (isOffline()) {
      warnOffline("NOTION_STATUS");
      return disconnected;
    }

    try {
      const response = await fetch(`${serverUrl}/api/notion/status`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        return disconnected;
      }

      const data = (await response.json()) as {
        connected: boolean;
        workspaceName?: string;
        workspaceIcon?: string;
      };

      return {
        connected: data.connected ?? false,
        workspaceName: data.workspaceName ?? null,
        workspaceIcon: data.workspaceIcon ?? null,
      };
    } catch (error) {
      console.error("[Notion] Error fetching status:", error);
      return disconnected;
    }
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.NOTION_CONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    if (isOffline()) {
      warnOffline("NOTION_CONNECT");
      throw new Error("Offline");
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30_000);
      const response = await fetch(`${serverUrl}/api/notion/oauth/url`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const text = await response.text();
        console.error("[Notion] OAuth error:", text);
        throw new Error(`Error: ${response.status}`);
      }

      const data = (await response.json()) as { url: string };

      if (!data.url) {
        throw new Error("No OAuth URL received");
      }

      if (!(await safeOpenExternal(data.url))) {
        throw new Error("Blocked unsafe OAuth URL");
      }

      // Poll for connection status (user completing OAuth in browser)
      const notionStatus = await pollIntegrationStatus({
        maxAttempts: 120, // 2 minutes timeout
        fetchStatus: createJsonStatusFetcher<{
          connected?: boolean;
          workspaceName?: string;
        }>(`${serverUrl}/api/notion/status`, tokens.accessToken),
        isConnected: (s) => !!s.connected,
      });

      if (notionStatus) {
        console.log("[Notion] OAuth completed successfully");

        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.NOTION_CALLBACK, {
            success: true,
            workspaceName: notionStatus.workspaceName,
          });
        }

        return { success: true, workspaceName: notionStatus.workspaceName };
      }

      throw new Error("Connection timed out");
    } catch (error) {
      console.error("[Notion] Error during OAuth:", error);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error instanceof Error ? error : new Error("Unknown error");
    }
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.NOTION_DISCONNECT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("NOTION_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/notion/disconnect`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        return { success: response.ok };
      } catch (error) {
        console.error("[Notion] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.SLACK_CONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    if (isOffline()) {
      warnOffline("SLACK_CONNECT");
      throw new Error("Offline");
    }

    try {
      // Get OAuth install URL from gateway (which routes to communication-service)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30_000);
      const response = await fetch(`${serverUrl}/api/slack/oauth/install-url`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const message = await readIntegrationApiError(
          response,
          "Slack connection failed"
        );
        console.error("[Slack] OAuth error:", message);
        throw new Error(message);
      }

      const data = (await response.json()) as { url: string };

      if (!data.url) {
        throw new Error("No OAuth URL received");
      }

      // Open browser for OAuth
      if (!(await safeOpenExternal(data.url))) {
        throw new Error("Blocked unsafe OAuth URL");
      }

      // Poll for connection status (user completing OAuth in browser)
      const slackStatus = await pollIntegrationStatus({
        maxAttempts: 120, // 2 minutes timeout
        fetchStatus: createJsonStatusFetcher<{
          connected?: boolean;
          workspaceName?: string;
        }>(`${serverUrl}/api/slack/status`, tokens.accessToken),
        isConnected: (s) => !!s.connected,
      });

      if (slackStatus) {
        console.log("[Slack] OAuth completed successfully");

        // Notify renderer
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.SLACK_CALLBACK, {
            success: true,
            workspaceName: slackStatus.workspaceName,
          });
        }

        return { success: true, workspaceName: slackStatus.workspaceName };
      }

      throw new Error("Connection timed out");
    } catch (error) {
      console.error("[Slack] Error during OAuth:", error);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error instanceof Error ? error : new Error("Unknown error");
    }
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_DISCONNECT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("SLACK_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/slack/disconnect`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        return { success: response.ok };
      } catch (error) {
        console.error("[Slack] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.SLACK_CHANNELS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return [];
    }

    if (isOffline()) {
      warnOffline("SLACK_CHANNELS");
      return [];
    }

    try {
      const response = await fetch(`${serverUrl}/api/slack/channels`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        return [];
      }

      return await response.json();
    } catch (error) {
      console.error("[Slack] Error fetching channels:", error);
      return [];
    }
  });

  // ============================================
  // Slack Channel Monitor handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_MONITORS_LIST,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("SLACK_MONITORS_LIST");
        return [];
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/channel-monitors`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) return [];
        return await response.json();
      } catch (error) {
        console.error("[Slack] Error fetching monitors:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_MONITORS_CREATE,
    async (
      _,
      input: {
        channelId: string;
        channelName?: string;
        filterKeywords?: string[];
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_MONITORS_CREATE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/channel-monitors`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(input),
          }
        );

        if (!response.ok) {
          return { success: false, error: `Error: ${response.status}` };
        }

        return { success: true, monitor: await response.json() };
      } catch (error) {
        console.error("[Slack] Error creating monitor:", error);
        return { success: false, error: "Failed to create channel monitor" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_MONITORS_UPDATE,
    async (
      _,
      id: string,
      input: {
        isActive?: boolean;
        filterKeywords?: string[];
        monitorThreads?: boolean;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_MONITORS_UPDATE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/channel-monitors/${id}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(input),
          }
        );

        if (!response.ok) {
          return { success: false, error: `Error: ${response.status}` };
        }

        return { success: true, monitor: await response.json() };
      } catch (error) {
        console.error("[Slack] Error updating monitor:", error);
        return { success: false, error: "Failed to update channel monitor" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_MONITORS_DELETE,
    async (_, id: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("SLACK_MONITORS_DELETE");
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/channel-monitors/${id}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok };
      } catch (error) {
        console.error("[Slack] Error deleting monitor:", error);
        return { success: false };
      }
    }
  );

  // ============================================
  // Slack Suggestions handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_LIST,
    async (
      _,
      options?: {
        status?: string;
        contextType?: string;
        contextId?: string;
        limit?: number;
        offset?: number;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { suggestions: [], total: 0, limit: 20, offset: 0 };
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_LIST");
        return { suggestions: [], total: 0, limit: 20, offset: 0 };
      }

      try {
        const params = new URLSearchParams();
        if (options?.status) params.set("status", options.status);
        if (options?.contextType)
          params.set("contextType", options.contextType);
        if (options?.contextId) params.set("contextId", options.contextId);
        if (options?.limit) params.set("limit", options.limit.toString());
        if (options?.offset) params.set("offset", options.offset.toString());

        const response = await fetch(
          `${serverUrl}/api/slack/suggestions?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return { suggestions: [], total: 0, limit: 20, offset: 0 };
        }

        return await response.json();
      } catch (error) {
        console.error("[Slack] Error fetching suggestions:", error);
        return { suggestions: [], total: 0, limit: 20, offset: 0 };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_GET,
    async (_, suggestionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_GET");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/suggestions/${suggestionId}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return null;
        }

        return await response.json();
      } catch (error) {
        console.error("[Slack] Error fetching suggestion:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_SEND,
    async (_, suggestionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_SEND");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/suggestions/${suggestionId}/send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            message?: string;
          };
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        return { success: true, suggestion: await response.json() };
      } catch (error) {
        console.error("[Slack] Error sending suggestion:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_SKIP,
    async (_, suggestionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_SKIP");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/suggestions/${suggestionId}/skip`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            message?: string;
          };
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        return { success: true, suggestion: await response.json() };
      } catch (error) {
        console.error("[Slack] Error skipping suggestion:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_EDIT,
    async (
      _,
      suggestionId: string,
      edits: {
        message?: string;
        recipientId?: string;
        recipientName?: string;
        recipientType?: "user" | "channel";
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_EDIT");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/suggestions/${suggestionId}/edit`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify(edits),
          }
        );

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            message?: string;
          };
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        return { success: true, suggestion: await response.json() };
      } catch (error) {
        console.error("[Slack] Error editing suggestion:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_PENDING_COUNT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return 0;
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_PENDING_COUNT");
        return 0;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/suggestions?status=pending&limit=1`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return 0;
        }

        const data = (await response.json()) as { total?: number };
        return data.total ?? 0;
      } catch (error) {
        console.error("[Slack] Error fetching pending count:", error);
        return 0;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_SUGGESTIONS_SNOOZE,
    async (_, suggestionId: string, until: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_SUGGESTIONS_SNOOZE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/slack/suggestions/${suggestionId}/snooze`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ until }),
          }
        );

        if (!response.ok) {
          const error = await parseApiError(response);
          return { success: false, error };
        }

        return { success: true };
      } catch (error) {
        console.error("[Slack] Error snoozing suggestion:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_PROACTIVE_CONFIG_GET,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SLACK_PROACTIVE_CONFIG_GET");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/slack/proactive/config`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_PROACTIVE_CONFIG_UPDATE,
    async (_, updates: Record<string, unknown>) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("SLACK_PROACTIVE_CONFIG_UPDATE");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/slack/proactive/config`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_PROACTIVE_RUN,
    async (_, input: Record<string, unknown>) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_PROACTIVE_RUN");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(`${serverUrl}/api/slack/proactive/run`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(input),
        });

        if (!response.ok) {
          const error = await parseApiError(response);
          return { success: false, error };
        }

        return response.json();
      } catch (error) {
        console.error("[Slack] Error running proactive flow:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  // ============================================
  // Slack Participant Matching handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SLACK_MATCH_PARTICIPANTS,
    async (
      _,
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
    }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("SLACK_MATCH_PARTICIPANTS");
        return { success: false, error: "Offline" };
      }

      try {
        console.info("[Slack] Matching participants for meeting", {
          meetingId,
          participantEmailCount: participantEmails.length,
        });

        const response = await fetch(
          `${serverUrl}/api/slack/match-participants`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ meetingId, participantEmails }),
          }
        );

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          console.error("[Slack] Match participants request failed", {
            meetingId,
            participantEmailCount: participantEmails.length,
            status: response.status,
            message: errorData.message ?? null,
          });
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        const data = (await response.json()) as {
          matches: Array<{
            participantEmail: string;
            participantName: string;
            slackUserId: string | null;
            slackUserName: string | null;
            slackAvatarUrl: string | null;
            matchConfidence: "high" | "medium" | "low" | "none";
          }>;
        };

        return { success: true, matches: data.matches };
      } catch (error) {
        console.error("[Slack] Error matching participants:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  // ============================================
  // Microsoft Teams Integration handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.TEAMS_STATUS, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    const disconnected = {
      connected: false,
      tenantName: null,
      tenantId: null,
      installedAt: null,
    };

    if (!tokens?.accessToken) {
      return disconnected;
    }

    if (isOffline()) {
      warnOffline("TEAMS_STATUS");
      return disconnected;
    }

    try {
      const response = await fetch(`${serverUrl}/api/teams/status`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        return disconnected;
      }

      const data = (await response.json()) as {
        connected: boolean;
        tenantName?: string | null;
        tenantId?: string | null;
        installedAt?: string | null;
        botInstalled?: boolean;
        warnings?: string[];
      };

      return {
        connected: data.connected ?? false,
        tenantName: data.tenantName ?? null,
        tenantId: data.tenantId ?? null,
        installedAt: data.installedAt ?? null,
        botInstalled: data.botInstalled,
        warnings: data.warnings,
      };
    } catch (error) {
      console.error("[Teams] Error fetching status:", error);
      return disconnected;
    }
  });

  ipcHandlerRegistry.registerHandler(IPC_CHANNELS.TEAMS_CONNECT, async () => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      throw new Error("Not authenticated");
    }

    if (isOffline()) {
      warnOffline("TEAMS_CONNECT");
      throw new Error("Offline");
    }

    try {
      // Generate a state nonce and pass it to the gateway so it can round-trip
      // back on the completion deep link (collabute://open?integration=teams)
      // for CSRF validation in handleTeamsOAuthComplete.
      const state = createOAuthState("teams");

      // Get admin-consent install URL from gateway (routes to communication-service)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30_000);
      const installUrl = new URL(`${serverUrl}/api/teams/oauth/install-url`);
      installUrl.searchParams.set("state", state);
      const response = await fetch(installUrl.toString(), {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const text = await response.text();
        console.error("[Teams] Install URL error:", text);
        throw new Error(`Error: ${response.status}`);
      }

      const data = (await response.json()) as { url: string };

      if (!data.url) {
        throw new Error("No install URL received");
      }

      // Open browser for admin consent
      if (!(await safeOpenExternal(data.url))) {
        throw new Error("Blocked unsafe install URL");
      }

      // Poll for connection status (admin completing consent in browser)
      const teamsStatus = await pollIntegrationStatus({
        maxAttempts: 120, // 2 minutes timeout
        fetchStatus: createJsonStatusFetcher<{
          connected?: boolean;
          tenantName?: string | null;
        }>(`${serverUrl}/api/teams/status`, tokens.accessToken),
        isConnected: (s) => !!s.connected,
      });

      if (teamsStatus) {
        console.log("[Teams] Admin consent completed successfully");

        // Notify renderer
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.TEAMS_CALLBACK, {
            success: true,
            tenantName: teamsStatus.tenantName ?? undefined,
          });
        }

        return {
          success: true,
          tenantName: teamsStatus.tenantName ?? undefined,
        };
      }

      throw new Error("Connection timed out");
    } catch (error) {
      console.error("[Teams] Error during connect:", error);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error instanceof Error ? error : new Error("Unknown error");
    }
  });

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_DISCONNECT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("TEAMS_DISCONNECT");
        return { success: false };
      }

      try {
        const response = await fetch(`${serverUrl}/api/teams/disconnect`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        return { success: response.ok };
      } catch (error) {
        console.error("[Teams] Error disconnecting:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_TEAMS_LIST,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("TEAMS_TEAMS_LIST");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/teams/teams`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return [];
        }

        return await response.json();
      } catch (error) {
        console.error("[Teams] Error fetching teams:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_CHANNELS,
    async (_, teamId?: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("TEAMS_CHANNELS");
        return [];
      }

      try {
        const params = new URLSearchParams();
        if (teamId) params.set("teamId", teamId);
        const query = params.toString();
        const response = await fetch(
          `${serverUrl}/api/teams/channels${query ? `?${query}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return [];
        }

        return await response.json();
      } catch (error) {
        console.error("[Teams] Error fetching channels:", error);
        return [];
      }
    }
  );

  // ============================================
  // Teams Channel Monitor handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_MONITORS_LIST,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("TEAMS_MONITORS_LIST");
        return [];
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/channel-monitors`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) return [];
        return await response.json();
      } catch (error) {
        console.error("[Teams] Error fetching monitors:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_MONITORS_CREATE,
    async (
      _,
      input: {
        teamId: string;
        teamName?: string;
        channelId: string;
        channelName?: string;
        filterKeywords?: string[];
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAMS_MONITORS_CREATE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/channel-monitors`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(input),
          }
        );

        if (!response.ok) {
          return { success: false, error: `Error: ${response.status}` };
        }

        return { success: true, monitor: await response.json() };
      } catch (error) {
        console.error("[Teams] Error creating monitor:", error);
        return { success: false, error: "Failed to create channel monitor" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_MONITORS_UPDATE,
    async (
      _,
      id: string,
      input: {
        isActive?: boolean;
        filterKeywords?: string[];
        monitorThreads?: boolean;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAMS_MONITORS_UPDATE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/channel-monitors/${id}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(input),
          }
        );

        if (!response.ok) {
          return { success: false, error: `Error: ${response.status}` };
        }

        return { success: true, monitor: await response.json() };
      } catch (error) {
        console.error("[Teams] Error updating monitor:", error);
        return { success: false, error: "Failed to update channel monitor" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_MONITORS_DELETE,
    async (_, id: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false };
      }

      if (isOffline()) {
        warnOffline("TEAMS_MONITORS_DELETE");
        return { success: false };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/channel-monitors/${id}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok };
      } catch (error) {
        console.error("[Teams] Error deleting monitor:", error);
        return { success: false };
      }
    }
  );

  // ============================================
  // Teams Suggestions handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_SUGGESTIONS_LIST,
    async (
      _,
      options?: {
        status?: string;
        limit?: number;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("TEAMS_SUGGESTIONS_LIST");
        return [];
      }

      try {
        const params = new URLSearchParams();
        if (options?.status) params.set("status", options.status);
        if (options?.limit) params.set("limit", options.limit.toString());
        const query = params.toString();

        const response = await fetch(
          `${serverUrl}/api/teams/suggestions${query ? `?${query}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return [];
        }

        return await response.json();
      } catch (error) {
        console.error("[Teams] Error fetching suggestions:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_SUGGESTIONS_SEND,
    async (_, suggestionId: string, messageOverride?: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAMS_SUGGESTIONS_SEND");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/suggestions/${suggestionId}/send`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify(messageOverride ? { messageOverride } : {}),
          }
        );

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            message?: string;
          };
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        return (await response.json()) as {
          success: boolean;
          messageId?: string;
          error?: string;
        };
      } catch (error) {
        console.error("[Teams] Error sending suggestion:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_SUGGESTIONS_DISMISS,
    async (_, suggestionId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAMS_SUGGESTIONS_DISMISS");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/suggestions/${suggestionId}/dismiss`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            message?: string;
          };
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        return (await response.json()) as { success: boolean };
      } catch (error) {
        console.error("[Teams] Error dismissing suggestion:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_SUGGESTIONS_PENDING_COUNT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return 0;
      }

      if (isOffline()) {
        warnOffline("TEAMS_SUGGESTIONS_PENDING_COUNT");
        return 0;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/teams/suggestions?status=pending&limit=100`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return 0;
        }

        const data = (await response.json()) as unknown[];
        return Array.isArray(data) ? data.length : 0;
      } catch (error) {
        console.error("[Teams] Error fetching pending count:", error);
        return 0;
      }
    }
  );

  // ============================================
  // Teams Proactive handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_PROACTIVE_CONFIG_GET,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("TEAMS_PROACTIVE_CONFIG_GET");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/teams/proactive/config`, {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_PROACTIVE_CONFIG_UPDATE,
    async (_, updates: Record<string, unknown>) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("TEAMS_PROACTIVE_CONFIG_UPDATE");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/teams/proactive/config`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_PROACTIVE_RUN,
    async (_, input: Record<string, unknown>) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAMS_PROACTIVE_RUN");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(`${serverUrl}/api/teams/proactive/run`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(input),
        });

        if (!response.ok) {
          const error = await parseApiError(response);
          return { success: false, error };
        }

        return response.json();
      } catch (error) {
        console.error("[Teams] Error running proactive flow:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  // ============================================
  // Teams Participant Matching handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAMS_MATCH_PARTICIPANTS,
    async (
      _,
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
    }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAMS_MATCH_PARTICIPANTS");
        return { success: false, error: "Offline" };
      }

      try {
        console.info("[Teams] Matching participants for meeting", {
          meetingId,
          participantEmailCount: participantEmails.length,
        });

        const response = await fetch(
          `${serverUrl}/api/teams/match-participants`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ meetingId, participantEmails }),
          }
        );

        if (!response.ok) {
          const errorData = (await response.json()) as { message?: string };
          console.error("[Teams] Match participants request failed", {
            meetingId,
            participantEmailCount: participantEmails.length,
            status: response.status,
            message: errorData.message ?? null,
          });
          return {
            success: false,
            error: errorData.message ?? `Error: ${response.status}`,
          };
        }

        const data = (await response.json()) as {
          matches: Array<{
            participantEmail: string;
            participantName: string;
            aadUserId: string | null;
            teamsUserName: string | null;
            teamsAvatarUrl: string | null;
            matchConfidence: "high" | "medium" | "low" | "none";
          }>;
        };

        return { success: true, matches: data.matches };
      } catch (error) {
        console.error("[Teams] Error matching participants:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  // ============================================
  // Onboarding handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ONBOARDING_COMPLETE,
    async (
      _,
      data: { name: string; companyName: string; role: string }
    ): Promise<OnboardingCompleteResult> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("ONBOARDING_COMPLETE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(`${serverUrl}/api/onboarding/complete`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const errorMsg = await parseApiError(response);
          return { success: false, error: errorMsg };
        }

        const result = (await response.json()) as OnboardingCompleteResult;
        if (!result.success) {
          return result;
        }

        const currentUser = authService.getCurrentUser();
        if (currentUser) {
          authService.updateUser(
            applyOrganizationOnboardingResult(currentUser, result)
          );
        }

        return result;
      } catch (error) {
        console.error("[Onboarding] Error completing onboarding:", error);
        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Something went wrong. Please try again.",
        };
      }
    }
  );

  // ============================================
  // Personal Onboarding handler
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ONBOARDING_COMPLETE_PERSONAL,
    async (
      _,
      data: { name: string; role: string }
    ): Promise<PersonalOnboardingCompleteResult> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("ONBOARDING_COMPLETE_PERSONAL");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/onboarding/complete-personal`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify(data),
          }
        );

        if (!response.ok) {
          const errorMsg = await parseApiError(response);
          return { success: false, error: errorMsg };
        }

        const currentUser = authService.getCurrentUser();
        if (currentUser) {
          authService.updateUser(
            applyPersonalOnboardingResult(currentUser, data.name)
          );
        }

        return { success: true };
      } catch (error) {
        console.error(
          "[Onboarding] Error completing personal onboarding:",
          error
        );
        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Something went wrong. Please try again.",
        };
      }
    }
  );

  // ============================================
  // Skip Onboarding handler
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ONBOARDING_SKIP,
    async (): Promise<{ success: boolean; error?: string }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("ONBOARDING_SKIP");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(`${serverUrl}/api/onboarding/skip`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          const errorMsg = await parseApiError(response);
          return { success: false, error: errorMsg };
        }

        const result = (await response.json()) as { success: boolean };

        // Update the current user in auth service to mark onboarding as skipped
        const currentUser = authService.getCurrentUser();
        if (currentUser) {
          authService.updateUser({
            ...currentUser,
            needsOnboarding: false,
          });
        }

        return result;
      } catch (error) {
        console.error("[Onboarding] Error skipping onboarding:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  // ============================================
  // Agent access handlers (MCP apps and API keys)
  // ============================================

  const listAgentAccess = async (channel: string, path: string) => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) return null;

    if (isOffline()) {
      warnOffline(channel);
      return null;
    }

    try {
      const response = await fetch(`${serverUrl}${path}`, {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      });
      if (!response.ok) return null;
      return response.json();
    } catch (error) {
      console.error(`[AgentAccess] Error loading ${path}:`, error);
      return null;
    }
  };

  const revokeAgentAccess = async (channel: string, path: string) => {
    const serverUrl = storageService.getResolvedApiUrl();
    const tokens = authService.getTokens();

    if (!tokens?.accessToken) {
      return { success: false, error: "Not authenticated" };
    }

    if (isOffline()) {
      warnOffline(channel);
      return { success: false, error: "Offline" };
    }

    try {
      const response = await fetch(`${serverUrl}${path}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        return { success: false, error: error.message || "Failed to revoke" };
      }

      return { success: true };
    } catch (error) {
      console.error(`[AgentAccess] Error revoking ${path}:`, error);
      return { success: false, error: "Network error" };
    }
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AGENT_ACCESS_LIST_MCP_CONNECTIONS,
    async () =>
      listAgentAccess(
        "AGENT_ACCESS_LIST_MCP_CONNECTIONS",
        "/api/mcp-connections"
      )
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AGENT_ACCESS_REVOKE_MCP_CONNECTION,
    async (_, connectionId: string) =>
      revokeAgentAccess(
        "AGENT_ACCESS_REVOKE_MCP_CONNECTION",
        `/api/mcp-connections/${encodeURIComponent(connectionId)}`
      )
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AGENT_ACCESS_LIST_API_KEYS,
    async () =>
      listAgentAccess("AGENT_ACCESS_LIST_API_KEYS", "/api/agent-tokens")
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AGENT_ACCESS_REVOKE_API_KEY,
    async (_, keyId: string) =>
      revokeAgentAccess(
        "AGENT_ACCESS_REVOKE_API_KEY",
        `/api/agent-tokens/${encodeURIComponent(keyId)}`
      )
  );

  // ============================================
  // Referral handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REFERRAL_GET_INFO,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) return null;

      if (isOffline()) {
        warnOffline("REFERRAL_GET_INFO");
        return null;
      }

      try {
        const response = await fetch(`${serverUrl}/api/referral/info`, {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        });
        if (!response.ok) return null;
        return response.json();
      } catch (error) {
        console.error("[Referral] Error getting info:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REFERRAL_GET_HISTORY,
    async (_, options?: { limit?: number; offset?: number }) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) return [];

      if (isOffline()) {
        warnOffline("REFERRAL_GET_HISTORY");
        return [];
      }

      try {
        const params = new URLSearchParams();
        if (options?.limit) params.set("limit", String(options.limit));
        if (options?.offset) params.set("offset", String(options.offset));
        const qs = params.toString();

        const response = await fetch(
          `${serverUrl}/api/referral/history${qs ? `?${qs}` : ""}`,
          { headers: { Authorization: `Bearer ${tokens.accessToken}` } }
        );
        if (!response.ok) return [];
        return response.json();
      } catch (error) {
        console.error("[Referral] Error getting history:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REFERRAL_CREDITS_BALANCE,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) return null;

      if (isOffline()) {
        warnOffline("REFERRAL_CREDITS_BALANCE");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/referral/credits/balance`,
          {
            headers: { Authorization: `Bearer ${tokens.accessToken}` },
          }
        );
        if (!response.ok) return null;
        return response.json();
      } catch (error) {
        console.error("[Referral] Error getting credit balance:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.REFERRAL_CREDITS_TRANSACTIONS,
    async (_, options?: { limit?: number; offset?: number }) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) return null;

      if (isOffline()) {
        warnOffline("REFERRAL_CREDITS_TRANSACTIONS");
        return null;
      }

      try {
        const params = new URLSearchParams();
        if (options?.limit) params.set("limit", String(options.limit));
        if (options?.offset) params.set("offset", String(options.offset));
        const qs = params.toString();

        const response = await fetch(
          `${serverUrl}/api/referral/credits/transactions${qs ? `?${qs}` : ""}`,
          { headers: { Authorization: `Bearer ${tokens.accessToken}` } }
        );
        if (!response.ok) return null;
        return response.json();
      } catch (error) {
        console.error("[Referral] Error getting credit transactions:", error);
        return null;
      }
    }
  );

  // ============================================
  // Team handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_LIST_MEMBERS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("TEAM_LIST_MEMBERS");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/team/members`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) return [];
        return await response.json();
      } catch (error) {
        console.error("[Team] Error listing members:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_LIST_INVITATIONS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("TEAM_LIST_INVITATIONS");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/team/invitations`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) return [];
        return await response.json();
      } catch (error) {
        console.error("[Team] Error listing invitations:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_SEND_INVITATION,
    async (_, email: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAM_SEND_INVITATION");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(`${serverUrl}/api/team/invite`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify({ email }),
        });

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as Record<
            string,
            unknown
          >;
          const billingError = normalizeTeamBillingError(
            errorData.billingError ?? errorData
          );
          const errorMessage =
            typeof errorData.message === "string"
              ? errorData.message
              : errorData.error &&
                  typeof errorData.error === "object" &&
                  typeof (errorData.error as Record<string, unknown>)
                    .message === "string"
                ? ((errorData.error as Record<string, unknown>)
                    .message as string)
                : (billingError?.message ?? `Error: ${response.status}`);
          return {
            success: false,
            error: errorMessage,
            billingError: billingError ?? undefined,
          };
        }

        const invitation = await response.json();
        return { success: true, invitation };
      } catch (error) {
        console.error("[Team] Error sending invitation:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_REVOKE_INVITATION,
    async (_, invitationId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAM_REVOKE_INVITATION");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/team/invitations/${invitationId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as Record<
            string,
            unknown
          >;
          const message =
            typeof errorData.message === "string"
              ? errorData.message
              : "Failed to remove invitation";
          return { success: false, error: message };
        }

        return { success: true };
      } catch (error) {
        console.error("[Team] Error revoking invitation:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_APPROVE_INVITATION,
    async (_, invitationId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAM_APPROVE_INVITATION");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/team/invitations/${invitationId}/approve`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const error = (await response.json().catch(() => ({}))) as Record<
            string,
            unknown
          >;
          const billingError = normalizeTeamBillingError(
            error.billingError ?? error
          );
          return {
            success: false,
            error:
              typeof error.message === "string"
                ? error.message
                : error.error &&
                    typeof error.error === "object" &&
                    typeof (error.error as Record<string, unknown>).message ===
                      "string"
                  ? ((error.error as Record<string, unknown>).message as string)
                  : (billingError?.message ?? "Failed to approve"),
            billingError: billingError ?? undefined,
          };
        }

        return { success: true, invitation: await response.json() };
      } catch (error) {
        console.error("[Team] Error approving invitation:", error);
        return { success: false, error: "Network error" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_REJECT_INVITATION,
    async (_, invitationId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAM_REJECT_INVITATION");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/team/invitations/${invitationId}/reject`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        return { success: response.ok };
      } catch (error) {
        console.error("[Team] Error rejecting invitation:", error);
        return { success: false };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_UPDATE_MEMBER_ROLE,
    async (_, memberId: string, role: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAM_UPDATE_MEMBER_ROLE");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/team/members/${memberId}/role`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ role }),
          }
        );

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          return {
            success: false,
            error: error.message || "Failed to update role",
          };
        }

        return { success: true, member: await response.json() };
      } catch (error) {
        console.error("[Team] Error updating member role:", error);
        return { success: false, error: "Network error" };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.TEAM_REMOVE_MEMBER,
    async (_, memberId: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("TEAM_REMOVE_MEMBER");
        return { success: false, error: "Offline" };
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/team/members/${memberId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          return {
            success: false,
            error: error.message || "Failed to remove member",
          };
        }

        return { success: true };
      } catch (error) {
        console.error("[Team] Error removing member:", error);
        return { success: false, error: "Network error" };
      }
    }
  );

  // ============================================
  // Organization Settings handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ORG_GET_SETTINGS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("ORG_GET_SETTINGS");
        return null;
      }

      try {
        const response = await fetch(`${serverUrl}/api/team/settings`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) return null;
        return await response.json();
      } catch (error) {
        console.error("[Org] Error getting settings:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ORG_UPDATE_SETTINGS,
    async (_, updates: Record<string, unknown>) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("ORG_UPDATE_SETTINGS");

      try {
        const response = await fetch(`${serverUrl}/api/team/settings`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(updates),
        });

        if (!response.ok) {
          throw new Error(await parseApiError(response));
        }

        return await response.json();
      } catch (error) {
        console.error("[Org] Error updating settings:", error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ORG_GET_ACTIVITY_LOG,
    async (
      _,
      options?: { limit?: number; offset?: number; resourceType?: string }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("ORG_GET_ACTIVITY_LOG");
        return [];
      }

      try {
        const params = new URLSearchParams();
        if (options?.limit) params.set("limit", String(options.limit));
        if (options?.offset) params.set("offset", String(options.offset));
        if (options?.resourceType)
          params.set("resourceType", options.resourceType);

        const response = await fetch(
          `${serverUrl}/api/team/activity?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) return [];
        return await response.json();
      } catch (error) {
        console.error("[Org] Error getting activity log:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ORG_LIST_INTEGRATION_SETTINGS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return [];
      }

      if (isOffline()) {
        warnOffline("ORG_LIST_INTEGRATION_SETTINGS");
        return [];
      }

      try {
        const response = await fetch(`${serverUrl}/api/team/integrations`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) return [];
        return await response.json();
      } catch (error) {
        console.error("[Org] Error listing integration settings:", error);
        return [];
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ORG_UPDATE_INTEGRATION_SETTINGS,
    async (
      _,
      integrationType: string,
      updates: {
        enabled?: boolean;
        allowedRoles?: string[];
        config?: Record<string, unknown>;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("ORG_UPDATE_INTEGRATION_SETTINGS");
        throw new Error("Offline");
      }

      const response = await fetch(
        `${serverUrl}/api/team/integrations/${encodeURIComponent(integrationType)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(updates),
        }
      );

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Failed to update integration settings`);
      }
      return await response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.ORG_GET_MY_PERMISSIONS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { role: null, permissions: [], organizationId: null };
      }

      if (isOffline()) {
        warnOffline("ORG_GET_MY_PERMISSIONS");
        return { role: null, permissions: [], organizationId: null };
      }

      try {
        const response = await fetch(`${serverUrl}/api/team/my-permissions`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return { role: null, permissions: [], organizationId: null };
        }
        return await response.json();
      } catch (error) {
        console.error("[Org] Error getting permissions:", error);
        return { role: null, permissions: [], organizationId: null };
      }
    }
  );

  // ============================================
  // Billing handlers
  // ============================================

  const createUnavailableBillingEntitlement = (reason: string) =>
    createDefaultBillingEntitlement({
      gates: {
        canRecord: false,
        canUseAI: false,
        canUsePremiumIntegrations: false,
        reason,
      },
    });

  const billingFailureMessage = (
    payload: unknown,
    status: number,
    fallback: string
  ): string => {
    const record =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : null;
    const nested = record?.error;
    const nestedMessage =
      nested &&
      typeof nested === "object" &&
      "message" in nested &&
      typeof nested.message === "string"
        ? nested.message
        : typeof record?.message === "string"
          ? record.message
          : "";
    console.error("[Billing] request failed", status, payload);
    if (
      /^(Only organization admins.*can manage billing\.|No billing customer found\. Subscribe first\.)$/.test(
        nestedMessage
      )
    ) {
      return nestedMessage;
    }
    return fallback;
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BILLING_GET_STATUS,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return createDefaultBillingStatus();
      }

      if (isOffline()) {
        warnOffline("BILLING_GET_STATUS");
        return createDefaultBillingStatus();
      }

      try {
        const response = await fetch(`${serverUrl}/api/billing/status`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          if (response.status === 403) {
            // Non-billing roles may be forbidden from billing status even when
            // the organization is subscribed. Mark as access-restricted so UI
            // does not hard-block users incorrectly.
            return createDefaultBillingStatus({
              status: "access_restricted",
            });
          }
          console.warn(
            `[Billing] Status request failed: ${response.status} ${response.statusText}`
          );
          return createDefaultBillingStatus();
        }
        return normalizeBillingStatus(
          (await response.json()) as Partial<Record<string, unknown>>
        );
      } catch (error) {
        console.error("[Billing] Error getting status:", error);
        return createDefaultBillingStatus();
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BILLING_GET_ENTITLEMENT,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return createUnavailableBillingEntitlement("NOT_AUTHENTICATED");
      }

      if (isOffline()) {
        warnOffline("BILLING_GET_ENTITLEMENT");
        return createUnavailableBillingEntitlement("OFFLINE");
      }

      try {
        const response = await fetch(`${serverUrl}/api/billing/entitlement`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          const text = await response.text().catch(() => "");
          console.warn(
            `[Billing] Entitlement request failed: ${response.status} ${response.statusText} ${text}`
          );
          return createUnavailableBillingEntitlement("ENTITLEMENT_UNAVAILABLE");
        }
        return normalizeBillingEntitlement(
          (await response.json()) as Partial<Record<string, unknown>>
        );
      } catch (error) {
        console.error("[Billing] Error getting entitlement:", error);
        return createUnavailableBillingEntitlement("ENTITLEMENT_ERROR");
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BILLING_CREATE_CHECKOUT,
    async (
      _,
      options?: { targetTier?: BillingTier; billingInterval?: BillingInterval }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("BILLING_CREATE_CHECKOUT");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/billing/checkout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({
          targetTier: options?.targetTier,
          billingInterval: options?.billingInterval,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(
          billingFailureMessage(
            err,
            response.status,
            "We couldn't open checkout. Try again."
          )
        );
      }
      return await response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BILLING_CREATE_PORTAL,
    async (
      _,
      options?: {
        returnUrl?: string;
        targetTier?: BillingTier;
        billingInterval?: BillingInterval;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("BILLING_CREATE_PORTAL");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/billing/portal`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({
          returnUrl: options?.returnUrl,
          targetTier: options?.targetTier,
          billingInterval: options?.billingInterval,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(
          billingFailureMessage(
            err,
            response.status,
            "We couldn't open billing. Try again."
          )
        );
      }
      return await response.json();
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BILLING_REQUEST_UPGRADE,
    async (_, options: { targetTier: BillingTier; feature?: string }) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      if (isOffline()) {
        warnOffline("BILLING_REQUEST_UPGRADE");
        throw new Error("Offline");
      }

      const response = await fetch(`${serverUrl}/api/billing/upgrade-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({
          targetTier: options.targetTier,
          feature: options.feature,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(
          billingFailureMessage(
            err,
            response.status,
            "We couldn't send that request. Try again."
          )
        );
      }
      return await response.json();
    }
  );
  // ============================================
  // Meeting Share handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_SHARE_TO_SLACK,
    async (
      _,
      input:
        | string
        | {
            meetingId: string;
            recipientType: "user" | "channel";
            recipientId: string;
            messageOverride?: string;
            source?: "manual" | "proactive";
          }
    ): Promise<{
      success: boolean;
      messageId?: string;
      errorCode?: string;
      errorMessage?: string;
    }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return {
          success: false,
          errorCode: "NOT_AUTHENTICATED",
          errorMessage: "Not authenticated",
        };
      }

      if (isOffline()) {
        warnOffline("MEETING_SHARE_TO_SLACK");
        return {
          success: false,
          errorCode: "OFFLINE",
          errorMessage: "Offline",
        };
      }

      const payload =
        typeof input === "string"
          ? {
              meetingId: input,
              recipientType: "channel" as const,
              recipientId: "default",
              source: "manual" as const,
            }
          : input;

      try {
        const response = await fetch(`${serverUrl}/api/slack/share-meeting`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const parsed = (await response.json().catch(() => ({}))) as {
            errorCode?: string;
            message?: string;
            error?: { message?: string };
          };
          return {
            success: false,
            errorCode: parsed.errorCode ?? `HTTP_${response.status}`,
            errorMessage:
              parsed.error?.message ??
              parsed.message ??
              "Failed to share meeting to Slack",
          };
        }

        const data = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          messageId?: string;
          errorCode?: string;
          errorMessage?: string;
        };
        return {
          success: data.success !== false,
          messageId: data.messageId,
          errorCode: data.errorCode,
          errorMessage: data.errorMessage,
        };
      } catch (error) {
        console.error("[MeetingShare] Error sharing to Slack:", error);
        return {
          success: false,
          errorCode: "NETWORK_ERROR",
          errorMessage:
            error instanceof Error ? error.message : "Unknown network error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_SHARE_TO_TEAMS,
    async (
      _,
      input: {
        meetingId: string;
        recipientType: "user" | "channel";
        recipientId: string;
        teamId?: string;
        messageOverride?: string;
        source?: "manual" | "proactive";
      }
    ): Promise<{
      success: boolean;
      messageId?: string;
      errorCode?: string;
      errorMessage?: string;
    }> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return {
          success: false,
          errorCode: "NOT_AUTHENTICATED",
          errorMessage: "Not authenticated",
        };
      }

      if (isOffline()) {
        warnOffline("MEETING_SHARE_TO_TEAMS");
        return {
          success: false,
          errorCode: "OFFLINE",
          errorMessage: "Offline",
        };
      }

      try {
        const response = await fetch(`${serverUrl}/api/teams/share-meeting`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokens.accessToken}`,
          },
          body: JSON.stringify(input),
        });

        if (!response.ok) {
          const parsed = (await response.json().catch(() => ({}))) as {
            errorCode?: string;
            message?: string;
            error?: { message?: string };
          };
          return {
            success: false,
            errorCode: parsed.errorCode ?? `HTTP_${response.status}`,
            errorMessage:
              parsed.error?.message ??
              parsed.message ??
              "Failed to share meeting to Teams",
          };
        }

        const data = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          messageId?: string;
          errorCode?: string;
          errorMessage?: string;
        };
        return {
          success: data.success !== false,
          messageId: data.messageId,
          errorCode: data.errorCode,
          errorMessage: data.errorMessage,
        };
      } catch (error) {
        console.error("[MeetingShare] Error sharing to Teams:", error);
        return {
          success: false,
          errorCode: "NETWORK_ERROR",
          errorMessage:
            error instanceof Error ? error.message : "Unknown network error",
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_SHARE_DISMISS,
    async (_, meetingId: string): Promise<void> => {
      // Dismiss is client-side only — no API call needed
      // The renderer component handles hiding the modal
      console.log(`[MeetingShare] Dismissed share for meeting ${meetingId}`);
    }
  );

  // ============================================
  // Share Link handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_GET_SHARE_LINK,
    async (
      _,
      meetingId: string
    ): Promise<{
      token: string;
      shareUrl: string;
      accessMode: "public" | "private";
      expiresAt: string;
    } | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) return null;

      if (isOffline()) {
        warnOffline("MEETING_GET_SHARE_LINK");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/share-link`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) return null;
        return await response.json();
      } catch (error) {
        console.error("[ShareLink] Error getting share link:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.MEETING_CREATE_SHARE_LINK,
    async (
      _,
      meetingId: string,
      accessMode: "public" | "private" = "private"
    ): Promise<{
      token: string;
      shareUrl: string;
      accessMode: "public" | "private";
      expiresAt: string;
    } | null> => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) return null;

      if (isOffline()) {
        warnOffline("MEETING_CREATE_SHARE_LINK");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/meetings/${meetingId}/share-link`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({
              accessMode,
              expiresInDays: accessMode === "public" ? 7 : 30,
            }),
          }
        );

        if (!response.ok) {
          const errorMessage = await parseApiError(response);
          console.error(
            "[ShareLink] Create failed:",
            response.status,
            errorMessage
          );
          throw new Error(errorMessage);
        }
        return await response.json();
      } catch (error) {
        console.error("[ShareLink] Error creating share link:", error);
        return null;
      }
    }
  );

  // ============================================
  // Memory handlers
  // ============================================

  ipcHandlerRegistry.registerHandler("memory:get-org-summary", async () => {
    try {
      const tokens = authService.getTokens();
      if (!tokens) return null;

      const serverUrl = storageService.getResolvedApiUrl();

      if (isOffline()) {
        warnOffline("MEMORY_GET_ORG_SUMMARY");
        return null;
      }

      const [profileRes, healthRes] = await Promise.all([
        fetch(`${serverUrl}/api/insights/memory/profile`, {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        }),
        fetch(`${serverUrl}/api/insights/memory/health`, {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        }),
      ]);

      if (!profileRes.ok || !healthRes.ok) return null;

      const profile = await profileRes.json();
      const health = await healthRes.json();

      const longTerm =
        health.tierDistribution?.find(
          (t: { tier: string }) => t.tier === "long"
        )?.count ?? 0;
      const shortTerm =
        health.tierDistribution?.find(
          (t: { tier: string }) => t.tier === "short"
        )?.count ?? 0;

      return {
        terminology: profile.terminology ?? [],
        commonTopics: profile.commonTopics ?? [],
        priorityBias: profile.priorityBias ?? "neutral",
        lastUpdated: profile.lastUpdated ?? "",
        health: {
          totalNodes: health.totalNodes ?? 0,
          longTerm,
          shortTerm,
        },
        activeTopics: (profile.commonTopics ?? []).map((name: string) => ({
          name,
          mentions: 0,
          trend: "stable" as const,
        })),
      };
    } catch {
      return null;
    }
  });

  ipcHandlerRegistry.registerHandler(
    "memory:search",
    async (
      _event,
      request: MemorySearchRequest
    ): Promise<MemorySearchResponse> => {
      const tokens = authService.getTokens();
      if (!tokens?.accessToken) {
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("MEMORY_SEARCH");

      const serverUrl = storageService.getResolvedApiUrl();
      const response = await fetch(`${serverUrl}/api/insights/memory/search`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        const errorMessage = await parseApiError(response);
        throw new Error(errorMessage);
      }

      return (await response.json()) as MemorySearchResponse;
    }
  );

  ipcHandlerRegistry.registerHandler(
    "memory:get-meeting-connections",
    async (
      _event,
      meetingId: string
    ): Promise<MeetingConnectionsResponse | null> => {
      try {
        const tokens = authService.getTokens();
        if (!tokens?.accessToken) return null;

        if (isOffline()) {
          warnOffline("MEMORY_GET_MEETING_CONNECTIONS");
          return null;
        }

        const serverUrl = storageService.getResolvedApiUrl();
        const response = await fetch(
          `${serverUrl}/api/insights/memory/meetings/${encodeURIComponent(meetingId)}/connections`,
          {
            headers: { Authorization: `Bearer ${tokens.accessToken}` },
          }
        );

        if (!response.ok) {
          console.error(
            "[Memory] getMeetingConnections failed",
            response.status,
            await response.text().catch(() => "")
          );
          return null;
        }

        return (await response.json()) as MeetingConnectionsResponse;
      } catch (error) {
        console.error("[Memory] getMeetingConnections error", error);
        return null;
      }
    }
  );

  // ============================================
  // Shell handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.SHELL_OPEN_EXTERNAL,
    async (_, url: string): Promise<{ success: boolean }> => {
      try {
        return { success: await safeOpenExternal(url) };
      } catch (error) {
        console.error("[Shell] Error opening external URL:", error);
        return { success: false };
      }
    }
  );

  // ============================================
  // Feedback handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FEEDBACK_UPLOAD,
    async (
      _,
      data: {
        sourceType: string;
        title: string;
        content: string;
        files: Array<{ name: string; data: number[]; type: string }>;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        console.error("[Feedback] Upload failed: Not authenticated");
        return { success: false, error: "Not authenticated" };
      }

      if (isOffline()) {
        warnOffline("FEEDBACK_UPLOAD");
        return { success: false, error: "Offline" };
      }

      try {
        const formData = new FormData();
        formData.append("sourceType", data.sourceType);
        formData.append("title", data.title);
        formData.append("content", data.content);

        // Add files if present
        if (data.files && data.files.length > 0) {
          for (const f of data.files) {
            const buffer = Buffer.from(f.data);
            const blob = new Blob([buffer], {
              type: f.type || "application/octet-stream",
            });
            formData.append("files", blob, f.name);
          }
        }

        console.log(
          `[Feedback] Uploading feedback to ${serverUrl}/api/feedback/upload`
        );

        const response = await fetch(`${serverUrl}/api/feedback/upload`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
            // Don't set Content-Type - FormData will set it with boundary
          },
          body: formData,
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          const errorMessage = errorText || `HTTP ${response.status}`;
          console.error(
            `[Feedback] Upload failed: ${response.status} - ${errorMessage}`
          );
          return { success: false, error: errorMessage };
        }

        const result = await response.json();
        console.log("[Feedback] Upload successful:", result.id || "unknown");
        return result;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Feedback] Upload error:", errorMessage, error);
        return {
          success: false,
          error: errorMessage,
        };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FEEDBACK_LIST,
    async (
      _,
      filters?: { page?: number; limit?: number; sourceType?: string }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }

      if (isOffline()) {
        warnOffline("FEEDBACK_LIST");
        return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }

      try {
        const params = new URLSearchParams();
        if (filters?.page) params.set("page", filters.page.toString());
        if (filters?.limit) params.set("limit", filters.limit.toString());
        if (filters?.sourceType) params.set("sourceType", filters.sourceType);

        const queryString = params.toString();
        const response = await fetch(
          `${serverUrl}/api/feedback${queryString ? `?${queryString}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
        }

        return await response.json();
      } catch (error) {
        console.error("[Feedback] List error:", error);
        return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FEEDBACK_GET,
    async (_, id: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("FEEDBACK_GET");
        return null;
      }

      try {
        const response = await fetch(`${serverUrl}/api/feedback/${id}`, {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        });

        if (!response.ok) {
          return null;
        }

        return await response.json();
      } catch (error) {
        console.error("[Feedback] Get error:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.FEEDBACK_SEARCH,
    async (_, query: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }

      if (isOffline()) {
        warnOffline("FEEDBACK_SEARCH");
        return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }

      try {
        const params = new URLSearchParams({ q: query });
        const response = await fetch(
          `${serverUrl}/api/feedback/search?${params}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
        }

        return await response.json();
      } catch (error) {
        console.error("[Feedback] Search error:", error);
        return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
      }
    }
  );

  // ============================================
  // Insights handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INSIGHTS_DASHBOARD,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        console.error("[Insights] Dashboard failed: Not authenticated");
        throw new Error("Not authenticated. Please sign in again.");
      }

      ensureOnlineOrThrow("INSIGHTS_DASHBOARD");

      try {
        console.log(
          `[Insights] Fetching dashboard from ${serverUrl}/api/product-insights/dashboard`
        );
        const response = await fetch(
          `${serverUrl}/api/product-insights/dashboard`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          console.error(
            `[Insights] Dashboard failed: ${response.status} - ${errorText}`
          );
          throw new Error(
            `Server error (${response.status}). Please try again later.`
          );
        }

        const data = await response.json();
        console.log("[Insights] Dashboard loaded successfully");
        return data;
      } catch (error) {
        if (error instanceof Error && error.message.includes("Server error")) {
          throw error;
        }
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Insights] Dashboard error:", errorMessage, error);
        throw new Error(
          "Cannot connect to server. Check that the gateway is running."
        );
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INSIGHTS_PAIN_POINTS,
    async (_, options?: { page?: number; limit?: number }) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { insights: [], total: 0, limit: 20, offset: 0 };
      }

      if (isOffline()) {
        warnOffline("INSIGHTS_PAIN_POINTS");
        return { insights: [], total: 0, limit: 20, offset: 0 };
      }

      try {
        const params = new URLSearchParams();
        // Convert page to offset (page 1 = offset 0, page 2 = offset limit, etc.)
        if (options?.page && options?.limit) {
          params.set("offset", ((options.page - 1) * options.limit).toString());
        } else if (options?.page) {
          params.set("offset", ((options.page - 1) * 20).toString());
        }
        if (options?.limit) params.set("limit", options.limit.toString());

        const queryString = params.toString();
        const response = await fetch(
          `${serverUrl}/api/product-insights/pain-points${queryString ? `?${queryString}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          console.error(
            `[Insights] Pain points failed: ${response.status} - ${errorText}`
          );
          return { insights: [], total: 0, limit: 20, offset: 0 };
        }

        return await response.json();
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Insights] Pain points error:", errorMessage, error);
        return { insights: [], total: 0, limit: 20, offset: 0 };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INSIGHTS_FEATURE_REQUESTS,
    async (_, options?: { page?: number; limit?: number }) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return { insights: [], total: 0, limit: 20, offset: 0 };
      }

      if (isOffline()) {
        warnOffline("INSIGHTS_FEATURE_REQUESTS");
        return { insights: [], total: 0, limit: 20, offset: 0 };
      }

      try {
        const params = new URLSearchParams();
        // Convert page to offset (page 1 = offset 0, page 2 = offset limit, etc.)
        if (options?.page && options?.limit) {
          params.set("offset", ((options.page - 1) * options.limit).toString());
        } else if (options?.page) {
          params.set("offset", ((options.page - 1) * 20).toString());
        }
        if (options?.limit) params.set("limit", options.limit.toString());

        const queryString = params.toString();
        const response = await fetch(
          `${serverUrl}/api/product-insights/feature-requests${queryString ? `?${queryString}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          console.error(
            `[Insights] Feature requests failed: ${response.status} - ${errorText}`
          );
          return { insights: [], total: 0, limit: 20, offset: 0 };
        }

        return await response.json();
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error(
          "[Insights] Feature requests error:",
          errorMessage,
          error
        );
        return { insights: [], total: 0, limit: 20, offset: 0 };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INSIGHTS_DETAIL,
    async (_, id: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("INSIGHTS_DETAIL");
        return null;
      }

      try {
        const response = await fetch(
          `${serverUrl}/api/product-insights/${id}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return null;
        }

        return await response.json();
      } catch (error) {
        console.error("[Insights] Detail error:", error);
        return null;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.INSIGHTS_TRENDS,
    async (_, timeRange?: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        return null;
      }

      if (isOffline()) {
        warnOffline("INSIGHTS_TRENDS");
        return null;
      }

      try {
        const params = timeRange
          ? new URLSearchParams({ range: timeRange })
          : new URLSearchParams();
        const response = await fetch(
          `${serverUrl}/api/product-insights/trends?${params}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          return null;
        }

        return await response.json();
      } catch (error) {
        console.error("[Insights] Trends error:", error);
        return null;
      }
    }
  );

  // ============================================
  // Recommendations handlers
  // ============================================

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECOMMENDATIONS_LIST,
    async (_, filters?: { status?: string; priority?: string }) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        throw new Error("Not authenticated. Please sign in again.");
      }

      ensureOnlineOrThrow("RECOMMENDATIONS_LIST");

      try {
        const params = new URLSearchParams();
        if (filters?.status) params.set("status", filters.status);
        if (filters?.priority) params.set("priority", filters.priority);

        const queryString = params.toString();
        const response = await fetch(
          `${serverUrl}/api/build-recommendations${queryString ? `?${queryString}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
            },
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          console.error(
            `[Recommendations] List failed: ${response.status} - ${errorText}`
          );
          throw new Error(
            `Server error (${response.status}). Please try again later.`
          );
        }

        return await response.json();
      } catch (error) {
        if (error instanceof Error && error.message.includes("Server error")) {
          throw error;
        }
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Recommendations] List error:", errorMessage, error);
        throw new Error(
          "Cannot connect to server. Check that the gateway is running."
        );
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECOMMENDATIONS_GENERATE,
    async () => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        console.error("[Recommendations] Generate failed: Not authenticated");
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("RECOMMENDATIONS_GENERATE");

      try {
        console.log(
          `[Recommendations] Generating recommendations at ${serverUrl}/api/build-recommendations/generate`
        );
        const response = await fetch(
          `${serverUrl}/api/build-recommendations/generate`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({}),
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          const errorMessage = errorText || `HTTP ${response.status}`;
          console.error(
            `[Recommendations] Generate failed: ${response.status} - ${errorMessage}`
          );
          throw new Error(errorMessage);
        }

        const result = await response.json();
        const count = Array.isArray(result) ? result.length : 0;
        console.log(
          `[Recommendations] Generated successfully: ${count} recommendations`
        );
        return result;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Recommendations] Generate error:", errorMessage, error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECOMMENDATIONS_APPROVE,
    async (
      _,
      id: string,
      options?: {
        createTask?: boolean;
        taskTitle?: string;
        taskDescription?: string;
      }
    ) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        console.error("[Recommendations] Approve failed: Not authenticated");
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("RECOMMENDATIONS_APPROVE");

      try {
        const response = await fetch(
          `${serverUrl}/api/build-recommendations/${id}/approve`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify(options || {}),
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          const errorMessage = errorText || `HTTP ${response.status}`;
          console.error(
            `[Recommendations] Approve failed: ${response.status} - ${errorMessage}`
          );
          throw new Error(errorMessage);
        }

        return await response.json();
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Recommendations] Approve error:", errorMessage, error);
        throw error;
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.RECOMMENDATIONS_REJECT,
    async (_, id: string, reason?: string) => {
      const serverUrl = storageService.getResolvedApiUrl();
      const tokens = authService.getTokens();

      if (!tokens?.accessToken) {
        console.error("[Recommendations] Reject failed: Not authenticated");
        throw new Error("Not authenticated");
      }

      ensureOnlineOrThrow("RECOMMENDATIONS_REJECT");

      try {
        const response = await fetch(
          `${serverUrl}/api/build-recommendations/${id}/reject`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tokens.accessToken}`,
            },
            body: JSON.stringify({ reason }),
          }
        );

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          const errorMessage = errorText || `HTTP ${response.status}`;
          console.error(
            `[Recommendations] Reject failed: ${response.status} - ${errorMessage}`
          );
          throw new Error(errorMessage);
        }

        return await response.json();
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[Recommendations] Reject error:", errorMessage, error);
        throw error;
      }
    }
  );

  // ─── Behavior Learning ──────────────────────────────────────────
  const fetchBehaviorEndpoint = async (
    path: string,
    init?: RequestInit
  ): Promise<Response | null> => {
    let accessToken = await authService.getFreshAccessToken();
    if (!accessToken) {
      return null;
    }

    const serverUrl = storageService.getResolvedApiUrl();
    const request = (token: string) =>
      fetch(`${serverUrl}${path}`, {
        ...init,
        headers: {
          ...init?.headers,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

    let response = await request(accessToken);
    if (response.status === 401) {
      accessToken = await authService.getFreshAccessToken({
        forceRefresh: true,
      });
      if (accessToken) {
        response = await request(accessToken);
      }
    }

    return response;
  };

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AI_BEHAVIOR_PREFERENCES_GET,
    async (): Promise<AiBehaviorPreferences> => {
      ensureOnlineOrThrow("AI_BEHAVIOR_PREFERENCES_GET");

      const response = await fetchBehaviorEndpoint(
        "/api/agent-preferences/behavior"
      );
      if (!response) {
        throw new Error("Not authenticated");
      }
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as AiBehaviorPreferences;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.AI_BEHAVIOR_PREFERENCES_UPDATE,
    async (
      _,
      updates: UpdateAiBehaviorPreferencesInput
    ): Promise<AiBehaviorPreferences> => {
      ensureOnlineOrThrow("AI_BEHAVIOR_PREFERENCES_UPDATE");

      const response = await fetchBehaviorEndpoint(
        "/api/agent-preferences/behavior",
        {
          method: "PUT",
          body: JSON.stringify(updates),
        }
      );
      if (!response) {
        throw new Error("Not authenticated");
      }
      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      return (await response.json()) as AiBehaviorPreferences;
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BEHAVIOR_RECORD_EVENTS,
    async (
      _,
      events: BehaviorEventInput[]
    ): Promise<BehaviorRecordResponse> => {
      const batch = Array.isArray(events)
        ? events
            .filter((event) => event && typeof event === "object")
            .slice(0, 50)
        : [];

      if (batch.length === 0) {
        return { recorded: 0 };
      }

      if (isOffline()) {
        warnOffline("BEHAVIOR_RECORD_EVENTS");
        return { recorded: 0, skipped: true, error: "Offline" };
      }

      try {
        const response = await fetchBehaviorEndpoint("/api/behavior/events", {
          method: "POST",
          body: JSON.stringify({ events: batch }),
        });

        if (!response) {
          return { recorded: 0, skipped: true, error: "Not authenticated" };
        }

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          console.warn(
            `[Behavior] Event recording skipped: ${response.status} ${errorText}`
          );
          return {
            recorded: 0,
            error: errorText || `HTTP ${response.status}`,
          };
        }

        const payload = (await response.json().catch(() => null)) as {
          recorded?: unknown;
        } | null;
        return {
          recorded:
            typeof payload?.recorded === "number" ? payload.recorded : 0,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown behavior error";
        console.warn("[Behavior] Event recording failed:", message);
        return { recorded: 0, error: message };
      }
    }
  );

  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.BEHAVIOR_GET_PROFILE,
    async (): Promise<BehaviorAdaptationProfile | null> => {
      if (isOffline()) {
        warnOffline("BEHAVIOR_GET_PROFILE");
        return null;
      }

      try {
        const response = await fetchBehaviorEndpoint("/api/behavior/profile");
        if (!response || !response.ok) {
          return null;
        }

        return (await response
          .json()
          .catch(() => null)) as BehaviorAdaptationProfile | null;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown behavior error";
        console.warn("[Behavior] Profile fetch failed:", message);
        return null;
      }
    }
  );

  // ─── PostHog Analytics ──────────────────────────────────────────
  // Set session context from renderer to link main process logs with session replay
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.POSTHOG_SET_SESSION_CONTEXT,
    (_, sessionId: string | null, distinctId: string | null) => {
      posthogLogger.setSessionContext(sessionId, distinctId);
      return { success: true };
    }
  );

  // Log from renderer to main process PostHog logger
  ipcHandlerRegistry.registerHandler(
    IPC_CHANNELS.POSTHOG_LOG,
    (
      _,
      level: "trace" | "debug" | "info" | "warn" | "error" | "fatal",
      message: string,
      context?: Record<string, unknown>
    ) => {
      switch (level) {
        case "trace":
          posthogLogger.trace(message, context);
          break;
        case "debug":
          posthogLogger.debug(message, context);
          break;
        case "info":
          posthogLogger.info(message, context);
          break;
        case "warn":
          posthogLogger.warn(message, context);
          break;
        case "error":
          posthogLogger.error(message, context);
          break;
        case "fatal":
          posthogLogger.fatal(message, context);
          break;
      }
      return { success: true };
    }
  );
}
