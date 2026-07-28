import { Tray, Menu, nativeImage, app, BrowserWindow } from "electron";
import path from "node:path";
import fs from "node:fs";
import {
  IPC_CHANNELS,
  type TrayAnalyticsEvent,
  type TrayState,
  type TrayStateInfo,
} from "../../shared/types";
import { timerRegistry } from "../utils/timer-registry";
import { shouldDispatchTrayPress } from "./tray-interaction";
import {
  buildNativeTrayMenuTemplate,
  getNativeTrayMenuSignature,
  getRecordingStatusLabel,
  type TrayMenuContext,
} from "./native-tray-menu";

export type { TrayMenuContext } from "./native-tray-menu";

const ICON_SIZE = 22;
const IS_MAC = process.platform === "darwin";

export class TrayManager {
  private tray: Tray | null = null;
  private state: TrayStateInfo = { state: "idle", tooltip: "Collabute" };
  private animationInterval: NodeJS.Timeout | null = null;
  private animationFrame = 0;
  private onTrayPressed: () => void;
  private onOpenApp?: () => void;
  private nativeMenu: Menu | null = null;
  private nativeMenuSignature: string | null = null;

  constructor(
    handlers:
      | (() => void)
      | {
          onTrayPressed: () => void;
          onOpenApp?: () => void;
        }
  ) {
    if (typeof handlers === "function") {
      this.onTrayPressed = handlers;
      this.onOpenApp = handlers;
    } else {
      this.onTrayPressed = handlers.onTrayPressed;
      this.onOpenApp = handlers.onOpenApp;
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

  private getIconPath(iconName: string): string {
    const isDev = process.env.NODE_ENV === "development";
    const base = isDev ? app.getAppPath() : process.resourcesPath;
    return path.join(base, "assets", "icons", `${iconName}.png`);
  }

  private createTrayIcon(state: TrayState): Electron.NativeImage {
    const iconMap: Record<TrayState, string> = {
      idle: "tray-idle",
      "meeting-soon": "tray-meeting-soon",
      recording: "tray-recording",
      processing: "tray-processing",
      error: "tray-error",
    };

    const iconPath = this.getIconPath(iconMap[state]);
    const icon = nativeImage.createFromPath(iconPath);
    if (icon.isEmpty()) {
      return this.createFallbackIcon(state);
    }

    const baseName = iconMap[state];
    const path2x = this.getIconPath(`${baseName}@2x`);
    if (fs.existsSync(path2x)) {
      const buffer = fs.readFileSync(path2x);
      icon.addRepresentation({ scaleFactor: 2, buffer });
    }

    const resized = icon.resize({ width: ICON_SIZE, height: ICON_SIZE });
    if (IS_MAC) {
      resized.setTemplateImage(true);
    }
    return resized;
  }

  private createFallbackIcon(state: TrayState): Electron.NativeImage {
    const fill = state === "idle" ? "#666666" : "#000000";
    const size = ICON_SIZE * 2;
    const svg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 3}" fill="${fill}"/></svg>`;
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const icon = nativeImage
      .createFromDataURL(dataUrl)
      .resize({ width: ICON_SIZE, height: ICON_SIZE });
    if (IS_MAC) {
      icon.setTemplateImage(true);
    }
    return icon;
  }

  private createTray(): void {
    const icon = this.createTrayIcon("idle");
    this.tray = new Tray(icon);
    this.tray.setToolTip("Collabute");

    if (IS_MAC) {
      this.tray.setIgnoreDoubleClickEvents(true);
      this.tray.setContextMenu(null);
    } else if (this.onOpenApp) {
      this.tray.setContextMenu(
        Menu.buildFromTemplate([
          {
            label: "Open Collabute",
            click: () => this.onOpenApp?.(),
          },
          { type: "separator" },
          {
            label: "Quit",
            click: () => {
              this.emitTrayEvent({ type: "quit-requested" });
              timerRegistry.setTimeout(() => app.quit(), 120);
            },
          },
        ])
      );
    }

    this.tray.on("click", () => {
      this.emitTrayEvent({ type: "clicked" });
      this.emitToWindows(IPC_CHANNELS.TRAY_CLICKED);
      if (shouldDispatchTrayPress()) {
        this.onTrayPressed();
      }
    });
  }

  setState(stateInfo: TrayStateInfo): void {
    const previousState = this.state.state;
    this.state = stateInfo;

    if (!this.tray) {
      return;
    }

    const icon = this.createTrayIcon(stateInfo.state);
    this.tray.setImage(icon);
    this.tray.setToolTip(stateInfo.tooltip);

    if (stateInfo.state === "recording" && previousState !== "recording") {
      this.startRecordingAnimation();
    } else if (stateInfo.state !== "recording" && previousState === "recording") {
      this.stopRecordingAnimation();
    }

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
    this.stopRecordingAnimation();

    if (this.tray) {
      this.nativeMenu = null;
      this.nativeMenuSignature = null;
      this.tray.destroy();
      this.tray = null;
    }
  }

  private startRecordingAnimation(): void {
    if (this.animationInterval) {
      return;
    }

    this.animationInterval = timerRegistry.setInterval(() => {
      this.animationFrame = (this.animationFrame + 1) % 4;
      this.updateRecordingIcon();
    }, 500);
  }

  private stopRecordingAnimation(): void {
    if (this.animationInterval) {
      timerRegistry.clearInterval(this.animationInterval);
      this.animationInterval = null;
    }
    this.animationFrame = 0;
  }

  private updateRecordingIcon(): void {
    if (!this.tray) {
      return;
    }

    this.tray.setImage(this.createTrayIcon("recording"));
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
