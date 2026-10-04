import {
  app,
  BrowserWindow,
  dialog,
  Notification,
  powerSaveBlocker,
  screen,
  systemPreferences,
} from "electron";
import path from "node:path";
import type { DictationOverlayCommand, RecordingState } from "../../../shared/types";
import { IPC_CHANNELS } from "../../../shared/types";
import { ipcHandlerRegistry } from "../../utils/ipc-handler-registry";
import { createCommandDoubleTapDetector } from "./command-double-tap";
import {
  DictationTapPermissionDenied,
  DictationTapUnavailable,
  startMacCommandTap,
} from "./mac-command-tap";
import { pasteDictationText } from "./paste-text";
import type { DictationRouteAction } from "./route-transcript";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;

const WINDOW_WIDTH = 460;
const WINDOW_HEIGHT = 200;
const TRUST_POLL_MS = 2_000;

interface SystemDictationOptions {
  isMeetingRecordingActive: () => boolean;
  subscribeRecording: (
    handler: (state: RecordingState) => void
  ) => () => void;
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
  private readonly detector = createCommandDoubleTapDetector();
  private promptedThisLaunch = false;

  constructor(private readonly options: SystemDictationOptions) {}

  start(): void {
    if (this.disposed || process.platform !== "darwin") return;

    this.registerIpc();
    this.unsubscribeRecording = this.options.subscribeRecording((state) => {
      this.onRecordingState(state);
    });
    this.ensureListening();
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTrustPoll();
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
        const action = transcript.trim()
          ? await this.options.routeTranscript(transcript).catch(() => "paste" as const)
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
      this.stopTap = startMacCommandTap({
        onReady: () => {
          this.clearTrustPoll();
          console.log("[Dictation] Listening for a Command double-tap");
        },
        onCommandFlag: (commandDown) => {
          this.onSample({ commandDown, otherKey: false });
        },
        onOtherKeyDown: () => {
          this.onSample({ commandDown: true, otherKey: true });
        },
        onFailed: (error) => this.onTapFailed(error),
      });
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
    if (this.disposed) return;
    const action = this.detector.push({ ...sample, at: Date.now() });
    if (action === "toggle") {
      console.log("[Dictation] Command double-tap");
      this.toggle();
    }
  }

  private toggle(): void {
    if (this.session === "open") {
      this.publish({ type: "stop" });
      return;
    }

    if (this.options.isMeetingRecordingActive()) {
      this.showNotice("Dictation pauses while a meeting is recording.");
      return;
    }

    this.session = "open";
    this.reveal();
    this.publish({ type: "start" });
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
        title: "Dictation stopped",
        body: "The microphone is in use for a meeting recording.",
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
    this.window.hide();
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
      title: "Dictate into any app",
      message: "Double-tap ⌘ to turn speech into text.",
      detail:
        "Collabute pastes the text into whichever app you are typing in. macOS needs Accessibility access to hear that shortcut and to paste.",
      buttons: ["Open Accessibility Settings", "Not now"],
      defaultId: 0,
      cancelId: 1,
    });

    this.prompting = false;
    if (this.disposed || choice.response !== 0) return;
    systemPreferences.isTrustedAccessibilityClient(true);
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
