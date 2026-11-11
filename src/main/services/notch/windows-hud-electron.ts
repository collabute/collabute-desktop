/**
 * The Electron half of the Windows HUD (windows-hud.ts): the window, its
 * IPC, the screen, and the mouse-button probe for closing the job tray.
 * Imported as a namespace so the rest of the notch code still loads under
 * bun:test, where the electron package is only a path.
 */
import * as electron from "electron";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { APP_LANGUAGE_INFO } from "../../../shared/i18n/languages";
import {
  HUD_CHANNELS,
  HUD_WINDOW_HEIGHT,
  HUD_WINDOW_WIDTH,
} from "../../../shared/windows-hud";
import { getMainLanguage, tMain } from "../../i18n";
import { loadKoffi } from "../dictation/load-koffi";
import type { HudWindow, HudWindowEvents, WindowsHudDeps } from "./windows-hud";
import type { HudDisplay } from "./windows-hud-model";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_BUNDLE_DIR: string;
declare const MAIN_WINDOW_VITE_NAME: string;

/** Where the HUD page and its preload live. The smoke harness passes its own. */
export interface HudAssets {
  pageUrl: string;
  preloadPath: string;
  /**
   * The built renderer folder the HUD session serves hud.html and its
   * assets from. Absent with a dev server, which serves the page itself.
   */
  rendererDir?: string;
}

/** Built by vite.preload.config.ts beside preload.js. */
export const HUD_PRELOAD_FILE = "hud-preload.js";
/** Built by vite.renderer.config.ts beside index.html. */
export const HUD_PAGE_FILE = "hud.html";

/** The HUD's own in-memory session: none of the main app's policy or permissions. */
export const HUD_PARTITION = "collabute-hud";
/** The origin the HUD session serves its page on. */
export const HUD_ORIGIN = "collabute-app://collabute.ai";

/**
 * The HUD page's policy: its own scripts and styles, nothing else, and no
 * network. Inline styles set through the CSSOM (custom properties, an
 * animation delay) aren't affected by style-src.
 */
export const HUD_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

export function defaultHudAssets(): HudAssets {
  const devServer =
    typeof MAIN_WINDOW_VITE_DEV_SERVER_URL === "string"
      ? MAIN_WINDOW_VITE_DEV_SERVER_URL
      : undefined;
  const bundleDir = path.join(
    electron.app.getAppPath(),
    typeof MAIN_WINDOW_VITE_BUNDLE_DIR === "string"
      ? MAIN_WINDOW_VITE_BUNDLE_DIR
      : ".vite"
  );
  if (devServer) {
    return {
      pageUrl: new URL(
        HUD_PAGE_FILE,
        devServer.endsWith("/") ? devServer : `${devServer}/`
      ).toString(),
      preloadPath: path.join(__dirname, HUD_PRELOAD_FILE),
    };
  }
  return {
    pageUrl: `${HUD_ORIGIN}/${HUD_PAGE_FILE}`,
    preloadPath: path.join(bundleDir, "build", HUD_PRELOAD_FILE),
    rendererDir: path.join(
      bundleDir,
      "renderer",
      typeof MAIN_WINDOW_VITE_NAME === "string" && MAIN_WINDOW_VITE_NAME
        ? MAIN_WINDOW_VITE_NAME
        : "main_window"
    ),
  };
}

/** The only files the HUD session serves: its page and its own built assets. */
export function hudFileFor(pathname: string): string | null {
  const name = pathname.replace(/^\/+/, "");
  if (name === HUD_PAGE_FILE) return name;
  return /^assets\/hud-[\w-]+\.(?:js|css)$/.test(name) ? name : null;
}

/** Whether the HUD session lets a request through: its own origin, or the dev server. */
export function hudRequestAllowed(url: string, assets: HudAssets): boolean {
  if (url.startsWith(`${HUD_ORIGIN}/`)) return !!assets.rendererDir;
  if (assets.rendererDir) return false;
  try {
    const target = new URL(url);
    const dev = new URL(assets.pageUrl);
    return target.hostname === dev.hostname && target.port === dev.port;
  } catch {
    return false;
  }
}

const preparedSessions = new WeakMap<Electron.Session, string>();

/**
 * The HUD's session: in memory, every permission denied, no network, and
 * the page served with the policy above. Nothing here touches the default
 * session the main window uses.
 */
function hudSession(assets: HudAssets): Electron.Session {
  const session = electron.session.fromPartition(HUD_PARTITION, {
    cache: false,
  });
  const key = `${assets.pageUrl}\n${assets.rendererDir ?? ""}`;
  const prepared = preparedSessions.get(session);
  if (prepared === key) return session;
  if (prepared === undefined) {
    session.setPermissionRequestHandler((_contents, _permission, callback) =>
      callback(false)
    );
    session.setPermissionCheckHandler(() => false);
    session.setDevicePermissionHandler(() => false);
    session.setDisplayMediaRequestHandler((_request, callback) => callback({}));
    session.on("will-download", (event) => event.preventDefault());
  }
  session.webRequest.onBeforeRequest((details, callback) =>
    callback({ cancel: !hudRequestAllowed(details.url, assets) })
  );
  if (session.protocol.isProtocolHandled("collabute-app")) {
    session.protocol.unhandle("collabute-app");
  }
  const base = assets.rendererDir ? path.resolve(assets.rendererDir) : null;
  if (base) {
    session.protocol.handle("collabute-app", async (request) => {
      const url = new URL(request.url);
      const file = hudFileFor(decodeURIComponent(url.pathname));
      // Node reports origin "null" for a custom scheme; compare its parts.
      const ownOrigin = `${url.protocol}//${url.host}` === HUD_ORIGIN;
      if (!ownOrigin || !file) {
        return new Response("Not found", { status: 404 });
      }
      const response = await electron.net.fetch(
        pathToFileURL(path.join(base, file)).toString()
      );
      const headers = new Headers(response.headers);
      headers.set("Content-Security-Policy", HUD_CONTENT_SECURITY_POLICY);
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(response.body, {
        status: response.status,
        headers,
      });
    });
  }
  preparedSessions.set(session, key);
  return session;
}

type AsyncKeyState = (vk: number) => number;
let asyncKeyStateFn: AsyncKeyState | null | undefined;

/** user32's GetAsyncKeyState through the app's Koffi; null when it can't load. */
function asyncKeyState(): AsyncKeyState | null {
  if (asyncKeyStateFn !== undefined) return asyncKeyStateFn;
  asyncKeyStateFn = null;
  if (process.platform !== "win32") return null;
  try {
    const koffi = loadKoffi();
    if (!koffi) return null;
    const fn = koffi
      .load("user32.dll")
      .func("int16 __stdcall GetAsyncKeyState(int vKey)");
    asyncKeyStateFn = (vk) => Number(fn(vk));
  } catch (error) {
    console.warn("[WindowsHud] GetAsyncKeyState is unavailable", error);
  }
  return asyncKeyStateFn;
}

const WM_MOUSEACTIVATE = 0x0021;
const WM_LBUTTONDOWN = 0x0201;
/**
 * The second press of a quick double click arrives as this instead of
 * WM_LBUTTONDOWN (Chromium's window class asks for double clicks). It is a
 * press like any other: two quick clicks on Approve are two clicks.
 */
const WM_LBUTTONDBLCLK = 0x0203;

/** Whether a mouse message (or WM_MOUSEACTIVATE's high word) is a left press. */
export function isLeftPressMessage(message: number): boolean {
  return message === WM_LBUTTONDOWN || message === WM_LBUTTONDBLCLK;
}

/** The low 32 bits of a WPARAM/LPARAM as hookWindowMessage hands it over. */
function messageParam(buffer: Buffer): number {
  return buffer.length >= 8
    ? Number(buffer.readBigUInt64LE(0) & 0xffffffffn)
    : buffer.readUInt32LE(0);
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
      session: hudSession(assets),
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
  // The press. The window can't be activated, so Chromium answers
  // WM_MOUSEACTIVATE with MA_NOACTIVATEANDEAT and Windows drops the
  // WM_LBUTTONDOWN that follows; the page sees only the release. The
  // activate message itself still arrives, with the button in its high word.
  // WM_LBUTTONDOWN is watched too, in case it ever does get through. Either
  // can carry WM_LBUTTONDBLCLK for the second press of a double click.
  if (process.platform === "win32") {
    window.hookWindowMessage(WM_MOUSEACTIVATE, (_wParam, lParam) => {
      if (isLeftPressMessage(messageParam(lParam) >>> 16)) events.onPress();
    });
    window.hookWindowMessage(WM_LBUTTONDOWN, () => events.onPress());
    window.hookWindowMessage(WM_LBUTTONDBLCLK, () => events.onPress());
  }

  ipcMain.on(HUD_CHANNELS.ready, onReady);
  ipcMain.on(HUD_CHANNELS.hover, onHover);
  ipcMain.on(HUD_CHANNELS.action, onAction);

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

  // A page or preload that doesn't load never says it's ready; tell the HUD
  // so it turns off and callers fall back to their own overlay.
  let failed = false;
  const fail = (reason: string) => {
    if (failed || window.isDestroyed()) return;
    failed = true;
    events.onFailed(reason);
  };
  contents.on(
    "did-fail-load",
    (_event, code, description, url, isMainFrame) => {
      // -3 is ERR_ABORTED: a load replaced by another, not a failure.
      if (isMainFrame && code !== -3) {
        fail(`${description} (${code}) loading ${url}`);
      }
    }
  );
  contents.on("preload-error", (_event, preloadPath, error) => {
    fail(`preload ${preloadPath} threw: ${error.message}`);
  });
  void window.loadURL(assets.pageUrl).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (!/ERR_ABORTED/.test(message)) fail(`loadURL rejected: ${message}`);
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

/**
 * The preload and the page are where the build put them. A packaged page is
 * served on collabute-app:// from the renderer folder (inside app.asar,
 * which existsSync reads), so that is where hud.html must be. A dev server
 * serves the page itself.
 */
export function hudAssetsAvailable(
  assets: HudAssets,
  exists: (file: string | URL) => boolean
): boolean {
  if (!exists(assets.preloadPath)) return false;
  if (assets.pageUrl.startsWith("file:"))
    return exists(new URL(assets.pageUrl));
  if (assets.pageUrl.startsWith(`${HUD_ORIGIN}/`)) {
    const name = hudFileFor(new URL(assets.pageUrl).pathname);
    return (
      !!assets.rendererDir &&
      !!name &&
      exists(path.join(assets.rendererDir, name))
    );
  }
  return true;
}

/** The real dependencies. Nothing here runs until the HUD is first used. */
export function createElectronHudDeps(
  assets: HudAssets = defaultHudAssets()
): WindowsHudDeps {
  return {
    assetsAvailable: () => hudAssetsAvailable(assets, existsSync),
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
    pointerButtons: () => {
      const read = asyncKeyState();
      if (!read) return null;
      let down = false;
      let pressedSinceLastRead = false;
      for (const vk of [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON]) {
        // High bit: down now. Low bit: pressed since the last call. Other
        // callers can take the low bit first, so it only adds presses the
        // down-now check missed between polls; it never stands in for it.
        const state = read(vk);
        down ||= (state & 0x8000) !== 0;
        pressedSinceLastRead ||= (state & 0x1) !== 0;
      }
      return { down, pressedSinceLastRead };
    },
    translate: (source, values) => tMain(source, values),
    direction: () => APP_LANGUAGE_INFO[getMainLanguage()].dir,
  };
}
