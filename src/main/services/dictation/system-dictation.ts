import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  Notification,
  powerSaveBlocker,
  screen,
  systemPreferences,
} from "electron";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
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
}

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
    this.clearTrustPoll();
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
            console.log(`[Dictation] Listening for a ${modifier} double-tap`);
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
    const listening = this.session === "open";
    const action = this.detector.push({ ...sample, at: Date.now() }, listening);
    if (action === "stop") {
      this.publish({ type: "stop" });
      return;
    }
    if (action === "start") this.begin();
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
    void this.openIfAllowed().finally(() => {
      this.starting = false;
    });
  }

  private async openIfAllowed(): Promise<void> {
    const allowance = await this.options.readAllowance().catch(() => null);
    if (this.disposed || this.session === "open") return;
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

    this.session = "open";
    this.reveal();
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
      console.log(`[Dictation] Listening for ${this.shortcut.accelerator}`);
      return true;
    }

    this.tapUnavailable = false;
    this.ensureListening();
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
    this.publish({ type: "notice", message });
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
    placeDictationWindow(overlay);
    if (!overlay.isVisible()) {
      overlay.showInactive();
    }
  }

  private hide(): void {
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
    overlay.webContents.on("console-message", (_event, level, message) => {
      if (level < 2) return;
      const levelTag = ["VERBOSE", "INFO", "WARN", "ERROR"][level] ?? "LOG";
      console.log(`[Dictation:${levelTag}] ${message}`);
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
  return shortcut.kind === "modifier"
    ? tMain("Tap {key} once to finish", { key })
    : tMain("Press {key} to finish", { key });
}
