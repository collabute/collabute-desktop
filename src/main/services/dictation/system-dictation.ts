import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  screen,
  shell,
  systemPreferences,
} from "electron";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutLabel,
  dictationShortcutParts,
  dictationShortcutsMatch,
  normalizeAgentShortcut,
  normalizeDictationShortcut,
  parseDictationShortcutUpdate,
  shortcutKeyPlatform,
  type DictationShortcut,
} from "../../../shared/dictation-shortcut";
import { flowShortcutLabel } from "../../../shared/flow-shortcut";
import {
  rememberDictation,
  resolveDictationTake,
  syncDictationAudio,
  type DictationHistoryEntry,
} from "../../../shared/dictation-history";
import type { DictationAudioStore } from "./dictation-audio-store";
import {
  countDictationWords,
  emptyDictationStats,
  recordDictationStats,
  type DictationStats,
} from "../../../shared/dictation-stats";
import {
  applyDictationDictionary,
  dictationVocabulary,
  parseDictationDictionary,
  type DictationReplacement,
} from "../../../shared/dictation-dictionary";
import {
  applyDictationSnippets,
  parseDictationSnippets,
  type DictationSnippet,
} from "../../../shared/dictation-snippets";
import type { DictationAllowance } from "../../../shared/dictation-allowance";
import {
  parseSystemDictationHotkey,
  type SystemDictationKey,
} from "../../../shared/system-dictation-key";
import type {
  DictationHudUpdate,
  NotchAction,
  NotchHudState,
} from "../../../shared/types/notch";
import type { DictationMic } from "../../../shared/dictation-mic";
import { notchService } from "../notch/notch-service";
import { notchStrings } from "../notch/notch-strings";
import {
  canConnectFromNotch,
  classifyConfirmation,
  fixSpokenNames,
  getVoiceTurnGate,
  isStrayTurn,
  type VoiceConnectPrompt,
  type ConfirmOutcome,
  type VoicePaywallReason,
  type VoiceTurnContext,
  type VoiceTurnEvent,
} from "../../../shared/voice-agent";
import { getAttachedGatewayErrorInfo } from "../../../shared/lib/gateway-error";
import {
  classifyVoiceDecision,
  confirmPendingAction,
  runVoiceTurn,
  streamSpeech,
  warmVoiceConnection,
  type VoiceAgentAuth,
} from "../voice/voice-agent-client";
import { captureVoiceContext } from "../voice/context-snapshot";
import {
  currentFlowLiveConfig,
  fetchFlowLiveToken,
  reportFlowLiveUsage,
} from "../voice/flow-live";
import {
  flowLiveInstructions,
  flowLiveStart,
  flowLiveToolOutput,
  spokenTail,
  type FlowLiveEvent,
  type FlowLiveToken,
  type FlowLiveTokenResult,
} from "../../../shared/flow-live";
import { FlowLiveMeter } from "../../../shared/flow-live-meter";
import {
  APP_LANGUAGE_INFO,
  type AppLanguage,
} from "../../../shared/i18n/languages";
import { SpeechQueue } from "../voice/speech-queue";
import { AckVoice } from "../voice/ack-voice";
import { ACK_LINES, ackTopic, allAckLines } from "../voice/ack-phrases";
import { parseJobAction, type JobAction } from "../voice/agent-jobs-service";
import type {
  DictationDiscardReason,
  DictationOverlayCommand,
  RecordingState,
  VoiceConnectResult,
  VoiceRepliesMode,
} from "../../../shared/types";
import { DICTATION_DISCARD_REASONS, IPC_CHANNELS } from "../../../shared/types";
import {
  dictationLifecycleLine,
  type DictationLifecycleEvent,
} from "./dictation-lifecycle-log";
import { ipcHandlerRegistry } from "../../utils/ipc-handler-registry";
import { requestMacAccessibility } from "../../lib/request-mac-accessibility";
import { getMainIntlLocale, getMainLanguage, tMain } from "../../i18n";
import {
  helperSurface,
  parseSurfaceClick,
  surfacesEnabled,
} from "../../../shared/surfaces";
import { openSurfaceLink } from "../voice/open-surface-link";
import { SurfaceController } from "../voice/surface-controller";
import { createDictationTapDetector } from "./command-double-tap";
import { createDictationKeyDetector, HOLD_START_MS } from "./hold-to-talk";
import {
  DictationTapPermissionDenied,
  DictationTapUnavailable,
  isMacModifierDown,
  startMacCommandTap,
} from "./mac-command-tap";
import { keyTapFor } from "./key-tap";
import { WindowsVoiceKeys } from "./windows-voice-keys";
import { createWindowsVoiceKeysDeps } from "./windows-voice-keys-electron";
import {
  UNKNOWN_VOICE_SHORTCUT_HEALTH,
  type VoiceShortcutHealth,
} from "../../../shared/voice-shortcut-health";
import {
  flowBlockedOn,
  flowFinishHintOn,
  flowShortcutFor,
  needsAccessibility,
  shortcutErrorOn,
  voiceSupported,
} from "./voice-platform";
import { normalizeDictationText } from "./dictation-text";
import { pasteDictationText } from "./paste-text";
import { CorrectionWatcher } from "./correction-watcher";
import {
  learnDictationCorrection,
  undoLearnedCorrection,
  type DictationCorrection,
} from "./dictation-learning";
import { focusedFieldReader } from "./focused-field";
import type { DictationRouteAction } from "./route-transcript";
import type {
  DictationCleanRequest,
  DictationCleanResult,
} from "./dictation-clean-client";
import { captureFrontmostApp, styleForApp, type FrontmostApp } from "./dictation-style";
import { countFlowFixes, flowCategoryForApp } from "./flow-take-details";
import type { FlowTake } from "./flow-words-client";
import { localDateKey } from "../../../shared/flow-insights";
import {
  LiveDictationCleaner,
  type LiveCleanOutcome,
} from "./live-dictation-cleaner";
import type { DictationCommitMetrics } from "../../../shared/dictation-commit-metrics";
import type { CloudBrowserConnectResult } from "../../../shared/cloud-browser";
import type { FlowChromeConnectResult } from "../../../shared/flow-chrome";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;

const WINDOW_WIDTH = 460;
const WINDOW_HEIGHT = 200;
const TRUST_POLL_MS = 2_000;
/**
 * Flow Live couldn't start (no token, socket never opened): double-tap ⌘
 * uses the text-reply path this long before trying live again.
 */
const LIVE_RETRY_AFTER_MS = 60_000;

interface SystemDictationOptions {
  isMeetingRecordingActive: () => boolean;
  subscribeRecording: (handler: (state: RecordingState) => void) => () => void;
  getShortcut: () => DictationShortcut;
  saveShortcut: (shortcut: DictationShortcut) => void;
  /** Talk to Obvee (the voice agent); a ⌘ double-tap by default. */
  getAgentShortcut?: () => DictationShortcut;
  saveAgentShortcut?: (shortcut: DictationShortcut) => void;
  loadHistory: () => DictationHistoryEntry[];
  saveHistory: (entries: DictationHistoryEntry[]) => void;
  /** Flow takes' audio on this Mac, for failed takes and playback. */
  audio?: DictationAudioStore;
  /** Settings › Dictation › "Keep audio of my dictations for 14 days". */
  keepAudio?: () => boolean;
  /** Word counts that outlive the history; seeded from it on first load. */
  loadStats: () => DictationStats;
  saveStats: (stats: DictationStats) => void;
  /** Spoken form → written form, applied before a transcript is pasted. */
  loadDictionary: () => DictationReplacement[];
  saveDictionary: (entries: DictationReplacement[]) => void;
  /** Cue → full text, applied to the cleaned transcript just before it's pasted. */
  loadSnippets: () => DictationSnippet[];
  saveSnippets: (snippets: DictationSnippet[]) => void;
  /** The "Run after every dictation" transform; resolves the text unchanged when off or failed. */
  transformDictation?: (text: string) => Promise<string>;
  /** Rewrite selection's shortcut, which dictation and Obvee can't take. */
  transformShortcut?: () => DictationShortcut | null;
  /** Settings started or stopped recording a shortcut. */
  onShortcutCapture?: (capturing: boolean) => void;
  readAllowance: () => Promise<DictationAllowance | null>;
  /** Opens the paywall in the main window (dictation past due, Obvee gates). */
  requestPaywall: (reason: VoicePaywallReason) => void;
  /** `cleaned` is what will be pasted; `transcript` is what was heard. */
  routeTranscript: (
    transcript: string,
    cleaned?: string
  ) => Promise<DictationRouteAction>;
  /** Cleans dictation segments on the gateway (/api/ai/dictation-clean). */
  cleanSegments?: (
    request: DictationCleanRequest
  ) => Promise<DictationCleanResult>;
  /** Settings › Dictation › "Clean up as I talk"; off = local pass only. */
  cleanLive?: () => boolean;
  /** Settings › Dictation › "Hold to talk"; off = double-tap only. */
  holdToTalk?: () => boolean;
  /** Settings › Dictation › Microphone: the mics to use, highest first. */
  dictationMics?: () => DictationMic[];
  /** Opens Settings › Dictation, for "Change mic". */
  openMicSettings?: () => void;
  /** Settings › Dictation › "Learn from my corrections". */
  learnCorrections?: () => boolean;
  /** A dictation was pasted: timing and clean-up counts, never text. */
  onCommitted?: (metrics: DictationCommitMetrics) => void;
  /** A Flow take finished: its word count, length, app and fixes, never text (referral progress, insights). */
  onFlowTake?: (take: FlowTake) => void;
  /** Enables the voice agent, Obvee (double-tap ⌘ by default). */
  voiceAgent?: VoiceAgentAuth;
  /** Opens Settings › Integrations, for sign-ins the notch can't run. */
  openIntegrationSettings?: () => void;
  /** Connect sites for the cloud browser (provider `cloud_browser`). */
  connectCloudBrowser?: () => Promise<CloudBrowserConnectResult>;
  /** Connect the user's Chrome to Flow (provider `chrome_extension`). */
  connectChrome?: () => Promise<FlowChromeConnectResult>;
  /** A background job was approved, denied, stopped or opened from the notch. */
  onJobAction?: (action: JobAction, jobId: string) => void;
  /** The language the user locked voice to in Settings; undefined detects it. */
  voiceLanguage?: () => AppLanguage | undefined;
  /** When replies are spoken; notch only otherwise. */
  voiceReplies?: () => VoiceRepliesMode;
  /** Headphones or AirPods are the current output; null when unknown. */
  headphonesConnected?: () => boolean | null;
}

/** A spoken conversation continues if the next request comes within this. */
const AGENT_CONVERSATION_MS = 2 * 60_000;
/** "On it" plays only if the answer isn't in by then. */
const ACK_DELAY_MS = 250;
/** With nothing said by then, one "still working" line fills the silence. */
const HOLD_LINE_MS = 4_500;
/** A card with buttons stays up this long after the follow-up listen ends. */
const CARD_HOLD_MS = 20_000;
/** How long a browser sign-in may take. */
const CONNECT_TIMEOUT_MS = 3 * 60_000;
/** "Linear connected" stays up this long before the request runs again. */
const CONNECTED_HOLD_MS = 1_200;
/** Let launch settle before loading the voice window in the background. */
const PREWARM_DELAY_MS = 4_000;
/** The voice window is asked for a ready stream at most this often. */
const PREPARE_INTERVAL_MS = 15_000;
/** dictation-clean answered 404 (not deployed): local pass only for this long. */
const CLEAN_RETRY_AFTER_MS = 10 * 60_000;
/** Longest settled transcript taken from the overlay (as normalizeDictationText). */
const MAX_PROGRESS_CHARS = 20_000;
/** "Added to your dictionary" stays up this long, so Undo can be clicked. */
const LEARNED_NOTICE_MS = 6_000;
const LEARN_UNDO_ACTION = "learn-undo";
const CHANGE_MIC_ACTION = "change-mic";
const RETRY_ACTION_PREFIX = "dictation-retry:";
const RETRY_COPY_ACTION = "dictation-retry-copy";
/** "Couldn't transcribe" stays up this long, so Retry can be clicked. */
const FAILED_NOTICE_MS = 12_000;
/** The notch says "Transcribing…" at most this long. */
const RETRY_NOTICE_MS = 3 * 60_000;

export class SystemDictationController {
  private window: BrowserWindow | null = null;
  private session: "idle" | "open" = "idle";
  private rendererReady = false;
  /** When the voice window was last told to have a stream ready. */
  private preparedAt = 0;
  private pending: DictationOverlayCommand | null = null;
  private disposed = false;
  private prompting = false;
  private tapUnavailable = false;
  private stopTap: (() => void) | null = null;
  private awakeBlocker: number | null = null;
  private trustPoll: NodeJS.Timeout | null = null;
  private unsubscribeRecording: (() => void) | null = null;
  private readonly detector = createDictationKeyDetector(
    () => this.options.holdToTalk?.() ?? false
  );
  private holdTimer: NodeJS.Timeout | null = null;
  /** This session draws in the native notch; the overlay window stays hidden. */
  private notchMode = false;
  private noticeTimer: NodeJS.Timeout | null = null;
  /** What the open session's transcript is for. */
  private mode: "dictate" | "agent" = "dictate";
  private stopAgentTap: (() => void) | null = null;
  private readonly agentDetector = createDictationTapDetector();
  private agentConversation: { id: string; at: number } | null = null;
  private pendingConfirmation: {
    pendingId: string;
    kind: string;
    at: number;
  } | null = null;
  private agentTurn: AbortController | null = null;
  private agentContext: Promise<VoiceTurnContext> | null = null;
  private speech: SpeechQueue | null = null;
  private ack: AckVoice | null = null;
  private hold: AckVoice | null = null;
  private ackTimer: NodeJS.Timeout | null = null;
  private stillWorkingTimer: NodeJS.Timeout | null = null;
  /** An integration the last request needs, until the user decides. */
  private pendingConnect:
    | (VoiceConnectPrompt & {
        transcript: string;
        conversationId: string;
        at: number;
      })
    | null = null;
  /** What Flow asked when something waits on a yes, to read natural answers. */
  private decisionQuestion: string | null = null;
  /** What's on the notch as a surface, with its real actions. */
  private readonly surfaces = new SurfaceController({
    send: (surface) =>
      notchService.setSurface(
        surface ? helperSurface(surface, tMain("Open")) : null,
        notchStrings()
      ),
    schedule: (run, ms) => {
      const timer = setTimeout(run, ms);
      timer.unref?.();
      return () => clearTimeout(timer);
    },
    now: () => Date.now(),
    translate: (label) => tMain(label),
    copy: () => ({
      timedOut: tMain("This timed out. Ask Obvee again."),
      failed: tMain("That didn't go through. Try again."),
    }),
    onExpired: (pendingIds) => {
      const pending = this.pendingConfirmation;
      if (pending && pendingIds.includes(pending.pendingId)) {
        this.pendingConfirmation = null;
        this.decisionQuestion = null;
      }
    },
  });
  /** A listen opened over Sarah's reply; the notch keeps her card meanwhile. */
  private overSpeech = false;
  /** The last reply's notch card, shown on its own when replies aren't spoken. */
  private replyState: NotchHudState | null = null;
  /** A background job asked a yes/no question that hasn't been answered. */
  private pendingJobDecision: { jobId: string; at: number } | null = null;
  /** The reply card with buttons, kept up while it waits on a decision. */
  private card: { state: NotchHudState; at: number } | null = null;
  private connecting = false;
  private readonly connectWaiters = new Map<
    string,
    (result: VoiceConnectResult) => void
  >();
  private unsubscribeNotchActions: (() => void) | null = null;
  private promptedThisLaunch = false;
  private shortcut: DictationShortcut = DEFAULT_DICTATION_SHORTCUT;
  private history: DictationHistoryEntry[] = [];
  private stats: DictationStats = emptyDictationStats();
  private dictionary: DictationReplacement[] = [];
  private snippets: DictationSnippet[] = [];
  private comboAccelerator: string | null = null;
  /**
   * Windows: dictation's hook or combo and Obvee's chord (windows-voice-keys.ts).
   * The Mac keeps its shortcut tap and Accessibility flow in this file.
   */
  private winKeys: WindowsVoiceKeys | null = null;
  private agentShortcut: DictationShortcut = DEFAULT_AGENT_SHORTCUT;
  /** Obvee's shortcut when it's a key combination, while registered. */
  private agentComboAccelerator: string | null = null;
  private capturing = false;
  /** Last allowance the gateway returned; checked again on every dictation. */
  private allowance: DictationAllowance | null = null;
  private dictationSession = 0;
  private languageStale = false;
  private prewarmTimer: NodeJS.Timeout | null = null;
  /** Flow Live: a realtime conversation is open. */
  private live = false;
  /** Counts live sessions, so a late answer for an old one is ignored. */
  private liveGeneration = 0;
  /** The current session's token, asked for as the session opens. */
  private liveToken: Promise<FlowLiveTokenResult> | null = null;
  private liveSessionId: string | null = null;
  /** The realtime socket opened for the current session. */
  private liveConnected = false;
  /** Meters the open session against Obvee minutes. */
  private liveMeter: FlowLiveMeter | null = null;
  /** Live failed to start; the text-reply path is used until then. */
  private liveRetryAt = 0;
  /** Flow is working on an ask_flow call; the notch shows its progress. */
  private liveWorking = false;
  /** Tool calls run one at a time; a request split in two waits its turn. */
  private liveQueue: Promise<unknown> = Promise.resolve();
  /** The live request still working toward its answer; null once answered. */
  private liveRequest: AbortController | null = null;
  /** The model response that asked for liveRequest. */
  private liveRequestResponse = "";
  /** A response the user cancelled: its other ask_flow calls don't run. */
  private cancelledResponse = "";
  /** Cleans the open Flow dictation while it's spoken. */
  private dictationCleaner: LiveDictationCleaner | null = null;
  /** When the finish tap was seen, for commit latency. */
  private stopRequestedAt = 0;
  /** When the overlay was told to start listening, for main.log. */
  private sessionStartedAt = 0;
  /** When the current dictation take started listening. */
  private dictateStartedAt = 0;
  /** The app the current take goes into, for Flow insights. */
  private takeApp: FrontmostApp = {};
  /** dictation-clean isn't deployed: don't ask again before this. */
  private cleanUnavailableUntil = 0;
  /** Watches the field a dictation went into for a fix to learn. */
  private correctionWatcher: CorrectionWatcher | null | undefined;
  /** A failed take being retried from the notch. */
  private notchRetryId: string | null = null;
  /** Retries in flight (entry id → when it started), so one entry is retried once at a time. */
  private readonly retrying = new Map<string, number>();
  /** A retried take's words, while the notch offers Copy. */
  private retryCopy: string | null = null;
  /** The fix just learned, while its notice can still undo it. */
  private lastLearned: {
    entry: DictationReplacement;
    previous?: DictationReplacement;
  } | null = null;

  constructor(private readonly options: SystemDictationOptions) {}

  start(): void {
    if (this.disposed || !voiceSupported(process.platform)) return;

    this.shortcut = usableShortcut(this.options.getShortcut());
    this.agentShortcut = normalizeAgentShortcut(
      this.options.getAgentShortcut?.()
    );
    this.history = this.options.loadHistory();
    this.stats = this.options.loadStats();
    this.dictionary = this.options.loadDictionary();
    this.snippets = this.options.loadSnippets();
    this.registerIpc();
    void this.restoreAudio();
    this.unsubscribeRecording = this.options.subscribeRecording((state) => {
      this.onRecordingState(state);
    });
    this.bindShortcut();
    powerMonitor.on("suspend", this.resetShortcutKeys);
    powerMonitor.on("lock-screen", this.resetShortcutKeys);
    this.unsubscribeNotchActions = notchService.onAction((id) =>
      this.onNotchAction(id)
    );
    this.prewarmTimer = setTimeout(() => this.prewarm(), PREWARM_DELAY_MS);
  }

  /**
   * Loads the voice window and the notch helper ahead of the first gesture.
   * Built on demand, the first dictation of a launch lost its opening words
   * while the renderer booted.
   */
  private prewarm(): void {
    this.prewarmTimer = null;
    if (this.disposed) return;
    this.ensureWindow();
    if (process.env.COLLABUTE_NOTCH !== "0" && notchService.isAvailable()) {
      notchService.setState({ kind: "idle" });
    }
    void this.refreshAllowance();
    void this.ackVoice()
      ?.prepare()
      .then(() => this.holdVoice()?.prepare());
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.prewarmTimer) clearTimeout(this.prewarmTimer);
    this.clearHoldTimer();
    powerMonitor.off("suspend", this.resetShortcutKeys);
    powerMonitor.off("lock-screen", this.resetShortcutKeys);
    void this.stopLiveMeter();
    this.correctionWatcher?.stop();
    ipcMain.removeAllListeners(IPC_CHANNELS.DICTATION_HUD);
    ipcMain.removeAllListeners(IPC_CHANNELS.DICTATION_OPEN_MIC_SETTINGS);
    ipcMain.removeAllListeners(IPC_CHANNELS.DICTATION_PROGRESS);
    ipcMain.removeAllListeners(IPC_CHANNELS.DICTATION_AUDIO_CHUNK);
    this.dropDictationCleaner();
    ipcMain.removeAllListeners(IPC_CHANNELS.VOICE_AGENT_SPOKEN);
    ipcMain.removeAllListeners(IPC_CHANNELS.VOICE_AGENT_CONNECT_RESULT);
    ipcMain.removeAllListeners(IPC_CHANNELS.VOICE_AGENT_BARGE_IN);
    ipcMain.removeAllListeners(IPC_CHANNELS.VOICE_LIVE_EVENT);
    this.unsubscribeNotchActions?.();
    this.unsubscribeNotchActions = null;
    this.speech?.stop();
    this.clearAckTimer();
    this.agentTurn?.abort();
    this.surfaces.dispose();
    this.releaseAgentTap();
    this.clearNoticeTimer();
    notchService.stop();
    this.clearTrustPoll();
    this.clearCombo();
    this.releaseTap();
    this.winKeys?.release();
    this.unsubscribeRecording?.();
    this.unsubscribeRecording = null;
    if (this.window && !this.window.isDestroyed()) {
      this.window.destroy();
    }
    this.window = null;
  }

  private registerIpc(): void {
    ipcMain.on(
      IPC_CHANNELS.DICTATION_HUD,
      (_event, update: DictationHudUpdate) => {
        this.onHud(update);
      }
    );

    ipcMain.on(IPC_CHANNELS.DICTATION_PROGRESS, (_event, settled: unknown) => {
      this.onDictationProgress(settled);
    });

    ipcMain.on(
      IPC_CHANNELS.DICTATION_AUDIO_CHUNK,
      (_event, takeId: unknown, chunk: unknown) => {
        if (!this.disposed) this.options.audio?.append(takeId, chunk);
      }
    );

    ipcMain.on(IPC_CHANNELS.DICTATION_OPEN_MIC_SETTINGS, () => {
      if (!this.disposed) this.options.openMicSettings?.();
    });

    ipcMain.on(IPC_CHANNELS.VOICE_AGENT_SPOKEN, () => {
      this.speech?.played();
    });

    ipcMain.on(IPC_CHANNELS.VOICE_AGENT_BARGE_IN, () => {
      this.onBargeIn();
    });

    ipcMain.on(
      IPC_CHANNELS.VOICE_LIVE_EVENT,
      (_event, update: FlowLiveEvent) => {
        if (update && typeof update.type === "string") this.onLiveEvent(update);
      }
    );

    ipcHandlerRegistry.registerHandler(IPC_CHANNELS.VOICE_LIVE_TOKEN, () =>
      this.liveTokenForWindow()
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.VOICE_LIVE_TOOL,
      (_event, name: unknown, args: unknown, responseId: unknown) =>
        this.runLiveTool(
          typeof name === "string" ? name : "",
          args,
          typeof responseId === "string" ? responseId : ""
        )
    );

    ipcMain.on(
      IPC_CHANNELS.VOICE_AGENT_CONNECT_RESULT,
      (_event, result: VoiceConnectResult) => {
        if (!result || typeof result.requestId !== "string") return;
        this.connectWaiters.get(result.requestId)?.(result);
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.VOICE_AGENT_SUBMIT,
      (_event, text: unknown, options: unknown) => {
        if (this.disposed) return { success: false };
        this.session = "idle";
        // The notch moves straight on to "Thinking…", so only the window hides.
        this.hide({ keepNotch: true });
        const transcript = typeof text === "string" ? text.trim() : "";
        this.logLifecycle({
          kind: "finish",
          mode: "agent",
          listenedMs: this.listenedMs(),
          heardChars: transcript.length,
          outputChars: transcript.length,
          action: transcript ? "agent" : "nothing",
        });
        if (transcript) {
          void this.handleAgentTranscript(
            transcript,
            readAudioDurationMs(options)
          );
        }
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(IPC_CHANNELS.DICTATION_READY, () => {
      if (this.disposed) return;
      this.rendererReady = true;
      this.flush();
    });

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_COMMIT,
      async (_event, text: unknown, takeId: unknown) => {
        if (this.disposed) return { success: false, action: "paste" as const };
        const committedAt = Date.now();
        const stoppedAt = Math.min(this.stopRequestedAt || committedAt, committedAt);
        // Now: a new dictation can start during clean-up and reset the clock.
        const listenedMs = this.listenedMs(stoppedAt);
        this.stopRequestedAt = 0;
        this.session = "idle";
        const raw = typeof text === "string" ? text : "";
        const heard = applyDictationDictionary(raw, this.dictionary);
        const cleaner = this.dictationCleaner;
        this.dictationCleaner = null;
        const outcome = await this.finishCleaning(cleaner, heard);
        const cleanMs = Date.now() - committedAt;
        // Transform first, then snippets, so snippet text is never rewritten.
        const transformed = this.options.transformDictation
          ? await this.options
              .transformDictation(outcome.text)
              .catch(() => outcome.text)
          : outcome.text;
        const transcript = applyDictationSnippets(transformed, this.snippets);
        const entryId = this.remember(transcript, outcome.text);
        void this.storeTakeAudio(takeId, entryId);
        this.reportFlowTake(outcome.text, stoppedAt, committedAt, () =>
          countFlowFixes(raw, outcome.text) + countFlowFixes(transformed, transcript)
        );
        const action = transcript.trim()
          ? await this.options
              .routeTranscript(heard, transcript)
              .catch(() => "paste" as const)
          : "paste";
        const logFinish = (outcomeAction: "paste" | "memory" | "nothing") =>
          this.logLifecycle({
            kind: "finish",
            mode: "dictate",
            listenedMs,
            heardChars: heard.length,
            outputChars: transcript.length,
            action: outcomeAction,
            stopToDoneMs: Date.now() - stoppedAt,
            cleanMs,
          });
        if (action === "memory") {
          logFinish("memory");
          return { success: true, action: "memory" as const };
        }
        this.hide();
        if (!transcript.trim()) logFinish("nothing");
        if (transcript.trim()) {
          const pasted = await pasteDictationText(transcript);
          if (pasted === "pasted") this.watchForCorrection(transcript);
          logFinish("paste");
          this.reportCommit({
            latencyMs: Date.now() - stoppedAt,
            cleanMs,
            aiSegments: outcome.aiSegments,
            localSegments: outcome.localSegments,
            cleanMode: outcome.mode,
            style: cleaner?.style ?? "default",
          });
        }
        return { success: true, action: "paste" as const };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_DISCARD,
      (_event, reason: unknown) => {
        if (this.disposed) return { success: false };
        // Only a session that was still open was cancelled; a discard after a
        // finish or a notice just closes the window.
        if (this.session === "open") {
          this.logLifecycle({
            kind: "cancel",
            mode: this.mode,
            listenedMs: this.listenedMs(),
            reason: DICTATION_DISCARD_REASONS.includes(
              reason as DictationDiscardReason
            )
              ? (reason as string)
              : "discarded",
          });
        }
        this.dropDictationCleaner();
        void this.options.audio?.dropOpenTakes().catch(() => {});
        const agentBusy =
          this.mode === "agent" &&
          (this.agentTurn !== null ||
            this.connecting ||
            this.speech?.busy === true);
        const awaitingClick =
          this.mode === "agent" && this.decisionCard() !== null;
        this.session = "idle";
        // The agent may still be working or talking, or a card may be waiting
        // on a click: the notch stays theirs.
        this.hide({ keepNotch: agentBusy || awaitingClick });
        if (awaitingClick && !agentBusy) this.holdDecisionCard();
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_FAILED,
      (_event, message: unknown) => {
        if (this.disposed) return { success: false };
        if (this.session === "open") {
          this.logLifecycle({
            kind: "fail",
            mode: this.mode,
            listenedMs: this.listenedMs(),
          });
        }
        this.session = "idle";
        this.dropDictationCleaner();
        void this.options.audio?.dropOpenTakes().catch(() => {});
        if (typeof message === "string" && message.trim()) {
          console.warn("[Dictation]", message.trim());
        }
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SAVE_FAILED,
      (_event, takeId: unknown, text: unknown) =>
        this.saveFailedTake(takeId, typeof text === "string" ? text : "")
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_READ_AUDIO,
      (_event, entryId: unknown) => this.options.audio?.read(entryId) ?? null
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_BEGIN_RETRY,
      (_event, entryId: unknown) =>
        typeof entryId === "string" && this.claimRetry(entryId)
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_RETRY_RESULT,
      (_event, entryId: unknown, text: unknown) =>
        this.resolveRetry(
          typeof entryId === "string" ? entryId : "",
          typeof text === "string" ? text : ""
        )
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_DELETE_ENTRY,
      async (_event, entryId: unknown) => {
        if (typeof entryId !== "string") return { success: false };
        const next = this.history.filter((entry) => entry.id !== entryId);
        if (!this.storeHistory(next)) return { success: false };
        await this.options.audio?.delete(entryId).catch(() => {});
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_SHORTCUT,
      () => {
        return this.shortcut;
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SET_SHORTCUT,
      (_event, value: unknown) => this.setShortcut(value)
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_AGENT_SHORTCUT,
      () => this.agentShortcut
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SET_AGENT_SHORTCUT,
      (_event, value: unknown) => this.setAgentShortcut(value)
    );

    // While Settings records a new shortcut, neither global shortcut fires,
    // so pressing the current one is recorded instead of starting a session.
    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_BEGIN_CAPTURE,
      () => {
        this.capturing = true;
        this.clearCombo();
        this.winKeys?.beginCapture();
        this.clearAgentCombo();
        this.options.onShortcutCapture?.(true);
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_HISTORY,
      () => {
        return this.history;
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_CLEAR_HISTORY,
      () => {
        this.history = [];
        try {
          this.options.saveHistory(this.history);
        } catch (error) {
          console.warn("[Dictation] Could not clear history", error);
          return { success: false };
        }
        void this.pruneAudio();
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_STATS,
      () => this.stats
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_DICTIONARY,
      () => this.dictionary
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SET_DICTIONARY,
      (_event, value: unknown) => {
        const next = parseDictationDictionary(value);
        if (!this.storeDictionary(next)) {
          return { success: false, entries: this.dictionary };
        }
        return { success: true, entries: next };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_SHORTCUT_HEALTH,
      () => this.shortcutHealth()
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_SNIPPETS,
      () => this.snippets
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SET_SNIPPETS,
      (_event, value: unknown) => {
        const next = parseDictationSnippets(value);
        try {
          this.options.saveSnippets(next);
        } catch (error) {
          console.warn("[Dictation] Could not store snippets", error);
          return { success: false, snippets: this.snippets };
        }
        this.snippets = next;
        return { success: true, snippets: next };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_SYSTEM_KEY,
      () => readSystemDictationKey()
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_OPEN_KEYBOARD_SETTINGS,
      async () => {
        await shell.openExternal(KEYBOARD_SETTINGS_URL);
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_END_CAPTURE,
      () => {
        this.options.onShortcutCapture?.(false);
        if (!this.capturing) return { success: true };
        this.capturing = false;
        this.bindShortcut();
        return { success: true };
      }
    );
  }

  /** A new Flow dictation: clean it while it's spoken, styled for the app in front. */
  private startDictationCleaner(): void {
    this.dropDictationCleaner();
    this.correctionWatcher?.stop();
    this.stopRequestedAt = 0;
    const clean = this.options.cleanSegments;
    const cleaner = new LiveDictationCleaner({
      aiEnabled:
        clean !== undefined &&
        (this.options.cleanLive?.() ?? true) &&
        Date.now() >= this.cleanUnavailableUntil,
      clean: clean ?? (() => Promise.resolve({ status: "failed" as const })),
      onUnavailable: () => {
        this.cleanUnavailableUntil = Date.now() + CLEAN_RETRY_AFTER_MS;
      },
      language: this.options.voiceLanguage?.(),
      vocabulary: dictationVocabulary(this.dictionary),
    });
    this.dictationCleaner = cleaner;
    this.takeApp = {};
    void captureFrontmostApp()
      .then((app) => {
        if (this.dictationCleaner !== cleaner) return;
        this.takeApp = app;
        cleaner.setContext({ ...app, style: styleForApp(app) });
      })
      .catch(() => {});
  }

  private storeDictionary(next: DictationReplacement[]): boolean {
    try {
      this.options.saveDictionary(next);
    } catch (error) {
      console.warn("[Dictation] Could not store dictionary", error);
      return false;
    }
    this.dictionary = next;
    return true;
  }

  /**
   * After a paste, a fix the user makes to a pasted word goes into the
   * dictionary. Mac only, with Accessibility; the field is read on this Mac
   * and never sent anywhere.
   */
  private watchForCorrection(pasted: string): void {
    this.correctionWatcher?.stop();
    if (process.platform !== "darwin") return;
    if (!(this.options.learnCorrections?.() ?? true)) return;
    if (!systemPreferences.isTrustedAccessibilityClient(false)) return;
    if (this.correctionWatcher === undefined) {
      const reader = focusedFieldReader();
      this.correctionWatcher = reader
        ? new CorrectionWatcher({
            reader,
            onCorrection: (correction) => this.learnCorrection(correction),
          })
        : null;
    }
    const text = normalizeDictationText(pasted);
    if (text) void this.correctionWatcher?.watch(text).catch(() => {});
  }

  /**
   * Learns a fix only when the notch can say so and offer Undo: the
   * dictionary never changes behind the user's back.
   */
  private learnCorrection(correction: DictationCorrection): void {
    if (this.disposed || !(this.options.learnCorrections?.() ?? true)) return;
    // Mid-dictation, the notch belongs to the dictation.
    if (!this.notchMode || !notchService.isAvailable() || this.session === "open") {
      return;
    }
    const learned = learnDictationCorrection(
      this.dictionary,
      correction,
      randomUUID()
    );
    if (!learned || !this.storeDictionary(learned.entries)) return;
    this.showNotchNotice(tMain("Added to your dictionary"), "success", {
      detail: `${correction.heard} → ${correction.corrected}`,
      actions: [{ id: LEARN_UNDO_ACTION, label: tMain("Undo") }],
      holdMs: LEARNED_NOTICE_MS,
      onExpire: () => {
        if (this.lastLearned === learned) this.lastLearned = null;
      },
    });
    // After the notice: replacing a notice ends the chance to undo.
    this.lastLearned = learned;
  }

  private undoLearned(): void {
    // Set only while the learned notice is up: it's cleared when the notice
    // times out or another one replaces it.
    const learned = this.lastLearned;
    if (!learned) return;
    this.clearNoticeTimer();
    if (this.session !== "open") notchService.setState({ kind: "idle" });
    const next = undoLearnedCorrection(this.dictionary, learned);
    if (next) this.storeDictionary(next);
  }

  /** Discarded, failed or replaced: in-flight clean-up requests are aborted. */
  private dropDictationCleaner(): void {
    this.dictationCleaner?.cancel();
    this.dictationCleaner = null;
  }

  private onDictationProgress(settled: unknown): void {
    if (this.disposed || typeof settled !== "string") return;
    if (this.session !== "open" || this.mode !== "dictate") return;
    this.dictationCleaner?.pushSettled(
      applyDictationDictionary(
        settled.slice(0, MAX_PROGRESS_CHARS),
        this.dictionary
      )
    );
  }

  /** The cleaned transcript; the local pass alone if anything goes wrong. */
  private async finishCleaning(
    cleaner: LiveDictationCleaner | null,
    heard: string
  ): Promise<LiveCleanOutcome> {
    if (!heard.trim()) {
      cleaner?.cancel();
      return { text: "", aiSegments: 0, localSegments: 0, mode: "short" };
    }
    const local = (): Promise<LiveCleanOutcome> =>
      new LiveDictationCleaner({
        aiEnabled: false,
        clean: () => Promise.resolve({ status: "failed" }),
      }).finish(heard);
    try {
      return cleaner ? await cleaner.finish(heard) : await local();
    } catch (error) {
      console.warn("[Dictation] Clean-up failed; pasting as heard", error);
      return {
        text: heard.trim(),
        aiSegments: 0,
        localSegments: 0,
        mode: "off",
      };
    }
  }

  private reportFlowTake(
    transcript: string,
    stoppedAt: number,
    committedAt: number,
    fixes: () => number
  ): void {
    const words = countDictationWords(transcript);
    const startedAt = this.dictateStartedAt;
    this.dictateStartedAt = 0;
    if (words === 0 || startedAt === 0) return;
    // A stop tap left over from an earlier, discarded take is older than this
    // take's start (Finish in the HUD never records one). Use the commit then.
    const endedAt = stoppedAt >= startedAt ? stoppedAt : committedAt;
    const app = this.takeApp;
    try {
      this.options.onFlowTake?.({
        words,
        durationMs: Math.max(0, endedAt - startedAt),
        app: app.app,
        category: flowCategoryForApp(app),
        fixes: fixes(),
        localDate: localDateKey(new Date(endedAt)),
      });
    } catch {
      // Referral progress never gets in the way of dictation.
    }
  }

  private reportCommit(metrics: DictationCommitMetrics): void {
    try {
      this.options.onCommitted?.(metrics);
    } catch {
      // Analytics never gets in the way of dictation.
    }
  }

  /** History keeps what was pasted; stats count what was spoken (`spoken`). Returns the entry's id. */
  private remember(transcript: string, spoken = transcript): string | null {
    const text = normalizeDictationText(transcript);
    if (!text) return null;
    const id = randomUUID();
    this.storeHistory(
      rememberDictation(this.history, text, new Date().toISOString(), id)
    );
    this.countSpoken(normalizeDictationText(spoken) ?? text);
    return id;
  }

  private countSpoken(text: string): void {
    this.stats = recordDictationStats(
      this.stats,
      text,
      new Date()
    );
    try {
      this.options.saveStats(this.stats);
    } catch (error) {
      console.warn("[Dictation] Could not store stats", error);
    }
  }

  private storeHistory(next: DictationHistoryEntry[]): boolean {
    this.history = next;
    try {
      this.options.saveHistory(next);
      return true;
    } catch (error) {
      console.warn("[Dictation] Could not store history", error);
      return false;
    }
  }

  private keepsAudio(): boolean {
    return this.options.keepAudio?.() ?? true;
  }

  /** The take's audio goes with its entry, or is deleted when audio isn't kept. */
  private async storeTakeAudio(takeId: unknown, entryId: string | null): Promise<void> {
    const audio = this.options.audio;
    if (!audio) return;
    if (!entryId || !this.keepsAudio()) {
      await audio.dropTake(takeId).catch(() => {});
      return;
    }
    const audioMs = await audio.keepTake(takeId, entryId);
    if (!audioMs) return;
    this.storeHistory(
      this.history.map((entry) =>
        entry.id === entryId ? { ...entry, audioMs } : entry
      )
    );
    await this.pruneAudio();
  }

  /** Retention (14 days, 200 MB), then entries matched to the audio left. */
  private async pruneAudio(): Promise<void> {
    const audio = this.options.audio;
    if (!audio) return;
    try {
      const withAudio = await audio.prune(
        new Set(this.history.map((entry) => entry.id))
      );
      const next = syncDictationAudio(this.history, withAudio);
      if (
        next.length !== this.history.length ||
        next.some((entry, index) => entry !== this.history[index])
      ) {
        this.storeHistory(next);
      }
    } catch (error) {
      console.warn("[Dictation] Could not prune saved audio", error);
    }
  }

  /** At launch: takes cut off by a quit or crash become "Recovered" entries. */
  private async restoreAudio(): Promise<void> {
    const audio = this.options.audio;
    if (!audio) return;
    try {
      const recovered = await audio.recover();
      if (recovered.length > 0) {
        let next = this.history;
        for (const take of recovered) {
          next = rememberDictation(next, "", take.createdAt, take.entryId, {
            status: "recovered",
            audioMs: take.audioMs,
          });
        }
        this.storeHistory(
          next.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        console.info(`[Dictation] Recovered ${recovered.length} unfinished take(s)`);
      }
    } catch (error) {
      console.warn("[Dictation] Could not recover unfinished takes", error);
    }
    if (this.keepsAudio()) await this.pruneAudio();
    else await this.dropKeptAudio();
  }

  /** "Keep audio" turned off: audio of transcribed takes goes; failed ones keep theirs for Retry. */
  async dropKeptAudio(): Promise<void> {
    const audio = this.options.audio;
    if (!audio) return;
    await Promise.all(
      this.history
        .filter((entry) => entry.audioMs && !entry.status)
        .map((entry) => audio.delete(entry.id).catch(() => {}))
    );
    await this.pruneAudio();
  }

  /** Transcription failed mid-take: the take and its audio go to history as failed. */
  private async saveFailedTake(
    takeId: unknown,
    partial: string
  ): Promise<{ saved: boolean }> {
    const audio = this.options.audio;
    if (this.disposed || !audio) return { saved: false };
    this.session = "idle";
    this.dictateStartedAt = 0;
    this.dropDictationCleaner();
    const entryId = randomUUID();
    const audioMs = await audio.keepTake(takeId, entryId).catch(() => null);
    if (!audioMs) return { saved: false };
    this.storeHistory(
      rememberDictation(
        this.history,
        normalizeDictationText(partial) ?? "",
        new Date().toISOString(),
        entryId,
        { status: "failed", audioMs }
      )
    );
    void this.pruneAudio();
    if (this.notchMode && notchService.isAvailable()) {
      this.showNotchNotice(tMain("Couldn't transcribe — saved to your history"), "error", {
        actions: [{ id: `${RETRY_ACTION_PREFIX}${entryId}`, label: tMain("Retry") }],
        holdMs: FAILED_NOTICE_MS,
      });
    }
    return { saved: true };
  }

  /** Retry on the notch: the voice window transcribes the saved audio. */
  private retryFromNotch(entryId: string): void {
    if (this.session === "open" || !this.claimRetry(entryId)) return;
    this.ensureWindow();
    this.notchRetryId = entryId;
    this.showNotchNotice(tMain("Transcribing your dictation…"), "info", {
      holdMs: RETRY_NOTICE_MS,
    });
    // A voice window still loading gets it once it's ready.
    this.publish({ type: "retry", entryId });
  }

  /** False while this entry is already being retried (a window that died mid-retry frees it after RETRY_NOTICE_MS). */
  private claimRetry(entryId: string): boolean {
    const startedAt = this.retrying.get(entryId);
    if (startedAt !== undefined && Date.now() - startedAt < RETRY_NOTICE_MS) return false;
    this.retrying.set(entryId, Date.now());
    return true;
  }

  /** A retried take's transcript: cleaned like a dictation and stored on its entry. Never pasted. */
  private async resolveRetry(
    entryId: string,
    text: string
  ): Promise<{ text: string | null }> {
    if (this.disposed) return { text: null };
    this.retrying.delete(entryId);
    const fromNotch = this.notchRetryId === entryId;
    if (fromNotch) this.notchRetryId = null;
    const heard = applyDictationDictionary(text, this.dictionary);
    const known = this.history.some((entry) => entry.id === entryId);
    const outcome = known ? await this.finishCleaning(null, heard) : null;
    const stored = outcome
      ? normalizeDictationText(applyDictationSnippets(outcome.text, this.snippets))
      : null;
    const notify = fromNotch && notchService.isAvailable() && this.session !== "open";
    if (!stored || !outcome) {
      if (notify) {
        this.showNotchNotice(tMain("Still couldn't transcribe. It's saved in your history."), "error", {
          holdMs: 5_000,
        });
      }
      return { text: null };
    }
    this.storeHistory(resolveDictationTake(this.history, entryId, stored));
    this.countSpoken(normalizeDictationText(outcome.text) ?? stored);
    if (!this.keepsAudio()) {
      await this.options.audio?.delete(entryId).catch(() => {});
      void this.pruneAudio();
    }
    if (notify) {
      this.retryCopy = stored;
      this.showNotchNotice(tMain("Transcribed"), "success", {
        actions: [{ id: RETRY_COPY_ACTION, label: tMain("Copy") }],
        holdMs: FAILED_NOTICE_MS,
        onExpire: () => {
          this.retryCopy = null;
        },
      });
    }
    return { text: stored };
  }

  useShortcut(shortcut: DictationShortcut): void {
    const next = usableShortcut(shortcut);
    if (dictationShortcutsMatch(this.shortcut, next)) return;
    const previous = this.shortcut;
    this.shortcut = next;
    if (this.bindShortcut()) return;
    this.shortcut = previous;
    this.bindShortcut();
  }

  useAgentShortcut(shortcut: DictationShortcut | undefined): void {
    const next = normalizeAgentShortcut(shortcut);
    if (dictationShortcutsMatch(this.agentShortcut, next)) return;
    const previous = this.agentShortcut;
    this.agentShortcut = next;
    if (this.rebindAgent()) return;
    this.agentShortcut = previous;
    this.rebindAgent();
  }

  private ensureListening(): void {
    if (this.disposed || this.stopTap || this.tapUnavailable) return;

    // Windows has no Accessibility grant: the keyboard hook needs none.
    if (
      !needsAccessibility(process.platform) ||
      systemPreferences.isTrustedAccessibilityClient(false)
    ) {
      this.tryStartTap();
      return;
    }

    this.armTrustPoll();
    if (!this.promptedThisLaunch) {
      this.promptedThisLaunch = true;
      void this.promptForAccessibility();
    }
  }

  private tryStartTap(): void {
    if (this.stopTap || this.tapUnavailable || this.disposed) return;

    this.holdAwake();
    try {
      const modifier =
        this.shortcut.kind === "modifier" ? this.shortcut.modifier : "command";
      this.stopTap = keyTapFor(process.platform)(
        {
          onReady: () => {
            this.clearTrustPoll();
            this.startAgentTap();
            console.log(
              `[Dictation] Listening for a ${modifier} hold or double-tap`
            );
          },
          onCommandFlag: (commandDown, resync) => {
            this.onSample({ commandDown, otherKey: false, resync });
          },
          onOtherKeyDown: () => {
            this.onSample({ commandDown: true, otherKey: true });
          },
          onFailed: (error) => this.onTapFailed(error),
        },
        modifier
      );
    } catch (error) {
      this.onTapFailed(error);
    }
  }

  private onTapFailed(error: unknown): void {
    this.releaseTap();
    if (this.disposed) return;
    if (
      error instanceof DictationTapPermissionDenied &&
      needsAccessibility(process.platform)
    ) {
      this.armTrustPoll();
      return;
    }
    if (
      error instanceof DictationTapUnavailable ||
      error instanceof DictationTapPermissionDenied
    ) {
      this.tapUnavailable = true;
      this.clearTrustPoll();
    }
    console.warn("[Dictation] Could not install the Command shortcut", error);
  }

  private holdAwake(): void {
    if (this.awakeBlocker !== null) return;
    this.awakeBlocker = powerSaveBlocker.start("prevent-app-suspension");
  }

  private releaseAwake(): void {
    if (this.awakeBlocker === null) return;
    if (powerSaveBlocker.isStarted(this.awakeBlocker)) {
      powerSaveBlocker.stop(this.awakeBlocker);
    }
    this.awakeBlocker = null;
  }

  private releaseTap(): void {
    const stop = this.stopTap;
    this.stopTap = null;
    stop?.();
    this.releaseAwake();
  }

  private onSample(sample: {
    commandDown: boolean;
    otherKey: boolean;
    resync?: boolean;
  }): void {
    if (this.disposed || this.capturing) return;
    if (!sample.commandDown) this.clearHoldTimer();
    const listening = this.session === "open";
    // Any press of the key means the user is at the keyboard: the voice
    // window keeps a stream connected, so a dictation's first words show
    // without the two seconds connecting takes.
    if (!listening && sample.commandDown && Date.now() - this.preparedAt > PREPARE_INTERVAL_MS) {
      this.preparedAt = Date.now();
      this.sendNow({ type: "prepare" });
    }
    const action = this.detector.push({ ...sample, at: Date.now() }, listening);
    if (action === "arm") {
      this.clearHoldTimer();
      this.holdTimer = setTimeout(() => {
        this.holdTimer = null;
        if (this.disposed || this.capturing) return;
        // A missed let-go must not start a take: ask the keyboard first.
        const modifier =
          this.shortcut.kind === "modifier" ? this.shortcut.modifier : null;
        if (modifier && isMacModifierDown(modifier) === false) return;
        if (this.detector.fire(Date.now(), this.session === "open")) {
          this.begin(true);
        }
      }, HOLD_START_MS);
      return;
    }
    if (action === "release") {
      // The hold's take; the agent, or a take that never opened, isn't ours.
      if (this.session !== "open" || this.mode !== "dictate") return;
      this.stopRequestedAt = Date.now();
      this.publish({ type: "stop" });
      return;
    }
    if (action === "discard") {
      this.discardHeldTake();
      return;
    }
    if (action === "stop") {
      if (this.mode === "dictate") this.stopRequestedAt = Date.now();
      this.publish({ type: "stop" });
      return;
    }
    if (action === "start") this.begin();
  }

  private clearHoldTimer(): void {
    if (!this.holdTimer) return;
    clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  private discardHeldTake(): void {
    if (this.session !== "open" || this.mode !== "dictate") return;
    this.session = "idle";
    this.dictateStartedAt = 0;
    this.dropDictationCleaner();
    this.publish({ type: "cancel" });
  }

  /** Sleep or the lock screen: key changes are lost, so a held take ends. */
  private resetShortcutKeys = (): void => {
    this.clearHoldTimer();
    if (this.detector.reset()) this.discardHeldTake();
  };

  private toggle(): void {
    if (this.capturing || this.disposed) return;
    if (this.session === "open") {
      if (this.mode === "dictate") this.stopRequestedAt = Date.now();
      this.publish({ type: "stop" });
      return;
    }
    this.begin();
  }

  /** `held`: the take ends when the shortcut is let go. */
  private begin(held = false): void {
    if (this.session === "open" || this.disposed) return;
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("Dictation pauses while a meeting is recording."));
      return;
    }

    // A known "billing past due" answer stops here; otherwise listen straight
    // away and check the allowance alongside, so the first words aren't lost
    // to a network round trip.
    if (this.allowance?.reason === "PAST_DUE") {
      this.blockDictation();
      void this.refreshAllowance();
      return;
    }

    // A combo shortcut works without Accessibility, but pasting does not. Ask
    // before listening: a dialog mid-dictation would steal the target app's focus.
    if (
      needsAccessibility(process.platform) &&
      !this.promptedThisLaunch &&
      !systemPreferences.isTrustedAccessibilityClient(false)
    ) {
      this.promptedThisLaunch = true;
      void this.promptForAccessibility();
      return;
    }

    this.mode = "dictate";
    this.session = "open";
    this.dictateStartedAt = Date.now();
    this.startDictationCleaner();
    this.reveal();
    if (this.notchMode) notchService.setState({ kind: "dictating" });
    this.publish({
      type: "start",
      finishHint: localizedFinishHint(this.shortcut, held),
      mics: this.options.dictationMics?.(),
    });

    const session = ++this.dictationSession;
    void this.refreshAllowance().then((allowance) => {
      if (allowance?.reason !== "PAST_DUE") return;
      if (this.dictationSession !== session || this.mode !== "dictate") return;
      if (this.session !== "open") return;
      this.session = "idle";
      this.publish({ type: "cancel" });
      this.blockDictation();
    });
  }

  private async refreshAllowance(): Promise<DictationAllowance | null> {
    const allowance = await this.options.readAllowance().catch(() => null);
    if (allowance) this.allowance = allowance;
    return allowance;
  }

  /**
   * Obvee is out of minutes (402) or needs Pro (403): say so, then open the
   * plan in the main window. Flow dictation is never stopped by this.
   */
  private stopForObveeGate(gate: VoicePaywallReason): void {
    const line = obveeGateLine(gate);
    this.pendingConnect = null;
    this.pendingConfirmation = null;
    this.decisionQuestion = null;
    this.card = null;
    this.setAgentState({
      kind: "notice",
      tone: "error",
      title:
        gate === "OBVEE_MINUTES_EXHAUSTED"
          ? tMain("Out of Obvee minutes")
          : gate === "PAST_DUE"
            ? tMain("Payment needed")
            : tMain("Obvee is on Pro"),
    });
    this.say(line, "idle");
    this.options.requestPaywall(gate);
  }

  private blockDictation(): void {
    this.options.requestPaywall("PAST_DUE");
    this.showNotice(tMain("Dictation is paused until billing is updated."));
  }

  private setShortcut(value: unknown): {
    success: boolean;
    shortcut: DictationShortcut;
    error?: string;
  } {
    const next = parseDictationShortcutUpdate(value);
    if (!next) {
      return {
        success: false,
        shortcut: this.shortcut,
        error: "Choose a modifier, or a modifier with another key.",
      };
    }
    const unusable = shortcutErrorOn(process.platform, next);
    if (unusable) {
      return { success: false, shortcut: this.shortcut, error: unusable };
    }
    if (
      this.options.voiceAgent &&
      !dictationShortcutsMatch(next, this.shortcut) &&
      dictationShortcutsMatch(next, this.agentShortcut)
    ) {
      return {
        success: false,
        shortcut: this.shortcut,
        error: "Obvee already uses that shortcut. Pick another one.",
      };
    }
    if (this.takenByTransforms(next)) {
      return {
        success: false,
        shortcut: this.shortcut,
        error: "Rewrite selection already uses that shortcut. Pick another one.",
      };
    }

    const previous = this.shortcut;
    const wasCapturing = this.capturing;
    this.capturing = false;
    this.shortcut = next;
    if (this.bindShortcut()) {
      this.options.saveShortcut(next);
      return { success: true, shortcut: next };
    }

    this.shortcut = previous;
    this.capturing = wasCapturing;
    if (wasCapturing) {
      this.clearCombo();
      // Still capturing: nothing listens until END_CAPTURE binds again, and
      // shortcut health says so.
      this.winKeys?.suspend();
    } else this.bindShortcut();
    return {
      success: false,
      shortcut: previous,
      error: "That shortcut is already used by another app.",
    };
  }

  private setAgentShortcut(value: unknown): {
    success: boolean;
    shortcut: DictationShortcut;
    error?: string;
  } {
    const next = parseDictationShortcutUpdate(value);
    if (!next) {
      return {
        success: false,
        shortcut: this.agentShortcut,
        error: "Choose a modifier, or a modifier with another key.",
      };
    }
    if (dictationShortcutsMatch(next, this.shortcut)) {
      return {
        success: false,
        shortcut: this.agentShortcut,
        error: "Dictation already uses that shortcut. Pick another one.",
      };
    }
    if (this.takenByTransforms(next)) {
      return {
        success: false,
        shortcut: this.agentShortcut,
        error: "Rewrite selection already uses that shortcut. Pick another one.",
      };
    }

    const previous = this.agentShortcut;
    const wasCapturing = this.capturing;
    this.capturing = false;
    // Recording a shortcut unregistered dictation's combination; put it back.
    if (wasCapturing) this.bindShortcut();
    this.agentShortcut = next;
    if (this.rebindAgent()) {
      this.options.saveAgentShortcut?.(next);
      return { success: true, shortcut: next };
    }

    this.agentShortcut = previous;
    this.capturing = wasCapturing;
    if (wasCapturing) {
      this.clearCombo();
      this.releaseAgentTap();
    } else {
      this.rebindAgent();
    }
    return {
      success: false,
      shortcut: previous,
      error: "That shortcut is already used by another app.",
    };
  }

  private takenByTransforms(next: DictationShortcut): boolean {
    const taken = this.options.transformShortcut?.();
    return Boolean(taken && dictationShortcutsMatch(next, taken));
  }

  /** Dictation's and Obvee's shortcuts, for Rewrite selection's clash check. */
  currentShortcuts(): { dictation: DictationShortcut; agent: DictationShortcut | null } {
    return {
      dictation: this.shortcut,
      agent: this.options.voiceAgent ? this.agentShortcut : null,
    };
  }

  private bindShortcut(): boolean {
    if (process.platform === "win32") return this.bindWindowsKeys();
    this.clearCombo();
    this.releaseTap();
    this.releaseAgentTap();
    if (this.disposed) return true;

    if (this.shortcut.kind === "combo") {
      const registered = globalShortcut.register(
        this.shortcut.accelerator,
        () => {
          this.toggle();
        }
      );
      if (!registered) return false;
      this.comboAccelerator = this.shortcut.accelerator;
      this.clearTrustPoll();
      this.startAgentTap();
      console.log(`[Dictation] Listening for ${this.shortcut.accelerator}`);
      return true;
    }

    this.tapUnavailable = false;
    this.ensureListening();
    return true;
  }

  // ---- Voice agent: Obvee (double-tap by default; a chord on Windows) --

  /**
   * Listens for Obvee's shortcut: a modifier double-tap through its own event
   * tap, or a key combination through a global shortcut. Off while dictation
   * has the same shortcut, when not signed in to an API, and (for a
   * double-tap) until Accessibility is granted. False only when the
   * combination is taken by another app. Windows registers its chord in
   * bindWindowsKeys, so this returns without listening there.
   */
  private startAgentTap(): boolean {
    if (this.disposed || !this.options.voiceAgent) return true;
    if (this.stopAgentTap || this.agentComboAccelerator) return true;
    if (process.platform !== "darwin") return true;
    const shortcut = this.agentShortcut;
    const label = dictationShortcutParts(shortcut).join(" ");
    if (dictationShortcutsMatch(this.shortcut, shortcut)) {
      console.log(`[VoiceAgent] Off: dictation uses ${label} too`);
      return true;
    }
    if (shortcut.kind === "combo") {
      if (this.capturing) return true;
      const registered = globalShortcut.register(shortcut.accelerator, () =>
        this.onAgentCombo()
      );
      if (!registered) {
        console.warn(`[VoiceAgent] ${shortcut.accelerator} is taken`);
        return false;
      }
      this.agentComboAccelerator = shortcut.accelerator;
      console.log(`[VoiceAgent] Listening for ${shortcut.accelerator}`);
      return true;
    }
    if (!systemPreferences.isTrustedAccessibilityClient(false)) return true;
    this.stopAgentTap = startMacCommandTap(
      {
        onReady: () =>
          console.log(`[VoiceAgent] Listening for a ${label} double-tap`),
        onCommandFlag: (down, resync) =>
          this.onAgentSample({ commandDown: down, otherKey: false, resync }),
        onOtherKeyDown: () =>
          this.onAgentSample({ commandDown: true, otherKey: true }),
        onFailed: (error) => {
          console.warn(`[VoiceAgent] ${label} listener failed`, error);
          this.releaseAgentTap();
        },
      },
      shortcut.modifier
    );
    return true;
  }

  /** Drops Obvee's listener (tap or combination) and starts it again. */
  private rebindAgent(): boolean {
    this.releaseAgentTap();
    return this.startAgentTap();
  }

  /**
   * Windows: dictation's hook or combo and Flow's chord, each on its own, so
   * one failing leaves the other working. Returns false only when the combo
   * is taken by another app.
   */
  private bindWindowsKeys(): boolean {
    const keys = this.windowsKeys();
    if (this.disposed) {
      keys.release();
      return true;
    }
    const flow = flowShortcutFor(process.platform);
    const flowOn =
      !!this.options.voiceAgent &&
      flow.kind === "chord" &&
      !flowBlockedOn(process.platform, this.shortcut);
    if (!flowOn && this.options.voiceAgent) {
      console.log("[VoiceAgent] Off: dictation uses Flow's shortcut");
    }
    return keys.bind({
      shortcut: this.shortcut,
      flowAccelerator:
        flowOn && flow.kind === "chord" ? flow.accelerator : null,
    });
  }

  private windowsKeys(): WindowsVoiceKeys {
    if (this.winKeys) return this.winKeys;
    this.winKeys = new WindowsVoiceKeys(createWindowsVoiceKeysDeps(), {
      onSample: (sample) => this.onSample(sample),
      onCombo: () => this.toggle(),
      // One press of Flow's chord: the next step, as ⌘ taps are on the Mac.
      flow: {
        paused: () => this.disposed || this.capturing,
        state: () => ({
          live: this.live,
          overSpeech: this.overSpeech,
          speaking: this.speech?.busy === true,
          sessionOpen: this.session === "open",
          mode: this.mode,
        }),
        hangUp: () => this.stopLive(),
        cutOff: () => {
          this.sendNow({ type: "speak-stop" });
          this.stopAgent();
        },
        finish: () => this.publish({ type: "stop" }),
        start: () => this.beginAgent(false),
      },
      onHealth: (health) => this.broadcastShortcutHealth(health),
    });
    return this.winKeys;
  }

  /** Whether dictation's and Flow's shortcuts are listening (Windows). */
  private shortcutHealth(): VoiceShortcutHealth {
    return this.winKeys?.current ?? UNKNOWN_VOICE_SHORTCUT_HEALTH;
  }

  private broadcastShortcutHealth(health: VoiceShortcutHealth): void {
    // The HUD's listening card names the key that ends a turn only while
    // that key works.
    notchService.setFlowEndKey(
      health.flow === "ok"
        ? flowShortcutLabel(shortcutKeyPlatform(process.platform))
        : null
    );
    if (health.dictation === "failed" || health.flow === "failed") {
      console.warn("[Dictation] Shortcut health", health);
    }
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(
          IPC_CHANNELS.DICTATION_SHORTCUT_HEALTH_CHANGED,
          health
        );
      }
    }
  }

  private releaseAgentTap(): void {
    this.clearAgentCombo();
    const stop = this.stopAgentTap;
    this.stopAgentTap = null;
    stop?.();
  }

  private clearAgentCombo(): void {
    if (!this.agentComboAccelerator) return;
    globalShortcut.unregister(this.agentComboAccelerator);
    this.agentComboAccelerator = null;
  }

  /**
   * Obvee's key combination: what a double-tap starts and a single tap ends,
   * one press does here.
   */
  private onAgentCombo(): void {
    if (this.disposed || this.capturing) return;
    if (this.live) {
      this.stopLive();
      return;
    }
    if (this.overSpeech) {
      this.sendNow({ type: "speak-stop" });
      this.stopAgent();
      return;
    }
    if (this.session === "open") {
      if (this.mode === "agent") this.publish({ type: "stop" });
      return;
    }
    this.beginAgent(false);
  }

  private onAgentSample(sample: {
    commandDown: boolean;
    otherKey: boolean;
    resync?: boolean;
  }): void {
    if (this.disposed || this.capturing) return;
    // In a live conversation one tap hangs up.
    if (this.live) {
      if (this.agentDetector.push({ ...sample, at: Date.now() }, true)) {
        this.stopLive();
      }
      return;
    }
    // While Sarah talks, one tap ends the conversation (talking over
    // her is how to cut in).
    if (this.overSpeech) {
      const tap = this.agentDetector.push({ ...sample, at: Date.now() }, true);
      if (tap === "stop") {
        this.sendNow({ type: "speak-stop" });
        this.stopAgent();
      }
      return;
    }
    const listening = this.session === "open" && this.mode === "agent";
    const action = this.agentDetector.push(
      { ...sample, at: Date.now() },
      listening
    );
    if (action === "stop") {
      this.publish({ type: "stop" });
      return;
    }
    if (action === "start") this.beginAgent(false);
  }

  private beginAgent(followUp: boolean): void {
    if (this.disposed || this.session === "open") return;
    if (this.liveAvailable()) {
      this.beginLive();
      return;
    }
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("The agent pauses while a meeting is recording."));
      return;
    }
    // Barge-in: a new request silences the current reply.
    this.speech?.stop();
    this.clearAckTimer();
    this.clearNoticeTimer();
    this.agentTurn?.abort();
    this.agentTurn = null;

    this.mode = "agent";
    this.session = "open";
    this.reveal();
    // A card waiting on a yes stays up while we listen for it.
    if (this.notchMode) {
      notchService.setState(this.decisionCard() ?? { kind: "agentListening" });
    }
    if (!followUp) this.agentContext = captureVoiceContext();
    if (this.options.voiceAgent) warmVoiceConnection(this.options.voiceAgent);
    this.publish({
      type: "start",
      mode: "agent",
      followUp,
      headphones: this.options.headphonesConnected?.() === true,
      finishHint:
        process.platform === "win32"
          ? flowFinishHintOn(process.platform, tMain)
          : localizedAgentFinishHint(this.agentShortcut),
    });
  }

  private async handleAgentTranscript(
    heard: string,
    audioDurationMs = 0
  ): Promise<void> {
    const transcript = fixSpokenNames(heard);
    // A stray word or a lone "okay" isn't a request: keep listening quietly.
    if (isStrayTurn(transcript) && !this.awaitingAnswer()) {
      this.beginAgent(true);
      return;
    }
    let answer = classifyConfirmation(transcript);
    // Something waits on a yes and this isn't a stock "yes" / "no": read it
    // properly ("yeah, cancel them all, they're old" is a yes).
    const question = this.openQuestion();
    const auth = this.options.voiceAgent;
    if (!answer && question && auth && transcript.split(/\s+/).length <= 40) {
      this.setAgentState({ kind: "working", status: tMain("Thinking…") });
      answer = await classifyVoiceDecision(auth, question, transcript);
    }
    const connect = this.pendingConnect;
    if (connect && answer && Date.now() - connect.at < AGENT_CONVERSATION_MS) {
      if (answer === "yes") await this.startConnect();
      else this.dismissDecision(tMain("Okay, I won't."));
      return;
    }
    const pending = this.pendingConfirmation;
    if (pending && answer && Date.now() - pending.at < AGENT_CONVERSATION_MS) {
      await this.answerConfirmation(pending.pendingId, answer === "yes");
      return;
    }
    const jobDecision = this.pendingJobDecision;
    if (
      jobDecision &&
      answer &&
      Date.now() - jobDecision.at < AGENT_CONVERSATION_MS
    ) {
      this.answerJob(jobDecision.jobId, answer === "yes");
      return;
    }
    // Anything else is a new request; whatever waited on a yes is dropped.
    this.pendingConnect = null;
    this.pendingJobDecision = null;
    this.decisionQuestion = null;
    this.card = null;
    await this.runAgentTurn(transcript, { audioDurationMs });
  }

  /** The yes/no Flow asked that's still open, if any. */
  private openQuestion(): string | null {
    return this.awaitingAnswer() ? this.decisionQuestion : null;
  }

  /** Something waits on the user's yes or no. */
  private awaitingAnswer(): boolean {
    const fresh = (at: number | undefined) =>
      at !== undefined && Date.now() - at < AGENT_CONVERSATION_MS;
    return (
      fresh(this.pendingConnect?.at) ||
      fresh(this.pendingConfirmation?.at) ||
      fresh(this.pendingJobDecision?.at)
    );
  }

  private async runAgentTurn(
    transcript: string,
    options: { acknowledge?: boolean; audioDurationMs?: number } = {}
  ): Promise<void> {
    const auth = this.options.voiceAgent;
    if (!auth) return;
    const abort = new AbortController();
    this.agentTurn = abort;
    const startedAt = Date.now();
    this.setAgentState({ kind: "working", status: tMain("Thinking…") });
    void this.ackVoice()?.prepare();
    void this.holdVoice()?.prepare();

    let replied = false;
    const waiting = () => !replied && this.agentTurn === abort;
    if (options.acknowledge !== false && this.speaksReplies()) {
      this.scheduleAck(waiting, transcript);
    }

    const recent =
      this.agentConversation &&
      Date.now() - this.agentConversation.at < AGENT_CONVERSATION_MS
        ? this.agentConversation.id
        : undefined;
    const context = await withTimeout(this.agentContext, 400, {});

    try {
      for await (const event of runVoiceTurn(
        auth,
        {
          transcript,
          conversationId: recent,
          context,
          audioDurationMs: options.audioDurationMs ?? 0,
          surfaces: this.canShowSurfaces(),
        },
        abort.signal
      )) {
        if (abort.signal.aborted) return;
        if (event.type === "status") {
          this.setAgentState({ kind: "working", status: event.text });
        } else if (event.type === "say") {
          // One progress line at a time, and only while the answer is still out.
          const speech = this.speaksReplies() ? this.speechQueue() : null;
          if (waiting() && speech && !speech.has("progress")) {
            speech.say("progress", { text: event.text });
          }
        } else if (event.type === "ui") {
          this.showSurface(event.surface);
        } else if (event.type === "error") {
          replied = true;
          this.clearAckTimer();
          this.showNotchNotice(event.error, "error");
          return;
        } else if (event.type === "reply") {
          replied = true;
          console.log(`[VoiceAgent] turn answered in ${Date.now() - startedAt}ms`);
          this.clearAckTimer();
          this.agentConversation = { id: event.conversationId, at: Date.now() };
          const now = Date.now();
          this.pendingConfirmation = event.confirmation
            ? { ...event.confirmation, at: now }
            : null;
          this.pendingConnect =
            event.connect && canConnectFromNotch(event.connect)
              ? {
                  ...event.connect,
                  transcript,
                  conversationId: event.conversationId,
                  at: now,
                }
              : null;
          const state = this.cardFor(event);
          this.card = state.actions?.length ? { state, at: now } : null;
          this.replyState = state;
          this.decisionQuestion =
            event.confirmation || this.pendingConnect ? event.spoken : null;
          this.setAgentState(state);
          this.say(event.spoken, "listen");
          return;
        }
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      const gate = getVoiceTurnGate(getAttachedGatewayErrorInfo(error)?.code);
      if (gate) {
        replied = true;
        this.clearAckTimer();
        this.stopForObveeGate(gate);
        return;
      }
      console.warn("[VoiceAgent] turn failed", error);
      this.showNotchNotice(
        tMain("Couldn't reach Collabute. Try again."),
        "error"
      );
    } finally {
      if (this.agentTurn === abort) this.agentTurn = null;
      if (!replied) this.clearAckTimer();
    }
  }

  private async answerConfirmation(
    pendingId: string,
    yes: boolean
  ): Promise<void> {
    const auth = this.options.voiceAgent;
    if (!auth) return;
    this.pendingConfirmation = null;
    this.card = null;
    // A no is always safe; only a yes must match what's on screen.
    if (yes && this.surfaces.blocks(pendingId)) {
      const line = tMain("That's not the draft on screen. Ask Obvee again.");
      this.showNotchNotice(line, "error");
      this.say(line, "idle");
      return;
    }
    // Read before working() changes the surface's state.
    const letterShown = yes && this.surfaces.showsLetterFor(pendingId);
    this.surfaces.working(pendingId);
    this.setAgentState({
      kind: "working",
      status: yes ? tMain("Doing it…") : tMain("Cancelling…"),
    });
    try {
      const outcome = await confirmPendingAction(auth, pendingId, yes, {
        letterShown,
      });
      if (yes && outcome !== "done") {
        const line = this.unfinishedLine(pendingId, outcome);
        this.showNotchNotice(line, "error");
        this.say(line, "idle");
        return;
      }
      this.settleSurface(pendingId, yes);
      this.setAgentState({
        kind: "speaking",
        title: yes ? tMain("Done") : tMain("Cancelled"),
      });
      this.say(yes ? tMain("Done.") : tMain("Okay, I won't."), "idle");
    } catch (error) {
      console.warn("[VoiceAgent] confirmation failed", error);
      this.surfaces.failed(pendingId);
      this.showNotchNotice(
        tMain("That didn't go through. Try again."),
        "error"
      );
    }
  }

  /**
   * Signs in to the integration a request was waiting on, without leaving
   * the notch, then picks the request up again. The voice window runs the
   * same browser sign-in as a chat connect card.
   */
  private async startConnect(): Promise<void> {
    const pending = this.pendingConnect;
    if (!pending) return;
    this.pendingConnect = null;
    this.card = null;
    const target = pending.options[0] ?? {
      provider: pending.provider,
      name: pending.name,
    };

    this.connecting = true;
    const chrome = target.provider === "chrome_extension";
    this.setAgentState({
      kind: "working",
      status: chrome
        ? tMain("Add Flow to Chrome, then press Let Flow work on websites")
        : tMain("Finish signing in to {name} in your browser", {
            name: target.name,
          }),
    });
    this.say(
      chrome ? tMain("Opening Chrome.") : tMain("Opening your browser."),
      "none"
    );
    const result = await this.requestConnect(target.provider, target.name);
    this.connecting = false;
    if (this.disposed) return;

    if (result.status === "connected") {
      this.setAgentState({
        kind: "notice",
        tone: "success",
        title: tMain("{name} connected", { name: target.name }),
        detail: tMain("Picking up where we left off"),
      });
      this.say(
        tMain("{name} is connected. Picking up where we left off.", {
          name: target.name,
        }),
        "none"
      );
      this.agentConversation = { id: pending.conversationId, at: Date.now() };
      await new Promise((resolve) => setTimeout(resolve, CONNECTED_HOLD_MS));
      if (this.disposed || this.session === "open") return;
      // Same request again; its audio was counted on the first turn.
      await this.runAgentTurn(pending.transcript, {
        acknowledge: false,
        audioDurationMs: 0,
      });
      return;
    }
    if (result.status === "needs-settings") {
      this.options.openIntegrationSettings?.();
      this.showNotchNotice(
        tMain("Finish setting up {name} in Settings", { name: target.name }),
        "info"
      );
      return;
    }
    this.showNotchNotice(result.error, "error");
  }

  /** Asks the voice window to run a sign-in; resolves when it has ended. */
  private requestConnect(
    provider: string,
    name: string
  ): Promise<VoiceConnectResult> {
    const requestId = randomUUID();
    const failed = (error: string): VoiceConnectResult => ({
      requestId,
      status: "failed",
      error,
    });
    // Chrome connects through the Store and the extension's own page.
    const connectChrome = this.options.connectChrome;
    if (provider === "chrome_extension" && connectChrome) {
      return connectChrome().then(
        (result) =>
          result.status === "connected"
            ? { requestId, status: "connected" }
            : failed(
                result.status === "cancelled"
                  ? tMain("Connect Chrome was closed.")
                  : result.error
              ),
        () => failed(tMain("Couldn't connect Chrome. Try again."))
      );
    }
    // The cloud browser signs in through its own window, run from here.
    const connectCloudBrowser = this.options.connectCloudBrowser;
    if (provider === "cloud_browser" && connectCloudBrowser) {
      return connectCloudBrowser().then(
        (result) =>
          result.status === "connected"
            ? { requestId, status: "connected" }
            : failed(
                result.status === "cancelled"
                  ? tMain("Connect sites was closed.")
                  : result.error
              ),
        () => failed(tMain("Couldn't start the sign-in. Try again."))
      );
    }
    if (!this.sendNow({ type: "connect", requestId, provider, name })) {
      return Promise.resolve(
        failed(tMain("Couldn't start the sign-in. Try again."))
      );
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.connectWaiters.delete(requestId);
        resolve(failed(tMain("The sign-in took too long. Try again.")));
      }, CONNECT_TIMEOUT_MS);
      this.connectWaiters.set(requestId, (result) => {
        clearTimeout(timer);
        this.connectWaiters.delete(requestId);
        resolve(result);
      });
    });
  }

  // ---- Flow Live ----------------------------------------------------------

  /**
   * Obvee talks through the realtime model: Flow Live is on for this build,
   * the user is signed in, wants spoken replies, and live hasn't just failed.
   */
  private liveAvailable(): boolean {
    return (
      Boolean(this.options.voiceAgent) &&
      currentFlowLiveConfig().enabled &&
      this.speaksReplies() &&
      Date.now() >= this.liveRetryAt
    );
  }

  /**
   * Opens a realtime conversation: the model listens and talks, Flow's agent
   * does the work through tools. Stays open until a ⌘ tap, a goodbye, or
   * nobody speaking for a while.
   */
  private beginLive(): void {
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("The agent pauses while a meeting is recording."));
      return;
    }
    this.speech?.stop();
    this.clearAckTimer();
    this.clearNoticeTimer();
    this.agentTurn?.abort();
    this.agentTurn = null;

    this.mode = "agent";
    this.session = "open";
    this.live = true;
    this.sessionStartedAt = Date.now();
    this.logLifecycle({ kind: "start", mode: "agent" });
    this.liveWorking = false;
    this.liveConnected = false;
    this.liveSessionId = null;
    const generation = ++this.liveGeneration;
    const auth = this.options.voiceAgent;
    const tokenRequest: Promise<FlowLiveTokenResult> = auth
      ? fetchFlowLiveToken(auth)
      : Promise.resolve({ ok: false, gate: null, reason: "Not signed in" });
    this.liveToken = tokenRequest;
    void tokenRequest.then((result) => this.onLiveToken(generation, result));
    this.reveal();
    if (this.notchMode) {
      notchService.setState(this.decisionCard() ?? { kind: "agentListening" });
    }
    this.agentContext = captureVoiceContext();
    if (this.options.voiceAgent) warmVoiceConnection(this.options.voiceAgent);
    const now = new Date().toLocaleString(getMainIntlLocale(), {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    this.publish({
      type: "live-start",
      instructions: flowLiveInstructions({
        appLanguage:
          APP_LANGUAGE_INFO[this.options.voiceLanguage?.() ?? getMainLanguage()]
            .englishName,
        now,
      }),
      headphones: this.options.headphonesConnected?.() === true,
    });
  }

  /** The voice window asks for the token of the session main opened. */
  private async liveTokenForWindow(): Promise<FlowLiveToken> {
    const request = this.liveToken;
    if (!request || !this.live) throw new Error("No live session");
    const result = await request;
    if (!result.ok) throw new Error(result.reason);
    return result.token;
  }

  private onLiveToken(generation: number, result: FlowLiveTokenResult): void {
    if (this.disposed || !this.live || generation !== this.liveGeneration) {
      return;
    }
    const start = flowLiveStart(result);
    if (start.kind === "live") {
      this.liveSessionId = start.token.sessionId;
      return;
    }
    // Out of minutes, needs Pro, payment due: say so and open the plan.
    if (start.kind === "paywall") {
      this.closeLiveQuietly({ hide: true });
      this.stopForObveeGate(start.gate);
      return;
    }
    console.warn("[FlowLive] no session:", start.reason);
    this.fallBackFromLive();
  }

  /**
   * Live couldn't start: the same double-tap carries on with the text-reply
   * path, and keeps using it for a while.
   */
  private fallBackFromLive(): void {
    this.liveRetryAt = Date.now() + LIVE_RETRY_AFTER_MS;
    this.closeLiveQuietly();
    this.beginAgent(false);
  }

  /**
   * Ends the live session without a notice: something else takes over the
   * notch (the text-reply path, or a billing line in Sarah's voice).
   */
  private closeLiveQuietly(options: { hide?: boolean } = {}): void {
    if (!this.live) return;
    this.logLifecycle({ kind: "live-end", listenedMs: this.listenedMs() });
    this.publish({ type: "live-stop" });
    this.live = false;
    this.liveWorking = false;
    this.liveToken = null;
    this.agentTurn?.abort();
    this.agentTurn = null;
    this.session = "idle";
    void this.stopLiveMeter();
    if (options.hide) this.hide({ keepNotch: true });
  }

  /** The socket opened: the session is live, and metered from now. */
  private onLiveConnected(): void {
    this.liveConnected = true;
    const auth = this.options.voiceAgent;
    const sessionId = this.liveSessionId;
    // A dev session on a local key isn't the gateway's to meter.
    if (
      !auth ||
      !sessionId ||
      currentFlowLiveConfig().tokenSource !== "gateway"
    ) {
      return;
    }
    void this.stopLiveMeter();
    const generation = this.liveGeneration;
    const meter = new FlowLiveMeter({
      report: (seconds) => reportFlowLiveUsage(auth, sessionId, seconds),
      onExhausted: (gate) => {
        if (this.disposed || !this.live || generation !== this.liveGeneration)
          return;
        // No Obvee seconds left: hang up, say why, open the plan.
        this.closeLiveQuietly({ hide: true });
        this.stopForObveeGate(gate);
      },
    });
    this.liveMeter = meter;
    meter.start();
  }

  /** Reports the session's last seconds. */
  private async stopLiveMeter(): Promise<void> {
    const meter = this.liveMeter;
    this.liveMeter = null;
    await meter?.stop();
  }

  /** Hangs up: the conversation and anything Flow is doing for it end. */
  private stopLive(): void {
    if (!this.live) return;
    this.publish({ type: "live-stop" });
    this.endLive();
  }

  private endLive(): void {
    this.logLifecycle({ kind: "live-end", listenedMs: this.listenedMs() });
    this.live = false;
    this.liveWorking = false;
    this.liveToken = null;
    void this.stopLiveMeter();
    this.agentTurn?.abort();
    this.agentTurn = null;
    this.session = "idle";
    const awaitingClick = this.decisionCard() !== null;
    this.hide({ keepNotch: awaitingClick });
    if (awaitingClick) this.holdDecisionCard();
  }

  private onLiveEvent(event: FlowLiveEvent): void {
    if (this.disposed || !this.live) return;
    if (event.type === "connected") {
      this.onLiveConnected();
      return;
    }
    if (event.type === "ended") {
      // Never got going (socket refused, no mic): the text-reply path instead.
      if (event.reason === "error" && !this.liveConnected) {
        this.fallBackFromLive();
        return;
      }
      this.endLive();
      if (event.reason === "error") {
        this.showNotchNotice(
          tMain("Couldn't reach Collabute. Try again."),
          "error"
        );
      }
      return;
    }
    if (event.type === "error") {
      console.warn("[FlowLive]", event.message);
      return;
    }
    if (event.type === "debug") {
      console.log("[FlowLive]", event.message);
      return;
    }
    // While Flow works, the notch shows its progress, not the chatter.
    if (this.liveWorking) return;
    if (event.type === "listening") {
      const card = event.transcript ? null : this.decisionCard();
      this.setAgentState(
        card ?? { kind: "agentListening", transcript: event.transcript }
      );
      return;
    }
    if (event.type === "speaking") {
      // A reply card (with its buttons) stays up while Flow reads it out.
      if (this.decisionCard()) return;
      this.setAgentState({ kind: "speaking", title: spokenTail(event.text) });
      return;
    }
    // Spoken: the floor is the user's again.
    this.setAgentState(this.decisionCard() ?? { kind: "agentListening" });
  }

  /** A tool the live model called; resolves the JSON it reads back. */
  private async runLiveTool(
    name: string,
    args: unknown,
    responseId = ""
  ): Promise<string> {
    const input = (args && typeof args === "object" ? args : {}) as Record<
      string,
      unknown
    >;
    if (!this.live)
      return flowLiveToolOutput({ error: "The conversation has ended." });
    // Stopping must not wait behind the request it stops.
    if (name === "cancel_request") return this.cancelLiveRequest();
    const run = async (): Promise<string> => {
      if (!this.live)
        return flowLiveToolOutput({ error: "The conversation has ended." });
      if (name === "ask_flow") {
        const request =
          typeof input.request === "string"
            ? fixSpokenNames(input.request.trim())
            : "";
        if (!request) return flowLiveToolOutput({ error: "No request given." });
        // The rest of a request the user just cancelled (the model split it).
        if (responseId && responseId === this.cancelledResponse)
          return flowLiveToolOutput({ error: "Cancelled." });
        return this.liveAsk(request, responseId);
      }
      if (name === "answer_flow")
        return this.liveAnswer(input.approve === true);
      return flowLiveToolOutput({ error: `Unknown tool ${name}` });
    };
    const result = this.liveQueue.then(run, run);
    this.liveQueue = result.catch(() => undefined);
    return result;
  }

  /** One request to Flow's agent; its answer goes back to the live model. */
  private async liveAsk(request: string, responseId = ""): Promise<string> {
    const auth = this.options.voiceAgent;
    if (!auth)
      return flowLiveToolOutput({ error: "Not signed in to Collabute." });
    // A new request drops whatever waited on a yes.
    this.pendingConnect = null;
    this.pendingConfirmation = null;
    this.pendingJobDecision = null;
    this.decisionQuestion = null;
    this.card = null;
    const result = await this.runLiveTurn(request, responseId);
    return flowLiveToolOutput(result);
  }

  /**
   * One request to Flow's agent for the live model. A plain answer is handed
   * back as soon as the server sends it (`answer`), before the spoken line is
   * condensed: the live model words it itself. The rest of the stream still
   * lands, for the conversation and any card.
   */
  private async runLiveTurn(
    request: string,
    responseId = ""
  ): Promise<Record<string, unknown>> {
    const auth = this.options.voiceAgent;
    if (!auth) return { error: "Not signed in to Collabute." };
    this.agentTurn?.abort();
    const abort = new AbortController();
    this.agentTurn = abort;
    this.liveRequest = abort;
    this.liveRequestResponse = responseId;
    this.liveWorking = true;
    const startedAt = Date.now();
    this.setAgentState({ kind: "working", status: tMain("Thinking…") });
    const recent =
      this.agentConversation &&
      Date.now() - this.agentConversation.at < AGENT_CONVERSATION_MS
        ? this.agentConversation.id
        : undefined;
    const context = await withTimeout(this.agentContext, 400, {});

    let settled = false;
    let resolveOutput: (value: Record<string, unknown>) => void = () => {};
    const output = new Promise<Record<string, unknown>>((resolve) => {
      resolveOutput = resolve;
    });
    const settle = (value: Record<string, unknown>, how: string): void => {
      if (settled) return;
      settled = true;
      if (this.liveRequest === abort) this.liveRequest = null;
      console.log(`[FlowLive] ask_flow ${how} in ${Date.now() - startedAt}ms`);
      if (this.agentTurn === abort) this.liveWorking = false;
      resolveOutput(value);
    };

    void (async () => {
      try {
        for await (const event of runVoiceTurn(
          auth,
          // Flow Live's audio is metered per session (realtime-voice-usage).
          {
            transcript: request,
            conversationId: recent,
            context,
            audioDurationMs: 0,
            surfaces: this.canShowSurfaces(),
            live: true,
          },
          abort.signal
        )) {
          if (abort.signal.aborted) {
            settle({ error: "Cancelled." }, "cancelled");
            return;
          }
          if (event.type === "status") {
            if (!settled) this.setAgentState({ kind: "working", status: event.text });
          } else if (event.type === "ui") {
            this.showSurface(event.surface);
          } else if (event.type === "answer") {
            // Nothing waits on a yes: the live model can speak it now.
            this.agentConversation = { id: event.conversationId, at: Date.now() };
            settle({ answer: event.text.slice(0, 2_000) }, "answered early");
          } else if (event.type === "error") {
            settle({ error: event.error }, "failed");
            return;
          } else if (event.type === "reply") {
            const now = Date.now();
            this.agentConversation = { id: event.conversationId, at: now };
            if (settled) {
              // Spoken from `answer` already; the reply (straight after it,
              // with no model call) only brings the notch its card.
              if (this.agentTurn === abort) this.setAgentState(this.cardFor(event));
              return;
            }
            this.pendingConfirmation = event.confirmation
              ? { ...event.confirmation, at: now }
              : null;
            this.pendingConnect =
              event.connect && canConnectFromNotch(event.connect)
                ? {
                    ...event.connect,
                    transcript: request,
                    conversationId: event.conversationId,
                    at: now,
                  }
                : null;
            const state = this.cardFor(event);
            this.card = state.actions?.length ? { state, at: now } : null;
            this.decisionQuestion =
              event.confirmation || this.pendingConnect ? event.spoken : null;
            this.setAgentState(state);
            settle(
              {
                say: event.spoken,
                details: event.text.slice(0, 2_000),
                ...(event.confirmation || this.pendingConnect
                  ? { needs_yes_or_no: true }
                  : {}),
              },
              "replied"
            );
            return;
          }
        }
        settle({ error: "Collabute didn't answer." }, "got no answer");
      } catch (error) {
        if (abort.signal.aborted) {
          settle({ error: "Cancelled." }, "cancelled");
          return;
        }
        const gate = getVoiceTurnGate(getAttachedGatewayErrorInfo(error)?.code);
        if (gate) {
          if (!settled) this.options.requestPaywall(gate);
          settle({ error: obveeGateLine(gate) }, "hit a billing gate");
          return;
        }
        if (settled) return;
        console.warn("[FlowLive] turn failed", error);
        settle({ error: "Couldn't reach Collabute." }, "failed");
      } finally {
        if (this.agentTurn === abort) {
          this.agentTurn = null;
          this.liveWorking = false;
        }
      }
    })();
    return output;
  }

  /** The user said "never mind" while Flow worked: stop that request. */
  private cancelLiveRequest(): string {
    // Only a request still working counts: one already answered (its spoken
    // line may still be condensing) has nothing left to stop.
    const request = this.liveRequest;
    if (!request || !this.live) {
      return flowLiveToolOutput({ stopped: false, note: "Nothing was running." });
    }
    this.cancelledResponse = this.liveRequestResponse;
    request.abort();
    this.setAgentState(this.decisionCard() ?? { kind: "agentListening" });
    // It stops where it is: a step already done (a lookup, a draft) stays done.
    return flowLiveToolOutput({
      stopped: true,
      note: "Stopped where it was. Say it's stopped; don't promise that nothing at all happened.",
    });
  }

  /** The user's yes or no to what Flow asked, passed on by the live model. */
  private async liveAnswer(approve: boolean): Promise<string> {
    const auth = this.options.voiceAgent;
    const fresh = (at: number | undefined) =>
      at !== undefined && Date.now() - at < AGENT_CONVERSATION_MS;
    const pending = this.pendingConfirmation;
    if (auth && pending && fresh(pending.at)) {
      this.pendingConfirmation = null;
      this.card = null;
      this.decisionQuestion = null;
      if (approve && this.surfaces.blocks(pending.pendingId)) {
        return flowLiveToolOutput({
          error:
            "That isn't the draft on the user's screen. Nothing was sent. Ask them what to do.",
        });
      }
      this.liveWorking = true;
      // Read before working() changes the surface's state.
      const letterShown =
        approve && this.surfaces.showsLetterFor(pending.pendingId);
      this.surfaces.working(pending.pendingId);
      this.setAgentState({
        kind: "working",
        status: approve ? tMain("Doing it…") : tMain("Cancelling…"),
      });
      try {
        const outcome = await confirmPendingAction(
          auth,
          pending.pendingId,
          approve,
          { letterShown }
        );
        if (approve && outcome !== "done") {
          const line = this.unfinishedLine(pending.pendingId, outcome);
          this.showNotchNotice(line, "error");
          // Unknown isn't a failure to retry: trying again could send it twice.
          return flowLiveToolOutput(
            outcome === "uncertain"
              ? {
                  result:
                    "Not confirmed. It may or may not have gone through. Don't try again; ask the user to check.",
                }
              : outcome === "leftToUser"
                ? {
                    error:
                      "Not sent. Flow couldn't show the user this email, so it won't press Send. Tell them to press Send in Gmail themselves; don't try again.",
                  }
                : { error: line }
          );
        }
        this.settleSurface(pending.pendingId, approve);
        this.setAgentState({
          kind: "speaking",
          title: approve ? tMain("Done") : tMain("Cancelled"),
        });
        return flowLiveToolOutput({
          result: approve
            ? "Done, it went through."
            : "Cancelled. Nothing was done.",
        });
      } catch (error) {
        console.warn("[FlowLive] confirmation failed", error);
        this.surfaces.failed(pending.pendingId);
        return flowLiveToolOutput({ error: "That didn't go through." });
      } finally {
        this.liveWorking = false;
      }
    }
    const connect = this.pendingConnect;
    if (connect && fresh(connect.at)) {
      this.pendingConnect = null;
      this.card = null;
      this.decisionQuestion = null;
      if (!approve)
        return flowLiveToolOutput({ result: "Okay, not connecting it." });
      const target = connect.options[0] ?? {
        provider: connect.provider,
        name: connect.name,
      };
      this.liveWorking = true;
      this.connecting = true;
      this.setAgentState({
        kind: "working",
        status: tMain("Finish signing in to {name} in your browser", {
          name: target.name,
        }),
      });
      const result = await this.requestConnect(target.provider, target.name);
      this.connecting = false;
      this.liveWorking = false;
      if (result.status !== "connected") {
        return flowLiveToolOutput({
          error:
            result.status === "needs-settings"
              ? `${target.name} has to be set up in Settings.`
              : result.error,
        });
      }
      this.agentConversation = { id: connect.conversationId, at: Date.now() };
      const retry = await this.runLiveTurn(connect.transcript);
      return flowLiveToolOutput({ connected: target.name, ...retry });
    }
    const job = this.pendingJobDecision;
    if (job && fresh(job.at)) {
      this.pendingJobDecision = null;
      this.card = null;
      this.decisionQuestion = null;
      this.options.onJobAction?.(approve ? "approve" : "deny", job.jobId);
      return flowLiveToolOutput({
        result: approve ? "Approved, the job carries on." : "Skipped.",
      });
    }
    return flowLiveToolOutput({ error: "Nothing is waiting on a yes or no." });
  }

  /** Stop: whatever the agent is doing or saying ends now. */
  private stopAgent(): void {
    if (this.live) {
      this.stopLive();
      return;
    }
    this.agentTurn?.abort();
    this.agentTurn = null;
    this.overSpeech = false;
    this.clearAckTimer();
    this.closeListening();
    this.pendingConnect = null;
    this.card = null;
    notchService.setState({ kind: "idle" });
  }

  /** A click on a notch card button. */
  private onNotchAction(id: string): void {
    if (this.disposed) return;
    if (parseSurfaceClick(id)) {
      this.onSurfaceAction(id);
      return;
    }
    const jobAction = parseJobAction(id);
    if (jobAction) {
      if (jobAction.action === "approve" || jobAction.action === "deny") {
        this.answerJob(jobAction.jobId, jobAction.action === "approve");
      } else {
        if (jobAction.action === "open")
          notchService.setState({ kind: "idle" });
        this.options.onJobAction?.(jobAction.action, jobAction.jobId);
      }
      return;
    }
    if (id === "confirm" || id === "cancel") {
      const pending = this.pendingConfirmation;
      if (!pending) return;
      this.closeListening();
      void this.answerConfirmation(pending.pendingId, id === "confirm");
      return;
    }
    if (id === "stop") {
      this.stopAgent();
      return;
    }
    if (id === "connect") {
      if (!this.pendingConnect) return;
      this.closeListening();
      void this.startConnect();
      return;
    }
    if (id === "settings") {
      this.closeListening();
      this.card = null;
      this.options.openIntegrationSettings?.();
      notchService.setState({ kind: "idle" });
      return;
    }
    if (id === "dismiss") {
      this.closeListening();
      this.dismissDecision(null);
      return;
    }
    if (id.startsWith(RETRY_ACTION_PREFIX)) {
      this.retryFromNotch(id.slice(RETRY_ACTION_PREFIX.length));
      return;
    }
    if (id === RETRY_COPY_ACTION) {
      if (this.retryCopy) clipboard.writeText(this.retryCopy);
      this.retryCopy = null;
      this.showNotchNotice(tMain("Copied"), "success");
      return;
    }
    if (id === CHANGE_MIC_ACTION) {
      this.clearNoticeTimer();
      if (this.session === "open" && this.mode === "dictate") {
        this.publish({ type: "change-mic" });
      } else this.options.openMicSettings?.();
      return;
    }
    if (id === LEARN_UNDO_ACTION) this.undoLearned();
  }

  /** This app can draw surfaces, so the server may send them. */
  private canShowSurfaces(): boolean {
    // Only the Mac notch helper draws surfaces; the Windows HUD can't.
    return (
      process.platform === "darwin" &&
      surfacesEnabled({ isPackaged: app.isPackaged, env: process.env }) &&
      notchService.isAvailable()
    );
  }

  /** Draws a surface when this app can. Otherwise the reply's card stands. */
  private showSurface(value: unknown): void {
    if (!this.canShowSurfaces()) return;
    if (!this.surfaces.show(value)) {
      console.warn("[VoiceAgent] ignored a surface that didn't validate");
      return;
    }
    // A yes waiting on something this surface doesn't show is out of date.
    const pending = this.pendingConfirmation;
    if (pending && this.surfaces.blocks(pending.pendingId)) {
      this.pendingConfirmation = null;
      this.decisionQuestion = null;
    }
  }

  /** A reply's card. A surface already shows the buttons for its action. */
  private cardFor(
    reply: Extract<VoiceTurnEvent, { type: "reply" }>
  ): Extract<NotchHudState, { kind: "speaking" }> {
    const pendingId = reply.confirmation?.pendingId;
    if (pendingId && this.surfaces.holds(pendingId)) {
      return { kind: "speaking", title: reply.title, detail: reply.detail };
    }
    // This reply waits on something else, so a surface still up is out of
    // date: a "yes" now can't be for what it shows.
    if (pendingId) this.surfaces.clearActionable();
    return replyCard(reply);
  }

  /**
   * An approved action that didn't clearly work. The surface keeps the draft
   * without its buttons, and the line never says it's done. When the outcome
   * is unknown it asks the user to check, because trying again could send
   * it twice.
   */
  private unfinishedLine(
    pendingId: string,
    outcome: Exclude<ConfirmOutcome, "done">
  ): string {
    const line =
      outcome === "uncertain"
        ? tMain("I couldn't confirm that went through. Check before trying again.")
        : outcome === "leftToUser"
          ? tMain("I won't press Send on an email I couldn't show you. Press Send in Gmail yourself.")
          : tMain("That didn't go through. Try again.");
    this.surfaces.failed(pendingId, line);
    return line;
  }

  /** Yes folds the surface into its result; no takes it away. */
  private settleSurface(pendingId: string, yes: boolean): void {
    if (yes) this.surfaces.finished(pendingId);
    else this.surfaces.clear(pendingId);
  }

  /**
   * A click on a surface. The action comes from the surface as it arrived,
   * never from the helper, which only reports the id.
   */
  private onSurfaceAction(id: string): void {
    const action = this.surfaces.actionFor(id);
    if (!action) return;
    switch (action.kind) {
      case "confirm":
      case "cancel":
        this.closeListening();
        void this.answerConfirmation(
          action.pendingId,
          action.kind === "confirm"
        );
        return;
      case "dismiss":
        this.closeSurface();
        return;
      case "approveJob":
      case "denyJob":
        this.surfaces.clear();
        this.answerJob(action.jobId, action.kind === "approveJob");
        return;
      case "openUrl":
        // The parsed URL is what the button's host was read from, so it's
        // what opens. The schema only lets http(s) through.
        void openSurfaceLink(new URL(action.url).href, (url) => shell.openExternal(url));
        return;
      case "say":
        this.sayFromSurface(action.text);
        return;
      case "openApp":
        return;
    }
  }

  /**
   * A surface button that asks Flow something, as if the user had said it.
   * It goes through the same gates as speaking: never during a recorded
   * meeting, never beside a live conversation, and never two turns at once.
   */
  private sayFromSurface(text: string): void {
    if (this.live) return;
    // Dictation stays the user's; a follow-up listen for Flow gives way.
    if (this.session === "open") {
      if (this.mode !== "agent") return;
      this.closeListening();
    }
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("The agent pauses while a meeting is recording."));
      return;
    }
    // This is a new request: nothing asked before it can still take a yes.
    this.dropOtherDecisions();
    this.surfaces.clear();
    this.speech?.stop();
    this.agentTurn?.abort();
    this.agentTurn = null;
    void this.runAgentTurn(text, { audioDurationMs: 0 });
  }

  /** Forgets every question still waiting on a yes. */
  private dropOtherDecisions(): void {
    this.pendingConfirmation = null;
    this.pendingConnect = null;
    this.pendingJobDecision = null;
    this.decisionQuestion = null;
  }

  /**
   * The user closed the surface. Closing a draft means not sending it: nothing
   * may still act on it, a later "yes" included, so it's cancelled for good.
   */
  private closeSurface(): void {
    // The helper already closed it. Clearing again wipes an update that was on
    // its way when the user clicked, which nothing here would back any more.
    notchService.setSurface(null);
    const pendingIds = this.surfaces.closed();
    if (pendingIds.length === 0) return;
    const pending = this.pendingConfirmation;
    if (pending && pendingIds.includes(pending.pendingId)) {
      this.closeListening();
      this.decisionQuestion = null;
      this.dismissDecision(null);
    }
    const auth = this.options.voiceAgent;
    if (!auth) return;
    for (const pendingId of pendingIds) {
      confirmPendingAction(auth, pendingId, false).catch((error) => {
        console.warn("[VoiceAgent] couldn't cancel a closed draft", error);
      });
    }
  }

  private dismissDecision(spoken: string | null): void {
    this.pendingConnect = null;
    this.pendingConfirmation = null;
    this.card = null;
    if (spoken) {
      this.setAgentState({ kind: "speaking", title: tMain("Okay") });
      this.say(spoken, "idle");
    } else {
      notchService.setState({ kind: "idle" });
    }
  }

  // ---- Background jobs ----------------------------------------------------

  /** True while the agent is listening, working or talking. */
  /** The main window's Talk to Obvee button: the same as its shortcut. */
  startFlow(): {
    success: boolean;
    reason?: "unavailable" | "busy" | "meeting";
  } {
    if (
      this.disposed ||
      !voiceSupported(process.platform) ||
      !this.options.voiceAgent
    ) {
      return { success: false, reason: "unavailable" };
    }
    if (this.capturing || this.session === "open") {
      return { success: false, reason: "busy" };
    }
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("The agent pauses while a meeting is recording."));
      return { success: false, reason: "meeting" };
    }
    this.beginAgent(false);
    return { success: true };
  }

  /** Ends Flow's conversation from the main window: listening, working or talking. */
  stopFlow(): { success: boolean } {
    if (this.disposed) return { success: false };
    // Same as a tap over her reply; stopAgent() cancels an open listen.
    if (this.overSpeech || this.speech?.busy)
      this.sendNow({ type: "speak-stop" });
    this.stopAgent();
    return { success: true };
  }

  isVoiceBusy(): boolean {
    return (
      this.session === "open" ||
      this.agentTurn !== null ||
      this.connecting ||
      this.speech?.busy === true
    );
  }

  /**
   * Says something about a background job with its notch card. A job that
   * waits on a yes gets Approve / Deny and a follow-up listen for the answer.
   * False when the agent is busy (or has no voice); the caller tries later.
   */
  announceJob(input: {
    text: string;
    title: string;
    detail?: string;
    decisionJobId?: string;
    openJobId?: string;
  }): boolean {
    if (this.disposed || !this.options.voiceAgent || this.isVoiceBusy())
      return false;
    if (this.options.isMeetingRecordingActive()) return false;
    const state = jobCard(input);
    // The yes that follows answers this question, never one asked earlier.
    if (input.decisionJobId) this.dropOtherDecisions();
    this.pendingJobDecision = input.decisionJobId
      ? { jobId: input.decisionJobId, at: Date.now() }
      : null;
    if (input.decisionJobId) this.decisionQuestion = input.text;
    // Only a question waits on a decision; a result just stays up a while.
    this.card = input.decisionJobId ? { state, at: Date.now() } : null;
    this.clearNoticeTimer();
    notchService.setState(state);
    this.say(input.text, input.decisionJobId ? "listen" : "hold");
    return true;
  }

  /** A quiet notch card for a job, no sound; it stays up a while for a click. */
  showJobChip(input: {
    title: string;
    detail?: string;
    decisionJobId?: string;
  }): void {
    if (this.disposed || this.isVoiceBusy()) return;
    const state = jobCard(input);
    if (input.decisionJobId) {
      this.dropOtherDecisions();
      this.pendingJobDecision = { jobId: input.decisionJobId, at: Date.now() };
      this.card = { state, at: Date.now() };
      this.holdDecisionCard();
      return;
    }
    this.clearNoticeTimer();
    notchService.setState(state);
    this.idleSoon();
  }

  private answerJob(jobId: string, approved: boolean): void {
    this.closeListening();
    if (this.pendingJobDecision?.jobId === jobId)
      this.pendingJobDecision = null;
    this.card = null;
    this.options.onJobAction?.(approved ? "approve" : "deny", jobId);
    this.setAgentState({
      kind: "speaking",
      title: approved ? tMain("On it") : tMain("Skipped"),
    });
    this.say(
      approved ? tMain("On it.") : tMain("Okay, I'll skip that."),
      "idle"
    );
  }

  /** Ends a follow-up listen (a click answered instead) and any speech. */
  private closeListening(): void {
    // A live conversation keeps listening; a click is just another answer.
    if (this.live) return;
    this.speech?.stop();
    this.clearNoticeTimer();
    if (this.session !== "open" || this.mode !== "agent") return;
    this.logLifecycle({
      kind: "cancel",
      mode: "agent",
      listenedMs: this.listenedMs(),
      reason: "a click answered instead",
    });
    this.session = "idle";
    this.publish({ type: "cancel" });
  }

  /** The card that waits on a decision, while it is still fresh. */
  private decisionCard(): NotchHudState | null {
    const card = this.card;
    if (!card || Date.now() - card.at > AGENT_CONVERSATION_MS) return null;
    return card.state;
  }

  /** Nobody answered the follow-up: leave the card up a while for a click. */
  private holdDecisionCard(): void {
    const card = this.decisionCard();
    if (!card) return;
    this.clearNoticeTimer();
    notchService.setState(card);
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      if (this.session !== "open") notchService.setState({ kind: "idle" });
    }, CARD_HOLD_MS);
  }

  /**
   * Plays a quick "On it" if the answer isn't in by the time it would play,
   * and later one "still working" line if nothing else has been said: the
   * agent can take several seconds before its first tool step.
   */
  private scheduleAck(stillWaiting: () => boolean, transcript: string): void {
    this.clearAckTimer();
    // A line about what was asked ("Let me check your calendar."), not a
    // stock "On it".
    const topic = ackTopic(transcript);
    const lines = topic === "general" ? generalAckPhrases() : ACK_LINES[topic];
    this.ackTimer = setTimeout(() => {
      this.ackTimer = null;
      if (!stillWaiting()) return;
      const pcm = this.ackVoice()?.pick(lines);
      if (pcm) this.speechQueue()?.say("ack", { pcm });
    }, ACK_DELAY_MS);
    this.stillWorkingTimer = setTimeout(() => {
      this.stillWorkingTimer = null;
      const speech = this.speechQueue();
      if (!stillWaiting() || !speech || speech.busy) return;
      const pcm = this.holdVoice()?.pick();
      if (pcm) speech.say("progress", { pcm });
    }, HOLD_LINE_MS);
  }

  private clearAckTimer(): void {
    if (this.ackTimer) clearTimeout(this.ackTimer);
    if (this.stillWorkingTimer) clearTimeout(this.stillWorkingTimer);
    this.ackTimer = null;
    this.stillWorkingTimer = null;
  }

  /**
   * Says the answer (or another line that ends a step) in Sarah's voice,
   * after anything already playing; queued fillers are dropped. Then:
   * "listen" opens the follow-up window, "idle" lets the notch rest, "none"
   * leaves the notch to whoever comes next.
   */
  private say(text: string, then: SayThen): void {
    // A live conversation speaks with the model's voice.
    if (this.live) {
      this.publish({ type: "live-note", text });
      return;
    }
    const after = () => {
      if (this.disposed || then === "none") return;
      if (then === "listen" && !this.options.isMeetingRecordingActive()) {
        this.beginAgent(true);
        return;
      }
      this.idleSoon(then === "hold" ? RESULT_HOLD_MS : undefined);
    };
    const speech = this.speaksReplies() ? this.speechQueue() : null;
    if (!speech) {
      this.showWithoutVoice(text, then);
      return;
    }
    speech.dropPending(["ack", "progress"]);
    if (then !== "listen") {
      speech.say("reply", { text }, after);
      return;
    }
    // Listen while she talks, so the user can cut in like with a person.
    speech.say(
      "reply",
      { text },
      () => {
        if (this.disposed) return;
        // The listen opened over her reply goes on as the follow-up window.
        if (this.overSpeech) {
          this.overSpeech = false;
          return;
        }
        if (this.session !== "open") after();
      },
      () => this.listenOverSpeech(text)
    );
  }

  /**
   * Replies without Sarah's voice (voice replies off, or headphones-only
   * with none connected): the card stays up long enough to read, and the
   * agent still listens for a follow-up.
   */
  private showWithoutVoice(text: string, then: SayThen): void {
    if (this.disposed || then === "none") return;
    const card = this.replyState;
    if (then === "listen" && card && !this.options.isMeetingRecordingActive()) {
      this.card ??= { state: card, at: Date.now() };
      this.beginAgent(true);
      return;
    }
    this.idleSoon(
      Math.max(readingTimeMs(text), then === "hold" ? RESULT_HOLD_MS : 0)
    );
  }

  /**
   * Opens the follow-up listen as Sarah starts a reply. The notch keeps her
   * card until the user actually speaks.
   */
  private listenOverSpeech(spokenText: string): void {
    if (this.disposed || this.session === "open") return;
    if (this.options.isMeetingRecordingActive()) return;
    this.mode = "agent";
    this.session = "open";
    this.overSpeech = true;
    this.reveal();
    this.publish({
      type: "start",
      mode: "agent",
      followUp: true,
      overSpeech: true,
      spokenText,
      headphones: this.options.headphonesConnected?.() === true,
      finishHint:
        process.platform === "win32"
          ? flowFinishHintOn(process.platform, tMain)
          : localizedAgentFinishHint(this.agentShortcut),
    });
  }

  /** The user talked over Sarah (or used Obvee's shortcut): she stops, the agent listens. */
  private onBargeIn(): void {
    if (this.disposed) return;
    this.overSpeech = false;
    this.speech?.stop();
    this.clearAckTimer();
    this.clearNoticeTimer();
    if (this.notchMode) notchService.setState({ kind: "agentListening" });
  }

  /** Whether replies are spoken right now, per the user's setting. */
  private speaksReplies(): boolean {
    const mode = this.options.voiceReplies?.() ?? "always";
    if (mode === "off") return false;
    if (mode === "headphones")
      return this.options.headphonesConnected?.() === true;
    return true;
  }

  private speechQueue(): SpeechQueue | null {
    const auth = this.options.voiceAgent;
    if (!auth) return null;
    this.speech ??= new SpeechQueue({
      sink: {
        start: () => this.sendNow({ type: "speak-start" }),
        chunk: (data) => {
          this.sendNow({ type: "speak-chunk", data });
        },
        end: () => {
          this.sendNow({ type: "speak-end" });
        },
        stop: () => {
          this.sendNow({ type: "speak-stop" });
        },
      },
      synthesize: (text, onChunk, signal) =>
        streamSpeech(auth, text, onChunk, signal),
      onError: (error) => console.warn("[VoiceAgent] speech failed", error),
    });
    return this.speech;
  }

  private ackVoice(): AckVoice | null {
    this.ack ??= this.cachedVoice(ackPhrases);
    return this.ack;
  }

  private holdVoice(): AckVoice | null {
    this.hold ??= this.cachedVoice(holdPhrases);
    return this.hold;
  }

  private cachedVoice(phrases: () => string[]): AckVoice | null {
    const auth = this.options.voiceAgent;
    if (!auth) return null;
    return new AckVoice({
      directory: path.join(app.getPath("userData"), "voice-cache"),
      phrases,
      synthesize: async (text) => {
        const chunks: Uint8Array[] = [];
        await streamSpeech(auth, text, (chunk) => chunks.push(chunk));
        return Buffer.concat(chunks);
      },
    });
  }

  private setAgentState(state: NotchHudState): void {
    if (this.notchMode || notchService.isAvailable())
      notchService.setState(withStop(state));
  }

  /** Leaves the last card up briefly, then returns the notch to idle. */
  private idleSoon(delayMs = 3_500): void {
    this.clearNoticeTimer();
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      if (this.session !== "open" && !this.speech?.busy) {
        notchService.setState({ kind: "idle" });
      }
    }, delayMs);
  }

  /** Sends straight to the voice window, bypassing the one-slot command queue. */
  private sendNow(command: DictationOverlayCommand): boolean {
    const overlay = this.window;
    if (!this.rendererReady || !overlay || overlay.isDestroyed()) return false;
    overlay.webContents.send(IPC_CHANNELS.DICTATION_COMMAND, command);
    return true;
  }

  private clearCombo(): void {
    if (!this.comboAccelerator) return;
    globalShortcut.unregister(this.comboAccelerator);
    this.comboAccelerator = null;
  }

  private showNotice(message: string): void {
    this.session = "idle";
    void this.options.audio?.dropOpenTakes().catch(() => {});
    this.reveal();
    if (this.notchMode) this.showNotchNotice(message, "info");
    this.publish({ type: "notice", message });
  }

  /** Live transcript and mic level from the overlay renderer, drawn in the notch. */
  private onHud(update: DictationHudUpdate): void {
    if (!this.notchMode || this.disposed) return;
    if (update.type === "level") {
      if (this.session === "open" || this.speech?.busy)
        notchService.setLevel(update.value);
      return;
    }
    if (update.type === "error") {
      this.showNotchNotice(update.message, "error");
      return;
    }
    if (update.type === "mic") {
      if (this.session !== "open" || this.mode !== "dictate") return;
      if (!update.silent) {
        this.clearNoticeTimer();
        notchService.setState({ kind: "dictating" });
        return;
      }
      // Stays up while the mic is silent; any sound puts the caption back.
      this.showNotchNotice(tMain("Your mic isn't picking up any sound"), "error", {
        detail: update.device || undefined,
        actions: [{ id: CHANGE_MIC_ACTION, label: tMain("Change mic") }],
        holdMs: 8_000,
      });
      return;
    }
    if (this.session !== "open" || this.noticeTimer) return;
    if (this.mode === "agent") {
      // Sarah is still talking and the user hasn't cut in: keep her card.
      if (this.overSpeech && !update.caption && update.phase !== "finishing")
        return;
      const card = update.caption ? null : this.decisionCard();
      notchService.setState(
        update.phase === "finishing"
          ? { kind: "working", status: tMain("Thinking…") }
          : (card ?? { kind: "agentListening", transcript: update.caption })
      );
      return;
    }
    notchService.setState(
      update.phase === "finishing"
        ? { kind: "finishing", caption: update.caption }
        : { kind: "dictating", caption: update.caption }
    );
  }

  private showNotchNotice(
    message: string,
    tone: "info" | "error" | "success",
    extra: {
      detail?: string;
      actions?: NotchAction[];
      holdMs?: number;
      onExpire?: () => void;
    } = {}
  ): void {
    this.clearNoticeTimer();
    notchService.setState({
      kind: "notice",
      title: message,
      tone,
      ...(extra.detail ? { detail: extra.detail } : {}),
      ...(extra.actions ? { actions: extra.actions } : {}),
    });
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      extra.onExpire?.();
      if (this.session !== "open") notchService.setState({ kind: "idle" });
    }, extra.holdMs ?? 2_400);
  }

  private clearNoticeTimer(): void {
    this.lastLearned = null;
    if (!this.noticeTimer) return;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
  }

  private onRecordingState(state: RecordingState): void {
    const recording =
      state.status === "starting" ||
      state.status === "recording" ||
      state.status === "paused" ||
      state.status === "stopping";
    if (!recording || this.session !== "open") return;

    this.logLifecycle({
      kind: "cancel",
      mode: this.mode,
      listenedMs: this.listenedMs(),
      reason: "a meeting recording started",
    });
    this.session = "idle";
    this.publish({ type: "cancel" });
    try {
      new Notification({
        title: tMain("Dictation stopped"),
        body: tMain("The microphone is in use for a meeting recording."),
      }).show();
    } catch (error) {
      console.warn("[Dictation] could not show recording notice", error);
    }
  }

  /** Time since the overlay was told to start, up to `until`. */
  private listenedMs(until = Date.now()): number {
    return this.sessionStartedAt ? until - this.sessionStartedAt : NaN;
  }

  /** Durations and character counts only; never the words. */
  private logLifecycle(event: DictationLifecycleEvent): void {
    const line = dictationLifecycleLine(event);
    if (event.kind === "fail") console.warn(line);
    else console.log(line);
  }

  private publish(command: DictationOverlayCommand): void {
    if (command.type === "start") {
      this.sessionStartedAt = Date.now();
      this.logLifecycle({ kind: "start", mode: command.mode ?? "dictate" });
    }
    if (
      (command.type === "stop" || command.type === "cancel") &&
      this.pending?.type === "start"
    ) {
      this.logLifecycle({
        kind: "cancel",
        mode: this.pending.mode ?? "dictate",
        listenedMs: this.listenedMs(),
        reason: "before the overlay was ready",
      });
      this.pending = null;
      this.session = "idle";
      this.hide();
      return;
    }

    this.pending = command;
    this.flush();
  }

  private flush(): void {
    if (!this.rendererReady || !this.pending) return;
    const overlay = this.window;
    if (!overlay || overlay.isDestroyed()) return;

    const command = this.pending;
    this.pending = null;
    overlay.webContents.send(IPC_CHANNELS.DICTATION_COMMAND, command);
  }

  private reveal(): void {
    const overlay = this.ensureWindow();
    // The overlay renderer still owns the mic and transcription; with the
    // notch available it just never shows.
    this.notchMode =
      process.env.COLLABUTE_NOTCH !== "0" && notchService.isAvailable();
    if (this.notchMode) {
      this.clearNoticeTimer();
      return;
    }
    placeDictationWindow(overlay);
    if (!overlay.isVisible()) {
      overlay.showInactive();
    }
  }

  private hide(options: { keepNotch?: boolean } = {}): void {
    if (this.notchMode && !this.noticeTimer && !options.keepNotch) {
      notchService.setState({ kind: "idle" });
    }
    if (!this.window || this.window.isDestroyed()) return;
    if (this.languageStale) {
      this.languageStale = false;
      this.window.destroy();
      this.ensureWindow();
      return;
    }
    this.window.hide();
  }

  /**
   * The app language changed. The overlay renderer reads it at load, so drop
   * the window and let ensureWindow build a fresh one on the next dictation.
   * A dictation in progress keeps its window until it hides.
   */
  refreshLanguage(): void {
    const overlay = this.window;
    if (!overlay || overlay.isDestroyed()) return;
    if (this.session === "open" || overlay.isVisible()) {
      this.languageStale = true;
      return;
    }
    overlay.destroy();
    this.ensureWindow();
  }

  private ensureWindow(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) return this.window;

    this.rendererReady = false;
    this.pending = null;

    const isProd = !MAIN_WINDOW_VITE_DEV_SERVER_URL;
    const preloadPath = isProd
      ? path.join(
          app.getAppPath(),
          MAIN_WINDOW_VITE_BUNDLE_DIR,
          "build",
          "preload.js"
        )
      : path.join(__dirname, "preload.js");

    const overlay = new BrowserWindow({
      width: WINDOW_WIDTH,
      height: WINDOW_HEIGHT,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      movable: false,
      fullscreenable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      hiddenInMissionControl: true,
      type: "panel",
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });

    overlay.setAlwaysOnTop(true, "floating");
    // skipTransformProcessType keeps the Dock icon from bouncing.
    overlay.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    overlay.webContents.setBackgroundThrottling(false);
    overlay.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    overlay.webContents.on("console-message", (event) => {
      if (event.level !== "warning" && event.level !== "error") return;
      const levelTag = event.level === "warning" ? "WARN" : "ERROR";
      console.log(`[Dictation:${levelTag}] ${event.message}`);
    });
    overlay.on("closed", () => {
      if (this.window === overlay) {
        this.window = null;
        this.rendererReady = false;
      }
    });

    const url = MAIN_WINDOW_VITE_DEV_SERVER_URL
      ? `${MAIN_WINDOW_VITE_DEV_SERVER_URL}?overlay=dictation`
      : "collabute-app://collabute.ai/index.html?overlay=dictation";
    void overlay.loadURL(url).catch((error: unknown) => {
      console.warn("[Dictation] overlay failed to load", error);
    });

    this.window = overlay;
    placeDictationWindow(overlay);
    return overlay;
  }

  private armTrustPoll(): void {
    if (this.trustPoll || !needsAccessibility(process.platform)) return;
    this.trustPoll = setInterval(() => {
      if (!systemPreferences.isTrustedAccessibilityClient(false)) return;
      this.tryStartTap();
    }, TRUST_POLL_MS);
  }

  private clearTrustPoll(): void {
    if (!this.trustPoll) return;
    clearInterval(this.trustPoll);
    this.trustPoll = null;
  }

  private async promptForAccessibility(): Promise<void> {
    if (this.prompting || this.disposed) return;
    this.prompting = true;

    const choice = await dialog.showMessageBox({
      type: "info",
      title: tMain("Dictate into any app"),
      message:
        this.shortcut.kind === "modifier"
          ? tMain("Double-tap {key} to turn speech into text.", {
              key: dictationShortcutParts(this.shortcut).join(" "),
            })
          : tMain("Press {key} to turn speech into text.", {
              key: dictationShortcutParts(this.shortcut).join(" "),
            }),
      detail: tMain(
        "Collabute pastes the text into whichever app you are typing in. macOS needs Accessibility access to hear that shortcut and to paste."
      ),
      buttons: [tMain("Open Accessibility Settings"), tMain("Not now")],
      defaultId: 0,
      cancelId: 1,
    });

    this.prompting = false;
    if (this.disposed || choice.response !== 0) return;
    requestMacAccessibility();
  }
}

function placeDictationWindow(overlay: BrowserWindow): void {
  const cursor = screen.getCursorScreenPoint();
  const { workArea } = screen.getDisplayNearestPoint(cursor);
  overlay.setBounds(
    {
      x: Math.round(workArea.x + (workArea.width - WINDOW_WIDTH) / 2),
      y: Math.round(workArea.y + workArea.height - WINDOW_HEIGHT - 8),
      width: WINDOW_WIDTH,
      height: WINDOW_HEIGHT,
    },
    false
  );
}

/** A stored shortcut this platform can't use (Windows: the Win key) is the default. */
function usableShortcut(value: unknown): DictationShortcut {
  const shortcut = normalizeDictationShortcut(value);
  return shortcutErrorOn(process.platform, shortcut)
    ? DEFAULT_DICTATION_SHORTCUT
    : shortcut;
}

function keyLabel(shortcut: DictationShortcut): string {
  return dictationShortcutLabel(shortcut, shortcutKeyPlatform(process.platform));
}

/** Obvee's listen ends on one tap of its modifier, or its combination again. */
function localizedAgentFinishHint(shortcut: DictationShortcut): string {
  const key = keyLabel(shortcut);
  return shortcut.kind === "modifier"
    ? tMain("Tap {key} to finish", { key })
    : tMain("Press {key} to finish", { key });
}

function localizedFinishHint(
  shortcut: DictationShortcut,
  held: boolean
): string {
  const key = keyLabel(shortcut);
  if (held) return tMain("Let go of {key} to finish", { key });
  return shortcut.kind === "modifier"
    ? tMain("Tap {key} once to finish", { key })
    : tMain("Press {key} to finish", { key });
}

const KEYBOARD_SETTINGS_URL =
  "x-apple.systempreferences:com.apple.Keyboard-Settings.extension";

const SYMBOLIC_HOTKEYS_PLIST = path.join(
  app.getPath("home"),
  "Library/Preferences/com.apple.symbolichotkeys.plist"
);

/**
 * The modifier macOS's own Dictation starts on when double-pressed. If it is
 * the same as ours, both would start at once.
 */
function readSystemDictationKey(): Promise<SystemDictationKey> {
  if (process.platform !== "darwin") return Promise.resolve("unknown");
  return new Promise((resolve) => {
    execFile(
      "plutil",
      [
        "-extract",
        "AppleSymbolicHotKeys.164",
        "json",
        "-o",
        "-",
        SYMBOLIC_HOTKEYS_PLIST,
      ],
      { timeout: 2_000 },
      (error, stdout) => {
        // The entry is missing until the user changes the shortcut once.
        if (error) return resolve("unknown");
        resolve(parseSystemDictationHotkey(stdout));
      }
    );
  });
}

function withTimeout<T>(
  promise: Promise<T> | null,
  ms: number,
  fallback: T
): Promise<T> {
  if (!promise) return Promise.resolve(fallback);
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/** Acknowledgements when the request fits no topic, in the app language. */
function generalAckPhrases(): string[] {
  return [
    tMain("Hmm, one sec."),
    tMain("Mm, let me see."),
    tMain("Okay, um, one moment."),
  ];
}

/** Every acknowledgement to cache in Sarah's voice: topic lines, then general. */
function ackPhrases(): string[] {
  return allAckLines(generalAckPhrases());
}

/** One line for a long wait, before the agent's first progress line. */
function holdPhrases(): string[] {
  return [
    tMain("Hmm, still on it."),
    tMain("Bear with me a sec."),
    tMain("Mm, almost there."),
  ];
}

/** The notch card for a reply, with buttons when it waits on a decision. */
function replyCard(
  reply: Extract<VoiceTurnEvent, { type: "reply" }>
): Extract<NotchHudState, { kind: "speaking" }> {
  const card = {
    kind: "speaking" as const,
    title: reply.title,
    detail: reply.detail,
  };
  if (reply.connect) {
    return {
      ...card,
      actions: canConnectFromNotch(reply.connect)
        ? [
            { id: "dismiss", label: tMain("Not now"), style: "secondary" },
            {
              id: "connect",
              label:
                reply.connect.action === "reconnect"
                  ? tMain("Reconnect")
                  : tMain("Connect"),
              style: "primary",
            },
          ]
        : [{ id: "settings", label: tMain("Open Settings"), style: "primary" }],
    };
  }
  if (reply.confirmation) {
    return {
      ...card,
      actions: [
        { id: "cancel", label: tMain("Cancel"), style: "secondary" },
        { id: "confirm", label: tMain("Confirm"), style: "primary" },
      ],
    };
  }
  return card;
}

/** The notch card for a background job; Approve / Deny when it waits on a yes. */
function jobCard(input: {
  title: string;
  detail?: string;
  decisionJobId?: string;
  openJobId?: string;
}): Extract<NotchHudState, { kind: "speaking" }> {
  return {
    kind: "speaking",
    title: input.title,
    ...(input.detail ? { detail: input.detail } : {}),
    ...(input.openJobId && !input.decisionJobId
      ? {
          actions: [
            {
              id: `open:${input.openJobId}`,
              label: tMain("Open"),
              style: "primary" as const,
            },
          ],
        }
      : {}),
    ...(input.decisionJobId
      ? {
          actions: [
            {
              id: `deny:${input.decisionJobId}`,
              label: tMain("Deny"),
              style: "secondary" as const,
            },
            {
              id: `approve:${input.decisionJobId}`,
              label: tMain("Approve"),
              style: "primary" as const,
            },
          ],
        }
      : {}),
  };
}

type SayThen = "listen" | "idle" | "hold" | "none";

/** What Obvee says when a turn hits a billing gate. */
function obveeGateLine(gate: VoicePaywallReason): string {
  if (gate === "OBVEE_MINUTES_EXHAUSTED") {
    return tMain(
      "You're out of Obvee minutes this month. I've opened your plan."
    );
  }
  if (gate === "PAST_DUE") {
    return tMain("Your last payment didn't go through. I've opened billing.");
  }
  return tMain("Obvee is on the Pro plan.");
}

/** audioDurationMs from the voice window's submit, clamped to a minute. */
function readAudioDurationMs(options: unknown): number {
  const value =
    options && typeof options === "object"
      ? (options as { audioDurationMs?: unknown }).audioDurationMs
      : undefined;
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(Math.max(0, Math.round(value)), 60_000)
    : 0;
}

/** A finished job's result stays on the notch this long, to read or open. */
const RESULT_HOLD_MS = 15_000;

/**
 * Adds Stop to a working or speaking card that has no buttons of its own,
 * so the agent can always be cut off from the notch.
 */
function withStop(state: NotchHudState): NotchHudState {
  if (state.kind !== "working" && state.kind !== "speaking") return state;
  if (state.kind === "speaking" && state.actions?.length) return state;
  return {
    ...state,
    actions: [{ id: "stop", label: tMain("Stop"), style: "secondary" }],
  };
}

/** How long a reply shown without voice stays up: enough to read it. */
function readingTimeMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(15_000, Math.max(4_000, words * 320));
}
