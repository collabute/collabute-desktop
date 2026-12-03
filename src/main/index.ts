import {
  app,
  BrowserWindow,
  screen,
  shell,
  nativeImage,
  nativeTheme,
  session,
  protocol,
  net,
  Menu,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  ipcMain,
  dialog,
} from "electron";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import { registerIpcHandlers } from "./ipc/handlers";
import { registerFlowVoiceProfileHandlers } from "./ipc/flow-voice-profile";
import {
  registerYearInReviewHandlers,
  YEAR_IN_REVIEW_POSTER_PRELOAD_FILE,
} from "./ipc/year-in-review";
import {
  ARTIFACT_SCHEME_PRIVILEGES,
  guardArtifactFrames,
  isArtifactUrl,
  registerArtifactProtocol,
} from "./services/artifacts/artifact-preview";
import { browserService } from "./services/browser/browser-service";
import { PermissionsService } from "./services/permissions";
import { StorageService } from "./services/storage";
import { RecordingService } from "./services/recording";
import { LiveCueEngine } from "./services/live-cues/live-cue-engine";
import {
  boundsOnRecordingPillEdge,
  clampRecordingPillBounds,
  isQuestionText,
  nearestRecordingPillEdge,
  RECORDING_PILL_COLLAPSED,
  shouldProtectRecordingPill,
} from "../shared/lib/live-cues";
import { SpeechInputService } from "./services/speech-input";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  migrateDictationShortcutForAgent,
  normalizeAgentShortcut,
} from "../shared/dictation-shortcut";
import {
  DEFAULT_DICTATION_MICS,
  normalizeDictationMics,
} from "../shared/dictation-mic";
import { parseDictationHistory } from "../shared/dictation-history";
import { readDictationAllowance } from "./services/dictation/dictation-quota-client";
import { reportFlowTake } from "./services/dictation/flow-words-client";
import { SystemDictationController } from "./services/dictation/system-dictation";
import { DictationStore } from "./services/dictation/dictation-store";
import { DictationAudioStore } from "./services/dictation/dictation-audio-store";
import {
  AgentJobsService,
  parseJobAction,
} from "./services/voice/agent-jobs-service";
import { toFlowVoiceState } from "../shared/types/notch";
import type { VoicePaywallReason } from "../shared/voice-agent";
import { LocalAgentsService } from "./services/local-agents/local-agents-service";
import { runL0Check } from "./services/local-agents/l0-check";
import { createFlowBrowser } from "./services/local-agents/flow-browser";
import { JobSessions } from "./services/local-agents/job-sessions";
import { LocalAgentJobs } from "./services/local-agents/local-agent-jobs";
import type { LocalAgentCommand } from "./services/local-agents/socket-protocol";
import { LocalProjects } from "./services/local-agents/projects";
import {
  LocalAgentsSettingsStore,
  openTerminalSignIn,
} from "./services/local-agents/agents-settings";
import { registerLocalAgentsIpc } from "./services/local-agents/settings-ipc";
import { CodexAgent } from "./services/local-agents/codex-agent";
import { runL3Check } from "./services/local-agents/l3-check";
import { runL6Check } from "./services/local-agents/l6-check";
import {
  classifyVoiceDecision,
  runVoiceTurn,
} from "./services/voice/voice-agent-client";
import { CloudBrowserService } from "./services/cloud-browser/cloud-browser-service";
import { FlowChromeService } from "./services/flow-chrome/flow-chrome-service";
import { openInBrowser } from "./services/flow-chrome/open-in-browser";
import { parseFlowChromeInstalledLink } from "../shared/flow-chrome";
import { openStreamWindow } from "./services/cloud-browser/stream-window";
import { playSoftChime } from "./services/voice/chime";
import { notchService } from "./services/notch/notch-service";
import { routeFinishedDictation } from "./services/dictation/route-transcript";
import { cleanDictationSegments } from "./services/dictation/dictation-clean-client";
import { transcribeFlowAudio } from "./services/dictation/flow-transcribe-client";
import { transformDictationText } from "./services/dictation/dictation-transform-client";
import { DictationTransformController } from "./services/dictation/transform-controller";
import { AuthService } from "./services/auth";
import { DesktopCaptureOrchestrator } from "./services/desktop-capture-orchestrator";
import { MeetingApiClient } from "./services/api/meeting-api-client";
import { NotificationService } from "./services/notification.service";
import { UserNotificationClient } from "./services/websocket/user-notification-client";
import { NetworkMonitor } from "./services/network-monitor";
import { MeetingDetectorService } from "./services/meeting-detector.service";
import { QuitHold } from "./services/quit-hold";
import { MeetingEndSoftCancel } from "./services/meeting-end-soft-cancel";
import { SOFT_CANCEL_MS } from "./services/meeting-end-detection";
import {
  isSameMeetingPrompt,
  meetingPromptsToDismiss,
  MeetingPromptSuppression,
  shouldUpdateMeetingPromptInPlace,
  type MeetingPromptIdentityInput,
} from "./services/meeting-prompt-suppression";
import {
  findMatchingCalendarEvent,
  normalizeMeetingMatchText,
  resolveRecordingMeetingUrl,
} from "./services/calendar/calendar-event-match";
import { TrayManager } from "./tray/tray-manager";
import { idleTrayTooltip } from "./tray/tray-tooltip";
import { setMainLanguage, tMain } from "./i18n";
import { updaterService } from "./services/updater";
import {
  IPC_CHANNELS,
  type BookingProvider,
  type CalendarEvent,
  type CalendarEventReminder,
  type DesktopCaptureOrigin,
  type MeetingDetectedPromptPayload,
  type MeetingEndedPromptPayload,
  type DetectedAction,
  type DetectedActionDispatchResponse,
  type LiveCueViewState,
  type MeetingActionsResponse,
  type RecordingStartResponse,
  type RecordingState,
  type SettingsTabId,
  type ThemeMode,
  type TrayNavigationEvent,
  type UpcomingMeetingContext,
  type UiPreferences,
  type DictationHistoryEntry,
  type UpdateStatus,
} from "../shared/types";
import { ipcHandlerRegistry } from "./utils/ipc-handler-registry";
import { timerRegistry } from "./utils/timer-registry";
import { ipcBroadcaster } from "./utils/ipc-broadcaster";
import { mainProcessMonitor } from "./utils/performance-monitor";
import { consumeOAuthState } from "./utils/oauth-state-store";
import { BOOKING_PROVIDER_CONFIG } from "./ipc/calendar-providers";
import { posthogLogger } from "./services/posthog-logger";
import {
  isHostnameAllowed,
  isSafeExternalUrl,
  safeOpenExternal,
} from "./utils/safe-open-external";
import {
  parseIntegrationOAuthCompletion,
  parseMcpConnectorOAuthCompletion,
  redactDeepLinkForLog,
  type McpConnectorOAuthCompletion,
} from "./lib/integration-oauth-completion";
import { completeMcpConnectorOAuth } from "./ipc/mcp-connectors";
import { formatLogArgs } from "./lib/log-line";
import { createReadinessGate } from "./lib/readiness-gate";
import {
  attachRendererReadyQueue,
  createRendererReadyQueue,
  isReadySignalFromMainFrame,
} from "./lib/renderer-ready-queue";
import { createFetchWithAuthRetry } from "./lib/fetch-with-auth-retry";
import {
  appBackgroundColor,
  hidesMenuBars,
  mainWindowChrome,
  mainWindowHasOpaqueBackground,
} from "./lib/window-chrome";
import { resolveUserDataSuffix } from "../shared/lib/release-environment";
import { isRecordingActive } from "../shared/lib/is-recording-active";
import {
  resolveAgentMessageAction,
  toAgentSafeDeepLink,
} from "../shared/agent-message";
import {
  DEFAULT_APP_LANGUAGE,
  normalizeAppLanguage,
} from "../shared/i18n/languages";
import {
  normalizeVoiceLanguage,
  normalizeVoiceRepliesMode,
  resolveVoiceLanguage,
} from "../shared/types";

const debugElectron =
  process.env.DEBUG_ELECTRON === "1" ||
  process.argv.includes("--debug-electron");
const debugCalendarMatching =
  process.env.COLLABUTE_CALENDAR_MATCH_DEBUG === "1";

const TRAY_CALENDAR_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const UPDATE_LAUNCH_CHECK_DELAY_MS = 5_000;
const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const TRAY_CALENDAR_HOURS_AHEAD = 48;
/** Longest a quit waits for the meeting recording to stop and end. */
const QUIT_STOP_RECORDING_MS = 35_000;
/**
 * The stop's budget during a restart, shutdown or logout: macOS cancels a
 * restart that an app holds up, so the meeting is left for the next launch
 * to end instead.
 */
const SESSION_END_STOP_RECORDING_MS = 4_000;
/** Meeting ids whose end call is still owed (offline stop, quit). */
const PENDING_MEETING_ENDS_KEY = "pendingMeetingEnds";
const AUTH_REFRESH_QUIT_GRACE_MS = 5000;

app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("disable-software-rasterizer");
if (debugElectron) {
  app.commandLine.appendSwitch("enable-logging");
}

// Shipped builds don't offer Inspect / DevTools. Dev runs and
// --debug-electron keep them. Closing on open (rather than devTools: false)
// leaves webContents.debugger working for the built-in browser agent.
const devToolsAllowed = !app.isPackaged || debugElectron;
if (!devToolsAllowed) {
  app.on("web-contents-created", (_event, contents) => {
    contents.on("devtools-opened", () => contents.closeDevTools());
  });
}

const PRODUCT_NAME = process.env.COLLABUTE_PRODUCT_NAME ?? "Collabute";
const APP_BUNDLE_ID =
  process.env.COLLABUTE_APP_BUNDLE_ID ?? "com.collabute.desktop";
const PROTOCOL_SCHEME = process.env.COLLABUTE_PROTOCOL_SCHEME ?? "collabute";
const PROTOCOL_PREFIX = `${PROTOCOL_SCHEME}://`;

if (process.platform === "win32") {
  app.setAppUserModelId(APP_BUNDLE_ID);
}

app.setName(PRODUCT_NAME);

// Non-production builds (local dev, develop gateway, packaged non-production) must
// never share `userData` with the production app. WorkOS refresh tokens are
// single-use and bound to one WorkOS environment; two builds reading and
// rotating the same secure-storage.json guarantee that the other build's next
// refresh replays a spent token and gets signed out.
const userDataSuffix = resolveUserDataSuffix({
  isPackaged: app.isPackaged,
  releaseEnvironment: process.env.COLLABUTE_RELEASE_ENV,
  apiUrl: process.env.COLLABUTE_API_URL,
});
if (userDataSuffix) {
  app.setPath(
    "userData",
    path.join(app.getPath("appData"), `${PRODUCT_NAME}-${userDataSuffix}`)
  );
}

// Only now is `userData` final; the updater writes its runtime config there.
updaterService.initialize();

// Register custom protocol BEFORE app.ready so the renderer can load via a proper
// origin instead of file:// (which breaks ES module scripts in packaged Electron apps).
protocol.registerSchemesAsPrivileged([
  {
    scheme: "collabute-app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
  // Sandboxed previews of agent-written HTML (chat artifacts).
  ARTIFACT_SCHEME_PRIVILEGES,
]);

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;

class CollabuteApp {
  private static readonly UI_PREFERENCES_KEY = "ui_preferences";
  private static readonly DICTATION_HISTORY_KEY = "dictation_history";
  private static readonly DEFAULT_UI_PREFERENCES: UiPreferences = {
    recordingPillEnabled: true,
    autoStartRecordingEnabled: false,
    recordingPillEdge: "bottom",
    meetingDetailSplitNotesTranscript: false,
    hideToTrayOnClose: true,
    dictationShortcut: DEFAULT_DICTATION_SHORTCUT,
    agentShortcut: DEFAULT_AGENT_SHORTCUT,
    browserAgentEnabled: false,
    language: DEFAULT_APP_LANGUAGE,
    voiceReplies: "always",
    voiceLanguage: "auto",
    dictationCleanLive: true,
    dictationLearn: true,
    dictationHoldToTalk: false,
    dictationKeepAudio: true,
    dictationMilestones: true,
    dictationMics: DEFAULT_DICTATION_MICS,
    // A fresh install never had ⌘ as the dictation default.
    dictationShortcutMigratedForAgent: true,
  };

  private mainWindow: BrowserWindow | null = null;
  /**
   * Connector claim links wait here on a cold start: macOS can deliver
   * open-url before the app is ready, the session is loaded and the window
   * that shows the outcome has loaded.
   */
  private readonly mcpClaimGate = createReadinessGate([
    "app",
    "auth",
    "window",
  ] as const);
  /**
   * Messages for the main window's App wait here until App says it has
   * subscribed (WINDOW_RENDERER_READY), and again after each reload. The
   * preload doesn't buffer, and App loads in its own chunk after the page
   * has finished loading, so did-finish-load is too early.
   */
  private readonly mainWindowMessages = createRendererReadyQueue();
  private recordingPillWindow: BrowserWindow | null = null;
  private meetingPromptWindow: BrowserWindow | null = null;
  private meetingEndPromptWindow: BrowserWindow | null = null;
  private trayManager: TrayManager | null = null;
  /** Background jobs on the notch, for the Windows tray menu. */
  private notchJobCount = 0;
  private permissionsService: PermissionsService;
  private storageService: StorageService;
  private recordingService: RecordingService;
  private liveCueEngine: LiveCueEngine;
  private desktopCaptureOrchestrator: DesktopCaptureOrchestrator;
  private speechInputService: SpeechInputService;
  private systemDictation: SystemDictationController;
  private dictationTransforms: DictationTransformController;
  private agentJobs!: AgentJobsService;
  /** Codex, Claude and Grok on this Mac, driven for Flow. Keeps the Mac awake while one runs. */
  private readonly localAgents = new LocalAgentsService({
    keepAwake: {
      start: () => powerSaveBlocker.start("prevent-app-suspension"),
      stop: (id) => powerSaveBlocker.stop(id),
    },
    logsDir: () => app.getPath("logs"),
  });
  /** Settings → Agents on this Mac: which agents, which one first, how much they may do. */
  private readonly localAgentsSettings = new LocalAgentsSettingsStore(() =>
    path.join(app.getPath("userData"), "local-agents-settings.json")
  );
  /** Folders the agents work in: the user's own list plus git repos we find. */
  private readonly localProjects = new LocalProjects({
    file: () => path.join(app.getPath("userData"), "local-agent-projects.json"),
    // Documents and Desktop need macOS permission: dev builds already have
    // it, packaged ones search there once the user asks in Settings.
    searchProtected: () =>
      !app.isPackaged || this.localAgentsSettings.current().searchProtected,
  });
  /** Flow's coding jobs on this Mac: started over the notification socket. */
  private readonly localAgentJobs = new LocalAgentJobs({
    service: this.localAgents,
    projects: this.localProjects,
    report: async (jobId, events) => {
      await this.requestApi(
        "POST",
        `/api/agent-jobs/${encodeURIComponent(jobId)}/events`,
        { events }
      );
    },
    browser: createFlowBrowser({
      fetch: (url, init) => net.fetch(url, init),
      apiUrl: () => this.storageService.getResolvedApiUrl(),
      accessToken: () => this.authService.getFreshAccessToken(),
    }),
    // Computer mode: the user's Mac apps through the notch helper's
    // Accessibility bridge; it never moves the cursor.
    mac: { call: (op, args) => notchService.ax(op, args) },
    scratchDir: () => {
      const dir = path.join(app.getPath("userData"), "agent-workspace");
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    },
    sessions: new JobSessions(() =>
      path.join(app.getPath("userData"), "local-agent-sessions.json")
    ),
    log: (line) => console.log(`[LocalAgents] ${line}`),
    onJobsChanged: () => void this.reportLocalAgents(),
    isEnabled: (id) =>
      !this.localAgentsSettings.current().disabled.includes(id),
    preferred: () => {
      const preferred = this.localAgentsSettings.current().preferred;
      return preferred === "auto" ? null : preferred;
    },
    autonomy: () => this.localAgentsSettings.current().autonomy,
  });
  private localAgentsPresenceTimer: NodeJS.Timeout | null = null;
  /** The last socket commands for agent runs, for the voice checks. */
  private readonly localAgentCommands: LocalAgentCommand[] = [];
  private cloudBrowser!: CloudBrowserService;
  private flowChrome!: FlowChromeService;
  private screenLocked = false;
  /** From the notch helper's audio-output watch; null until it reports. */
  private headphonesConnected: boolean | null = null;
  private authService: AuthService;
  private notificationService: NotificationService;
  private userNotificationClient: UserNotificationClient;
  private meetingDetector: MeetingDetectorService;
  private meetingEndSoftCancel = new MeetingEndSoftCancel();
  private networkMonitor: NetworkMonitor;
  private uiPreferences: UiPreferences;
  private dictationHistory: DictationHistoryEntry[] = [];
  private dictationStore: DictationStore;
  private recordingPillDismissed = false;
  private recordingPillDragging = false;
  private recordingPillSize = RECORDING_PILL_COLLAPSED;
  private previousRecordingStatus: RecordingState["status"] = "idle";
  /** Dismissals ("Not now") and the per-meeting prompt rate limit. */
  private readonly meetingPromptSuppression = new MeetingPromptSuppression();
  private meetingSoonResetTimer: NodeJS.Timeout | null = null;
  private meetingPromptAutoHideTimer: NodeJS.Timeout | null = null;
  private pendingMeetingPrompt: MeetingDetectedPromptPayload | null = null;
  private pendingMeetingEndPrompt: MeetingEndedPromptPayload | null = null;
  private trayCalendarEvents: CalendarEvent[] = [];
  private trayCalendarRefreshTimer: NodeJS.Timeout | null = null;
  private trayCalendarRefreshing = false;
  private updateCheckTimer: NodeJS.Timeout | null = null;
  private isQuitting = false;
  private quitWaitedForRefresh = false;
  private quitStoppedRecording = false;
  private readonly quitHold = new QuitHold();
  private systemSessionEnding = false;
  private logStream: fs.WriteStream | null = null;

  constructor() {
    this.permissionsService = new PermissionsService();
    this.storageService = new StorageService();
    this.recordingService = new RecordingService();
    this.liveCueEngine = new LiveCueEngine({
      listActions: (meetingId) => this.listMeetingActions(meetingId),
      getSpeakerNames: () => this.recordingService.getLiveSpeakerNames()?.names,
      judgeCoach: (text, meetingId) => this.judgeLiveCoach(text, meetingId),
    });
    this.liveCueEngine.onChange((state) => {
      this.syncRecordingPillCue(state);
    });
    // Kept per account: another account's token can't end these meetings.
    const pendingEndsKey = () => {
      const userId = this.authService.getCurrentUser()?.id;
      return userId ? `${PENDING_MEETING_ENDS_KEY}:${userId}` : null;
    };
    this.recordingService.setPendingEndStore({
      load: () => {
        const key = pendingEndsKey();
        const raw = key ? this.storageService.getSecure(key) : null;
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed)
          ? parsed.filter((id): id is string => typeof id === "string")
          : [];
      },
      save: (ids) => {
        const key = pendingEndsKey();
        if (!key) return;
        if (ids.length === 0) this.storageService.remove(key);
        else this.storageService.setSecure(key, JSON.stringify(ids));
      },
    });
    this.recordingService.onTranscription((segment) => {
      this.liveCueEngine.ingestTranscript(segment);
    });
    this.recordingService.onNotice((notice) => {
      if (notice === "stream_lost") {
        this.notificationService.showNotification(
          tMain("Recording isn't reaching Collabute"),
          tMain(
            "Collabute lost its connection and stopped retrying. Stop this recording and start a new one."
          )
        );
      } else {
        this.notificationService.showNotification(
          tMain("Recording stopped"),
          tMain(
            "The microphone or system audio stopped working. What reached Collabute is saved."
          )
        );
      }
    });
    this.authService = new AuthService(this.storageService);
    this.desktopCaptureOrchestrator = new DesktopCaptureOrchestrator();
    this.notificationService = new NotificationService(this.storageService);
    this.userNotificationClient = new UserNotificationClient();
    this.meetingDetector = new MeetingDetectorService({
      getCallAudioSnapshot: () => ({
        lastSpeechAt: this.recordingService.getLastSpeechAt(),
        lastMicSpeechAt: this.recordingService.getLastMicSpeechAt(),
        lastSystemSpeechAt: this.recordingService.getLastSystemSpeechAt(),
        hasHeardSpeech: this.recordingService.hasHeardCallAudio(),
        isPaused: this.recordingService.getState().status === "paused",
        isMeetingRoom: this.isMeetingRoomRecording(),
      }),
    });
    this.networkMonitor = new NetworkMonitor();
    this.speechInputService = new SpeechInputService(
      this.permissionsService,
      this.recordingService
    );
    // Stored preferences and history are encrypted, and safeStorage can't
    // decrypt before the app is ready (on macOS too), so they load in
    // onReady. Read here, they fell back to defaults on every launch: the
    // dictation shortcut reset and the history was replaced.
    this.uiPreferences = CollabuteApp.DEFAULT_UI_PREFERENCES;
    const dictationStore = new DictationStore(
      this.storageService,
      (channel, payload) => {
        if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
        this.mainWindow.webContents.send(channel, payload);
      }
    );
    this.dictationStore = dictationStore;
    this.systemDictation = new SystemDictationController({
      isMeetingRecordingActive: () => {
        const status = this.recordingService.getState().status;
        return (
          status === "starting" ||
          status === "recording" ||
          status === "paused" ||
          status === "stopping"
        );
      },
      subscribeRecording: (handler) =>
        this.recordingService.onStateChanged(handler),
      getShortcut: () => this.uiPreferences.dictationShortcut,
      saveShortcut: (shortcut) => {
        this.uiPreferences = {
          ...this.uiPreferences,
          dictationShortcut: shortcut,
        };
        this.persistUiPreferences();
      },
      getAgentShortcut: () => this.uiPreferences.agentShortcut,
      saveAgentShortcut: (shortcut) => {
        this.uiPreferences = {
          ...this.uiPreferences,
          agentShortcut: shortcut,
        };
        this.persistUiPreferences();
      },
      loadHistory: () => this.dictationHistory,
      saveHistory: (entries) => this.persistDictationHistory(entries),
      audio: new DictationAudioStore(
        path.join(app.getPath("userData"), "dictation-audio"),
        () => randomUUID()
      ),
      keepAudio: () => this.uiPreferences.dictationKeepAudio,
      loadStats: () => dictationStore.loadStats(this.dictationHistory),
      saveStats: (stats) => dictationStore.saveStats(stats),
      loadDictionary: () => dictationStore.loadDictionary(),
      saveDictionary: (entries) => dictationStore.saveDictionary(entries),
      loadSnippets: () => dictationStore.loadSnippets(),
      saveSnippets: (snippets) => dictationStore.saveSnippets(snippets),
      transformDictation: (text) =>
        this.dictationTransforms.transformDictation(text),
      transformShortcut: () => this.dictationTransforms.shortcut(),
      onShortcutCapture: (capturing) =>
        this.dictationTransforms.setCapturing(capturing),
      readAllowance: () => this.fetchDictationAllowance(),
      requestPaywall: (reason) => this.openDictationPaywall(reason),
      routeTranscript: (transcript, cleaned) =>
        routeFinishedDictation({
          apiUrl: this.storageService.getResolvedApiUrl(),
          accessToken: this.authService.getTokens()?.accessToken ?? "",
          transcript,
          cleaned,
        }),
      transcribeAudio: async (wav, language) => {
        const accessToken =
          (await this.authService.getFreshAccessToken({
            minValidityMs: 45_000,
          })) ??
          this.authService.getTokens()?.accessToken ??
          "";
        const result = await transcribeFlowAudio(
          {
            apiUrl: this.storageService.getResolvedApiUrl(),
            accessToken,
            fetch: (url, init) => net.fetch(url, init),
          },
          { wav, language }
        );
        return result.status === "ok" ? result.text : null;
      },
      cleanSegments: (request) =>
        cleanDictationSegments(
          {
            apiUrl: this.storageService.getResolvedApiUrl(),
            accessToken: this.authService.getTokens()?.accessToken ?? "",
            // Chromium's stack keeps the connection warm between segments.
            fetch: (url, init) => net.fetch(url, init),
          },
          request
        ),
      cleanLive: () => this.uiPreferences.dictationCleanLive,
      learnCorrections: () => this.uiPreferences.dictationLearn,
      holdToTalk: () => this.uiPreferences.dictationHoldToTalk,
      dictationMics: () =>
        this.uiPreferences.dictationMics ?? DEFAULT_DICTATION_MICS,
      openMicSettings: () => this.openSettingsFromTray("dictation"),
      onFlowTake: (take) => {
        void this.authService
          .getFreshAccessToken()
          .then((accessToken) =>
            reportFlowTake({
              apiUrl: this.storageService.getResolvedApiUrl(),
              accessToken: accessToken ?? "",
              take,
            })
          )
          .catch(() => undefined);
      },
      onCommitted: (metrics) => {
        if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
        this.mainWindow.webContents.send(
          IPC_CHANNELS.DICTATION_COMMITTED,
          metrics
        );
      },
      voiceAgent: {
        getApiUrl: () => this.storageService.getResolvedApiUrl(),
        getAccessToken: () => this.authService.getFreshAccessToken(),
      },
      openIntegrationSettings: () => this.openSettingsFromTray("integrations"),
      onJobAction: (action, jobId) => {
        void this.agentJobs.act(action, jobId);
      },
      connectCloudBrowser: () => this.cloudBrowser.connect(),
      connectChrome: () => this.flowChrome.connect(),
      voiceReplies: () => this.uiPreferences.voiceReplies,
      voiceLanguage: () =>
        resolveVoiceLanguage(this.uiPreferences.voiceLanguage),
      headphonesConnected: () => this.headphonesConnected,
    });
    this.dictationTransforms = new DictationTransformController({
      load: () => dictationStore.loadTransforms(),
      save: (settings) => dictationStore.saveTransforms(settings),
      transform: async (request) =>
        transformDictationText(
          {
            apiUrl: this.storageService.getResolvedApiUrl(),
            accessToken:
              (await this.authService
                .getFreshAccessToken()
                .catch(() => null)) ?? "",
            fetch: (url, init) => net.fetch(url, init),
          },
          request
        ),
      shortcuts: () => this.systemDictation.currentShortcuts(),
      voiceBusy: () => this.systemDictation.isVoiceBusy(),
      language: () => resolveVoiceLanguage(this.uiPreferences.voiceLanguage),
      onMetrics: (metrics) => {
        if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
        this.mainWindow.webContents.send(
          IPC_CHANNELS.DICTATION_TRANSFORMED,
          metrics
        );
      },
    });
    this.agentJobs = new AgentJobsService({
      request: (method, path) => this.requestApi(method, path),
      userState: () => ({
        inMeeting: this.isMeetingRecordingActive(),
        idleMs: powerMonitor.getSystemIdleTime() * 1000,
        screenLocked: this.screenLocked,
        // macOS doesn't tell apps about Focus; the notification itself will.
        focusOn: false,
        usingVoice: this.systemDictation.isVoiceBusy(),
      }),
      announce: (input) => this.systemDictation.announceJob(input),
      showChip: (input) => this.systemDictation.showJobChip(input),
      chime: () => playSoftChime(),
      push: ({ title, body, conversationId }) =>
        this.pushJobNotification(title, body, conversationId),
      openConversation: (conversationId) => this.openHomeChat(conversationId),
      watch: (jobId, title) => this.cloudBrowser.watch(jobId, title),
      setNotchJobs: (message) => {
        notchService.setJobs(message);
        // Windows: the tray menu is the way into the HUD's job tray.
        this.notchJobCount = message.items.length;
        this.trayManager?.setJobCount(this.notchJobCount);
      },
      onJobsChanged: (jobs) => {
        for (const window of BrowserWindow.getAllWindows()) {
          if (!window.isDestroyed()) {
            window.webContents.send(IPC_CHANNELS.AGENT_JOBS_CHANGED, jobs);
          }
        }
      },
    });
    ipcMain.handle(IPC_CHANNELS.AGENT_JOBS_LIST, () => this.agentJobs.list());
    ipcMain.handle(IPC_CHANNELS.AGENT_JOBS_GET, (_event, jobId: unknown) =>
      typeof jobId === "string" && jobId.trim() && jobId.length <= 128
        ? this.agentJobs.lookup(jobId.trim())
        : { status: "error" }
    );
    ipcMain.on(IPC_CHANNELS.WINDOW_RENDERER_READY, (event) => {
      const window = this.mainWindow;
      if (
        window &&
        !window.isDestroyed() &&
        isReadySignalFromMainFrame(event, window.webContents)
      ) {
        this.mainWindowMessages.markReady();
      }
    });
    // A collabute:// link in an agent's inbox message.
    ipcMain.handle(IPC_CHANNELS.INBOX_OPEN_DEEP_LINK, (_event, url: unknown) =>
      typeof url === "string"
        ? { success: this.openAgentDeepLink(url) }
        : { success: false }
    );
    ipcMain.handle(
      IPC_CHANNELS.AGENT_JOBS_ACT,
      async (_event, action: unknown, jobId: unknown) => {
        const parsed =
          typeof action === "string" && typeof jobId === "string"
            ? parseJobAction(`${action}:${jobId}`)
            : null;
        if (!parsed) return { success: false };
        await this.agentJobs.act(parsed.action, parsed.jobId);
        return { success: true };
      }
    );
    ipcMain.handle(IPC_CHANNELS.VOICE_GET_STATE, () =>
      toFlowVoiceState(notchService.getState())
    );
    ipcMain.handle(IPC_CHANNELS.VOICE_START_FLOW, () =>
      this.systemDictation.startFlow()
    );
    ipcMain.handle(IPC_CHANNELS.VOICE_STOP_FLOW, () =>
      this.systemDictation.stopFlow()
    );
    notchService.onState((state) => {
      const payload = toFlowVoiceState(state);
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) {
          window.webContents.send(IPC_CHANNELS.VOICE_STATE_CHANGED, payload);
        }
      }
    });
    this.cloudBrowser = new CloudBrowserService({
      request: (method, path) => this.requestApi(method, path),
      openWindow: openStreamWindow,
      onStatus: (status) => {
        for (const window of BrowserWindow.getAllWindows()) {
          if (!window.isDestroyed()) {
            window.webContents.send(
              IPC_CHANNELS.CLOUD_BROWSER_STATUS_CHANGED,
              status
            );
          }
        }
      },
    });
    ipcMain.handle(IPC_CHANNELS.CLOUD_BROWSER_STATUS, () =>
      this.cloudBrowser.status()
    );
    ipcMain.handle(IPC_CHANNELS.CLOUD_BROWSER_CONNECT, () =>
      this.cloudBrowser.connect()
    );
    ipcMain.handle(IPC_CHANNELS.CLOUD_BROWSER_FORGET, () =>
      this.cloudBrowser.forget()
    );
    void this.localAgentsSettings.get();
    registerLocalAgentsIpc({
      handle: (channel, listener) => ipcMain.handle(channel, listener),
      service: this.localAgents,
      projects: this.localProjects,
      settings: this.localAgentsSettings,
      signIn: (id) =>
        id === "codex"
          ? new CodexAgent().signIn((url) => void shell.openExternal(url))
          : openTerminalSignIn(id, (file) => shell.openPath(file)),
      openExternal: (url) => shell.openExternal(url),
      pickFolder: async () => {
        const result = await dialog.showOpenDialog({
          title: "Add a project folder",
          properties: ["openDirectory"],
        });
        return result.canceled ? null : (result.filePaths[0] ?? null);
      },
      changed: (state) => {
        void this.reportLocalAgents();
        for (const window of BrowserWindow.getAllWindows()) {
          if (!window.isDestroyed()) {
            window.webContents.send(IPC_CHANNELS.LOCAL_AGENTS_CHANGED, state);
          }
        }
      },
    });
    // The extension's own ID, per API environment (DEV and PROD builds differ).
    const flowChromeExtensionKey = () =>
      `flow_chrome_extension_id:${this.storageService.getResolvedApiUrl()}`;
    this.flowChrome = new FlowChromeService({
      request: (method, path, body) => this.requestApi(method, path, body),
      openInBrowser,
      confirmPairing: async () => {
        const options: Electron.MessageBoxOptions = {
          type: "question",
          buttons: ["Connect", "Cancel"],
          defaultId: 0,
          cancelId: 1,
          title: "Connect Flow in Chrome?",
          message: "Connect Flow to this browser?",
          detail:
            "A browser asked to connect Flow in Chrome to your Collabute account. Continue only if you just added Flow or pressed Connect in its toolbar button.",
        };
        const window = this.mainWindow;
        const { response } =
          window && !window.isDestroyed()
            ? await dialog.showMessageBox(window, options)
            : await dialog.showMessageBox(options);
        return response === 0;
      },
      extensionId: {
        get: () => this.storageService.getSecure(flowChromeExtensionKey()),
        set: (id) =>
          id
            ? this.storageService.setSecure(flowChromeExtensionKey(), id)
            : this.storageService.remove(flowChromeExtensionKey()),
      },
      showUnpackedExtension: async () => {
        if (app.isPackaged) return false;
        const dir =
          process.env.COLLABUTE_FLOW_CHROME_DIR ??
          path.join(
            os.homedir(),
            "Documents",
            "collabute-browser-companion",
            "dist"
          );
        if (!fs.existsSync(path.join(dir, "manifest.json"))) return false;
        shell.showItemInFolder(path.join(dir, "manifest.json"));
        return true;
      },
      onStatus: (status) => {
        for (const window of BrowserWindow.getAllWindows()) {
          if (!window.isDestroyed()) {
            window.webContents.send(
              IPC_CHANNELS.FLOW_CHROME_STATUS_CHANGED,
              status
            );
          }
        }
      },
    });
    ipcMain.handle(IPC_CHANNELS.FLOW_CHROME_STATUS, () =>
      this.flowChrome.status()
    );
    ipcMain.handle(IPC_CHANNELS.FLOW_CHROME_CONNECT, () =>
      this.flowChrome.connect()
    );
    notchService.onAudioRoute((headphones) => {
      this.headphonesConnected = headphones;
    });

    // Global error handlers for main process
    process.on("unhandledRejection", (reason) => {
      const error =
        reason instanceof Error ? reason : new Error(String(reason));
      const message = error.message.toLowerCase();
      const isNetworkError =
        message.includes("failed to fetch") ||
        message.includes("network") ||
        message.includes("connection");

      if (isNetworkError) {
        console.warn("[Main] Suppressed network rejection:", error.message);
        return;
      }

      console.error("[Main] Unhandled promise rejection:", error);
      // Capture in PostHog for error tracking (if initialized)
      posthogLogger.captureException(error, "error", {
        component: "main",
        action: "unhandled_promise_rejection",
      });
    });

    process.on("uncaughtException", (error) => {
      console.error("[Main] Uncaught exception:", error);
      // Capture fatal error in PostHog (if initialized)
      posthogLogger.captureFatalError(error, {
        component: "main",
        action: "uncaught_exception",
      });
    });

    this.notificationService.on("notification-clicked", (data) => {
      if (data.type === "meeting-reminder" && data.meetingUrl) {
        void safeOpenExternal(data.meetingUrl);
        this.maybePromptRecordingAfterJoin({
          eventId: data.eventId,
          title: data.title,
          meetingUrl: data.meetingUrl,
        });
      }

      if (data.type === "meeting-recording-start") {
        void this.startRecordingFromMeetingPrompt({
          eventId: data.eventId,
          title: data.title,
          meetingUrl: data.meetingUrl,
        });
      }

      // An agent's message opens its link: app paths through the renderer,
      // collabute:// through the deep-link handler, https in the browser.
      if (
        data.type === "inbox-notification" &&
        data.inboxType === "AGENT_MESSAGE"
      ) {
        this.openAgentMessageAction(data.actionUrl);
        return;
      }

      // A background job's inbox item opens the job's chat.
      if (
        data.type === "inbox-notification" &&
        typeof data.actionUrl === "string" &&
        data.actionUrl.startsWith("/chat/job_")
      ) {
        this.openHomeChat(data.actionUrl.slice("/chat/".length));
      }

      // Handle transcript ready click - send to renderer for navigation
      if (data.type === "transcript-ready" && data.meetingId) {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.NOTIFICATION_CLICKED, {
            type: "transcript-ready",
            meetingId: data.meetingId,
          });
        }
      }
    });

    this.notificationService.on("notification-event", (data) => {
      if (!this.mainWindow) {
        return;
      }
      this.mainWindow.webContents.send(IPC_CHANNELS.NOTIFICATION_EVENT, data);
    });

    this.userNotificationClient.on("calendarReminder", (reminder) => {
      void this.notificationService.showMeetingReminder(reminder);
      void this.refreshTrayCalendarEvents();
      if (reminder.reminderType === "10min") {
        this.setMeetingSoonTrayState(reminder.title, reminder.minutesUntil);
      }
      if (reminder.reminderType === "1min") {
        this.maybePromptMeetingRecording(reminder);
      }
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_EVENT_REMINDER,
          reminder
        );
      }
    });

    // Forward calendar watch sync status to the renderer.
    this.userNotificationClient.on("calendarWatchSyncStarted", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_WATCH_SYNC_STARTED,
          event
        );
      }
    });

    this.userNotificationClient.on("calendarWatchSyncCompleted", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.CALENDAR_WATCH_SYNC_COMPLETED,
          event
        );
      }
    });

    // Handle meeting status changes. TRANSCRIPT_READY makes the transcript
    // visible; native smart notifications are emitted through the inbox path.
    this.userNotificationClient.on("meetingStatusChanged", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_STATUS_CHANGED,
          event
        );
      }
    });

    this.userNotificationClient.on("meetingOverviewStarted", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_OVERVIEW_STARTED,
          event
        );
      }
    });

    this.userNotificationClient.on("meetingOverviewDelta", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_OVERVIEW_DELTA,
          event
        );
      }
    });

    this.userNotificationClient.on("meetingOverviewCompleted", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_OVERVIEW_COMPLETED,
          event
        );
        this.mainWindow.webContents.send(
          IPC_CHANNELS.TRANSCRIPTION_COMPLETE,
          event.meetingId,
          event.title
        );
      }
    });

    this.userNotificationClient.on("meetingOverviewFailed", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_OVERVIEW_FAILED,
          event
        );
      }
    });

    this.userNotificationClient.on("meetingPrepReady", (event) => {
      this.mainWindow?.webContents.send(IPC_CHANNELS.MEETING_PREP_READY, event);
    });

    // Handle post-meeting share ready events
    this.userNotificationClient.on("meetingShareReady", (event) => {
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.MEETING_SHARE_READY,
          event
        );
      }
    });

    // Handle inbox notifications (AI-generated content) - forward to renderer
    // Background agent jobs: live changes, and a fresh list after reconnects.
    this.userNotificationClient.on("agentJobUpdated", (job) => {
      this.agentJobs.update(job);
    });
    this.userNotificationClient.on("connected", () => {
      void this.agentJobs.refresh();
      void this.reportLocalAgents().then(() => {
        this.maybeRunLocalAgentsL3Check();
        this.maybeRunLocalAgentsL6Check();
      });
    });
    // Flow handed coding work to this Mac, or steers, stops or answers a run.
    this.userNotificationClient.on("localAgentCommand", (command) => {
      void this.handleLocalAgentCommand(command);
    });

    this.userNotificationClient.on("inboxNotification", (notification) => {
      this.notificationService.showInboxNotification(notification);

      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.INBOX_ON_NEW,
          notification
        );
      }
    });

    this.userNotificationClient.on("error", (error) => {
      console.warn(
        "[UserNotificationClient] Notification socket error:",
        error.message
      );
    });

    this.authService.on("authenticated", (data) => {
      this.resumePendingMeetingEnds(data.user.id);
      const tokens = this.authService.getTokens();
      if (tokens?.accessToken) {
        void this.connectUserNotifications(data.user.id, tokens.accessToken);
      }
      this.recordingService.prewarmAudioBridge();
      this.scheduleTrayCalendarRefresh();
      if (data.googleConnected) {
        void this.triggerInitialCalendarSync();
      }
    });

    this.authService.on("accountSwitched", (data) => {
      this.resumePendingMeetingEnds(data.user.id);
      // The last account's jobs leave Activity, the sidebar and the notch.
      this.agentJobs?.reset();
      void this.userNotificationClient.disconnect().then(() => {
        const tokens = this.authService.getTokens();
        if (tokens?.accessToken) {
          void this.connectUserNotifications(data.user.id, tokens.accessToken);
        }
      });
      this.trayCalendarEvents = [];
      this.scheduleTrayCalendarRefresh();
      const tokens = this.authService.getTokens();
      if (tokens?.accessToken) {
        this.recordingService.updateAuthToken(tokens.accessToken);
      }
      this.syncTrayTitle();
      this.rebuildTrayMenu();
    });

    this.authService.on("sessionRefreshed", ({ tokens }) => {
      this.userNotificationClient.updateToken(tokens.accessToken);
      this.recordingService.updateAuthToken(tokens.accessToken);
    });

    this.authService.on("logout", () => {
      this.agentJobs?.reset();
      void this.userNotificationClient.disconnect();
      this.trayCalendarEvents = [];
      if (this.trayCalendarRefreshTimer) {
        timerRegistry.clearInterval(this.trayCalendarRefreshTimer);
        this.trayCalendarRefreshTimer = null;
      }
      this.syncTrayTitle();
      this.rebuildTrayMenu();
    });

    this.networkMonitor.on("online", () => {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user?.id && tokens?.accessToken) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
        void this.refreshTrayCalendarEvents();
      }
    });

    this.recordingService.onStateChanged((state) => {
      const previousStatus = this.previousRecordingStatus;
      const wasActive =
        this.previousRecordingStatus === "starting" ||
        this.previousRecordingStatus === "recording" ||
        this.previousRecordingStatus === "paused";
      const isActive =
        state.status === "starting" ||
        state.status === "recording" ||
        state.status === "paused";

      if (!wasActive && isActive) {
        this.recordingPillDismissed = false;
        this.hideMeetingPromptOverlay();
      }
      if (!isActive) {
        this.recordingPillDismissed = false;
        this.clearDetectedMeetingWatch();
        this.liveCueEngine.stop();
      }
      this.previousRecordingStatus = state.status;
      if (state.status === "recording" && state.meetingId) {
        if (previousStatus === "paused") {
          this.meetingDetector.restartGrace();
        }
        this.watchRecordingForEnd(state.meetingId, state.meetingName);
      }
      if (isActive && state.meetingId) {
        if (!this.liveCueEngine.isActive()) {
          this.startLiveCueSession(state);
        }
        this.liveCueEngine.ingestRecordingState(state);
      }
      this.syncRecordingPillVisibility(state);
      this.syncTrayState(state);
    });

    this.meetingDetector.on("meetingDetected", (meeting) => {
      if (!this.authService.isAuthenticated()) {
        return;
      }
      console.log("[MeetingDetector] Meeting detected:", {
        appName: meeting.appName,
        title: meeting.title,
        meetingUrl: meeting.meetingUrl,
      });

      const recordingStatus = this.recordingService.getState().status;
      if (
        recordingStatus === "recording" ||
        recordingStatus === "paused" ||
        recordingStatus === "starting"
      ) {
        this.refreshWatchedMeetingIfRelated({
          detectionId: meeting.id,
          title: meeting.title,
          meetingUrl: meeting.meetingUrl,
          sourceApp: meeting.appName,
        });
        return;
      }

      this.maybePromptRecordingAfterJoin({
        eventId: `detected:${meeting.id}`,
        title: meeting.title,
        meetingUrl: meeting.meetingUrl,
        sourceApp: meeting.appName,
        detectionId: meeting.id,
      });
    });

    this.meetingDetector.on("meetingEnded", (meeting) => {
      console.log("[MeetingDetector] Meeting ended:", {
        appName: meeting.appName,
        title: meeting.title,
        reason: meeting.reason,
      });
      this.meetingPromptSuppression.meetingEnded({
        detectionId: meeting.id,
        title: meeting.title,
        meetingUrl: meeting.meetingUrl,
        sourceApp: meeting.appName,
      });
      this.handleDetectedMeetingEnded(meeting);
    });

    this.meetingDetector.on("error", (error) => {
      console.warn("[MeetingDetector] detection error:", error.message);
    });
  }

  /**
   * Tells Flow which coding agents and projects this Mac has, now and every
   * ten minutes (sign-ins and new checkouts change slowly).
   */
  private async reportLocalAgents(
    options: { refresh?: boolean } = {}
  ): Promise<void> {
    try {
      const presence = await this.localAgentJobs.presence(options);
      this.userNotificationClient.reportLocalAgents(presence);
    } catch (error) {
      console.warn("[LocalAgents] presence failed", error);
    }
    if (!this.localAgentsPresenceTimer) {
      this.localAgentsPresenceTimer = setInterval(
        () => void this.reportLocalAgents({ refresh: true }),
        10 * 60_000
      );
      this.localAgentsPresenceTimer.unref?.();
    }
  }

  private async handleLocalAgentCommand(
    command: LocalAgentCommand
  ): Promise<void> {
    this.localAgentCommands.push(command);
    if (this.localAgentCommands.length > 20) this.localAgentCommands.shift();
    try {
      if (command.type === "start") await this.localAgentJobs.start(command);
      else if (command.type === "steer")
        await this.localAgentJobs.steer(command.jobId, command.message);
      else if (command.type === "stop")
        await this.localAgentJobs.stop(command.jobId);
      else
        this.localAgentJobs.decide(
          command.jobId,
          command.approved,
          command.approvalId
        );
    } catch (error) {
      console.warn(`[LocalAgents] ${command.type} failed`, error);
    }
  }

  private async connectUserNotifications(
    userId: string,
    token: string
  ): Promise<void> {
    try {
      const wsUrl = this.storageService.getResolvedWsUrl();
      const freshToken =
        (await this.authService.getFreshAccessToken()) ?? token;
      await this.userNotificationClient.connect({
        serverUrl: wsUrl,
        token: freshToken,
        getToken: ({ forceRefresh }) =>
          this.authService.getFreshAccessToken({ forceRefresh }),
        userId,
      });
    } catch (error) {
      console.error("[App] Failed to connect to notifications:", error);
    }
  }

  private async triggerInitialCalendarSync(): Promise<void> {
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return;

    const gatewayUrl = this.storageService.getResolvedApiUrl();
    try {
      await fetch(`${gatewayUrl}/api/calendar/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      });
    } catch (error) {
      console.error("[App] Calendar sync failed:", error);
    }
  }

  private syncTrayTitle(): void {
    if (!this.trayManager || process.platform !== "darwin") {
      return;
    }

    // Keep the menu bar icon-only on macOS. The native dropdown now carries the detail.
    this.trayManager.setTitle("");
  }

  private rebuildTrayMenu(): void {
    if (!this.trayManager) return;

    const recordingState = this.recordingService.getState();
    const updateStatus = updaterService.getStatus();
    const appVersion = app.getVersion();
    const preferences = this.loadUiPreferences();

    const context: import("./tray/tray-manager").TrayMenuContext = {
      recordingState: {
        status: recordingState.status,
        meetingName: recordingState.meetingName,
        elapsedSeconds: recordingState.elapsedSeconds,
      },
      calendarEvents: this.trayCalendarEvents
        .filter((event) => new Date(event.endTime).getTime() > Date.now())
        .slice(0, 5),
      updateStatus: {
        status: updateStatus.status,
        version: "version" in updateStatus ? updateStatus.version : undefined,
      },
      appVersion,
      preferences,
      onOpenApp: () => this.showMainWindow(),
      onOpenSettings: () => this.openSettingsFromTray(),
      onStartRecording: () => {
        void this.startRecordingFromMeetingPrompt({
          captureOrigin: "TRAY",
        });
      },
      onPauseRecording: () => void this.recordingService.pause(),
      onResumeRecording: () => void this.recordingService.resume(),
      onStopRecording: () => void this.recordingService.stop(),
      onOpenMeeting: (_eventId, _title, meetingUrl, startTime, endTime) => {
        this.showMainWindow();
        this.emitTrayNavigation({
          type: "open-calendar-event",
          meetingUrl,
          startTime,
          endTime,
        });
      },
      onCheckForUpdates: () => this.checkForUpdatesManual(),
      onToggleHideToTray: () => {
        this.uiPreferences = {
          ...this.uiPreferences,
          hideToTrayOnClose: !this.uiPreferences.hideToTrayOnClose,
        };
        this.persistUiPreferences();
        this.rebuildTrayMenu();
      },
      onQuit: () => app.quit(),
    };

    this.trayManager.updateMenu(context);
  }

  private async refreshTrayCalendarEvents(): Promise<void> {
    if (!this.trayManager || this.trayCalendarRefreshing) {
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken || !this.networkMonitor.isOnline()) {
      this.trayCalendarEvents = [];
      this.syncTrayTitle();
      this.rebuildTrayMenu();
      return;
    }

    this.trayCalendarRefreshing = true;

    const serverUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(
        `${serverUrl}/api/calendar/events?hoursAhead=${TRAY_CALENDAR_HOURS_AHEAD}`,
        {
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        this.trayCalendarEvents = [];
        this.syncTrayTitle();
        this.rebuildTrayMenu();
        return;
      }

      const data = (await response.json()) as { events?: CalendarEvent[] };
      this.trayCalendarEvents = [...(data.events ?? [])].sort(
        (left, right) =>
          new Date(left.startTime).getTime() -
          new Date(right.startTime).getTime()
      );
      this.syncTrayTitle();
      this.rebuildTrayMenu();
    } catch (error) {
      console.error("[Tray] Failed to refresh calendar events:", error);
      this.trayCalendarEvents = [];
      this.syncTrayTitle();
      this.rebuildTrayMenu();
    } finally {
      this.trayCalendarRefreshing = false;
    }
  }

  private scheduleTrayCalendarRefresh(): void {
    if (this.trayCalendarRefreshTimer) {
      timerRegistry.clearInterval(this.trayCalendarRefreshTimer);
      this.trayCalendarRefreshTimer = null;
    }

    void this.refreshTrayCalendarEvents();

    this.trayCalendarRefreshTimer = timerRegistry.setInterval(() => {
      void this.refreshTrayCalendarEvents();
    }, TRAY_CALENDAR_REFRESH_INTERVAL_MS);
  }

  private normalizeEmail(value?: string | null): string | null {
    const normalized = value?.trim().toLowerCase();
    return normalized ? normalized : null;
  }

  private isSyntheticDetectedEventId(value?: string | null): boolean {
    return Boolean(value?.startsWith("detected:"));
  }

  private normalizeCalendarAttendees(event: CalendarEvent): string[] {
    const deduped = new Set<string>();
    for (const attendee of event.attendees ?? []) {
      const normalized = this.normalizeEmail(attendee);
      if (normalized) {
        deduped.add(normalized);
      }
    }
    return [...deduped];
  }

  private normalizeCalendarAttendeeDetails(event: CalendarEvent): Array<{
    email: string;
    displayName?: string | null;
    isSelf?: boolean;
  }> {
    const selfEmail = this.normalizeEmail(
      this.authService.getCurrentUser()?.email
    );
    const detailsByEmail = new Map<
      string,
      {
        email: string;
        displayName?: string | null;
        isSelf?: boolean;
      }
    >();

    for (const attendee of event.attendees ?? []) {
      const normalizedEmail = this.normalizeEmail(attendee);
      if (!normalizedEmail) continue;

      detailsByEmail.set(normalizedEmail, {
        email: normalizedEmail,
        displayName: null,
        isSelf: normalizedEmail === selfEmail,
      });
    }

    for (const profile of event.attendeeProfiles ?? []) {
      const normalizedEmail = this.normalizeEmail(profile.email);
      if (!normalizedEmail) continue;

      detailsByEmail.set(normalizedEmail, {
        email: normalizedEmail,
        displayName: profile.displayName?.trim() || null,
        isSelf: normalizedEmail === selfEmail,
      });
    }

    return [...detailsByEmail.values()];
  }

  private async delay(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      timerRegistry.setTimeout(() => resolve(), ms);
    });
  }

  private async fetchCalendarEventsForMatching(
    accessToken: string
  ): Promise<CalendarEvent[]> {
    const gatewayUrl = this.storageService.getResolvedApiUrl();
    const headers = { Authorization: `Bearer ${accessToken}` };

    const doFetchWithRetry = async (
      endpoint: string,
      method: "GET" | "POST"
    ): Promise<Response> => {
      let lastError: unknown;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          return await fetch(`${gatewayUrl}${endpoint}`, { method, headers });
        } catch (error) {
          lastError = error;
          console.warn("[Main] Calendar request failed, retrying:", {
            endpoint,
            attempt,
            error:
              error instanceof Error
                ? { message: error.message, cause: error.cause }
                : String(error),
          });
          if (attempt < 3) {
            await this.delay(attempt * 300);
          }
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error(String(lastError ?? "Calendar request failed"));
    };

    let response = await doFetchWithRetry(
      "/api/calendar/events?hoursAhead=168",
      "GET"
    );
    if (!response.ok) {
      throw new Error(`Calendar events fetch failed: ${response.status}`);
    }

    let payload = (await response.json()) as { events?: CalendarEvent[] };
    let events = payload.events ?? [];

    if (debugCalendarMatching) {
      console.log("[Main] Calendar events fetched for matching:", {
        count: events.length,
        candidates: events.map((event) => ({
          id: event.id,
          title: event.title,
          normalizedTitle: normalizeMeetingMatchText(event.title),
          meetingUrl: event.meetingUrl,
          attendees: event.attendees?.length ?? 0,
        })),
      });
    }

    if (events.length === 0) {
      await doFetchWithRetry("/api/calendar/sync", "POST");
      if (debugCalendarMatching) {
        console.log(
          "[Main] Triggered calendar sync before matching current call"
        );
      }

      response = await doFetchWithRetry(
        "/api/calendar/events?hoursAhead=168",
        "GET"
      );
      if (!response.ok) {
        throw new Error(
          `Calendar events fetch failed after sync: ${response.status}`
        );
      }

      payload = (await response.json()) as { events?: CalendarEvent[] };
      events = payload.events ?? [];

      if (debugCalendarMatching) {
        console.log("[Main] Calendar events fetched after forced sync:", {
          count: events.length,
          candidates: events.map((event) => ({
            id: event.id,
            title: event.title,
            normalizedTitle: normalizeMeetingMatchText(event.title),
            meetingUrl: event.meetingUrl,
            attendees: event.attendees?.length ?? 0,
          })),
        });
      }
    }

    return events;
  }

  private async resolveCalendarRecordingContext(input: {
    accessToken: string;
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    calendarAttendees?: string[];
  }): Promise<{
    calendarEventId?: string;
    scheduledStart?: string | null;
    scheduledEnd?: string | null;
    meetingUrl?: string | null;
    calendarAttendees?: string[];
    calendarAttendeeDetails?: Array<{
      email: string;
      displayName?: string | null;
      isSelf?: boolean;
    }>;
    calendarCounterpartEmail?: string | null;
    twoAttendeeSpeakerAttribution: boolean;
  }> {
    const fallbackAttendees = (input.calendarAttendees ?? [])
      .map((attendee) => this.normalizeEmail(attendee))
      .filter((attendee): attendee is string => Boolean(attendee));
    const selfEmail = this.normalizeEmail(
      this.authService.getCurrentUser()?.email
    );
    const fallbackAttendeeDetails = fallbackAttendees.map((email) => ({
      email,
      isSelf: email === selfEmail,
    }));
    const fallbackCounterpart =
      fallbackAttendees.length === 2
        ? (fallbackAttendees.find((attendee) => attendee !== selfEmail) ?? null)
        : null;

    const fallbackCalendarEventId = input.eventId;
    const fallbackContext = {
      calendarEventId: fallbackCalendarEventId,
      scheduledStart: null as string | null,
      scheduledEnd: null as string | null,
      meetingUrl: input.meetingUrl ?? null,
      calendarAttendees: fallbackAttendees,
      calendarAttendeeDetails: fallbackAttendeeDetails,
      calendarCounterpartEmail: fallbackCounterpart,
      twoAttendeeSpeakerAttribution: Boolean(fallbackCounterpart),
    };

    const events = await this.fetchCalendarEventsForMatching(input.accessToken);
    const matchedEvent = findMatchingCalendarEvent({
      calendarEventId: fallbackCalendarEventId,
      title: input.title,
      meetingUrl: input.meetingUrl,
      events,
      log: debugCalendarMatching
        ? (message, details) =>
            details === undefined
              ? console.log(message)
              : console.log(message, details)
        : undefined,
    });

    if (!matchedEvent) {
      return fallbackContext;
    }

    const attendees = this.normalizeCalendarAttendees(matchedEvent);
    const attendeeDetails = this.normalizeCalendarAttendeeDetails(matchedEvent);
    const nonSelfAttendees = attendees.filter(
      (attendee) => attendee !== selfEmail
    );
    const counterpartEmail =
      attendees.length === 2 && nonSelfAttendees.length === 1
        ? nonSelfAttendees[0]
        : null;

    if (debugCalendarMatching) {
      console.log("[Main] Matched calendar event details:", {
        id: matchedEvent.id,
        title: matchedEvent.title,
        meetingUrl: matchedEvent.meetingUrl,
        attendees,
      });
      console.log("[Main] Two-attendee attribution result:", {
        selfEmail,
        counterpartEmail,
        attendees,
        enabled: Boolean(counterpartEmail),
      });
    }

    return {
      calendarEventId: matchedEvent.id,
      scheduledStart: matchedEvent.startTime ?? null,
      scheduledEnd: matchedEvent.endTime ?? null,
      meetingUrl: resolveRecordingMeetingUrl(input.meetingUrl, matchedEvent),
      calendarAttendees: attendees,
      calendarAttendeeDetails: attendeeDetails,
      calendarCounterpartEmail: counterpartEmail,
      twoAttendeeSpeakerAttribution: Boolean(counterpartEmail),
    };
  }

  /**
   * Finishes a gateway MCP connector flow from its collabute://open link.
   * A pending link is claimed for the signed-in user first, so the
   * connection only becomes active on the account that started it.
   */
  private async completeMcpConnectorOAuth(
    completion: McpConnectorOAuthCompletion
  ): Promise<void> {
    this.showMainWindow();

    const result = await completeMcpConnectorOAuth(
      {
        apiFetch: createFetchWithAuthRetry(this.authService, (input, init) =>
          net.fetch(input, init)
        ),
        baseUrl: () => this.storageService.getResolvedApiUrl(),
        isOffline: () => !this.networkMonitor.isOnline(),
        warnOffline: (label) => console.warn(`[IPC] Offline: ${label}`),
        isSignedIn: () => this.authService.isAuthenticated(),
      },
      completion
    );

    const window = this.mainWindow;
    if (!window || window.isDestroyed()) return;
    this.sendToMainWindow(IPC_CHANNELS.MCP_CONNECTORS_CALLBACK, result);
  }

  /**
   * Sends a message to the main window's App: right away once App has
   * subscribed, otherwise when it does (see mainWindowMessages).
   */
  private sendToMainWindow(channel: string, ...args: unknown[]): void {
    this.mainWindowMessages.send(() => {
      const window = this.mainWindow;
      if (window && !window.isDestroyed()) {
        window.webContents.send(channel, ...args);
      }
    });
  }

  private normalizeProtocolArg(value?: string | null): string | null {
    if (!value) return null;
    const normalized = value.trim().replace(/^"+|"+$/g, "");
    return normalized.startsWith(PROTOCOL_PREFIX) ? normalized : null;
  }

  private getDeepLinkRoute(parsed: URL): string {
    const host = parsed.host.replace(/^\/+|\/+$/g, "");
    const pathname = parsed.pathname.replace(/^\/+|\/+$/g, "");
    return [host, pathname].filter(Boolean).join("/");
  }

  private syncTrayState(state: RecordingState): void {
    if (!this.trayManager) {
      return;
    }

    const isRecordingState =
      state.status === "starting" ||
      state.status === "recording" ||
      state.status === "paused" ||
      state.status === "stopping";

    if (isRecordingState) {
      const meetingName = state.meetingName ?? tMain("Meeting");
      this.trayManager.setState({
        state: "recording",
        tooltip: tMain("Recording • {name}", { name: meetingName }),
        meetingName,
        elapsedTime: state.elapsedSeconds,
      });
      this.syncTrayTitle();
      this.rebuildTrayMenu();
      return;
    }

    if (this.trayManager.getState().state === "recording") {
      this.trayManager.setState({
        state: "idle",
        tooltip: idleTrayTooltip(process.platform, PRODUCT_NAME),
      });
    }

    this.syncTrayTitle();
    this.rebuildTrayMenu();
  }

  private setMeetingSoonTrayState(
    meetingTitle: string,
    minutesUntil: number
  ): void {
    if (!this.trayManager) {
      return;
    }

    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    this.trayManager.setState({
      state: "meeting-soon",
      tooltip: tMain("Meeting soon • {title}", { title: meetingTitle }),
      meetingName: meetingTitle,
    });
    this.syncTrayTitle();
    this.rebuildTrayMenu();

    if (this.meetingSoonResetTimer) {
      timerRegistry.clearTimeout(this.meetingSoonResetTimer);
    }

    const resetDelayMs =
      Math.max(2, Math.min(minutesUntil + 5, 20)) * 60 * 1000;
    this.meetingSoonResetTimer = timerRegistry.setTimeout(() => {
      if (
        this.recordingService.getState().status === "idle" &&
        this.trayManager?.getState().state === "meeting-soon"
      ) {
        this.trayManager.setState({
          state: "idle",
          tooltip: idleTrayTooltip(process.platform, PRODUCT_NAME),
        });
        this.syncTrayTitle();
        this.rebuildTrayMenu();
      }
      this.meetingSoonResetTimer = null;
    }, resetDelayMs);
  }

  private getMeetingPromptKey(input: {
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    sourceApp?: string;
  }): string {
    if (input.eventId) {
      return input.eventId;
    }
    const title = input.title?.trim() ?? "meeting";
    const url = input.meetingUrl?.trim() ?? "unknown-url";
    const source = input.sourceApp?.trim() ?? "unknown-source";
    return `${source}:${title}:${url}`;
  }

  private maybePromptMeetingRecording(reminder: CalendarEventReminder): void {
    if (!reminder.meetingUrl) {
      return;
    }
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    const identity = {
      eventId: reminder.eventId,
      title: reminder.title,
      meetingUrl: reminder.meetingUrl,
    };
    // The pre-join reminder has its own rate-limit slot: if it's ignored,
    // the join prompt a minute later still shows. Only "Not now" blocks both.
    if (!this.meetingPromptSuppression.evaluate(identity, "calendar").allowed) {
      return;
    }

    const key = this.getMeetingPromptKey(identity);
    this.meetingPromptSuppression.markShown(identity, "calendar");
    const payload = this.buildMeetingPromptPayload(
      {
        eventId: reminder.eventId,
        title: reminder.title,
        meetingUrl: reminder.meetingUrl,
        calendarAttendees: reminder.attendees,
        scheduledEnd: reminder.endTime,
      },
      key
    );
    this.showMeetingPromptOverlay(payload);
  }

  private maybePromptRecordingAfterJoin(input: {
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    sourceApp?: string;
    detectionId?: string;
  }): void {
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    // Title flips and URL params give one call many detection ids; the
    // suppression matches on any identity, so they count as one meeting.
    if (!this.meetingPromptSuppression.evaluate(input, "join").allowed) {
      return;
    }

    const key = this.getMeetingPromptKey(input);
    // Reserve now so the detections that arrive during the delay don't queue
    // their own prompts; undone if the meeting is gone when the delay ends.
    const release = this.meetingPromptSuppression.markShown(input, "join");

    timerRegistry.setTimeout(() => {
      void this.confirmDetectedMeetingAndPrompt(input, key, release);
    }, 7000);
  }

  private async confirmDetectedMeetingAndPrompt(
    input: {
      eventId?: string;
      title?: string;
      meetingUrl?: string | null;
      sourceApp?: string;
      detectionId?: string;
    },
    key: string,
    release: () => void
  ): Promise<void> {
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    // "Not now" on another prompt for this meeting during the delay.
    if (this.meetingPromptSuppression.isDismissed(input)) {
      return;
    }

    if (input.detectionId) {
      const current = await this.meetingDetector.peekJoinDetection();
      const stillInMeeting =
        current !== null &&
        (current.id === input.detectionId ||
          isSameMeetingPrompt(input, {
            detectionId: current.id,
            title: current.title,
            meetingUrl: current.meetingUrl,
            sourceApp: current.appName,
          }));
      if (!stillInMeeting) {
        release();
        return;
      }
    }

    const payload = this.buildMeetingPromptPayload(
      {
        eventId: input.eventId ?? key,
        title: input.title ?? "Current meeting",
        meetingUrl: input.meetingUrl ?? null,
        sourceApp: input.sourceApp,
        detectionId: input.detectionId,
      },
      key
    );
    this.showMeetingPromptOverlay(payload);
  }

  /**
   * Suppresses the meeting the renderer named (plus the prompt on screen when
   * it's the same meeting) for its session.
   */
  private dismissMeetingPrompt(input?: MeetingPromptIdentityInput): void {
    for (const meeting of meetingPromptsToDismiss(
      input,
      this.pendingMeetingPrompt
    )) {
      this.meetingPromptSuppression.dismiss(meeting, {
        scheduledEndMs: this.findMeetingPromptScheduledEnd(meeting),
      });
    }
  }

  /** End of the calendar event this meeting matches, from the cached events. */
  private findMeetingPromptScheduledEnd(
    meeting: MeetingPromptIdentityInput & { scheduledEnd?: string | null }
  ): number | null {
    const pending = this.pendingMeetingPrompt;
    const iso =
      meeting.scheduledEnd ??
      (pending && isSameMeetingPrompt(meeting, pending)
        ? pending.scheduledEnd
        : null) ??
      this.matchPromptCalendarEvent(meeting)?.endTime ??
      null;
    const ms = iso ? Date.parse(iso) : Number.NaN;
    return Number.isFinite(ms) ? ms : null;
  }

  private matchPromptCalendarEvent(
    meeting: MeetingPromptIdentityInput
  ): CalendarEvent | null {
    if (this.trayCalendarEvents.length === 0) {
      return null;
    }
    const eventId = meeting.eventId?.startsWith("detected:")
      ? undefined
      : (meeting.eventId ?? undefined);
    return findMatchingCalendarEvent({
      calendarEventId: eventId,
      title: meeting.title ?? undefined,
      meetingUrl: meeting.meetingUrl ?? null,
      events: this.trayCalendarEvents,
    });
  }

  private buildMeetingPromptPayload(
    input: {
      eventId?: string;
      title?: string;
      meetingUrl?: string | null;
      sourceApp?: string;
      detectionId?: string;
      calendarAttendees?: string[];
      scheduledEnd?: string | null;
    },
    fallbackEventId: string
  ): MeetingDetectedPromptPayload {
    const detectionId =
      input.detectionId?.trim() ||
      (input.eventId?.startsWith("detected:")
        ? input.eventId.slice("detected:".length)
        : undefined);

    return {
      eventId: input.eventId ?? fallbackEventId,
      title: input.title?.trim() || "Current meeting",
      meetingUrl: input.meetingUrl ?? null,
      sourceLabel: this.getMeetingSourceLabel(
        input.meetingUrl ?? null,
        input.sourceApp
      ),
      sourceApp: input.sourceApp,
      detectionId,
      detectedAt: new Date().toISOString(),
      calendarAttendees: input.calendarAttendees,
      scheduledEnd:
        input.scheduledEnd ?? this.matchPromptCalendarEvent(input)?.endTime,
    };
  }

  private showMeetingPromptOverlay(
    payload: MeetingDetectedPromptPayload
  ): void {
    if (this.recordingService.getState().status !== "idle") {
      return;
    }

    if (this.uiPreferences.autoStartRecordingEnabled) {
      void this.startRecordingFromMeetingPrompt({
        ...payload,
        captureOrigin: "AUTO",
      });
      return;
    }

    // The same meeting's prompt is already on screen: update it in place
    // rather than showing it again (no re-show, no fresh auto-hide timer).
    // A different meeting falls through to a fresh show.
    if (
      this.meetingPromptWindow &&
      !this.meetingPromptWindow.isDestroyed() &&
      this.meetingPromptWindow.isVisible() &&
      shouldUpdateMeetingPromptInPlace(this.pendingMeetingPrompt, payload)
    ) {
      this.emitMeetingPromptToOverlay(payload, { inPlace: true });
      return;
    }

    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      this.pendingMeetingPrompt = payload;
      this.createMeetingPromptWindow();
      return;
    }

    this.pendingMeetingPrompt = payload;
    this.emitMeetingPromptToOverlay(payload);
    this.positionMeetingPromptWindow();
    this.meetingPromptWindow.showInactive();
    this.scheduleMeetingPromptAutoHide();
  }

  private emitMeetingPromptToOverlay(
    payload: MeetingDetectedPromptPayload,
    options: { inPlace?: boolean } = {}
  ): void {
    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      return;
    }
    this.pendingMeetingPrompt = payload;
    this.meetingPromptWindow.webContents.send(
      IPC_CHANNELS.MEETING_PROMPT_SHOW,
      options.inPlace ? { ...payload, updatedInPlace: true } : payload
    );
  }

  private hideMeetingPromptOverlay(): void {
    if (this.meetingPromptAutoHideTimer) {
      timerRegistry.clearTimeout(this.meetingPromptAutoHideTimer);
      this.meetingPromptAutoHideTimer = null;
    }

    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      this.pendingMeetingPrompt = null;
      return;
    }

    this.pendingMeetingPrompt = null;
    this.meetingPromptWindow.webContents.send(IPC_CHANNELS.MEETING_PROMPT_HIDE);
    this.meetingPromptWindow.hide();
  }

  private scheduleMeetingPromptAutoHide(): void {
    if (this.meetingPromptAutoHideTimer) {
      timerRegistry.clearTimeout(this.meetingPromptAutoHideTimer);
    }
    this.meetingPromptAutoHideTimer = timerRegistry.setTimeout(() => {
      this.hideMeetingPromptOverlay();
    }, 20_000);
  }

  private positionMeetingPromptWindow(): void {
    if (!this.meetingPromptWindow || this.meetingPromptWindow.isDestroyed()) {
      return;
    }

    const bounds = this.getMeetingPromptBounds();
    this.meetingPromptWindow.setBounds(bounds, false);
  }

  /** True when recording can't start: no mic, or (macOS) no screen access. */
  private async missingRecordingPermissions(): Promise<boolean> {
    try {
      const state = await this.permissionsService.checkAll();
      return (
        state.microphone !== "granted" ||
        (process.platform === "darwin" && state.screen !== "granted")
      );
    } catch (error) {
      // Unknown is not "missing": let the start try and report its own error.
      console.warn("[Main] Permission check before recording failed:", error);
      return false;
    }
  }

  private async startRecordingFromMeetingPrompt(input?: {
    eventId?: string;
    title?: string;
    meetingUrl?: string | null;
    calendarEventId?: string;
    calendarAttendees?: string[];
    sourceApp?: string;
    detectionId?: string;
    captureOrigin?: DesktopCaptureOrigin;
    captureIdempotencyKey?: string;
  }): Promise<RecordingStartResponse> {
    const currentRecording = this.recordingService.getState();
    if (currentRecording.status === "idle") {
      // The app's own Record button checks this first; the tray, the meeting
      // prompt and calendar reminders didn't, and failed with a raw error.
      const missing = await this.missingRecordingPermissions();
      if (missing) {
        this.hideMeetingPromptOverlay();
        this.notificationService.showNotification(
          tMain("Collabute needs access to record"),
          tMain(
            "Allow microphone and screen recording access, then start the recording again."
          ),
          { silent: true }
        );
        this.showMainWindow();
        this.emitTrayNavigation({ type: "open-recording-permissions" });
        return {
          success: false,
          error: "Recording permissions are missing.",
          code: "PERMISSIONS_REQUIRED",
        };
      }
    }
    if (currentRecording.status !== "idle") {
      const origin = input?.captureOrigin ?? "PROMPT";
      this.hideMeetingPromptOverlay();
      this.notificationService.showNotification(
        tMain("Recording already in progress"),
        tMain("Stop the current recording before starting another meeting."),
        { silent: true }
      );
      return this.desktopCaptureOrchestrator.alreadyRecording({
        origin,
        active: {
          meetingId: currentRecording.meetingId,
          meetingName: currentRecording.meetingName,
        },
      });
    }

    const result = await this.desktopCaptureOrchestrator.start({
      origin: input?.captureOrigin ?? "PROMPT",
      idempotencyKey: input?.captureIdempotencyKey,
      startLocal: async (transport) => {
        const token = await this.authService.getFreshAccessToken();
        if (!token) {
          return {
            success: false,
            error: "Please sign in to start recording meetings.",
            code: "AUTH_REQUIRED",
          };
        }

        const fallbackCalendarEventId =
          input?.calendarEventId ??
          (input?.eventId && !this.isSyntheticDetectedEventId(input.eventId)
            ? input.eventId
            : undefined);
        let calendarContext: {
          calendarEventId?: string;
          scheduledStart?: string | null;
          scheduledEnd?: string | null;
          meetingUrl?: string | null;
          calendarAttendees?: string[];
          calendarAttendeeDetails?: Array<{
            email: string;
            displayName?: string | null;
            isSelf?: boolean;
          }>;
          calendarCounterpartEmail?: string | null;
          twoAttendeeSpeakerAttribution: boolean;
        } = (() => {
          const selfEmail = this.normalizeEmail(
            this.authService.getCurrentUser()?.email
          );
          const attendees = (input?.calendarAttendees ?? [])
            .map((e) => this.normalizeEmail(e))
            .filter((e): e is string => Boolean(e));
          const nonSelf = attendees.filter((e) => e !== selfEmail);
          const counterpart =
            attendees.length === 2 && nonSelf.length === 1 ? nonSelf[0] : null;
          return {
            calendarEventId: fallbackCalendarEventId,
            scheduledStart: null as string | null,
            scheduledEnd: null as string | null,
            meetingUrl: input?.meetingUrl ?? null,
            calendarAttendees: attendees,
            calendarAttendeeDetails: attendees.map((email) => ({
              email,
              isSelf: email === selfEmail,
            })),
            calendarCounterpartEmail: counterpart,
            twoAttendeeSpeakerAttribution: Boolean(counterpart),
          };
        })();

        try {
          calendarContext = await this.resolveCalendarRecordingContext({
            accessToken: token,
            eventId: fallbackCalendarEventId,
            title: input?.title,
            meetingUrl: input?.meetingUrl ?? null,
            calendarAttendees: input?.calendarAttendees ?? [],
          });
        } catch (error) {
          console.warn("[Main] Failed to resolve calendar recording context:", {
            error:
              error instanceof Error
                ? { message: error.message, cause: error.cause }
                : String(error),
          });
        }

        if (debugCalendarMatching) {
          console.log("[Main] Starting recording from prompt with context:", {
            title: input?.title ?? null,
            meetingUrl: calendarContext.meetingUrl ?? input?.meetingUrl ?? null,
            calendarEventId: calendarContext.calendarEventId ?? null,
            calendarAttendees: calendarContext.calendarAttendees ?? [],
            calendarAttendeeDetails:
              calendarContext.calendarAttendeeDetails ?? [],
            calendarCounterpartEmail:
              calendarContext.calendarCounterpartEmail ?? null,
            twoAttendeeSpeakerAttribution:
              calendarContext.twoAttendeeSpeakerAttribution,
          });
        }

        return this.recordingService.start({
          title:
            input?.title?.trim() || `Meeting ${new Date().toLocaleString()}`,
          serverUrl: this.storageService.getResolvedApiUrl(),
          wsUrl: this.storageService.getResolvedWsUrl(),
          token,
          getToken: ({ forceRefresh }) =>
            this.authService.getFreshAccessToken({ forceRefresh }),
          enableStreaming: true,
          calendarEventId: calendarContext.calendarEventId,
          scheduledStart: calendarContext.scheduledStart ?? null,
          scheduledEnd: calendarContext.scheduledEnd ?? null,
          meetingUrl: calendarContext.meetingUrl ?? input?.meetingUrl ?? null,
          calendarAttendees: calendarContext.calendarAttendees ?? [],
          calendarAttendeeDetails:
            calendarContext.calendarAttendeeDetails ?? [],
          calendarCounterpartEmail:
            calendarContext.calendarCounterpartEmail ?? null,
          twoAttendeeSpeakerAttribution:
            calendarContext.twoAttendeeSpeakerAttribution,
          idempotencyKey: transport.idempotencyKey,
          selfName: this.authService.getCurrentUser()?.name ?? null,
        });
      },
    });

    this.hideMeetingPromptOverlay();

    if (!result.success) {
      this.notificationService.showNotification(
        tMain("Couldn't start recording"),
        result.error ?? tMain("Open Collabute and start recording manually."),
        { silent: true }
      );
      return result;
    }

    this.beginWatchingDetectedMeeting({
      detectionId: input?.detectionId,
      title: input?.title,
      meetingUrl: input?.meetingUrl ?? null,
      sourceApp: input?.sourceApp,
      eventId: input?.eventId,
      scheduledEnd: this.recordingService.getScheduledEnd(),
    });

    return result;
  }

  private beginWatchingDetectedMeeting(input: {
    detectionId?: string;
    title?: string;
    meetingUrl?: string | null;
    sourceApp?: string;
    eventId?: string;
    scheduledEnd?: string | null;
  }): void {
    const detectionId =
      input.detectionId?.trim() ||
      (input.eventId?.startsWith("detected:")
        ? input.eventId.slice("detected:".length).trim()
        : "");
    const sourceApp = input.sourceApp?.trim();
    if (!detectionId || !sourceApp) {
      return;
    }

    this.meetingDetector.watchMeeting({
      id: detectionId,
      title: input.title?.trim() || "Meeting",
      meetingUrl: input.meetingUrl ?? null,
      appName: sourceApp,
      scheduledEnd:
        input.scheduledEnd ?? this.recordingService.getScheduledEnd(),
    });
  }

  /**
   * Every recording is watched for its end, however it started. One with no
   * known call app (started by hand, from the tray or a calendar reminder, or
   * a meeting room) ends on audio, calendar and sleep signals; a call app
   * detected later is adopted by refreshWatchedMeetingIfRelated.
   */
  private watchRecordingForEnd(
    meetingId: string,
    meetingName: string | null
  ): void {
    if (this.meetingDetector.isWatching()) return;
    this.meetingDetector.watchMeeting({
      id: `recording:${meetingId}`,
      title: meetingName?.trim() || "Meeting",
      meetingUrl: null,
      appName: "",
      scheduledEnd: this.recordingService.getScheduledEnd(),
    });
  }

  /** Ends meetings whose end call failed in an earlier run (offline stop, quit). */
  private resumePendingMeetingEnds(accountId: string): void {
    this.recordingService.resumePendingMeetingEnds(
      accountId,
      this.storageService.getResolvedApiUrl(),
      ({ forceRefresh }) =>
        this.authService.getFreshAccessToken({ forceRefresh })
    );
  }

  private isMeetingRoomRecording(): boolean {
    return this.recordingService.getState().mode === "MEETING_ROOM";
  }

  private refreshWatchedMeetingIfRelated(input: {
    detectionId: string;
    title: string;
    meetingUrl: string | null;
    sourceApp: string;
  }): void {
    const watched = this.meetingDetector.getWatchedMeeting();
    if (!watched) {
      return;
    }

    if (!watched.appName && !this.isMeetingRoomRecording()) {
      // The recording had no call app yet; the call it's in just showed up.
      this.meetingDetector.updateWatchedMeeting({
        id: input.detectionId,
        title: input.title,
        meetingUrl: input.meetingUrl,
        appName: input.sourceApp,
      });
      return;
    }

    const sameId = watched.id === input.detectionId;
    const sameUrl =
      Boolean(watched.meetingUrl) &&
      Boolean(input.meetingUrl) &&
      watched.meetingUrl?.toLowerCase() === input.meetingUrl?.toLowerCase();

    if (!sameId && !sameUrl) {
      return;
    }

    this.meetingDetector.updateWatchedMeeting({
      id: input.detectionId,
      title: input.title,
      meetingUrl: input.meetingUrl,
      appName: input.sourceApp,
      scheduledEnd:
        watched.scheduledEnd ?? this.recordingService.getScheduledEnd(),
    });
  }

  private handleDetectedMeetingEnded(meeting: {
    id: string;
    title: string;
    meetingUrl: string | null;
    appName: string;
    reason: MeetingEndedPromptPayload["reason"];
  }): void {
    const status = this.recordingService.getState().status;
    if (status !== "recording" && status !== "paused") {
      this.clearDetectedMeetingWatch();
      return;
    }

    if (this.meetingEndSoftCancel.isPending()) {
      return;
    }

    const endsAt = new Date(Date.now() + SOFT_CANCEL_MS).toISOString();
    const payload: MeetingEndedPromptPayload = {
      detectionId: meeting.id,
      title: meeting.title,
      meetingUrl: meeting.meetingUrl,
      sourceApp: meeting.appName,
      reason: meeting.reason,
      endsAt,
    };

    this.showMeetingEndPromptOverlay(payload);
    this.meetingEndSoftCancel.start(() => {
      void this.confirmDetectedMeetingEndStop();
    });
  }

  private async confirmDetectedMeetingEndStop(): Promise<void> {
    this.hideMeetingEndPromptOverlay();
    const status = this.recordingService.getState().status;
    if (status !== "recording" && status !== "paused") {
      this.clearDetectedMeetingWatch();
      return;
    }

    try {
      await this.recordingService.stop();
    } catch (error) {
      console.error("[MeetingDetector] Failed to auto-stop recording:", error);
    } finally {
      this.clearDetectedMeetingWatch();
    }
  }

  private cancelDetectedMeetingEndStop(): void {
    this.meetingEndSoftCancel.cancel();
    this.hideMeetingEndPromptOverlay();
    this.meetingDetector.acknowledgeEndCanceled();
  }

  private clearDetectedMeetingWatch(): void {
    this.meetingEndSoftCancel.cancel();
    this.hideMeetingEndPromptOverlay();
    this.meetingDetector.clearWatch();
  }

  private showMeetingEndPromptOverlay(
    payload: MeetingEndedPromptPayload
  ): void {
    this.pendingMeetingEndPrompt = payload;

    if (
      !this.meetingEndPromptWindow ||
      this.meetingEndPromptWindow.isDestroyed()
    ) {
      this.createMeetingEndPromptWindow();
      return;
    }

    this.emitMeetingEndPromptToOverlay(payload);
    this.positionMeetingEndPromptWindow();
    this.meetingEndPromptWindow.showInactive();
  }

  private emitMeetingEndPromptToOverlay(
    payload: MeetingEndedPromptPayload
  ): void {
    if (
      !this.meetingEndPromptWindow ||
      this.meetingEndPromptWindow.isDestroyed()
    ) {
      return;
    }
    this.pendingMeetingEndPrompt = payload;
    this.meetingEndPromptWindow.webContents.send(
      IPC_CHANNELS.MEETING_END_PROMPT_SHOW,
      payload
    );
  }

  private hideMeetingEndPromptOverlay(): void {
    this.pendingMeetingEndPrompt = null;
    if (
      !this.meetingEndPromptWindow ||
      this.meetingEndPromptWindow.isDestroyed()
    ) {
      return;
    }
    this.meetingEndPromptWindow.webContents.send(
      IPC_CHANNELS.MEETING_END_PROMPT_HIDE
    );
    this.meetingEndPromptWindow.hide();
  }

  private positionMeetingEndPromptWindow(): void {
    if (
      !this.meetingEndPromptWindow ||
      this.meetingEndPromptWindow.isDestroyed()
    ) {
      return;
    }
    const bounds = this.getMeetingPromptBounds();
    this.meetingEndPromptWindow.setBounds(bounds, false);
  }

  private createMeetingEndPromptWindow(): void {
    if (
      this.meetingEndPromptWindow &&
      !this.meetingEndPromptWindow.isDestroyed()
    ) {
      return;
    }

    const { width, height, x, y } = this.getMeetingPromptBounds();

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");

    this.meetingEndPromptWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      minWidth: width,
      minHeight: height,
      maxWidth: width,
      maxHeight: height,
      frame: false,
      transparent: true,
      hasShadow: true,
      resizable: false,
      movable: false,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.meetingEndPromptWindow.setAlwaysOnTop(true, "floating");
    // Without skipTransformProcessType, macOS briefly turns the app into a
    // UI-element process, which hides the main window (and the Dock icon).
    this.meetingEndPromptWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    this.meetingEndPromptWindow.setContentProtection(true);

    this.meetingEndPromptWindow.on("closed", () => {
      this.meetingEndPromptWindow = null;
    });

    this.meetingEndPromptWindow.webContents.on("did-finish-load", () => {
      if (this.pendingMeetingEndPrompt) {
        this.emitMeetingEndPromptToOverlay(this.pendingMeetingEndPrompt);
      }
      this.meetingEndPromptWindow?.showInactive();
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.meetingEndPromptWindow.loadURL(
        `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=meeting-ended`
      );
    } else {
      this.meetingEndPromptWindow.loadURL(
        "collabute-app://./index.html?overlay=meeting-ended"
      );
    }
  }

  /** Encrypted preferences and dictation history; readable once ready. */
  private loadStoredState(): void {
    this.uiPreferences = this.loadUiPreferences();
    if (this.uiPreferencesNeedSave) this.persistUiPreferences();
    setMainLanguage(this.uiPreferences.language);
    this.dictationHistory = this.loadDictationHistory();
  }

  /** Stored prefs needed a one-time migration; saved after loading. */
  private uiPreferencesNeedSave = false;

  private migrateDictationShortcut(parsed: Partial<UiPreferences>): {
    dictationShortcut: UiPreferences["dictationShortcut"];
    dictationShortcutMigratedForAgent: true;
  } {
    const { shortcut, changed } = migrateDictationShortcutForAgent(
      parsed.dictationShortcut,
      parsed.dictationShortcutMigratedForAgent === true
    );
    if (changed) this.uiPreferencesNeedSave = true;
    return {
      dictationShortcut: shortcut,
      dictationShortcutMigratedForAgent: true,
    };
  }

  private loadUiPreferences(): UiPreferences {
    const raw = this.storageService.getSecure(CollabuteApp.UI_PREFERENCES_KEY);
    if (!raw) {
      return CollabuteApp.DEFAULT_UI_PREFERENCES;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      return {
        recordingPillEnabled:
          parsed.recordingPillEnabled ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.recordingPillEnabled,
        autoStartRecordingEnabled:
          parsed.autoStartRecordingEnabled ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.autoStartRecordingEnabled,
        recordingPillEdge:
          parsed.recordingPillEdge === "top" ||
          parsed.recordingPillEdge === "left" ||
          parsed.recordingPillEdge === "right"
            ? parsed.recordingPillEdge
            : "bottom",
        meetingDetailSplitNotesTranscript:
          parsed.meetingDetailSplitNotesTranscript ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.meetingDetailSplitNotesTranscript,
        hideToTrayOnClose:
          parsed.hideToTrayOnClose ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.hideToTrayOnClose,
        ...this.migrateDictationShortcut(parsed),
        agentShortcut: normalizeAgentShortcut(parsed.agentShortcut),
        browserAgentEnabled:
          parsed.browserAgentEnabled ??
          CollabuteApp.DEFAULT_UI_PREFERENCES.browserAgentEnabled,
        language: normalizeAppLanguage(parsed.language),
        voiceReplies: normalizeVoiceRepliesMode(parsed.voiceReplies),
        voiceLanguage: normalizeVoiceLanguage(parsed.voiceLanguage),
        dictationCleanLive: parsed.dictationCleanLive !== false,
        dictationLearn: parsed.dictationLearn !== false,
        dictationHoldToTalk: parsed.dictationHoldToTalk === true,
        dictationKeepAudio: parsed.dictationKeepAudio !== false,
        dictationMilestones: parsed.dictationMilestones !== false,
        dictationMics: normalizeDictationMics(parsed.dictationMics),
      };
    } catch {
      return CollabuteApp.DEFAULT_UI_PREFERENCES;
    }
  }

  private syncNativeTheme(mode: ThemeMode): void {
    nativeTheme.themeSource = mode;

    if (
      process.platform === "darwin" &&
      this.mainWindow &&
      !this.mainWindow.isDestroyed()
    ) {
      this.mainWindow.setVibrancy("sidebar");
    }
    this.syncMainWindowBackground();
  }

  private hidesNewMenuBars = false;

  /** Off the Mac the window is opaque: keep its colour on the theme's. */
  private syncMainWindowBackground(): void {
    if (
      !mainWindowHasOpaqueBackground(process.platform) ||
      !this.mainWindow ||
      this.mainWindow.isDestroyed()
    ) {
      return;
    }
    this.mainWindow.setBackgroundColor(
      appBackgroundColor(nativeTheme.shouldUseDarkColors)
    );
  }

  private persistUiPreferences(): void {
    this.storageService.setSecure(
      CollabuteApp.UI_PREFERENCES_KEY,
      JSON.stringify(this.uiPreferences)
    );
  }

  private loadDictationHistory(): DictationHistoryEntry[] {
    const raw = this.storageService.getSecure(
      CollabuteApp.DICTATION_HISTORY_KEY
    );
    if (!raw) return [];
    try {
      return parseDictationHistory(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  private persistDictationHistory(entries: DictationHistoryEntry[]): void {
    this.dictationHistory = entries;
    this.storageService.setSecure(
      CollabuteApp.DICTATION_HISTORY_KEY,
      JSON.stringify(entries)
    );
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    this.mainWindow.webContents.send(
      IPC_CHANNELS.DICTATION_HISTORY_CHANGED,
      entries
    );
  }

  private dictationAuth(): { apiUrl: string; accessToken: string } {
    return {
      apiUrl: this.storageService.getResolvedApiUrl(),
      accessToken: this.authService.getTokens()?.accessToken ?? "",
    };
  }

  private fetchDictationAllowance() {
    return readDictationAllowance(this.dictationAuth());
  }

  private openDictationPaywall(reason: VoicePaywallReason): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    if (!this.mainWindow.isVisible()) this.mainWindow.show();
    this.mainWindow.webContents.send(IPC_CHANNELS.DICTATION_PAYWALL, reason);
  }

  private startLiveCueSession(state: RecordingState): void {
    if (!state.meetingId) return;
    this.liveCueEngine.start({
      meetingId: state.meetingId,
      attendees: this.recordingService.getCalendarAttendeeDetails(),
      isOneOnOne: state.twoAttendeeSpeakerAttribution,
      scheduledStart: state.scheduledStart,
      scheduledEnd: state.scheduledEnd,
      recordingStartedAt: state.startTime ?? Date.now(),
    });
  }

  private decorateLiveCueView(view: LiveCueViewState): LiveCueViewState {
    return { ...view, edge: this.uiPreferences.recordingPillEdge };
  }

  private syncRecordingPillCue(view: LiveCueViewState): void {
    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      return;
    }
    const decorated = this.decorateLiveCueView(view);
    this.recordingPillWindow.setContentProtection(
      shouldProtectRecordingPill(Boolean(decorated.cue))
    );
    this.recordingPillWindow.webContents.send(
      IPC_CHANNELS.LIVE_CUE_CHANGED,
      decorated
    );
  }

  /** Renderer measures its content; main pins that size to the docked edge. */
  private setRecordingPillBounds(next: {
    width: number;
    height: number;
  }): void {
    this.recordingPillSize = clampRecordingPillBounds(next);
    if (this.recordingPillDragging) return;
    this.applyRecordingPillBounds();
  }

  private applyRecordingPillBounds(): void {
    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      return;
    }
    const size = this.recordingPillSize;
    const current = this.recordingPillWindow.getBounds();
    const workArea = screen.getDisplayMatching(current).workArea;
    const next = boundsOnRecordingPillEdge(
      this.uiPreferences.recordingPillEdge,
      size,
      workArea
    );
    if (
      current.x === next.x &&
      current.y === next.y &&
      current.width === next.width &&
      current.height === next.height
    ) {
      return;
    }
    this.recordingPillWindow.setBounds(next, false);
  }

  private dragRecordingPillTo(position: { x: number; y: number }): void {
    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      return;
    }
    this.recordingPillDragging = true;
    this.recordingPillWindow.setBounds(
      {
        x: Math.round(position.x),
        y: Math.round(position.y),
        width: this.recordingPillSize.width,
        height: this.recordingPillSize.height,
      },
      false
    );
  }

  private snapRecordingPillToNearestEdge(): void {
    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      return;
    }
    this.recordingPillDragging = false;
    const current = this.recordingPillWindow.getBounds();
    const workArea = screen.getDisplayMatching(current).workArea;
    const edge = nearestRecordingPillEdge(
      {
        x: current.x + current.width / 2,
        y: current.y + current.height / 2,
      },
      workArea
    );
    if (edge !== this.uiPreferences.recordingPillEdge) {
      this.uiPreferences = {
        ...this.uiPreferences,
        recordingPillEdge: edge,
      };
      this.persistUiPreferences();
    }
    this.applyRecordingPillBounds();
    this.syncRecordingPillCue(this.liveCueEngine.getViewState());
  }

  private async judgeLiveCoach(
    utterance: string,
    meetingId: string
  ): Promise<boolean> {
    const serverUrl = this.storageService.getResolvedApiUrl();
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return isQuestionText(utterance);
    try {
      const client = new MeetingApiClient({
        baseUrl: serverUrl,
        token: tokens.accessToken,
      });
      const result = await client.judgeLiveCoach({ meetingId, utterance });
      return result.offer;
    } catch (error) {
      console.warn("[LiveCueEngine] Coach judge failed:", error);
      return isQuestionText(utterance);
    }
  }

  private async listMeetingActions(
    meetingId: string
  ): Promise<DetectedAction[]> {
    const empty: DetectedAction[] = [];
    const serverUrl = this.storageService.getResolvedApiUrl();
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return empty;
    try {
      const response = await fetch(
        `${serverUrl}/api/meetings/${meetingId}/actions`,
        { headers: { Authorization: `Bearer ${tokens.accessToken}` } }
      );
      if (!response.ok) return empty;
      const payload = (await response.json()) as MeetingActionsResponse;
      return payload.actions ?? empty;
    } catch {
      return empty;
    }
  }

  private dismissCurrentLiveCue(persist = true): LiveCueViewState {
    const action = persist ? this.liveCueEngine.getCurrentAction() : null;
    const view = this.liveCueEngine.dismissCurrent();
    if (action) {
      void this.setMeetingActionStatus(
        action.meetingId,
        action.id,
        "DISMISSED"
      );
    }
    return view;
  }

  private async setMeetingActionStatus(
    meetingId: string,
    actionId: string,
    status: "DISMISSED"
  ): Promise<void> {
    const serverUrl = this.storageService.getResolvedApiUrl();
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) return;
    try {
      await fetch(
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
    } catch (error) {
      console.warn("[LiveCue] Failed to persist dismiss:", error);
    }
  }

  private async dispatchCurrentLiveCue(): Promise<DetectedActionDispatchResponse> {
    const action = this.liveCueEngine.getCurrentAction();
    if (!action) {
      return {
        success: false,
        status: "PENDING",
        error: "No action to create",
      };
    }
    const serverUrl = this.storageService.getResolvedApiUrl();
    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      return {
        success: false,
        status: "PENDING",
        error: "Not authenticated",
      };
    }
    try {
      const response = await fetch(
        `${serverUrl}/api/meetings/${action.meetingId}/actions/${action.id}/dispatch`,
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

  private shouldShowRecordingPill(state: RecordingState): boolean {
    if (!this.uiPreferences.recordingPillEnabled) return false;
    if (this.recordingPillDismissed) return false;
    return (
      state.status === "starting" ||
      state.status === "recording" ||
      state.status === "paused"
    );
  }

  private syncRecordingPillVisibility(
    state = this.recordingService.getState()
  ): void {
    if (!this.shouldShowRecordingPill(state)) {
      if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
        this.recordingPillWindow.hide();
      }
      return;
    }

    if (!this.recordingPillWindow || this.recordingPillWindow.isDestroyed()) {
      this.createRecordingPillWindow();
      return;
    }

    if (!this.recordingPillWindow.isVisible()) {
      this.recordingPillWindow.showInactive();
      this.syncRecordingPillCue(this.liveCueEngine.getViewState());
    }
  }

  private createRecordingPillWindow(): void {
    if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
      return;
    }

    const workArea = screen.getPrimaryDisplay().workArea;
    this.recordingPillSize = RECORDING_PILL_COLLAPSED;
    const { x, y, width, height } = boundsOnRecordingPillEdge(
      this.uiPreferences.recordingPillEdge,
      RECORDING_PILL_COLLAPSED,
      workArea
    );

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");

    this.recordingPillWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      minWidth: RECORDING_PILL_COLLAPSED.width,
      minHeight: RECORDING_PILL_COLLAPSED.height,
      frame: false,
      transparent: true,
      // macOS draws the native shadow for the whole window rect; the capsule paints its own.
      hasShadow: false,
      resizable: false,
      movable: false,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.recordingPillWindow.setAlwaysOnTop(true, "floating");
    // Without skipTransformProcessType, macOS briefly turns the app into a
    // UI-element process, which hides the main window (and the Dock icon).
    this.recordingPillWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });

    this.recordingPillWindow.on("closed", () => {
      this.recordingPillWindow = null;
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.recordingPillWindow.loadURL(
        `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=recording-pill`
      );
    } else {
      this.recordingPillWindow.loadURL(
        "collabute-app://./index.html?overlay=recording-pill"
      );
    }

    this.recordingPillWindow.once("ready-to-show", () => {
      this.recordingPillWindow?.showInactive();
      this.syncRecordingPillCue(this.liveCueEngine.getViewState());
    });
  }

  private createMeetingPromptWindow(): void {
    if (this.meetingPromptWindow && !this.meetingPromptWindow.isDestroyed()) {
      return;
    }

    const { width, height, x, y } = this.getMeetingPromptBounds();

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");

    this.meetingPromptWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      minWidth: width,
      minHeight: height,
      maxWidth: width,
      maxHeight: height,
      frame: false,
      transparent: true,
      hasShadow: true,
      resizable: false,
      movable: false,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.meetingPromptWindow.setAlwaysOnTop(true, "floating");
    // Without skipTransformProcessType, macOS briefly turns the app into a
    // UI-element process, which hides the main window (and the Dock icon).
    this.meetingPromptWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    this.meetingPromptWindow.setContentProtection(true);

    this.meetingPromptWindow.on("closed", () => {
      this.meetingPromptWindow = null;
      this.pendingMeetingPrompt = null;
    });

    this.meetingPromptWindow.webContents.on("did-finish-load", () => {
      if (!this.pendingMeetingPrompt) {
        return;
      }
      this.emitMeetingPromptToOverlay(this.pendingMeetingPrompt);
      this.positionMeetingPromptWindow();
      this.meetingPromptWindow?.showInactive();
      this.scheduleMeetingPromptAutoHide();
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.meetingPromptWindow.loadURL(
        `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=meeting-detected`
      );
    } else {
      this.meetingPromptWindow.loadURL(
        "collabute-app://./index.html?overlay=meeting-detected"
      );
    }
  }

  private getMeetingSourceLabel(
    meetingUrl: string | null,
    sourceApp?: string
  ): string {
    if (!meetingUrl) {
      return sourceApp || tMain("Meeting");
    }
    try {
      const host = new URL(meetingUrl).hostname.toLowerCase();
      if (host.includes("meet.google")) return "Google Meet";
      if (host.includes("zoom")) return "Zoom";
      if (host.includes("teams")) return "Microsoft Teams";
      if (host.includes("webex")) return "Webex";
      if (host.includes("slack")) return "Slack Huddle";
      return host.replace(/^www\./, "");
    } catch {
      return sourceApp || tMain("Meeting");
    }
  }

  private getMeetingPromptWorkArea() {
    const cursorPoint = screen.getCursorScreenPoint();
    return screen.getDisplayNearestPoint(cursorPoint).workArea;
  }

  private getMeetingPromptBounds() {
    const workArea = this.getMeetingPromptWorkArea();
    const width = Math.min(400, Math.max(320, workArea.width - 32));
    const height = 64;
    const x = Math.floor(workArea.x + workArea.width - width - 16);
    const y = Math.floor(workArea.y + 14);

    return { x, y, width, height };
  }

  async initialize(): Promise<void> {
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient(PROTOCOL_SCHEME, process.execPath, [
          path.resolve(process.argv[1]),
        ]);
      }
    } else {
      app.setAsDefaultProtocolClient(PROTOCOL_SCHEME);
    }

    app.on("open-url", (event, url) => {
      event.preventDefault();
      const normalized = this.normalizeProtocolArg(url);
      if (normalized) {
        this.handleDeepLink(normalized);
      }
    });

    const gotTheLock = app.requestSingleInstanceLock();
    if (!gotTheLock) {
      app.quit();
      return;
    }

    app.on("second-instance", (_, argv) => {
      const url = argv
        .map((arg) => this.normalizeProtocolArg(arg))
        .find((arg): arg is string => Boolean(arg));
      if (url) {
        this.handleDeepLink(url);
      }
      this.showMainWindow();
    });

    app.on("ready", () => this.onReady());
    app.on("window-all-closed", () => this.onWindowAllClosed());
    app.on("activate", () => this.onActivate());
    app.on("before-quit", (event) => this.onBeforeQuit(event));
    // Windows ends the session without before-quit: start the stop here.
    app.on("browser-window-created", (_event, window) => {
      window.on("session-end", () => {
        this.onSystemSessionEnding();
        const status = this.recordingService.getState().status;
        if (status === "recording" || status === "paused") {
          void this.recordingService.stop().catch((error: unknown) => {
            console.error("[Collabute] session-end: stop failed:", error);
          });
        }
      });
    });

    const launchUrl = process.argv
      .map((arg) => this.normalizeProtocolArg(arg))
      .find((arg): arg is string => Boolean(arg));
    if (launchUrl) {
      app.whenReady().then(() => this.handleDeepLink(launchUrl));
    }
  }

  private handleDeepLink(url: string): void {
    try {
      const parsed = new URL(url);
      const route = this.getDeepLinkRoute(parsed);
      console.log("[App] Handling deep link:", redactDeepLinkForLog(url));

      if (parsed.host === "auth" && parsed.pathname === "/callback") {
        void this.authService.handleAuthCallback(url);
        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }

      if (route === "auth/google/callback") {
        void this.handleGoogleOAuthCallback(parsed);
      }

      if (route === "integrations/outlook/complete") {
        void this.handleOutlookOAuthComplete(parsed);
      }

      if (route === BOOKING_PROVIDER_CONFIG.calendly.completeRoute) {
        this.handleBookingOAuthComplete("calendly", parsed);
      }

      if (route === BOOKING_PROVIDER_CONFIG.calcom.completeRoute) {
        this.handleBookingOAuthComplete("calcom", parsed);
      }

      // Generic open/focus: collabute://open — used by integration success pages
      if (route === "open") {
        const mcpCompletion = parseMcpConnectorOAuthCompletion(parsed);
        if (mcpCompletion) {
          this.mcpClaimGate.run(
            () => void this.completeMcpConnectorOAuth(mcpCompletion)
          );
          return;
        }

        const integrationCompletion = parseIntegrationOAuthCompletion(parsed);
        if (integrationCompletion && this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.SLACK_CALLBACK, {
            success: integrationCompletion.success,
            error: integrationCompletion.error,
          });
          this.mainWindow.show();
          this.mainWindow.focus();
          return;
        }

        if (this.mainWindow) {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }

      // Flow in Chrome was just installed and asks to be paired.
      const flowChromeExtension = parseFlowChromeInstalledLink(parsed);
      if (flowChromeExtension) {
        void this.flowChrome
          .installedFrom(
            flowChromeExtension.extensionId,
            flowChromeExtension.nonce
          )
          .catch((error) => {
            console.warn("[FlowChrome] pairing after install failed", error);
          });
        return;
      }

      // Marketplace link claim: collabute://integrations/vercel/claim?pendingId=...
      if (route === "integrations/vercel/claim") {
        void this.handleVercelPendingClaim(parsed);
      }

      // Billing: collabute://billing/success or collabute://billing/cancel
      if (route === "billing/success") {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.BILLING_SUCCESS, {
            sessionId: parsed.searchParams.get("session_id"),
          });
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      } else if (route === "billing/cancel") {
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.BILLING_CANCEL);
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      }
    } catch (error) {
      console.error("[App] Failed to handle deep link:", error);
    }
  }

  private async handleGoogleOAuthCallback(parsed: URL): Promise<void> {
    const code = parsed.searchParams.get("code");
    if (!code) {
      console.error("[App] Google OAuth callback missing code");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      console.error("[App] Not authenticated for Google OAuth callback");
      return;
    }

    const gatewayUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(`${gatewayUrl}/api/google-oauth/callback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify({ code }),
      });

      if (response.ok) {
        console.log("[App] Google OAuth connected successfully");
        // Notify renderer to refresh status
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
            { success: true }
          );
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      } else {
        const error = await response.text();
        console.error("[App] Google OAuth callback failed:", error);
        if (this.mainWindow) {
          this.mainWindow.webContents.send(
            IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
            { success: false, error }
          );
        }
      }
    } catch (error) {
      console.error("[App] Google OAuth callback error:", error);
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.GOOGLE_CALENDAR_CALLBACK,
          {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          }
        );
      }
    }
  }

  private async handleOutlookOAuthComplete(parsed: URL): Promise<void> {
    // Reject completion deep links whose `state` does not match the nonce we
    // generated when launching the flow, to prevent cross-flow code injection
    // (CSRF). Mirrors the Google loopback flow's state check.
    if (!consumeOAuthState("outlook", parsed.searchParams.get("state"))) {
      console.error("[App] Outlook OAuth completion rejected: state mismatch");
      if (this.mainWindow) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.OUTLOOK_CALENDAR_CALLBACK,
          {
            success: false,
            error: "OAuth state mismatch",
          }
        );
      }
      return;
    }

    const status = parsed.searchParams.get("status");
    const error = parsed.searchParams.get("error");
    const success = status === "success";

    if (this.mainWindow) {
      this.mainWindow.webContents.send(IPC_CHANNELS.OUTLOOK_CALENDAR_CALLBACK, {
        success,
        error: success ? undefined : (error ?? "Outlook connection failed"),
      });
      this.mainWindow.show();
      this.mainWindow.focus();
    }

    if (!success) {
      console.error("[App] Outlook OAuth failed:", error ?? "Unknown error");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      console.warn(
        "[App] Outlook OAuth completed, but no session is available for sync"
      );
      return;
    }

    const gatewayUrl = this.storageService.getResolvedApiUrl();
    void fetch(`${gatewayUrl}/api/calendar/sync`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
      },
    }).catch((syncError) => {
      console.warn(
        "[App] Initial Outlook sync after connect failed:",
        syncError
      );
    });
  }

  private handleBookingOAuthComplete(
    provider: BookingProvider,
    parsed: URL
  ): void {
    const config = BOOKING_PROVIDER_CONFIG[provider];
    // Same CSRF guard as Outlook: the state must match the nonce created when
    // the connect handler opened the browser.
    if (!consumeOAuthState(provider, parsed.searchParams.get("state"))) {
      console.error(
        `[App] ${config.label} OAuth completion rejected: state mismatch`
      );
      if (this.mainWindow) {
        this.mainWindow.webContents.send(config.channels.callback, {
          success: false,
          error: "OAuth state mismatch",
        });
      }
      return;
    }

    const status = parsed.searchParams.get("status");
    const error = parsed.searchParams.get("error");
    const success = status === "success";

    if (this.mainWindow) {
      this.mainWindow.webContents.send(config.channels.callback, {
        success,
        error: success
          ? undefined
          : (error ?? `${config.label} connection failed`),
      });
      this.mainWindow.show();
      this.mainWindow.focus();
    }

    if (!success) {
      console.error(
        `[App] ${config.label} OAuth failed:`,
        error ?? "Unknown error"
      );
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      return;
    }

    const gatewayUrl = this.storageService.getResolvedApiUrl();
    void fetch(`${gatewayUrl}/api/calendar/sync`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
      },
    }).catch((syncError) => {
      console.warn(
        `[App] Initial sync after ${config.label} connect failed:`,
        syncError
      );
    });
  }

  private async handleVercelPendingClaim(parsed: URL): Promise<void> {
    const pendingId = parsed.searchParams.get("pendingId");
    if (!pendingId) {
      console.error("[Vercel] Pending claim callback missing pendingId");
      return;
    }

    const tokens = this.authService.getTokens();
    if (!tokens?.accessToken) {
      this.notificationService.showNotification(
        tMain("Vercel link requires sign-in"),
        tMain(
          "Please sign in to Collabute, then retry linking your Vercel installation."
        )
      );
      if (this.mainWindow) {
        this.mainWindow.show();
        this.mainWindow.focus();
      }
      return;
    }

    const serverUrl = this.storageService.getResolvedApiUrl();

    try {
      const response = await fetch(
        `${serverUrl}/api/vercel/oauth/pending/${encodeURIComponent(pendingId)}/claim`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => "Unknown error");
        console.error("[Vercel] Failed to claim pending link:", errorText);
        this.notificationService.showNotification(
          tMain("Vercel link failed"),
          tMain(
            "We could not link this Vercel installation. Open settings and try again."
          )
        );
        if (this.mainWindow) {
          this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
            provider: "vercel",
            success: false,
            error: errorText,
          });
          this.mainWindow.show();
          this.mainWindow.focus();
        }
        return;
      }

      await this.authService.refreshSession().catch(() => undefined);

      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
          provider: "vercel",
          success: true,
        });
        this.mainWindow.show();
        this.mainWindow.focus();
      }

      this.notificationService.showNotification(
        tMain("Vercel linked"),
        tMain("Your Vercel installation is now connected to Collabute.")
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("[Vercel] Pending claim failed:", message);
      this.notificationService.showNotification(
        tMain("Vercel link failed"),
        tMain("Network error while linking Vercel. Please try again.")
      );
      if (this.mainWindow) {
        this.mainWindow.webContents.send(IPC_CHANNELS.INTEGRATION_CALLBACK, {
          provider: "vercel",
          success: false,
          error: message,
        });
      }
    }
  }

  private async onReady(): Promise<void> {
    console.log("[Collabute] onReady: entered");
    this.loadStoredState();
    this.mcpClaimGate.markReady("app");
    this.setupLogging();
    this.maybeRunLocalAgentsCheck();

    // Initialize PostHog logger for OpenTelemetry logs
    posthogLogger.initialize();

    registerIpcHandlers(
      this.permissionsService,
      this.storageService,
      this.recordingService,
      this.speechInputService,
      this.authService,
      this.desktopCaptureOrchestrator,
      this.notificationService,
      this.networkMonitor,
      {
        onUiPreferencesChanged: (preferences) => {
          const wasEnabled = this.uiPreferences.recordingPillEnabled;
          const keptAudio = this.uiPreferences.dictationKeepAudio;
          this.uiPreferences = preferences;
          if (keptAudio && !preferences.dictationKeepAudio) {
            void this.systemDictation.dropKeptAudio();
          }
          this.systemDictation.useShortcut(preferences.dictationShortcut);
          this.systemDictation.useAgentShortcut(preferences.agentShortcut);
          if (!wasEnabled && preferences.recordingPillEnabled) {
            this.recordingPillDismissed = false;
          }
          if (setMainLanguage(preferences.language)) {
            this.applyLanguageChange();
          }
          this.syncRecordingPillVisibility();
        },
        onThemeModeChanged: (mode) => {
          this.syncNativeTheme(mode);
        },
        onRecordingPillDismiss: () => {
          this.recordingPillDismissed = true;
          this.liveCueEngine.stop();
          this.syncRecordingPillVisibility();
        },
        onRecordingPillSetBounds: (bounds) => {
          this.setRecordingPillBounds(bounds);
        },
        onRecordingPillDragMove: (position) => {
          this.dragRecordingPillTo(position);
        },
        onRecordingPillSnapEdge: () => {
          this.snapRecordingPillToNearestEdge();
        },
        onLiveCueGet: () =>
          this.decorateLiveCueView(this.liveCueEngine.getViewState()),
        onLiveCueDismiss: (persist) =>
          this.decorateLiveCueView(this.dismissCurrentLiveCue(persist)),
        onLiveCueRequestCatchUp: () =>
          this.decorateLiveCueView(this.liveCueEngine.requestCatchUp()),
        onLiveCueSetCollapseHeld: (held) => {
          this.liveCueEngine.setCollapseHeld(held);
        },
        onLiveCueDispatch: () => this.dispatchCurrentLiveCue(),
        onMeetingPromptStartRecording: (input) =>
          this.startRecordingFromMeetingPrompt(input),
        onMeetingPromptDismiss: (input) => {
          // With the meeting's identity this is "Not now": no prompt for that
          // meeting for the rest of it. Without, it only closes the prompt
          // (e.g. after "Take notes" started the recording).
          if (input) {
            this.dismissMeetingPrompt(input);
          }
          this.hideMeetingPromptOverlay();
        },
        onMeetingPromptActionsDismiss: () => {
          this.dismissMeetingPrompt();
        },
        onMeetingEndPromptCancel: () => {
          this.cancelDetectedMeetingEndStop();
        },
        onWindowShow: () => {
          this.showMainWindow();
        },
        onWindowHide: () => {
          this.hideMainWindow();
        },
        onWindowToggle: () => {
          this.toggleMainWindow();
        },
      }
    );

    this.networkMonitor.start();
    ipcHandlerRegistry.registerHandler(IPC_CHANNELS.NETWORK_GET_STATUS, () =>
      this.networkMonitor.isOnline()
    );
    registerFlowVoiceProfileHandlers({
      registry: ipcHandlerRegistry,
      auth: this.authService,
      storage: this.storageService,
      fetch: (input, init) => net.fetch(input, init),
      baseUrl: () => this.storageService.getResolvedApiUrl(),
      isOffline: () => !this.networkMonitor.isOnline(),
      loadHistory: () => this.dictationHistory,
      loadDictionary: () => this.dictationStore.loadDictionary(),
      totalWords: () =>
        this.dictationStore.loadStats(this.dictationHistory).totalWords,
    });
    registerYearInReviewHandlers({
      registry: ipcHandlerRegistry,
      auth: this.authService,
      fetch: (input, init) => net.fetch(input, init),
      baseUrl: () => this.storageService.getResolvedApiUrl(),
      isOffline: () => !this.networkMonitor.isOnline(),
      loadStats: () => this.dictationStore.loadStats(this.dictationHistory),
      isPackaged: () => app.isPackaged,
      // Built beside preload.js by vite.preload.config.ts.
      posterPreloadPath: () =>
        MAIN_WINDOW_VITE_DEV_SERVER_URL
          ? path.join(__dirname, YEAR_IN_REVIEW_POSTER_PRELOAD_FILE)
          : path.join(
              app.getAppPath(),
              MAIN_WINDOW_VITE_BUNDLE_DIR,
              "build",
              YEAR_IN_REVIEW_POSTER_PRELOAD_FILE
            ),
      // The main window's origin, so the poster shares its localStorage (language, direction).
      rendererUrl: (query) =>
        MAIN_WINDOW_VITE_DEV_SERVER_URL
          ? `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?${query}`
          : `collabute-app://collabute.ai/index.html?${query}`,
    });

    // Register custom protocol handler so the renderer can be served via collabute-app://
    // instead of file://. This gives the page a real origin so ES module scripts,
    // CSP 'self', and fetch() all work correctly in the packaged app.
    if (!MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      const rendererBase = path.join(
        app.getAppPath(),
        MAIN_WINDOW_VITE_BUNDLE_DIR,
        "renderer",
        MAIN_WINDOW_VITE_NAME
      );
      console.log("[Collabute] Renderer base for protocol:", rendererBase);

      protocol.handle("collabute-app", (request) => {
        const requestUrl = new URL(request.url);
        // Resolve the requested pathname relative to the renderer directory
        let pathname = decodeURIComponent(requestUrl.pathname);
        if (pathname.startsWith("/")) {
          pathname = pathname.slice(1);
        }
        if (pathname.startsWith("./")) {
          pathname = pathname.slice(2);
        }
        if (!pathname || pathname.endsWith("/")) {
          pathname = path.posix.join(pathname, "index.html");
        }

        const normalizedPath = path
          .normalize(pathname)
          .replace(/^([/\\])+/, "");
        const resolvedPath = path.resolve(rendererBase, normalizedPath);
        const rendererBaseResolved = path.resolve(rendererBase);

        if (
          normalizedPath.split(path.sep).includes("..") ||
          (resolvedPath !== rendererBaseResolved &&
            !resolvedPath.startsWith(rendererBaseResolved + path.sep))
        ) {
          console.warn(
            "[Collabute] Protocol blocked path traversal:",
            requestUrl.pathname
          );
          return new Response("Not found", { status: 404 });
        }

        console.log(
          "[Collabute] Protocol serving:",
          requestUrl.pathname,
          "→",
          resolvedPath
        );
        return net.fetch(pathToFileURL(resolvedPath).toString());
      });
    }

    // Chat artifact previews. Only the app's own pages may frame them.
    registerArtifactProtocol([
      "collabute-app:",
      ...(MAIN_WINDOW_VITE_DEV_SERVER_URL
        ? [new URL(MAIN_WINDOW_VITE_DEV_SERVER_URL).origin]
        : []),
    ]);

    // Set CSP via session headers (works for custom protocol, not just HTTP).
    // Leave WebSocket upgrades alone. Replacing their response headers drops
    // Sec-WebSocket-Accept, and the renderer then reports a connection error
    // on the AI Gateway transcription socket.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (
        details.resourceType === "webSocket" ||
        details.url.startsWith("ws:") ||
        details.url.startsWith("wss:")
      ) {
        callback({});
        return;
      }
      // Artifact previews carry their own, stricter CSP.
      if (isArtifactUrl(details.url)) {
        callback({});
        return;
      }

      callback({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": [
            [
              "default-src 'self' data:",
              // In dev, Vite's React plugin injects an inline HMR preamble script
              `script-src 'self' 'unsafe-eval' blob: https://*.posthog.com https://us.i.posthog.com https://eu.i.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com${MAIN_WINDOW_VITE_DEV_SERVER_URL ? " 'unsafe-inline'" : ""}`,
              "style-src 'self' 'unsafe-inline'",
              "connect-src 'self' https://api.workos.com https://*.workos.com https://*.posthog.com https://us.i.posthog.com wss://*.posthog.com ws://localhost:* wss://localhost:* http://localhost:* ws://127.0.0.1:* wss://127.0.0.1:* http://127.0.0.1:* https://api.collabute.com https://*.collabute.com wss://api.collabute.com wss://*.collabute.com https://*.collabute.ai wss://*.collabute.ai https://ai-gateway.vercel.sh wss://ai-gateway.vercel.sh",
              "img-src 'self' data: blob: https://*.workos.com https://*.workoscdn.com https://workoscdn.com https://*.googleusercontent.com https://cdn.workos.com https://lh3.googleusercontent.com https://*.posthog.com https://*.linear.app https://public.linear.app https://logo.clearbit.com https://*.r2.dev https://*.amazonaws.com https://*.cloudflarestorage.com https://*.collabute.com https://*.collabute.ai",
              "font-src 'self' data: https://*.posthog.com",
              // Dictation history plays its saved audio from blob: URLs.
              "media-src 'self' blob:",
              "worker-src 'self' blob:",
              "frame-src collabute-artifact:",
            ].join("; "),
          ],
        },
      });
    });

    session.defaultSession.setPermissionRequestHandler(
      (_webContents, permission, callback) => {
        const allowed = new Set([
          "media",
          "notifications",
          "clipboard-read",
          "clipboard-sanitized-write",
          "display-capture",
          "fullscreen",
          "pointerLock",
          "openExternal",
        ]);
        callback(allowed.has(permission));
      }
    );

    // Set dock icon
    if (process.platform === "darwin" && app.dock) {
      const iconPath = app.isPackaged
        ? path.join(process.resourcesPath, "assets", "icons", "app-icon.png")
        : path.join(app.getAppPath(), "assets", "icons", "app-icon.png");
      const icon = nativeImage.createFromPath(iconPath);
      if (!icon.isEmpty()) {
        app.dock.setIcon(icon);
      }
    }

    console.log("[Collabute] onReady: before auth initialize");
    await this.authService.initialize();
    console.log("[Collabute] onReady: after auth initialize");
    this.mcpClaimGate.markReady("auth");

    if (this.authService.isAuthenticated()) {
      const user = this.authService.getCurrentUser();
      const tokens = this.authService.getTokens();
      if (user && tokens) {
        void this.connectUserNotifications(user.id, tokens.accessToken);
        this.scheduleTrayCalendarRefresh();
      }
    }

    // Start performance monitoring
    mainProcessMonitor.startMonitoring(60000); // Monitor every minute
    console.log("[Collabute] onReady: before createMainWindow");

    // Set up application menu with Check for Updates
    this.setupApplicationMenu();
    // The system theme can change under "system"; the window's colour follows.
    nativeTheme.on("updated", () => this.syncMainWindowBackground());

    // Initialize auto-updater (check silently on startup)
    this.initializeUpdater();

    this.trayManager = new TrayManager({
      onTrayPressed: () => this.toggleMainWindow(),
      onOpenApp: () => {
        this.showMainWindow();
      },
      // Windows: the HUD has no hover at rest, so its job tray opens from
      // here. Without the HUD (switched off or failed), the app opens.
      onShowJobs: () => {
        if (!notchService.toggleJobs() && !notchService.isAvailable()) {
          this.showMainWindow();
        }
      },
    });
    this.trayManager.setJobCount(this.notchJobCount);
    this.syncTrayTitle();
    this.rebuildTrayMenu();
    this.createMainWindow();
    console.log("[Collabute] onReady: createMainWindow called");

    if (this.mainWindow) {
      this.notificationService.setMainWindow(this.mainWindow);
    }

    this.syncRecordingPillVisibility();
    this.meetingDetector.start();
    this.systemDictation.start();
    this.dictationTransforms.start();

    powerMonitor.on("suspend", () => {
      this.meetingDetector.notifySystemSleeping();
      this.authService.handleSystemSuspend();
    });
    // macOS: posted before the system asks apps to quit, so before-quit
    // then holds only briefly.
    powerMonitor.on("shutdown", () => this.onSystemSessionEnding());
    powerMonitor.on("resume", () => {
      this.meetingDetector.notifySystemAwake();
      void this.authService
        .handleSystemResume()
        .then(() => this.authService.refreshDeviceTimezone());
    });
    // Keep the account's time zone matching the Mac's (it follows travel).
    setInterval(
      () => {
        void this.authService.refreshDeviceTimezone();
      },
      30 * 60 * 1000
    ).unref?.();
    powerMonitor.on("lock-screen", () => {
      this.screenLocked = true;
    });
    powerMonitor.on("unlock-screen", () => {
      this.screenLocked = false;
    });
  }

  private createMainWindow(): void {
    // Guard: avoid duplicate windows when activate fires before onReady finishes
    // (macOS can emit activate while onReady is awaiting authService.initialize())
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return;
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } =
      primaryDisplay.workAreaSize;

    const windowWidth = 1200;
    const windowHeight = 800;

    // In production, resolve paths from app root so they work reliably inside asar
    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");
    const rendererPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "renderer",
          MAIN_WINDOW_VITE_NAME,
          "index.html"
        )
      : path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`);

    console.log("[Collabute] isProd:", isProd);
    console.log("[Collabute] Preload path:", preloadPath);
    console.log("[Collabute] Renderer path:", rendererPath);
    console.log("[Collabute] __dirname:", __dirname);
    console.log("[Collabute] app.getAppPath():", app.getAppPath());

    this.mainWindow = new BrowserWindow({
      width: windowWidth,
      height: windowHeight,
      x: Math.floor((screenWidth - windowWidth) / 2),
      y: Math.floor((screenHeight - windowHeight) / 2),
      minWidth: 800,
      minHeight: 600,
      ...mainWindowChrome(process.platform, nativeTheme.shouldUseDarkColors),
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    // A new page: hold App's messages until it subscribes, and again whenever
    // a new document commits or the renderer dies.
    attachRendererReadyQueue(
      this.mainWindowMessages,
      this.mainWindow.webContents
    );

    updaterService.setMainWindow(this.mainWindow);
    // Browser tabs attach to this window lazily, on first use.
    browserService.setMainWindow(this.mainWindow);

    // Diagnostic: log renderer load failures
    this.mainWindow.webContents.on(
      "did-fail-load",
      (_event, errorCode, errorDescription, validatedURL) => {
        console.error("[Collabute] did-fail-load:", {
          errorCode,
          errorDescription,
          validatedURL,
        });
      }
    );

    this.mainWindow.webContents.on("render-process-gone", (_event, details) => {
      console.error("[Collabute] render-process-gone:", details);
    });

    this.mainWindow.webContents.on("unresponsive", () => {
      console.warn("[Collabute] renderer unresponsive");
    });

    // Diagnostic: confirm when page finishes loading
    this.mainWindow.webContents.on("did-finish-load", () => {
      console.log("[Collabute] did-finish-load: renderer loaded successfully");
      this.mcpClaimGate.markReady("window");
    });

    // Forward renderer console messages to main process stdout for debugging packaged apps
    this.mainWindow.webContents.on("console-message", (event) => {
      const levelTag =
        event.level === "warning" ? "WARN" : event.level.toUpperCase();
      console.log(
        `[Renderer:${levelTag}] ${event.message} (${event.sourceId}:${event.lineNumber})`
      );
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
      this.mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
      // Use custom protocol instead of loadFile so ES module scripts work.
      // file:// has a null origin which breaks <script type="module"> in Chromium.
      // Keep a real host so third-party APIs that validate the Origin hostname
      // can allow the packaged Electron app while the protocol still serves
      // local bundled files.
      this.mainWindow.loadURL("collabute-app://collabute.ai/index.html");
    }

    this.mainWindow.once("ready-to-show", () => {
      this.mainWindow?.show();
    });

    // Handle window close - cleanup resources before destruction
    this.mainWindow.on("close", (event) => {
      // On macOS, don't quit on window close - hide instead
      // BUT: allow closing if app is quitting (e.g., Cmd+Q)
      if (
        process.platform === "darwin" &&
        this.uiPreferences.hideToTrayOnClose &&
        !this.isQuitting &&
        !updaterService.isInstallingUpdate()
      ) {
        event.preventDefault();
        this.hideMainWindow();
        return;
      }
      // On other platforms, or when quitting, cleanup before closing
      this.cleanupWindow();
    });

    this.mainWindow.on("closed", () => {
      // Nothing waiting is for a window that's gone.
      this.mainWindowMessages.reset();
      this.mainWindowMessages.clear();
      // Cleanup IPC handlers associated with this window
      if (this.mainWindow) {
        ipcHandlerRegistry.cleanupWindow(this.mainWindow.id);
      }
      this.mainWindow = null;
    });

    // Intercept new window requests (popups) and open OAuth URLs in system browser
    this.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      const oauthDomains = [
        "accounts.google.com",
        "api.workos.com",
        "auth.workos.com",
        "pipes.workos.com",
      ];
      try {
        const urlObj = new URL(url);
        if (
          isHostnameAllowed(urlObj.hostname, oauthDomains) &&
          isSafeExternalUrl(url)
        ) {
          void safeOpenExternal(url);
        }
      } catch {
        console.warn("[Security] Blocked invalid new-window URL:", url);
      }
      return { action: "deny" };
    });

    // Artifact preview frames cannot navigate away from their scheme.
    guardArtifactFrames(this.mainWindow.webContents);

    // Also intercept navigation to OAuth URLs within the window
    this.mainWindow.webContents.on("will-navigate", (event, url) => {
      const oauthDomains = [
        "accounts.google.com",
        "api.workos.com",
        "auth.workos.com",
        "pipes.workos.com",
      ];
      try {
        const urlObj = new URL(url);
        const isAllowedAppNavigation =
          urlObj.protocol === "collabute-app:" ||
          (process.env.NODE_ENV === "development" &&
            Boolean(MAIN_WINDOW_VITE_DEV_SERVER_URL) &&
            url.startsWith(MAIN_WINDOW_VITE_DEV_SERVER_URL));
        if (isAllowedAppNavigation) {
          return;
        }
        event.preventDefault();
        if (
          isHostnameAllowed(urlObj.hostname, oauthDomains) &&
          isSafeExternalUrl(url)
        ) {
          void safeOpenExternal(url);
        }
      } catch {
        event.preventDefault();
      }
    });

    if (process.env.NODE_ENV === "development" || debugElectron) {
      this.mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  }

  private setupLogging(): void {
    try {
      const logsDir = path.join(app.getPath("userData"), "logs");
      fs.mkdirSync(logsDir, { recursive: true });
      const logFile = path.join(logsDir, "main.log");
      this.logStream = fs.createWriteStream(logFile, { flags: "a" });
      console.log("[Collabute] Log file:", logFile);

      const write = (level: string, args: unknown[]) => {
        const line = `[${new Date().toISOString()}] [${level}] ${formatLogArgs(args)}\n`;
        this.logStream?.write(line);
      };

      const orig = {
        log: console.log,
        warn: console.warn,
        error: console.error,
      };

      console.log = (...args: unknown[]) => {
        write("INFO", args);
        orig.log(...args);
      };
      console.warn = (...args: unknown[]) => {
        write("WARN", args);
        orig.warn(...args);
      };
      console.error = (...args: unknown[]) => {
        write("ERROR", args);
        orig.error(...args);
      };
    } catch (error) {
      console.error("[Collabute] Failed to initialize logging:", error);
    }
  }

  private hideMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      return;
    }

    this.mainWindow.hide();
  }

  private emitTrayNavigation(event: TrayNavigationEvent): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      this.createMainWindow();
    }

    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      return;
    }

    this.sendToMainWindow(IPC_CHANNELS.TRAY_NAVIGATE, event);
  }

  private isMeetingRecordingActive(): boolean {
    const status = this.recordingService.getState().status;
    return (
      status === "starting" ||
      status === "recording" ||
      status === "paused" ||
      status === "stopping"
    );
  }

  /** Authenticated JSON call to the API for main-process features. */
  private async requestApi(
    method: "GET" | "POST" | "DELETE",
    path: string,
    body?: unknown
  ): Promise<unknown> {
    const token = await this.authService.getFreshAccessToken();
    if (!token) throw new Error("Not signed in");
    const base = this.storageService.getResolvedApiUrl().replace(/\/$/, "");
    const response = await net.fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok)
      throw new Error(`${method} ${path} failed (${response.status})`);
    return response.json();
  }

  /** Opens the link on an agent's message, if it is one we allow. */
  private openAgentMessageAction(actionUrl: string | null | undefined): void {
    const action = resolveAgentMessageAction(actionUrl);
    if (action?.kind === "external") {
      void safeOpenExternal(action.url);
      return;
    }
    if (action?.kind === "deep-link" && this.openAgentDeepLink(action.url)) {
      return;
    }
    // App paths open in the renderer. With no link, or one we refused, the
    // renderer opens Activity › Inbox instead; the notification service has
    // already brought the window forward.
    this.mainWindow?.webContents.send(IPC_CHANNELS.NOTIFICATION_CLICKED, {
      type: "inbox-notification",
      inboxType: "AGENT_MESSAGE",
      actionUrl: action?.kind === "app" ? action.path : null,
    });
  }

  /**
   * Hands an agent's collabute:// link to the deep-link handler. Only plain
   * navigation routes pass; sign-in, OAuth, claim and pairing links never do.
   */
  private openAgentDeepLink(url: string): boolean {
    const safe = toAgentSafeDeepLink(url);
    if (!safe) {
      console.warn(
        "[Inbox] Ignored agent deep link:",
        redactDeepLinkForLog(url)
      );
      return false;
    }
    this.handleDeepLink(safe);
    return true;
  }

  /** Opens a home chat session (a background job's receipt) in the main window. */
  private openHomeChat(sessionId: string): void {
    this.showMainWindow();
    this.emitTrayNavigation({ type: "open-home-chat", sessionId });
  }

  private pushJobNotification(
    title: string,
    body: string,
    conversationId: string
  ): void {
    try {
      const notification = new Notification({ title, body });
      notification.on("click", () => this.openHomeChat(conversationId));
      notification.show();
    } catch (error) {
      console.warn("[AgentJobs] could not show a notification", error);
    }
  }

  private openSettingsFromTray(tab?: SettingsTabId): void {
    this.showMainWindow();
    this.emitTrayNavigation({ type: "open-settings", tab });
  }

  private openMeetingFromTray(payload: {
    meetingId: string;
    upcomingContext?: UpcomingMeetingContext | null;
  }): void {
    this.showMainWindow();
    this.emitTrayNavigation({
      type: "open-meeting",
      meetingId: payload.meetingId,
      upcomingContext: payload.upcomingContext,
    });
  }

  private toggleMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      this.createMainWindow();
      return;
    }

    if (this.mainWindow.isVisible()) {
      this.hideMainWindow();
      return;
    }

    this.showMainWindow();
  }

  private showMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      this.createMainWindow();
      return;
    }

    if (this.mainWindow.isMinimized()) {
      this.mainWindow.restore();
    }

    if (!this.mainWindow.isVisible()) {
      this.mainWindow.show();
    }

    this.mainWindow.focus();
  }

  private onWindowAllClosed(): void {
    if (process.platform !== "darwin") {
      app.quit();
    }
  }

  private onActivate(): void {
    // If no windows exist, create a new one
    if (BrowserWindow.getAllWindows().length === 0) {
      this.createMainWindow();
      return;
    }

    // If main window exists but is hidden, show it
    if (this.mainWindow && !this.mainWindow.isVisible()) {
      this.showMainWindow();
    } else if (this.mainWindow) {
      // Window exists and is visible, just focus it
      this.mainWindow.focus();
    }
  }

  private cleanupWindow(): void {
    // Cleanup resources before window closes
    // Note: Don't destroy services here as they're shared
    // Just cleanup window-specific resources
    if (this.mainWindow) {
      ipcHandlerRegistry.cleanupWindow(this.mainWindow.id);
      ipcBroadcaster.cleanup();
    }
  }

  /**
   * The user picked another app language. The main window reloads itself;
   * rebuild the native menus and refresh the overlay windows, which read the
   * language once when their page loads.
   */
  private applyLanguageChange(): void {
    this.setupApplicationMenu();
    this.trayManager?.refreshLanguage();
    // Re-derives the tray tooltip and rebuilds the tray menu.
    this.syncTrayState(this.recordingService.getState());
    this.systemDictation.refreshLanguage();

    // Visible overlays reload in place and re-push their state when the page
    // finishes loading. Hidden ones are dropped; every show path recreates
    // them on demand.
    const pill = this.recordingPillWindow;
    if (pill && !pill.isDestroyed()) {
      if (pill.isVisible()) {
        pill.webContents.once("did-finish-load", () => {
          this.syncRecordingPillCue(this.liveCueEngine.getViewState());
        });
        pill.webContents.reload();
      } else {
        pill.destroy();
      }
    }

    for (const overlay of [
      this.meetingPromptWindow,
      this.meetingEndPromptWindow,
    ]) {
      if (!overlay || overlay.isDestroyed()) continue;
      // Their did-finish-load handlers re-send the pending prompt and show it.
      if (overlay.isVisible()) overlay.webContents.reload();
      else overlay.destroy();
    }
  }

  private setupApplicationMenu(): void {
    const isMac = process.platform === "darwin";
    const appName = app.name;

    const template: Electron.MenuItemConstructorOptions[] = [
      // App menu (macOS only)
      ...(isMac
        ? [
            {
              label: appName,
              submenu: [
                {
                  role: "about" as const,
                  label: tMain("About {appName}", { appName }),
                },
                { type: "separator" as const },
                {
                  label: tMain("Check for Updates…"),
                  click: () => this.checkForUpdatesManual(),
                },
                { type: "separator" as const },
                { role: "services" as const, label: tMain("Services") },
                { type: "separator" as const },
                {
                  role: "hide" as const,
                  label: tMain("Hide {appName}", { appName }),
                },
                { role: "hideOthers" as const, label: tMain("Hide Others") },
                { role: "unhide" as const, label: tMain("Show All") },
                { type: "separator" as const },
                {
                  role: "quit" as const,
                  label: tMain("Quit {appName}", { appName }),
                },
              ],
            },
          ]
        : []),
      // Edit menu
      {
        label: tMain("Edit"),
        submenu: [
          { role: "undo", label: tMain("Undo") },
          { role: "redo", label: tMain("Redo") },
          { type: "separator" },
          { role: "cut", label: tMain("Cut") },
          { role: "copy", label: tMain("Copy") },
          { role: "paste", label: tMain("Paste") },
          ...(isMac
            ? [
                {
                  role: "pasteAndMatchStyle" as const,
                  label: tMain("Paste and Match Style"),
                },
                { role: "delete" as const, label: tMain("Delete") },
                { role: "selectAll" as const, label: tMain("Select All") },
              ]
            : [
                { role: "delete" as const, label: tMain("Delete") },
                { type: "separator" as const },
                { role: "selectAll" as const, label: tMain("Select All") },
              ]),
        ],
      },
      // View menu
      {
        label: tMain("View"),
        submenu: [
          { role: "reload", label: tMain("Reload") },
          { role: "forceReload", label: tMain("Force Reload") },
          ...(devToolsAllowed
            ? [
                {
                  role: "toggleDevTools" as const,
                  label: tMain("Toggle Developer Tools"),
                },
              ]
            : []),
          { type: "separator" },
          { role: "resetZoom", label: tMain("Actual Size") },
          { role: "zoomIn", label: tMain("Zoom In") },
          { role: "zoomOut", label: tMain("Zoom Out") },
          { type: "separator" },
          { role: "togglefullscreen", label: tMain("Toggle Full Screen") },
        ],
      },
      // Window menu
      {
        label: tMain("Window"),
        submenu: [
          { role: "minimize", label: tMain("Minimize") },
          { role: "zoom", label: tMain("Zoom") },
          ...(isMac
            ? [
                { type: "separator" as const },
                { role: "front" as const, label: tMain("Bring All to Front") },
                { type: "separator" as const },
                { role: "window" as const, label: tMain("Window") },
              ]
            : [{ role: "close" as const, label: tMain("Close") }]),
        ],
      },
      // Help menu (non-Mac platforms get Check for Updates here)
      {
        role: "help",
        label: tMain("Help"),
        submenu: [
          {
            label: tMain("Learn More"),
            click: () => shell.openExternal("https://collabute.com"),
          },
          ...(!isMac
            ? [
                { type: "separator" as const },
                {
                  label: tMain("Check for Updates…"),
                  click: () => this.checkForUpdatesManual(),
                },
              ]
            : []),
        ],
      },
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    this.hideWindowMenuBars();
  }

  /**
   * Off the Mac the menu stays for its shortcuts, but its bar doesn't show.
   * Setting the menu shows the bar on windows that are already open, so this
   * runs after every setApplicationMenu; later windows hide theirs on opening.
   */
  private hideWindowMenuBars(): void {
    if (!hidesMenuBars(process.platform)) return;
    for (const window of BrowserWindow.getAllWindows()) {
      window.setMenuBarVisibility(false);
    }
    if (this.hidesNewMenuBars) return;
    this.hidesNewMenuBars = true;
    app.on("browser-window-created", (_event, window) => {
      window.setMenuBarVisibility(false);
    });
  }

  private initializeUpdater(): void {
    // Set main window for dialogs when available
    if (this.mainWindow) {
      updaterService.setMainWindow(this.mainWindow);
    }

    // Broadcast to the renderer; rebuild the tray only on transitions, not progress ticks.
    let previousUpdateState: UpdateStatus["status"] =
      updaterService.getStatus().status;
    updaterService.on("status-changed", (status: UpdateStatus) => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.UPDATE_STATUS_CHANGED,
          status
        );
      }
      if (status.status !== previousUpdateState) {
        previousUpdateState = status.status;
        this.rebuildTrayMenu();
      }
    });

    updaterService.setInstallGuard(() =>
      isRecordingActive(this.recordingService.getState().status)
    );

    // Background checks stay silent; the sidebar surfaces available updates.
    setTimeout(() => {
      void this.checkForUpdatesSilently();
    }, UPDATE_LAUNCH_CHECK_DELAY_MS);
    this.updateCheckTimer = timerRegistry.setInterval(() => {
      void this.checkForUpdatesSilently();
    }, UPDATE_CHECK_INTERVAL_MS);
  }

  private async checkForUpdatesSilently(): Promise<void> {
    try {
      await updaterService.checkForUpdates(true);
    } catch (err) {
      console.error("[App] Background update check failed:", err);
    }
  }

  /** Menu bar / tray path: keeps native dialogs end to end. */
  private async checkForUpdatesManual(): Promise<void> {
    const currentStatus = updaterService.getStatus();
    if (currentStatus.status === "downloaded") {
      await updaterService.promptInstall(currentStatus.version);
      return;
    }

    const status = await updaterService.checkForUpdates(false);

    if (status.status === "not-available") {
      await updaterService.showNoUpdateDialog();
    } else if (status.status === "available") {
      const shouldDownload = await updaterService.showUpdateAvailableDialog(
        status.version
      );

      if (shouldDownload) {
        await updaterService.downloadUpdate("native");
      }
    } else if (status.status === "downloading") {
      await updaterService.downloadUpdate("native");
    }
  }

  /**
   * L0 check (COLLABUTE_LOCAL_AGENTS_CHECK=1, optionally
   * COLLABUTE_LOCAL_AGENTS_CHECK_AGENTS=codex,claude): runs a real task on each
   * signed-in agent CLI from inside the app and writes
   * <logs>/local-agents-l0.json. See src/main/services/local-agents/l0-check.ts.
   */
  private maybeRunLocalAgentsCheck(): void {
    if (process.env.COLLABUTE_LOCAL_AGENTS_CHECK !== "1") return;
    const scenarios = process.env.COLLABUTE_LOCAL_AGENTS_CHECK_SCENARIOS?.split(
      ","
    )
      .map((name) => name.trim())
      .filter(
        (name): name is "fix_test" | "interrupt" | "steer" | "browser" =>
          name === "fix_test" ||
          name === "interrupt" ||
          name === "steer" ||
          name === "browser"
      );
    const agents = process.env.COLLABUTE_LOCAL_AGENTS_CHECK_AGENTS?.split(",")
      .map((id) => id.trim())
      .filter(
        (id): id is "codex" | "claude" | "grok" =>
          id === "codex" || id === "claude" || id === "grok"
      );
    void (async () => {
      const log = (line: string) => console.log(`[LocalAgents] ${line}`);
      log(`check starting (PATH from login shell; packaged=${app.isPackaged})`);
      try {
        const browser = createFlowBrowser({
          fetch: (url, init) => net.fetch(url, init),
          apiUrl: () => this.storageService.getResolvedApiUrl(),
          accessToken: () => this.authService.getFreshAccessToken(),
        });
        const reports = await runL0Check(this.localAgents, {
          browser,
          ...(agents?.length ? { agents } : {}),
          ...(scenarios?.length ? { scenarios } : {}),
          log,
        });
        const out = path.join(app.getPath("logs"), "local-agents-l0.json");
        fs.writeFileSync(
          out,
          JSON.stringify(
            { packaged: app.isPackaged, at: new Date().toISOString(), reports },
            null,
            2
          )
        );
        log(`check done: ${out}`);
      } catch (error) {
        log(`check failed: ${(error as Error).message}`);
      }
    })();
  }

  /**
   * L3 check (COLLABUTE_LOCAL_AGENTS_L3_CHECK=claude or grok): a voice turn
   * asks Flow to have that agent fix a failing test in a throwaway project,
   * and the job is followed to its spoken end on DEV. Writes
   * <logs>/local-agents-l3.json. See src/main/services/local-agents/l3-check.ts.
   */
  private l3CheckStarted = false;
  private maybeRunLocalAgentsL3Check(): void {
    const agent = process.env.COLLABUTE_LOCAL_AGENTS_L3_CHECK;
    if (
      this.l3CheckStarted ||
      (agent !== "claude" && agent !== "grok" && agent !== "codex")
    )
      return;
    this.l3CheckStarted = true;
    const log = (line: string) => console.log(`[LocalAgents L3] ${line}`);
    const voiceAuth = {
      getApiUrl: () => this.storageService.getResolvedApiUrl(),
      getAccessToken: () => this.authService.getFreshAccessToken(),
    };
    void (async () => {
      try {
        const report = await runL3Check(
          {
            projects: this.localProjects,
            reportPresence: async () => {
              await this.reportLocalAgents({ refresh: true });
              await new Promise((resolve) => setTimeout(resolve, 1_500));
            },
            voiceTurn: (transcript, conversationId) =>
              runVoiceTurn(voiceAuth, {
                transcript,
                conversationId,
                // Typed by the check, not spoken.
                audioDurationMs: 0,
              }),
            classify: (question, transcript) =>
              classifyVoiceDecision(voiceAuth, question, transcript),
            commands: () => [...this.localAgentCommands],
            onJob: (listener) => {
              this.userNotificationClient.on("agentJobUpdated", listener);
              return () =>
                this.userNotificationClient.off("agentJobUpdated", listener);
            },
            request: (method, apiPath) => this.requestApi(method, apiPath),
            log,
          },
          agent,
          (
            [
              "steer_stop",
              "lost_start",
              "lost_check",
              "follow_up",
              "real",
            ] as const
          ).find(
            (name) => name === process.env.COLLABUTE_LOCAL_AGENTS_L3_SCENARIO
          ) ?? "fix",
          30 * 60_000,
          process.env.COLLABUTE_LOCAL_AGENTS_REAL_TASK
            ? {
                say: process.env.COLLABUTE_LOCAL_AGENTS_REAL_TASK,
                steer: process.env.COLLABUTE_LOCAL_AGENTS_REAL_STEER,
              }
            : undefined
        );
        const out = path.join(app.getPath("logs"), "local-agents-l3.json");
        fs.writeFileSync(out, JSON.stringify(report, null, 2));
        log(`${report.ok ? "PASS" : "FAIL"} in ${report.seconds}s: ${out}`);
      } catch (error) {
        log(`check failed: ${(error as Error).message}`);
      }
    })();
  }

  /**
   * L6 check (COLLABUTE_LOCAL_AGENTS_L6_CHECK=claude): five computer-mode
   * tasks by voice in real Mac apps, with the cursor sampled all along.
   * Writes <logs>/local-agents-l6.json. See src/main/services/local-agents/l6-check.ts.
   */
  private l6CheckStarted = false;
  private maybeRunLocalAgentsL6Check(): void {
    const agent = process.env.COLLABUTE_LOCAL_AGENTS_L6_CHECK;
    if (
      this.l6CheckStarted ||
      (agent !== "claude" && agent !== "grok" && agent !== "codex")
    )
      return;
    this.l6CheckStarted = true;
    const log = (line: string) => console.log(`[LocalAgents L6] ${line}`);
    const voiceAuth = {
      getApiUrl: () => this.storageService.getResolvedApiUrl(),
      getAccessToken: () => this.authService.getFreshAccessToken(),
    };
    void (async () => {
      try {
        const report = await runL6Check(
          {
            voiceTurn: (transcript, conversationId) =>
              runVoiceTurn(voiceAuth, {
                transcript,
                conversationId,
                // Typed by the check, not spoken.
                audioDurationMs: 0,
              }),
            classify: (question, transcript) =>
              classifyVoiceDecision(voiceAuth, question, transcript),
            onJob: (listener) => {
              this.userNotificationClient.on("agentJobUpdated", listener);
              return () =>
                this.userNotificationClient.off("agentJobUpdated", listener);
            },
            request: (method, apiPath) => this.requestApi(method, apiPath),
            ax: (op, args) => notchService.ax(op, args),
            commands: () => [...this.localAgentCommands],
            log,
          },
          agent
        );
        const out = path.join(app.getPath("logs"), "local-agents-l6.json");
        fs.writeFileSync(out, JSON.stringify(report, null, 2));
        log(`${report.ok ? "PASS" : "FAIL"}: ${out}`);
      } catch (error) {
        log(`check failed: ${(error as Error).message}`);
      }
    })();
  }

  /**
   * Restart, shutdown or logout. macOS cancels a restart that a quit holds
   * up for long, and Windows exits without before-quit, so the meeting is
   * marked as owed an end (the next launch finishes it) and the stop only
   * gets a short head start.
   */
  private onSystemSessionEnding(): void {
    if (this.systemSessionEnding) return;
    this.systemSessionEnding = true;
    console.log("[Collabute] System session ending");
    this.recordingService.markMeetingEndPending();
    this.quitHold.limit(SESSION_END_STOP_RECORDING_MS);
  }

  private onBeforeQuit(event?: Electron.Event): void {
    // Quitting mid-recording used to drop the capture without ending the
    // meeting, so it stayed "in progress" with no summary. Stop it properly
    // first (bounded, so a stuck stop can't block quitting). This runs before
    // the token-refresh hold below, because ending the meeting may refresh
    // the token and that refresh must be waited for too.
    if (event && this.quitHold.isHolding()) {
      // Cmd+Q again while the meeting is being saved: keep waiting.
      event.preventDefault();
      return;
    }
    const recordingStatus = this.recordingService.getState().status;
    if (
      event &&
      !this.quitStoppedRecording &&
      (recordingStatus === "recording" ||
        recordingStatus === "paused" ||
        recordingStatus === "stopping")
    ) {
      event.preventDefault();
      this.quitStoppedRecording = true;
      console.log("[Collabute] before-quit: saving the meeting recording");
      const stopping =
        recordingStatus === "stopping"
          ? this.recordingService.waitForStop()
          : this.recordingService.stop().then(() => undefined);
      void this.quitHold
        .hold(
          stopping.catch((error: unknown) => {
            console.error("[Collabute] before-quit: stop failed:", error);
          }),
          this.systemSessionEnding
            ? SESSION_END_STOP_RECORDING_MS
            : QUIT_STOP_RECORDING_MS
        )
        .then(() => app.quit());
      return;
    }

    // A token refresh that is in flight has already rotated the refresh token
    // at WorkOS. Exiting before the response is written to disk leaves a spent
    // token behind and the next launch is forced to sign in again. Hold the
    // quit briefly so the rotated tokens land in storage first.
    if (
      event &&
      !this.quitWaitedForRefresh &&
      this.authService.hasPendingRefresh()
    ) {
      event.preventDefault();
      this.quitWaitedForRefresh = true;
      console.log(
        "[Collabute] before-quit: waiting for in-flight token refresh"
      );
      void this.authService
        .waitForPendingRefresh(AUTH_REFRESH_QUIT_GRACE_MS)
        .finally(() => app.quit());
      return;
    }

    // Mark that we're quitting - this allows window close to proceed on macOS
    this.isQuitting = true;
    void this.localAgentJobs.stopAll();
    void this.localAgents.interruptAll();
    this.hideMeetingPromptOverlay();
    this.clearDetectedMeetingWatch();
    if (this.recordingPillWindow && !this.recordingPillWindow.isDestroyed()) {
      this.recordingPillWindow.destroy();
      this.recordingPillWindow = null;
    }
    if (this.meetingPromptWindow && !this.meetingPromptWindow.isDestroyed()) {
      this.meetingPromptWindow.destroy();
      this.meetingPromptWindow = null;
    }
    if (
      this.meetingEndPromptWindow &&
      !this.meetingEndPromptWindow.isDestroyed()
    ) {
      this.meetingEndPromptWindow.destroy();
      this.meetingEndPromptWindow = null;
    }
    if (this.trayCalendarRefreshTimer) {
      timerRegistry.clearInterval(this.trayCalendarRefreshTimer);
      this.trayCalendarRefreshTimer = null;
    }
    if (this.updateCheckTimer) {
      timerRegistry.clearInterval(this.updateCheckTimer);
      this.updateCheckTimer = null;
    }

    // Cleanup all services and resources
    this.recordingService.destroy();
    this.dictationTransforms.destroy();
    this.systemDictation.destroy();
    this.speechInputService.destroy();
    this.authService.destroy();
    this.userNotificationClient.destroy();
    this.meetingDetector.stop();
    this.trayManager?.destroy();
    // Cleanup all IPC handlers
    ipcHandlerRegistry.cleanupAll();
    // Cleanup all timers
    timerRegistry.clearAll();
    // Cleanup IPC broadcaster
    ipcBroadcaster.cleanup();
    // Stop performance monitoring
    mainProcessMonitor.stopMonitoring();
    // Shutdown PostHog logger
    void posthogLogger.shutdown();
  }

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }

  getTrayManager(): TrayManager | null {
    return this.trayManager;
  }

  getAuthService(): AuthService {
    return this.authService;
  }
}

const collabuteApp = new CollabuteApp();
collabuteApp.initialize();

export { collabuteApp };
