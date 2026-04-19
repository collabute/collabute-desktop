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

const ICON_SIZE = 22;
const MENU_ICON_SIZE = 16;
const IS_MAC = process.platform === "darwin";

/** Create Record icon for macOS menu - uses tray-recording.png if available, otherwise generates SVG */
function createRecordMenuIcon(): Electron.NativeImage | undefined {
  if (!IS_MAC) return undefined; // Menu icons only supported on macOS

  const isDev = process.env.NODE_ENV === "development";
  const base = isDev ? app.getAppPath() : process.resourcesPath;
  const iconPath = path.join(base, "assets", "icons", "tray-recording.png");

  // Try to use existing tray-recording.png
  if (fs.existsSync(iconPath)) {
    const icon = nativeImage.createFromPath(iconPath);
    if (!icon.isEmpty()) {
      const resized = icon.resize({
        width: MENU_ICON_SIZE,
        height: MENU_ICON_SIZE,
      });
      resized.setTemplateImage(true);
      return resized;
    }
  }

  // Fallback: Generate SVG circle (Phosphor Record style)
  const size = MENU_ICON_SIZE * 2;
  const svg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 3}" fill="black"/></svg>`;
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const icon = nativeImage.createFromDataURL(dataUrl);

  if (icon.isEmpty()) return undefined;

  const resized = icon.resize({
    width: MENU_ICON_SIZE,
    height: MENU_ICON_SIZE,
  });
  resized.setTemplateImage(true);
  return resized;
}

export class TrayManager {
  private tray: Tray | null = null;
  private state: TrayStateInfo = { state: "idle", tooltip: "Collabute" };
  private onClickCallback: () => void;
  private onOpenCallback: () => void;
  private animationInterval: NodeJS.Timeout | null = null;
  private animationFrame = 0;

  constructor(onClickCallback: () => void, onOpenCallback?: () => void) {
    this.onClickCallback = onClickCallback;
    this.onOpenCallback = onOpenCallback ?? onClickCallback;
    this.createTray();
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
    // Add @2x representation for Retina when available (e.g. tray-idle@2x.png)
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
    // Black fill so macOS template tinting works; gray for idle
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

    this.tray.on("click", () => {
      this.emitTrayEvent({ type: "clicked" });
      this.emitToWindows(IPC_CHANNELS.TRAY_CLICKED);
      this.onClickCallback();
    });

    this.updateContextMenu();
  }

  private updateContextMenu(): void {
    if (!this.tray) return;

    const menuItems: Electron.MenuItemConstructorOptions[] = [];

    if (this.state.state === "recording") {
      menuItems.push(
        {
          label: `Recording: ${this.state.meetingName || "Meeting"}`,
          enabled: false,
        },
        { type: "separator" },
        { label: "Stop Recording", click: () => this.emitStopRecording() },
        { type: "separator" }
      );
    } else {
      // Idle or meeting-soon: show Start meeting so user can start from tray
      if (this.state.state === "meeting-soon") {
        menuItems.push({
          label: `Meeting Soon: ${this.state.meetingName}`,
          enabled: false,
        });
      }
      const recordIcon = createRecordMenuIcon();
      menuItems.push(
        {
          label: "Start meeting",
          ...(recordIcon ? { icon: recordIcon } : {}),
          click: () => this.handleStartMeetingFromTray(),
        },
        { type: "separator" }
      );
    }

    menuItems.push(
      { label: "Open Collabute", click: () => this.onOpenCallback() },
      { type: "separator" },
      {
        label: "Quit",
        click: () => {
          this.emitTrayEvent({ type: "quit-requested" });
          timerRegistry.setTimeout(() => app.quit(), 120);
        },
      }
    );

    const contextMenu = Menu.buildFromTemplate(menuItems);
    contextMenu.on("menu-will-show", () => {
      this.emitTrayEvent({ type: "menu-opened" });
    });
    contextMenu.on("menu-will-close", () => {
      this.emitTrayEvent({ type: "menu-closed" });
    });
    this.tray.setContextMenu(contextMenu);
  }

  private handleStartMeetingFromTray(): void {
    this.emitTrayEvent({ type: "start-recording" });
    this.emitStartRecording();
    this.onClickCallback();
  }

  private emitStartRecording(): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send("tray:start-recording");
    });
  }

  private emitStopRecording(): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send("tray:stop-recording");
    });
  }

  private startRecordingAnimation(): void {
    if (this.animationInterval) return;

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
    if (!this.tray) return;
    const icon = this.createTrayIcon("recording");
    this.tray.setImage(icon);
  }

  setState(stateInfo: TrayStateInfo): void {
    const previousState = this.state.state;
    this.state = stateInfo;

    if (!this.tray) return;

    const icon = this.createTrayIcon(stateInfo.state);
    this.tray.setImage(icon);
    this.tray.setToolTip(stateInfo.tooltip);

    if (stateInfo.state === "recording" && previousState !== "recording") {
      this.startRecordingAnimation();
    } else if (
      stateInfo.state !== "recording" &&
      previousState === "recording"
    ) {
      this.stopRecordingAnimation();
    }

    this.emitTrayEvent({
      type: "state-changed",
      state: stateInfo.state,
      tooltip: stateInfo.tooltip,
      meetingName: stateInfo.meetingName,
    });
    this.emitToWindows(IPC_CHANNELS.TRAY_STATE_CHANGED, stateInfo);
    this.updateContextMenu();
  }

  getState(): TrayStateInfo {
    return this.state;
  }

  destroy(): void {
    this.stopRecordingAnimation();
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }

  private emitTrayEvent(event: TrayAnalyticsEvent): void {
    this.emitToWindows(IPC_CHANNELS.TRAY_EVENT, event);
  }

  private emitToWindows(channel: string, payload?: unknown): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(channel, payload);
    });
  }
}
