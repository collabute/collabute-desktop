import { Tray, Menu, nativeImage, app, BrowserWindow } from "electron";
import path from "node:path";
import fs from "node:fs";
import {
  IPC_CHANNELS,
  type TrayAnalyticsEvent,
  type TrayState,
  type TrayStateInfo,
} from "../../shared/types";
import { tMain } from "../i18n";
import { timerRegistry } from "../utils/timer-registry";
import { shouldDispatchTrayPress } from "./tray-interaction";
import { buildFallbackTrayMenuTemplate } from "./fallback-tray-menu";
import { trayIconDirectories, trayIconSpec } from "./tray-icons";
import { idleTrayTooltip } from "./tray-tooltip";
import {
  buildNativeTrayMenuTemplate,
  getNativeTrayMenuSignature,
  getRecordingStatusLabel,
  type TrayMenuContext,
} from "./native-tray-menu";

export type { TrayMenuContext } from "./native-tray-menu";

const IS_MAC = process.platform === "darwin";

export class TrayManager {
  private tray: Tray | null = null;
  private readonly idleTooltip = idleTrayTooltip(
    process.platform,
    app.getName()
  );
  private state: TrayStateInfo = { state: "idle", tooltip: this.idleTooltip };
  /** setState runs on every recording tick; decode each icon once. */
  private icons = new Map<TrayState, Electron.NativeImage>();
  private onTrayPressed: () => void;
  private onOpenApp?: () => void;
  private onShowJobs?: () => void;
  private jobCount = 0;
  private nativeMenu: Menu | null = null;
  private nativeMenuSignature: string | null = null;

  constructor(
    handlers:
      | (() => void)
      | {
          onTrayPressed: () => void;
          onOpenApp?: () => void;
          /** Windows/Linux menu: opens the background-job tray. */
          onShowJobs?: () => void;
        }
  ) {
    if (typeof handlers === "function") {
      this.onTrayPressed = handlers;
      this.onOpenApp = handlers;
    } else {
      this.onTrayPressed = handlers.onTrayPressed;
      this.onOpenApp = handlers.onOpenApp;
      this.onShowJobs = handlers.onShowJobs;
    }

    this.createTray();
  }

  updateMenu(context: TrayMenuContext): void {
    if (!IS_MAC || !this.tray) {
      return;
    }

    const signature = getNativeTrayMenuSignature(context);
    if (this.nativeMenu && signature === this.nativeMenuSignature) {
      const recordingStatusItem =
        this.nativeMenu.getMenuItemById("recording-status");
      const nextLabel = getRecordingStatusLabel(context);
      if (recordingStatusItem && nextLabel) {
        recordingStatusItem.label = nextLabel;
      }
      return;
    }

    const instrumentedContext: TrayMenuContext = {
      ...context,
      onStartRecording: () => {
        this.emitTrayEvent({ type: "start-recording" });
        context.onStartRecording();
      },
      onStopRecording: () => {
        this.emitTrayEvent({ type: "stop-recording" });
        context.onStopRecording();
      },
      onQuit: () => {
        this.emitTrayEvent({ type: "quit-requested" });
        context.onQuit();
      },
    };
    const menu = Menu.buildFromTemplate(
      buildNativeTrayMenuTemplate(instrumentedContext)
    );
    menu.on("menu-will-show", () => {
      this.emitTrayEvent({ type: "clicked" });
      this.emitTrayEvent({ type: "menu-opened" });
    });
    menu.on("menu-will-close", () => {
      this.emitTrayEvent({ type: "menu-closed" });
    });

    this.nativeMenu = menu;
    this.nativeMenuSignature = signature;
    this.tray.setContextMenu(menu);
  }

  private getTrayIcon(state: TrayState): Electron.NativeImage {
    const cached = this.icons.get(state);
    if (cached) return cached;
    const icon = this.loadTrayIcon(state);
    this.icons.set(state, icon);
    return icon;
  }

  private loadTrayIcon(state: TrayState): Electron.NativeImage {
    const spec = trayIconSpec(state, process.platform);
    const directories = trayIconDirectories({
      resourcesPath: process.resourcesPath,
      appPath: app.getAppPath(),
    });

    for (const directory of directories) {
      const iconPath = path.join(directory, spec.file);
      if (!fs.existsSync(iconPath)) continue;
      // createFromPath also loads the sibling @2x file for Retina menu bars.
      let icon = nativeImage.createFromPath(iconPath);
      if (icon.isEmpty()) continue;
      const { width, height } = icon.getSize();
      if (
        spec.size &&
        (width !== spec.size.width || height !== spec.size.height)
      ) {
        icon = icon.resize(spec.size);
      }
      if (IS_MAC) icon.setTemplateImage(spec.template);
      return icon;
    }

    console.warn(
      `[Tray] Missing ${spec.file} in ${directories.join(", ")}; the tray has no icon.`
    );
    return nativeImage.createEmpty();
  }

  private createTray(): void {
    const icon = this.getTrayIcon("idle");
    this.tray = new Tray(icon);
    this.tray.setToolTip(this.idleTooltip);

    if (IS_MAC) {
      this.tray.setIgnoreDoubleClickEvents(true);
      this.tray.setContextMenu(null);
    } else {
      this.setFallbackMenu();
    }

    this.tray.on("click", () => {
      this.emitTrayEvent({ type: "clicked" });
      this.emitToWindows(IPC_CHANNELS.TRAY_CLICKED);
      if (shouldDispatchTrayPress()) {
        this.onTrayPressed();
      }
    });
  }

  /** Windows/Linux right-click menu. macOS builds its menu in updateMenu. */
  private setFallbackMenu(): void {
    if (!this.tray || !this.onOpenApp) return;
    this.tray.setContextMenu(
      Menu.buildFromTemplate(
        buildFallbackTrayMenuTemplate({
          jobCount: this.jobCount,
          onOpenApp: () => this.onOpenApp?.(),
          ...(this.onShowJobs ? { onShowJobs: this.onShowJobs } : {}),
          onQuit: () => {
            this.emitTrayEvent({ type: "quit-requested" });
            timerRegistry.setTimeout(() => app.quit(), 120);
          },
          t: tMain,
        })
      )
    );
  }

  /**
   * How many background jobs there are, for the Windows/Linux menu's jobs
   * item. macOS shows jobs on the notch instead, so this does nothing there.
   */
  setJobCount(count: number): void {
    const next = Math.max(0, Math.floor(count));
    if (IS_MAC || next === this.jobCount) return;
    this.jobCount = next;
    this.setFallbackMenu();
  }

  /**
   * The app language changed: drop the cached macOS menu so the next
   * updateMenu builds it with new labels, and rebuild the fallback menu.
   */
  refreshLanguage(): void {
    this.nativeMenuSignature = null;
    if (!IS_MAC) this.setFallbackMenu();
  }

  setState(stateInfo: TrayStateInfo): void {
    const previousState = this.state.state;
    this.state = stateInfo;

    if (!this.tray) {
      return;
    }

    // Recording calls this every tick; only swap the image when the state moves.
    if (stateInfo.state !== previousState) {
      this.tray.setImage(this.getTrayIcon(stateInfo.state));
    }
    this.tray.setToolTip(stateInfo.tooltip);

    this.emitTrayEvent({
      type: "state-changed",
      state: stateInfo.state,
      tooltip: stateInfo.tooltip,
      meetingName: stateInfo.meetingName,
    });
    this.emitToWindows(IPC_CHANNELS.TRAY_STATE_CHANGED, stateInfo);
  }

  getState(): TrayStateInfo {
    return this.state;
  }

  getBounds(): Electron.Rectangle | null {
    return this.tray?.getBounds() ?? null;
  }

  setTitle(title: string): void {
    if (!this.tray || !IS_MAC) {
      return;
    }

    this.tray.setTitle(title, { fontType: "monospacedDigit" });
  }

  destroy(): void {
    if (this.tray) {
      this.nativeMenu = null;
      this.nativeMenuSignature = null;
      this.tray.destroy();
      this.tray = null;
    }
  }

  private emitTrayEvent(event: TrayAnalyticsEvent): void {
    this.emitToWindows(IPC_CHANNELS.TRAY_EVENT, event);
  }

  private emitToWindows(channel: string, payload?: unknown): void {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(channel, payload);
    }
  }
}
