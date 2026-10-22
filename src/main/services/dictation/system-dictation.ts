import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Notification,
  powerSaveBlocker,
  screen,
  shell,
  systemPreferences,
} from "electron";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
  isHoldToTalkShortcut,
  dictationShortcutsMatch,
  normalizeDictationShortcut,
  parseDictationShortcutUpdate,
  type DictationShortcut,
} from "../../../shared/dictation-shortcut";
import {
  rememberDictation,
  type DictationHistoryEntry,
} from "../../../shared/dictation-history";
import type { DictationAllowance } from "../../../shared/dictation-allowance";
import type { FnKeyUsage } from "../../../shared/dictation-fn-key";
import type {
  DictationHudUpdate,
  NotchHudState,
} from "../../../shared/types/notch";
import { notchService } from "../notch/notch-service";
import {
  classifyConfirmation,
  type VoiceTurnContext,
} from "../../../shared/voice-agent";
import {
  confirmPendingAction,
  runVoiceTurn,
  streamSpeech,
  type VoiceAgentAuth,
} from "../voice/voice-agent-client";
import { captureVoiceContext } from "../voice/context-snapshot";
import type {
  DictationOverlayCommand,
  RecordingState,
} from "../../../shared/types";
import { IPC_CHANNELS } from "../../../shared/types";
import { ipcHandlerRegistry } from "../../utils/ipc-handler-registry";
import { requestMacAccessibility } from "../../lib/request-mac-accessibility";
import { tMain } from "../../i18n";
import { createDictationTapDetector } from "./command-double-tap";
import {
  createHoldToTalkDetector,
  HOLD_TO_TALK_START_MS,
} from "./hold-to-talk";
import {
  DictationTapPermissionDenied,
  DictationTapUnavailable,
  startMacCommandTap,
} from "./mac-command-tap";
import { normalizeDictationText } from "./dictation-text";
import { pasteDictationText } from "./paste-text";
import type { DictationRouteAction } from "./route-transcript";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;

const WINDOW_WIDTH = 460;
const WINDOW_HEIGHT = 200;
const TRUST_POLL_MS = 2_000;

interface SystemDictationOptions {
  isMeetingRecordingActive: () => boolean;
  subscribeRecording: (handler: (state: RecordingState) => void) => () => void;
  getShortcut: () => DictationShortcut;
  saveShortcut: (shortcut: DictationShortcut) => void;
  loadHistory: () => DictationHistoryEntry[];
  saveHistory: (entries: DictationHistoryEntry[]) => void;
  readAllowance: () => Promise<DictationAllowance | null>;
  recordTranscript: (transcript: string) => Promise<DictationAllowance | null>;
  requestPaywall: (reason: "DICTATION_QUOTA_EXCEEDED" | "PAST_DUE") => void;
  routeTranscript: (transcript: string) => Promise<DictationRouteAction>;
  /** Enables the voice agent (double-tap ⌘). */
  voiceAgent?: VoiceAgentAuth;
}

/** A spoken conversation continues if the next request comes within this. */
const AGENT_CONVERSATION_MS = 2 * 60_000;

export class SystemDictationController {
  private window: BrowserWindow | null = null;
  private session: "idle" | "open" = "idle";
  private rendererReady = false;
  private pending: DictationOverlayCommand | null = null;
  private disposed = false;
  private prompting = false;
  private tapUnavailable = false;
  private stopTap: (() => void) | null = null;
  private awakeBlocker: number | null = null;
  private trustPoll: NodeJS.Timeout | null = null;
  private unsubscribeRecording: (() => void) | null = null;
  private readonly detector = createDictationTapDetector();
  private readonly holdDetector = createHoldToTalkDetector();
  private holdTimer: NodeJS.Timeout | null = null;
  /** fn came up while the allowance check was still running. */
  private releasedBeforeOpen = false;
  /** This session draws in the native notch; the overlay window stays hidden. */
  private notchMode = false;
  private noticeTimer: NodeJS.Timeout | null = null;
  /** What the open session's transcript is for. */
  private mode: "dictate" | "agent" = "dictate";
  private stopAgentTap: (() => void) | null = null;
  private readonly agentDetector = createDictationTapDetector();
  private agentConversation: { id: string; at: number } | null = null;
  private pendingConfirmation: { pendingId: string; kind: string; at: number } | null =
    null;
  private agentTurn: AbortController | null = null;
  private agentContext: Promise<VoiceTurnContext> | null = null;
  private speaking = false;
  private listenAfterSpeech = false;
  private promptedThisLaunch = false;
  private shortcut: DictationShortcut = DEFAULT_DICTATION_SHORTCUT;
  private history: DictationHistoryEntry[] = [];
  private comboAccelerator: string | null = null;
  private capturing = false;
  private starting = false;
  private languageStale = false;

  constructor(private readonly options: SystemDictationOptions) {}

  start(): void {
    if (this.disposed || process.platform !== "darwin") return;

    this.shortcut = normalizeDictationShortcut(this.options.getShortcut());
    this.history = this.options.loadHistory();
    this.registerIpc();
    this.unsubscribeRecording = this.options.subscribeRecording((state) => {
      this.onRecordingState(state);
    });
    this.bindShortcut();
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    ipcMain.removeAllListeners(IPC_CHANNELS.DICTATION_HUD);
    ipcMain.removeAllListeners(IPC_CHANNELS.VOICE_AGENT_SPOKEN);
    this.agentTurn?.abort();
    this.releaseAgentTap();
    this.clearNoticeTimer();
    notchService.stop();
    this.clearTrustPoll();
    this.clearHoldTimer();
    this.clearCombo();
    this.releaseTap();
    this.unsubscribeRecording?.();
    this.unsubscribeRecording = null;
    if (this.window && !this.window.isDestroyed()) {
      this.window.destroy();
    }
    this.window = null;
  }

  private registerIpc(): void {
    ipcMain.on(IPC_CHANNELS.DICTATION_HUD, (_event, update: DictationHudUpdate) => {
      this.onHud(update);
    });

    ipcMain.on(IPC_CHANNELS.VOICE_AGENT_SPOKEN, () => {
      this.onSpoken();
    });

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.VOICE_AGENT_SUBMIT,
      (_event, text: unknown) => {
        if (this.disposed) return { success: false };
        this.session = "idle";
        // The notch moves straight on to "Thinking…", so only the window hides.
        this.hide({ keepNotch: true });
        const transcript = typeof text === "string" ? text.trim() : "";
        if (transcript) void this.handleAgentTranscript(transcript);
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
      async (_event, text: unknown) => {
        if (this.disposed) return { success: false, action: "paste" as const };
        this.session = "idle";
        const transcript = typeof text === "string" ? text : "";
        this.remember(transcript);
        if (transcript.trim()) {
          void this.options.recordTranscript(transcript);
        }
        const action = transcript.trim()
          ? await this.options
              .routeTranscript(transcript)
              .catch(() => "paste" as const)
          : "paste";
        if (action === "memory") {
          return { success: true, action: "memory" as const };
        }
        this.hide();
        if (transcript.trim()) {
          await pasteDictationText(transcript);
        }
        return { success: true, action: "paste" as const };
      }
    );

    ipcHandlerRegistry.registerHandler(IPC_CHANNELS.DICTATION_DISCARD, () => {
      if (this.disposed) return { success: false };
      this.session = "idle";
      this.hide();
      return { success: true };
    });

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_FAILED,
      (_event, message: unknown) => {
        if (this.disposed) return { success: false };
        this.session = "idle";
        if (typeof message === "string" && message.trim()) {
          console.warn("[Dictation]", message.trim());
        }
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
      IPC_CHANNELS.DICTATION_BEGIN_CAPTURE,
      () => {
        this.capturing = true;
        this.clearCombo();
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
      IPC_CHANNELS.DICTATION_GET_FN_USAGE,
      () => readFnKeyUsage()
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_OPEN_KEYBOARD_SETTINGS,
      async () => {
        await shell.openExternal(KEYBOARD_SETTINGS_URL);
        return { success: true };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_ALLOWANCE,
      () => {
        return this.options.readAllowance();
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_END_CAPTURE,
      () => {
        if (!this.capturing) return { success: true };
        this.capturing = false;
        this.bindShortcut();
        return { success: true };
      }
    );
  }

  private remember(transcript: string): void {
    const text = normalizeDictationText(transcript);
    if (!text) return;
    this.history = rememberDictation(
      this.history,
      text,
      new Date().toISOString(),
      randomUUID()
    );
    try {
      this.options.saveHistory(this.history);
    } catch (error) {
      console.warn("[Dictation] Could not store history", error);
    }
  }

  useShortcut(shortcut: DictationShortcut): void {
    const next = normalizeDictationShortcut(shortcut);
    if (dictationShortcutsMatch(this.shortcut, next)) return;
    const previous = this.shortcut;
    this.shortcut = next;
    if (this.bindShortcut()) return;
    this.shortcut = previous;
    this.bindShortcut();
  }

  private ensureListening(): void {
    if (this.disposed || this.stopTap || this.tapUnavailable) return;

    if (systemPreferences.isTrustedAccessibilityClient(false)) {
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
      this.stopTap = startMacCommandTap(
        {
          onReady: () => {
            this.clearTrustPoll();
            this.startAgentTap();
            console.log(
              isHoldToTalkShortcut(this.shortcut)
                ? `[Dictation] Listening for ${modifier} held down`
                : `[Dictation] Listening for a ${modifier} double-tap`
            );
          },
          onCommandFlag: (commandDown) => {
            this.onSample({ commandDown, otherKey: false });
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
    if (error instanceof DictationTapPermissionDenied) {
      this.armTrustPoll();
      return;
    }
    if (error instanceof DictationTapUnavailable) {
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

  private onSample(sample: { commandDown: boolean; otherKey: boolean }): void {
    if (this.disposed || this.capturing) return;
    if (isHoldToTalkShortcut(this.shortcut)) {
      this.onHoldSample(sample);
      return;
    }
    const listening = this.session === "open";
    const action = this.detector.push({ ...sample, at: Date.now() }, listening);
    if (action === "stop") {
      this.publish({ type: "stop" });
      return;
    }
    if (action === "start") this.begin();
  }

  private onHoldSample(sample: {
    commandDown: boolean;
    otherKey: boolean;
  }): void {
    const action = this.holdDetector.push({ ...sample, at: Date.now() });
    if (action === "arm") {
      this.clearHoldTimer();
      this.holdTimer = setTimeout(() => {
        this.holdTimer = null;
        if (this.holdDetector.fire(Date.now())) this.begin();
      }, HOLD_TO_TALK_START_MS);
      return;
    }
    if (action === "disarm") {
      this.clearHoldTimer();
      return;
    }
    if (action !== "stop") return;
    this.clearHoldTimer();
    if (this.session === "open") {
      this.publish({ type: "stop" });
    } else if (this.starting) {
      this.releasedBeforeOpen = true;
    }
  }

  private clearHoldTimer(): void {
    if (!this.holdTimer) return;
    clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  private toggle(): void {
    if (this.capturing || this.disposed) return;
    if (this.session === "open") {
      this.publish({ type: "stop" });
      return;
    }
    this.begin();
  }

  private begin(): void {
    if (this.starting || this.session === "open" || this.disposed) return;
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("Dictation pauses while a meeting is recording."));
      return;
    }

    this.starting = true;
    this.releasedBeforeOpen = false;
    void this.openIfAllowed().finally(() => {
      this.starting = false;
    });
  }

  private async openIfAllowed(): Promise<void> {
    const allowance = await this.options.readAllowance().catch(() => null);
    if (this.disposed || this.session === "open") return;
    if (this.releasedBeforeOpen) {
      this.releasedBeforeOpen = false;
      return;
    }
    if (allowance && !allowance.allowed) {
      const reason = allowance.reason ?? "DICTATION_QUOTA_EXCEEDED";
      this.options.requestPaywall(reason);
      this.showNotice(
        reason === "PAST_DUE"
          ? tMain("Dictation is paused until billing is updated.")
          : tMain("2,000 words used this month.")
      );
      return;
    }

    // A combo shortcut works without Accessibility, but pasting does not. Ask
    // before listening: a dialog mid-dictation would steal the target app's focus.
    if (
      !this.promptedThisLaunch &&
      !systemPreferences.isTrustedAccessibilityClient(false)
    ) {
      this.promptedThisLaunch = true;
      void this.promptForAccessibility();
      return;
    }

    this.mode = "dictate";
    this.session = "open";
    this.reveal();
    if (this.notchMode) notchService.setState({ kind: "dictating" });
    this.publish({
      type: "start",
      finishHint: localizedFinishHint(this.shortcut),
    });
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
    if (wasCapturing) this.clearCombo();
    else this.bindShortcut();
    return {
      success: false,
      shortcut: previous,
      error: "That shortcut is already used by another app.",
    };
  }

  private bindShortcut(): boolean {
    this.clearCombo();
    this.releaseTap();
    this.releaseAgentTap();
    this.clearHoldTimer();
    this.holdDetector.reset();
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

  // ---- Voice agent (double-tap ⌘) ----------------------------------------

  /**
   * Listens for ⌘ double-taps for the agent. Off when dictation itself uses
   * ⌘, when not signed in to an API, or until Accessibility is granted.
   */
  private startAgentTap(): void {
    if (this.disposed || this.stopAgentTap || !this.options.voiceAgent) return;
    if (process.platform !== "darwin") return;
    if (this.shortcut.kind === "modifier" && this.shortcut.modifier === "command") {
      console.log("[VoiceAgent] Off: dictation uses the ⌘ double-tap");
      return;
    }
    if (!systemPreferences.isTrustedAccessibilityClient(false)) return;
    this.stopAgentTap = startMacCommandTap(
      {
        onReady: () => console.log("[VoiceAgent] Listening for a ⌘ double-tap"),
        onCommandFlag: (down) => this.onAgentSample({ commandDown: down, otherKey: false }),
        onOtherKeyDown: () => this.onAgentSample({ commandDown: true, otherKey: true }),
        onFailed: (error) => {
          console.warn("[VoiceAgent] ⌘ listener failed", error);
          this.releaseAgentTap();
        },
      },
      "command"
    );
  }

  private releaseAgentTap(): void {
    const stop = this.stopAgentTap;
    this.stopAgentTap = null;
    stop?.();
  }

  private onAgentSample(sample: { commandDown: boolean; otherKey: boolean }): void {
    if (this.disposed || this.capturing) return;
    const listening = this.session === "open" && this.mode === "agent";
    const action = this.agentDetector.push({ ...sample, at: Date.now() }, listening);
    if (action === "stop") {
      this.publish({ type: "stop" });
      return;
    }
    if (action === "start") this.beginAgent(false);
  }

  private beginAgent(followUp: boolean): void {
    if (this.disposed || this.starting) return;
    if (this.session === "open") return;
    if (this.options.isMeetingRecordingActive()) {
      this.showNotice(tMain("The agent pauses while a meeting is recording."));
      return;
    }
    // Barge-in: a new request silences the current reply.
    this.stopSpeaking();
    this.agentTurn?.abort();
    this.agentTurn = null;

    this.mode = "agent";
    this.session = "open";
    this.reveal();
    if (this.notchMode) notchService.setState({ kind: "agentListening" });
    if (!followUp) this.agentContext = captureVoiceContext();
    this.publish({
      type: "start",
      mode: "agent",
      followUp,
      finishHint: tMain("Tap ⌘ to finish"),
    });
  }

  private async handleAgentTranscript(transcript: string): Promise<void> {
    const pending = this.pendingConfirmation;
    if (pending && Date.now() - pending.at < AGENT_CONVERSATION_MS) {
      const answer = classifyConfirmation(transcript);
      if (answer) {
        await this.answerConfirmation(pending.pendingId, answer === "yes");
        return;
      }
    }
    await this.runAgentTurn(transcript);
  }

  private async runAgentTurn(transcript: string): Promise<void> {
    const auth = this.options.voiceAgent;
    if (!auth) return;
    const abort = new AbortController();
    this.agentTurn = abort;
    this.setAgentState({ kind: "working", status: tMain("Thinking…") });

    const recent =
      this.agentConversation &&
      Date.now() - this.agentConversation.at < AGENT_CONVERSATION_MS
        ? this.agentConversation.id
        : undefined;
    const context = await withTimeout(this.agentContext, 400, {});

    try {
      for await (const event of runVoiceTurn(
        auth,
        { transcript, conversationId: recent, context },
        abort.signal
      )) {
        if (abort.signal.aborted) return;
        if (event.type === "status") {
          this.setAgentState({ kind: "working", status: event.text });
        } else if (event.type === "error") {
          this.showNotchNotice(event.error, "error");
          return;
        } else if (event.type === "reply") {
          this.agentConversation = { id: event.conversationId, at: Date.now() };
          this.pendingConfirmation = event.confirmation
            ? { ...event.confirmation, at: Date.now() }
            : null;
          this.setAgentState({
            kind: "speaking",
            title: event.title,
            detail: event.detail,
          });
          await this.speak(event.spoken, true);
          return;
        }
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      console.warn("[VoiceAgent] turn failed", error);
      this.showNotchNotice(tMain("Couldn't reach Collabute. Try again."), "error");
    } finally {
      if (this.agentTurn === abort) this.agentTurn = null;
    }
  }

  private async answerConfirmation(pendingId: string, yes: boolean): Promise<void> {
    const auth = this.options.voiceAgent;
    if (!auth) return;
    this.pendingConfirmation = null;
    this.setAgentState({
      kind: "working",
      status: yes ? tMain("Doing it…") : tMain("Cancelling…"),
    });
    try {
      await confirmPendingAction(auth, pendingId, yes);
      this.setAgentState({ kind: "speaking", title: yes ? tMain("Done") : tMain("Cancelled") });
      await this.speak(yes ? tMain("Done.") : tMain("Okay, I won't."), false);
    } catch (error) {
      console.warn("[VoiceAgent] confirmation failed", error);
      this.showNotchNotice(tMain("That didn't go through. Try again."), "error");
    }
  }

  /**
   * Streams the reply in Sarah's voice to the voice window, which plays it.
   * When playback ends, onSpoken opens the follow-up window if asked.
   */
  private async speak(text: string, listenAfter: boolean): Promise<void> {
    const auth = this.options.voiceAgent;
    if (!auth || !this.sendNow({ type: "speak-start" })) {
      this.idleSoon();
      return;
    }
    this.speaking = true;
    this.listenAfterSpeech = listenAfter;
    try {
      await streamSpeech(
        auth,
        text,
        (chunk) => {
          if (this.speaking) this.sendNow({ type: "speak-chunk", data: chunk });
        },
        this.agentTurn?.signal
      );
    } catch (error) {
      console.warn("[VoiceAgent] speech failed", error);
      this.speaking = false;
      this.sendNow({ type: "speak-stop" });
      this.idleSoon();
      return;
    }
    if (this.speaking) this.sendNow({ type: "speak-end" });
  }

  private onSpoken(): void {
    if (!this.speaking || this.disposed) return;
    this.speaking = false;
    if (this.listenAfterSpeech && !this.options.isMeetingRecordingActive()) {
      this.beginAgent(true);
      return;
    }
    this.idleSoon();
  }

  private stopSpeaking(): void {
    if (!this.speaking) return;
    this.speaking = false;
    this.sendNow({ type: "speak-stop" });
  }

  private setAgentState(state: NotchHudState): void {
    if (this.notchMode || notchService.isAvailable()) notchService.setState(state);
  }

  /** Leaves the last card up briefly, then returns the notch to idle. */
  private idleSoon(): void {
    this.clearNoticeTimer();
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      if (this.session !== "open" && !this.speaking) {
        notchService.setState({ kind: "idle" });
      }
    }, 3_500);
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
    this.reveal();
    if (this.notchMode) this.showNotchNotice(message, "info");
    this.publish({ type: "notice", message });
  }

  /** Live transcript and mic level from the overlay renderer, drawn in the notch. */
  private onHud(update: DictationHudUpdate): void {
    if (!this.notchMode || this.disposed) return;
    if (update.type === "level") {
      if (this.session === "open" || this.speaking) notchService.setLevel(update.value);
      return;
    }
    if (update.type === "error") {
      this.showNotchNotice(update.message, "error");
      return;
    }
    if (this.session !== "open" || this.noticeTimer) return;
    if (this.mode === "agent") {
      notchService.setState(
        update.phase === "finishing"
          ? { kind: "working", status: tMain("Thinking…") }
          : { kind: "agentListening", transcript: update.caption }
      );
      return;
    }
    notchService.setState(
      update.phase === "finishing"
        ? { kind: "finishing", caption: update.caption }
        : { kind: "dictating", caption: update.caption }
    );
  }

  private showNotchNotice(message: string, tone: "info" | "error"): void {
    this.clearNoticeTimer();
    notchService.setState({ kind: "notice", title: message, tone });
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      if (this.session !== "open") notchService.setState({ kind: "idle" });
    }, 2_400);
  }

  private clearNoticeTimer(): void {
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

  private publish(command: DictationOverlayCommand): void {
    if (
      (command.type === "stop" || command.type === "cancel") &&
      this.pending?.type === "start"
    ) {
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
    if (this.trustPoll) return;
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
          ? tMain("Double-tap ⌘ to turn speech into text.")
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

function localizedFinishHint(shortcut: DictationShortcut): string {
  const key = dictationShortcutParts(shortcut).join(" ");
  if (isHoldToTalkShortcut(shortcut)) {
    return tMain("Release {key} to finish", { key });
  }
  return shortcut.kind === "modifier"
    ? tMain("Tap {key} once to finish", { key })
    : tMain("Press {key} to finish", { key });
}

const KEYBOARD_SETTINGS_URL =
  "x-apple.systempreferences:com.apple.Keyboard-Settings.extension";

/**
 * What macOS does when fn (Globe) is pressed on its own. Anything but
 * "nothing" also fires when fn is released after hold-to-talk.
 */
function readFnKeyUsage(): Promise<FnKeyUsage> {
  return new Promise((resolve) => {
    execFile(
      "defaults",
      ["read", "com.apple.HIToolbox", "AppleFnUsageType"],
      { timeout: 2_000 },
      (error, stdout) => {
        // The key is missing until the user changes the setting once.
        if (error) return resolve("unknown");
        const value = Number.parseInt(stdout.trim(), 10);
        if (value === 0) return resolve("nothing");
        if (value === 1) return resolve("input-source");
        if (value === 2) return resolve("emoji");
        if (value === 3) return resolve("dictation");
        resolve("unknown");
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
