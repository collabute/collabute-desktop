/**
 * The Electron half of the Windows HUD (windows-hud.ts): the window, its
 * IPC, the screen, and the mouse-button probe for closing the job tray.
 * Imported as a namespace so the rest of the notch code still loads under
 * bun:test, where the electron package is only a path.
 */
import * as electron from "electron";
import { existsSync } from "node:fs";
import path from "node:path";
import { APP_LANGUAGE_INFO } from "../../../shared/i18n/languages";
import {
  HUD_CHANNELS,
  HUD_WINDOW_HEIGHT,
  HUD_WINDOW_WIDTH,
} from "../../../shared/windows-hud";
import { getMainLanguage, tMain } from "../../i18n";
import { loadWinUser32 } from "../dictation/win-user32";
import type { HudWindow, HudWindowEvents, WindowsHudDeps } from "./windows-hud";
import type { HudDisplay } from "./windows-hud-model";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;

/** Where the HUD page and its preload live. The smoke harness passes its own. */
export interface HudAssets {
  pageUrl: string;
  preloadPath: string;
}

/** Built by vite.preload.config.ts beside preload.js. */
export const HUD_PRELOAD_FILE = "hud-preload.js";
/** Built by vite.renderer.config.ts beside index.html. */
export const HUD_PAGE_FILE = "hud.html";

export function defaultHudAssets(): HudAssets {
  const devServer =
    typeof MAIN_WINDOW_VITE_DEV_SERVER_URL === "string"
      ? MAIN_WINDOW_VITE_DEV_SERVER_URL
      : undefined;
  const preloadPath = devServer
    ? path.join(__dirname, HUD_PRELOAD_FILE)
    : path.join(
        electron.app.getAppPath(),
        typeof MAIN_WINDOW_VITE_BUNDLE_DIR === "string"
          ? MAIN_WINDOW_VITE_BUNDLE_DIR
          : ".vite",
        "build",
        HUD_PRELOAD_FILE
      );
  const pageUrl = devServer
    ? new URL(
        HUD_PAGE_FILE,
        devServer.endsWith("/") ? devServer : `${devServer}/`
      ).toString()
    : `collabute-app://collabute.ai/${HUD_PAGE_FILE}`;
  return { pageUrl, preloadPath };
}

const VK_LBUTTON = 0x01;
const VK_RBUTTON = 0x02;
const VK_MBUTTON = 0x04;

function toHudDisplay(display: Electron.Display): HudDisplay {
  return {
    id: display.id,
    bounds: { ...display.bounds },
    workArea: { ...display.workArea },
    scaleFactor: display.scaleFactor,
  };
}

function createHudWindow(
  assets: HudAssets,
  events: HudWindowEvents
): HudWindow {
  const { BrowserWindow, ipcMain } = electron;
  const window = new BrowserWindow({
    width: HUD_WINDOW_WIDTH,
    height: HUD_WINDOW_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    thickFrame: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    // Never takes focus: the user keeps typing where they were.
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // A tool window: out of Alt+Tab and the taskbar.
    type: "toolbar",
    title: "Collabute",
    webPreferences: {
      preload: assets.preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      spellcheck: false,
      backgroundThrottling: false,
      navigateOnDragDrop: false,
      devTools: !electron.app.isPackaged,
    },
  });
  window.setAlwaysOnTop(true, "pop-up-menu");

  const contents = window.webContents;
  // Only the HUD page, nothing remote: no popups, no navigation.
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event) => event.preventDefault());
  contents.on("will-redirect", (event) => event.preventDefault());
  contents.on("console-message", (event) => {
    if (event.level !== "warning" && event.level !== "error") return;
    console.log(`[WindowsHud:${event.level}] ${event.message}`);
  });

  const fromHud = (event: Electron.IpcMainEvent) =>
    !window.isDestroyed() &&
    event.sender === contents &&
    event.senderFrame === contents.mainFrame;
  const onReady = (event: Electron.IpcMainEvent) => {
    if (fromHud(event)) events.onReady();
  };
  const onHover = (event: Electron.IpcMainEvent, id: unknown) => {
    if (fromHud(event)) events.onHover(id);
  };
  const onAction = (event: Electron.IpcMainEvent, id: unknown) => {
    if (fromHud(event)) events.onAction(id);
  };
  ipcMain.on(HUD_CHANNELS.ready, onReady);
  ipcMain.on(HUD_CHANNELS.hover, onHover);
  ipcMain.on(HUD_CHANNELS.action, onAction);

  // HUD-DIAG: the raw mouse messages the HUD's top-level window gets.
  if (process.platform === "win32") {
    const names: Record<number, string> = {
      0x21: "WM_MOUSEACTIVATE",
      0x201: "WM_LBUTTONDOWN",
      0x202: "WM_LBUTTONUP",
      0x2a3: "WM_MOUSELEAVE",
      0x215: "WM_CAPTURECHANGED",
      0x246: "WM_POINTERDOWN",
      0x247: "WM_POINTERUP",
      0xa1: "WM_NCLBUTTONDOWN",
      0x6: "WM_ACTIVATE",
    };
    for (const [message, name] of Object.entries(names)) {
      window.hookWindowMessage(Number(message), (wParam: Buffer, lParam: Buffer) => {
        const read = (b: Buffer) =>
          b.length >= 8 ? b.readBigUInt64LE(0).toString(16) : b.readUInt32LE(0).toString(16);
        console.log(`[hud-diag] ${Date.now()} hwnd ${name} wParam 0x${read(wParam)} lParam 0x${read(lParam)}`);
      });
    }
  }

  let crashed = false;
  contents.on("render-process-gone", (_event, details) => {
    console.warn("[WindowsHud] renderer gone", details.reason);
    crashed = details.reason !== "clean-exit";
    if (!window.isDestroyed()) window.destroy();
  });
  window.on("closed", () => {
    ipcMain.removeListener(HUD_CHANNELS.ready, onReady);
    ipcMain.removeListener(HUD_CHANNELS.hover, onHover);
    ipcMain.removeListener(HUD_CHANNELS.action, onAction);
    events.onClosed(crashed);
  });

  void window.loadURL(assets.pageUrl).catch((error: unknown) => {
    console.warn("[WindowsHud] page failed to load", error);
  });

  return {
    isDestroyed: () => window.isDestroyed(),
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    showInactive: () => window.showInactive(),
    hide: () => window.hide(),
    destroy: () => window.destroy(),
    getBounds: () => window.getBounds(),
    setBounds: (bounds) => window.setBounds(bounds),
    setIgnoreMouseEvents: (ignore, options) =>
      window.setIgnoreMouseEvents(ignore, options),
    send: (channel, payload) => {
      if (!window.isDestroyed()) contents.send(channel, payload);
    },
  };
}

/** The real dependencies. Nothing here runs until the HUD is first used. */
export function createElectronHudDeps(
  assets: HudAssets = defaultHudAssets()
): WindowsHudDeps {
  return {
    assetsAvailable: () =>
      existsSync(assets.preloadPath) &&
      (!assets.pageUrl.startsWith("file:") ||
        existsSync(new URL(assets.pageUrl))),
    createWindow: (events) => createHudWindow(assets, events),
    displays: () => electron.screen.getAllDisplays().map(toHudDisplay),
    cursor: () => electron.screen.getCursorScreenPoint(),
    onDisplaysChanged: (listener) => {
      const { screen } = electron;
      screen.on("display-added", listener);
      screen.on("display-removed", listener);
      screen.on("display-metrics-changed", listener);
      return () => {
        screen.removeListener("display-added", listener);
        screen.removeListener("display-removed", listener);
        screen.removeListener("display-metrics-changed", listener);
      };
    },
    pointerDown: () => {
      const user32 = loadWinUser32();
      if (!user32) return null;
      return (
        user32.isKeyDown(VK_LBUTTON) ||
        user32.isKeyDown(VK_RBUTTON) ||
        user32.isKeyDown(VK_MBUTTON)
      );
    },
    translate: (source, values) => tMain(source, values),
    direction: () => APP_LANGUAGE_INFO[getMainLanguage()].dir,
  };
}
