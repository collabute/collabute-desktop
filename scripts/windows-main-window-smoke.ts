/**
 * Windows smoke steps for the main window's frame (src/main/lib/window-chrome.ts),
 * run by scripts/windows-hud-smoke.ts inside its Electron harness on a real
 * interactive desktop (.github/workflows/windows-hud-smoke.yml).
 *
 * A real BrowserWindow is built with mainWindowChrome("win32", …), the same
 * options the app's main window gets, with a stand-in page shaped like the
 * app's (transparent html and body, a drag strip along the top). Then, with
 * real SendInput mouse and keyboard events:
 *
 * - Windows' own hit test (WM_NCHITTEST) must find a caption, a resize
 *   corner and minimise, maximise and close buttons;
 * - the window is dragged by its title bar and resized from its corner, and
 *   its bounds must really change;
 * - its minimise and maximise buttons are clicked, and it is restored;
 * - the app menu stays but its bar is hidden: Alt must not bring it up, and
 *   the menu's shortcuts (zoom) must still work;
 * - its background, seen on screen, must be the theme's (#0d0d0d dark,
 *   #f4f0f6 light). Screenshots go to <out>/main-window.
 *
 * Negative twins show the harness can see each failure: the Mac chrome on
 * Windows (the old bug) has no title bar or window buttons, and Alt does
 * show a menu bar on a window that has an application menu.
 *
 * Drags and title-bar clicks are played with SendInput from a PowerShell
 * process of their own, one event at a time with a hand's pauses
 * (win-mouse-input.ts): a drag runs Windows' modal move loop on this (the
 * harness's) main thread, and that loop reads the button's real state, so
 * a gesture queued all at once from here ends before the window moves.
 * Clicks into the page and Alt are sent from here.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as electron from "electron";
import { loadKoffi } from "../src/main/services/dictation/load-koffi";
import {
  encodeKeyboardInputs,
  inputLayoutForArch,
  VK,
} from "../src/main/services/dictation/win-input";
import { loadWinUser32 } from "../src/main/services/dictation/win-user32";
import {
  clickGesture,
  dragGesture,
  encodeMouseInputs,
  gestureOps,
  MOUSE_GESTURE_SCRIPT,
  MOUSEEVENTF,
  type GestureStep,
  type MouseEvent,
  type Point,
} from "./win-mouse-input";
import {
  APP_BACKGROUND,
  appBackgroundColor,
  hidesMenuBars,
  mainWindowChrome,
} from "../src/main/lib/window-chrome";

type StepFn = (
  name: string,
  run: () => Promise<string> | string
) => Promise<string>;

export interface MainWindowSmokeContext {
  step: StepFn;
  /** Throws the harness's Skip (a SKIPPED step). */
  skip: (reason: string) => never;
  /** Brings a window to the foreground; false when Windows refused. */
  focus: (hwnd: bigint) => Promise<boolean>;
  outDir: string;
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(
  predicate: () => boolean,
  timeoutMs: number,
  everyMs = 25
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(everyMs);
  }
  return predicate();
}

// WM_NCHITTEST results (winuser.h).
const HT = {
  CLIENT: 1,
  CAPTION: 2,
  MINBUTTON: 8,
  MAXBUTTON: 9,
  RIGHT: 11,
  BOTTOM: 15,
  BOTTOMRIGHT: 17,
  CLOSE: 20,
} as const;
const HT_NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(HT).map(([name, code]) => [code, name])
);
const WM_NCHITTEST = 0x0084;

const VK_ESCAPE = 0x1b;
const VK_OEM_MINUS = 0xbd;
const VK_0 = 0x30;
const DWMWA_CAPTION_BUTTON_BOUNDS = 5;

/** Where Windows draws the title-bar buttons, in screen pixels. */
interface CaptionButtons {
  minimise: Point;
  maximise: Point;
  close: Point;
  /** The whole button area, for failure messages. */
  text: string;
}

interface Win32 {
  hitTest: (hwnd: bigint, point: Point) => number;
  /** origin: the window's top-left, in screen pixels. */
  captionButtons: (hwnd: bigint, origin: Point) => CaptionButtons;
  screen: { width: number; height: number };
  sendMouse: (events: MouseEvent[]) => void;
  sendKeys: (strokes: { vk: number; up: boolean }[]) => void;
}

function loadWin32(): Win32 {
  const koffi = loadKoffi();
  check(koffi, "koffi did not load");
  const user32 = koffi.load("user32.dll");
  const SendMessageW = user32.func(
    "intptr __stdcall SendMessageW(intptr hWnd, uint32 Msg, uintptr wParam, intptr lParam)"
  );
  const GetSystemMetrics = user32.func(
    "int __stdcall GetSystemMetrics(int nIndex)"
  );
  // DWM draws the caption buttons, and takes the clicks on them, before the
  // window's own hit test (whose DefWindowProc fallback has the narrow
  // legacy buttons, in the wrong places). Ask it first, as real input does.
  const dwmapi = koffi.load("dwmapi.dll");
  const DwmDefWindowProc = dwmapi.func(
    "int __stdcall DwmDefWindowProc(intptr hWnd, uint32 msg, uintptr wParam, intptr lParam, _Out_ intptr *plResult)"
  );
  // The hit test says a button exists; it doesn't say where to click one.
  // The middle of its minimise area landed on the real maximise button.
  koffi.struct("SMOKE_RECT", {
    left: "int32",
    top: "int32",
    right: "int32",
    bottom: "int32",
  });
  const DwmGetWindowAttribute = dwmapi.func(
    "int __stdcall DwmGetWindowAttribute(intptr hWnd, uint32 attr, _Out_ SMOKE_RECT *value, uint32 size)"
  );
  const input = loadWinUser32();
  const layout = inputLayoutForArch(process.arch);
  check(input && layout, "SendInput or the INPUT layout didn't load");
  const screen = {
    width: Number(GetSystemMetrics(0)),
    height: Number(GetSystemMetrics(1)),
  };
  return {
    screen,
    hitTest: (hwnd, point) => {
      const lParam = ((point.y & 0xffff) << 16) | (point.x & 0xffff);
      const dwm = [0];
      if (DwmDefWindowProc(hwnd, WM_NCHITTEST, 0, lParam, dwm)) {
        return Number(dwm[0]);
      }
      return Number(SendMessageW(hwnd, WM_NCHITTEST, 0, lParam));
    },
    captionButtons: (hwnd, origin) => {
      const rect = { left: 0, top: 0, right: 0, bottom: 0 };
      const result = Number(
        DwmGetWindowAttribute(hwnd, DWMWA_CAPTION_BUTTON_BOUNDS, rect, 16)
      );
      check(result === 0, `DwmGetWindowAttribute failed (${result})`);
      check(rect.right > rect.left, "Windows reported no caption buttons");
      // Relative to the window; three equal buttons, minimise on the left.
      const third = (rect.right - rect.left) / 3;
      const y = origin.y + Math.round((rect.top + rect.bottom) / 2);
      const at = (index: number): Point => ({
        x: origin.x + Math.round(rect.left + third * (index + 0.5)),
        y,
      });
      return {
        minimise: at(0),
        maximise: at(1),
        close: at(2),
        text: `${rect.right - rect.left}×${rect.bottom - rect.top} at (${origin.x + rect.left}, ${origin.y + rect.top})`,
      };
    },
    sendMouse: (events) => {
      const sent = input.sendInput(
        encodeMouseInputs(events, layout, screen),
        events.length,
        layout.size
      );
      check(
        sent === events.length,
        `SendInput took ${sent} of ${events.length} mouse events`
      );
    },
    sendKeys: (strokes) => {
      const sent = input.sendInput(
        encodeKeyboardInputs(
          strokes.map((s) => ({ ...s, scan: input.scanCodeFor(s.vk) })),
          layout
        ),
        strokes.length,
        layout.size
      );
      check(
        sent === strokes.length,
        `SendInput took ${sent} of ${strokes.length} key events`
      );
    },
  };
}

function hwndOf(window: Electron.BrowserWindow): bigint {
  const handle = window.getNativeWindowHandle();
  return handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0));
}

/** DIP → physical screen pixels (what SendInput and WM_NCHITTEST use). */
function physical(window: Electron.BrowserWindow, rect: Electron.Rectangle) {
  return electron.screen.dipToScreenRect(window, rect);
}

/**
 * Where Windows' hit test says each part of the frame is: every point it
 * finds for each code, across the window and a margin around it (the
 * resize border is partly outside the visible window).
 */
function scanFrame(
  win32: Win32,
  window: Electron.BrowserWindow,
  /** Scan this deep into the page too (the negative twin has no title bar). */
  intoPage = 0
): Map<number, Point[]> {
  const hwnd = hwndOf(window);
  const rect = physical(window, window.getBounds());
  // The page's drag strip hit-tests as a caption too; only what is above
  // the page is the window's own title bar.
  const pageTop = physical(window, window.getContentBounds()).y + intoPage;
  const found = new Map<number, Point[]>();
  const add = (code: number, point: Point) => {
    const list = found.get(code) ?? [];
    list.push(point);
    found.set(code, list);
  };
  // The top band, above the page: the title bar and its buttons.
  for (let y = rect.y - 4; y < pageTop; y += 2) {
    for (let x = rect.x; x < rect.x + rect.width; x += 3) {
      add(win32.hitTest(hwnd, { x, y }), { x, y });
    }
  }
  // Around the bottom-right corner: the resize border.
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  for (let y = bottom - 16; y < bottom + 16; y += 1) {
    for (let x = right - 16; x < right + 16; x += 1) {
      add(win32.hitTest(hwnd, { x, y }), { x, y });
    }
  }
  return found;
}

function captionButtonsOf(
  win32: Win32,
  window: Electron.BrowserWindow
): CaptionButtons {
  const rect = physical(window, window.getBounds());
  return win32.captionButtons(hwndOf(window), { x: rect.x, y: rect.y });
}

/** The point of a hit-test area nearest its middle. */
function centreOf(points: Point[]): Point {
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  return points.reduce((best, p) =>
    Math.hypot(p.x - cx, p.y - cy) < Math.hypot(best.x - cx, best.y - cy)
      ? p
      : best
  );
}

function codesSummary(found: Map<number, Point[]>): string {
  return [...found.entries()]
    .filter(([code]) => HT_NAMES[code])
    .map(([code, points]) => `${HT_NAMES[code]}×${points.length}`)
    .join(", ");
}

/** A page shaped like the app's: see-through, with a drag strip on top. */
const STAND_IN_PAGE = `<!doctype html><html><head><meta charset="utf-8">
<style>
html,body{margin:0;height:100%;background:transparent;color:#efe8f2;font:13px "Segoe UI",sans-serif}
header{height:44px;display:flex;align-items:center;padding:0 12px;-webkit-app-region:drag;border-bottom:1px solid rgba(255,255,255,.08)}
</style></head><body><header>Collabute main window (stand-in page: transparent body, drag strip)</header></body></html>`;

/** The app's menu as main builds it (setupApplicationMenu), in short. */
function appMenuTemplate(): Electron.MenuItemConstructorOptions[] {
  return [
    { label: "Edit", submenu: [{ role: "copy" }, { role: "paste" }] },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
      ],
    },
    { role: "help", label: "Help", submenu: [{ label: "Learn More" }] },
  ];
}

async function openWindow(
  options: Electron.BrowserWindowConstructorOptions
): Promise<Electron.BrowserWindow> {
  const window = new electron.BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true },
    ...options,
  });
  await window.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(STAND_IN_PAGE)}`
  );
  window.show();
  await sleep(600);
  return window;
}

interface ScreenShot {
  image: Electron.NativeImage;
  bitmap: Buffer;
  width: number;
  sx: number;
  sy: number;
}

async function captureScreen(): Promise<ScreenShot> {
  const display = electron.screen.getPrimaryDisplay();
  const width = Math.round(display.size.width * display.scaleFactor);
  const height = Math.round(display.size.height * display.scaleFactor);
  const sources = await electron.desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width, height },
  });
  const source =
    sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  check(source, "desktopCapturer found no screen");
  const size = source.thumbnail.getSize();
  check(size.width > 0 && size.height > 0, "the screen capture is empty");
  return {
    image: source.thumbnail,
    bitmap: source.thumbnail.toBitmap(),
    width: size.width,
    sx: size.width / display.size.width,
    sy: size.height / display.size.height,
  };
}

/** RGB at a DIP point (the bitmap is BGRA). */
function pixelAt(shot: ScreenShot, point: Point): [number, number, number] {
  const x = Math.round(point.x * shot.sx);
  const y = Math.round(point.y * shot.sy);
  const index = (y * shot.width + x) * 4;
  return [shot.bitmap[index + 2], shot.bitmap[index + 1], shot.bitmap[index]];
}

const hex = (rgb: [number, number, number]) =>
  `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function rgbOf(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function saveWindowShot(
  shot: ScreenShot,
  window: Electron.BrowserWindow,
  file: string
): string {
  const bounds = window.getBounds();
  const crop = shot.image.crop({
    x: Math.max(0, Math.round(bounds.x * shot.sx)),
    y: Math.max(0, Math.round(bounds.y * shot.sy)),
    width: Math.round(bounds.width * shot.sx),
    height: Math.round(bounds.height * shot.sy),
  });
  writeFileSync(file, crop.toPNG());
  return path.basename(file);
}

/** Holds Alt down and lets go, as a user would, then leaves menu mode. */
async function pressAlt(win32: Win32): Promise<void> {
  win32.sendKeys([{ vk: VK.LMENU, up: false }]);
  await sleep(60);
  win32.sendKeys([{ vk: VK.LMENU, up: true }]);
  await sleep(700);
}

async function leaveMenuMode(win32: Win32): Promise<void> {
  win32.sendKeys([
    { vk: VK_ESCAPE, up: false },
    { vk: VK_ESCAPE, up: true },
  ]);
  await sleep(200);
}

/** Clicks in the page, so the window has the keyboard. */
async function clickContent(
  win32: Win32,
  window: Electron.BrowserWindow
): Promise<void> {
  const content = window.getContentBounds();
  const at = electron.screen.dipToScreenPoint({
    x: content.x + Math.round(content.width / 2),
    y: content.y + Math.round(content.height * 0.7),
  });
  win32.sendMouse([
    { flags: MOUSEEVENTF.MOVE | MOUSEEVENTF.ABSOLUTE, at },
    { flags: MOUSEEVENTF.LEFTDOWN },
    { flags: MOUSEEVENTF.LEFTUP },
  ]);
  await sleep(200);
}

/**
 * Plays a gesture with SendInput from a PowerShell process of its own, with
 * real pauses (see dragGesture): this thread may be inside Windows' move or
 * size loop until the button goes up.
 */
async function playGesture(
  win32: Win32,
  steps: GestureStep[]
): Promise<string> {
  const script = path.join(tmpdir(), "collabute-smoke-mouse-gesture.ps1");
  writeFileSync(script, MOUSE_GESTURE_SCRIPT);
  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      script,
      "-Ops",
      gestureOps(steps, win32.screen),
    ],
    { windowsHide: true }
  );
  let out = "";
  child.stdout.on("data", (chunk) => (out += String(chunk)));
  child.stderr.on("data", (chunk) => (out += String(chunk)));
  const code = await new Promise<number | null>((resolve) => {
    const timer = setTimeout(() => child.kill(), 60_000);
    child.on("exit", (exitCode) => {
      clearTimeout(timer);
      resolve(exitCode);
    });
  });
  check(code === 0, `the gesture's PowerShell exited ${code}: ${out.trim()}`);
  return out.trim();
}

const boundsText = (b: Electron.Rectangle) =>
  `${b.width}×${b.height} at (${b.x}, ${b.y})`;

/** Pixels of a drag that can go to Windows' drag threshold. */
const DRAG_SLACK = 8;

const near = (a: number, b: number, tolerance: number) =>
  Math.abs(a - b) <= tolerance;

export async function runMainWindowSteps(
  ctx: MainWindowSmokeContext
): Promise<void> {
  const { step, skip, focus } = ctx;
  const shotsDir = path.join(ctx.outDir, "main-window");
  mkdirSync(shotsDir, { recursive: true });
  const work = electron.screen.getPrimaryDisplay().workArea;
  // The app's own limits, and room on a 1024×720 work area to move and grow.
  const size = {
    width: Math.max(800, Math.min(900, work.width - 160)),
    height: Math.max(600, Math.min(640, work.height - 120)),
  };
  const place = { x: work.x + 20, y: work.y + 20, ...size };
  const limits = { minWidth: 800, minHeight: 600 };

  let win32: Win32;
  try {
    win32 = loadWin32();
  } catch (error) {
    await step("main window: Win32 for SendInput and hit tests", () => {
      throw error;
    });
    return;
  }

  // No application menu while the Mac chrome opens: its menu bar would sit
  // where a title bar is looked for.
  electron.Menu.setApplicationMenu(null);

  await step(
    "main window negative: the Mac chrome on Windows has no title bar or window buttons",
    async () => {
      const window = await openWindow({
        ...place,
        ...limits,
        ...mainWindowChrome("darwin", true),
      });
      try {
        const bounds = window.getBounds();
        const content = window.getContentBounds();
        const found = scanFrame(win32, window, 60);
        const shot = await captureScreen();
        const file = saveWindowShot(
          shot,
          window,
          path.join(shotsDir, "negative-mac-chrome-on-windows.png")
        );
        check(
          content.y === bounds.y,
          `expected no title bar, but the page starts ${content.y - bounds.y} px below the window's top`
        );
        for (const code of [HT.MINBUTTON, HT.MAXBUTTON, HT.CLOSE]) {
          check(
            !found.has(code),
            `the hit test found ${HT_NAMES[code]} on the Mac chrome: the harness can't tell a window without buttons`
          );
        }
        return `caught: no title bar (the page starts at the window's top) and no minimise, maximise or close (hit test around the edges: ${codesSummary(found) || "client only"}); ${file}`;
      } finally {
        window.destroy();
      }
    }
  );

  // An application menu like the app's.
  electron.Menu.setApplicationMenu(
    electron.Menu.buildFromTemplate(appMenuTemplate())
  );

  await step(
    "main window negative: Alt shows a menu bar on a window with an application menu",
    async () => {
      const window = await openWindow({
        ...place,
        ...limits,
        ...mainWindowChrome("win32", true),
        autoHideMenuBar: true,
      });
      try {
        if (!(await focus(hwndOf(window)))) {
          skip("SetForegroundWindow was refused; no interactive desktop?");
        }
        await clickContent(win32, window);
        check(!window.isMenuBarVisible(), "the menu bar showed before Alt");
        await pressAlt(win32);
        const shown = window.isMenuBarVisible();
        await leaveMenuMode(win32);
        check(
          shown,
          "Alt didn't show the menu bar of a window that has one: the harness's Alt press can't catch a menu bar"
        );
        return "caught: Alt brought up the menu bar (isMenuBarVisible)";
      } finally {
        window.destroy();
      }
    }
  );

  // As in the app, the window comes first and the menu second, which is the
  // order that shows the bar: setupApplicationMenu hides it again.
  electron.Menu.setApplicationMenu(null);
  const applyAppMenu = (target: Electron.BrowserWindow) => {
    electron.Menu.setApplicationMenu(
      electron.Menu.buildFromTemplate(appMenuTemplate())
    );
    if (hidesMenuBars("win32")) target.setMenuBarVisibility(false);
  };

  let window: Electron.BrowserWindow | null = null;
  let frame: Map<number, Point[]> = new Map();
  const live = () => {
    check(window && !window.isDestroyed(), "no main window (an earlier step failed)");
    return window;
  };

  await step(
    "main window: native title bar with minimise, maximise and close (mainWindowChrome win32)",
    async () => {
      window = await openWindow({
        ...place,
        ...limits,
        ...mainWindowChrome("win32", true),
      });
      applyAppMenu(window);
      await sleep(300);
      if (!(await focus(hwndOf(window)))) {
        skip("SetForegroundWindow was refused; no interactive desktop?");
      }
      const bounds = window.getBounds();
      const content = window.getContentBounds();
      frame = scanFrame(win32, window);
      check(
        content.y > bounds.y,
        `no title bar: the page starts at the window's top (${boundsText(bounds)})`
      );
      check(!window.isMenuBarVisible(), "a menu bar is showing");
      const missing = (
        [HT.CAPTION, HT.MINBUTTON, HT.MAXBUTTON, HT.CLOSE, HT.BOTTOMRIGHT] as number[]
      ).filter((code) => !frame.get(code)?.length);
      check(
        missing.length === 0,
        `Windows' hit test found no ${missing.map((code) => HT_NAMES[code]).join(", ")} (found: ${codesSummary(frame)})`
      );
      check(window.isResizable() && window.isMovable(), "not resizable or movable");
      return `title bar ${content.y - bounds.y} px; hit test: ${codesSummary(frame)}`;
    }
  );

  await step(
    "main window: opaque background in the theme's colour, on screen (dark, light)",
    async () => {
      const w = live();
      const content = w.getContentBounds();
      const sample = {
        x: content.x + Math.round(content.width / 2),
        y: content.y + Math.round(content.height * 0.7),
      };
      const results: string[] = [];
      for (const [theme, dark] of [
        ["dark", true],
        ["light", false],
      ] as const) {
        // What syncMainWindowBackground does when the theme changes.
        w.setBackgroundColor(appBackgroundColor(dark));
        await focus(hwndOf(w));
        await sleep(500);
        const shot = await captureScreen();
        const file = saveWindowShot(
          shot,
          w,
          path.join(shotsDir, `main-window-${theme}.png`)
        );
        const seen = pixelAt(shot, sample);
        const want = rgbOf(APP_BACKGROUND[theme]);
        check(
          seen.every((value, i) => near(value, want[i], 6)),
          `${theme}: the window shows ${hex(seen)} where its background should be ${APP_BACKGROUND[theme]} (see-through, or the wrong colour)`
        );
        results.push(`${theme} ${hex(seen)} (${file})`);
      }
      w.setBackgroundColor(appBackgroundColor(true));
      return results.join("; ");
    }
  );

  await step("main window: dragged by its title bar (SendInput)", async () => {
    const w = live();
    await focus(hwndOf(w));
    const before = w.getBounds();
    // Where the frame is now, whatever an earlier step left it.
    const caption = scanFrame(win32, w).get(HT.CAPTION) ?? [];
    check(caption.length, "no caption to drag");
    // Away from the buttons and the icon: the caption's middle.
    const from = centreOf(caption);
    const delta = { x: 60, y: 40 };
    const sent = await playGesture(
      win32,
      dragGesture(from, { x: from.x + delta.x, y: from.y + delta.y })
    );
    const moved = await waitFor(() => {
      const now = w.getBounds();
      // Windows starts the move once the pointer passes its drag
      // threshold, so a few pixels of the gesture can go to that.
      return (
        near(now.x - before.x, delta.x, DRAG_SLACK) &&
        near(now.y - before.y, delta.y, DRAG_SLACK)
      );
    }, 3_000);
    const after = w.getBounds();
    check(
      moved,
      `expected a move of (+${delta.x}, +${delta.y}); bounds went from ${boundsText(before)} to ${boundsText(after)}`
    );
    check(
      after.width === before.width && after.height === before.height,
      `the size changed while moving: ${boundsText(before)} → ${boundsText(after)}`
    );
    return `${boundsText(before)} → ${boundsText(after)}, dragged from the caption at (${from.x}, ${from.y}); ${sent}`;
  });

  await step(
    "main window: resized from its bottom-right corner (SendInput)",
    async () => {
      const w = live();
      await focus(hwndOf(w));
      const before = w.getBounds();
      const corner = scanFrame(win32, w).get(HT.BOTTOMRIGHT) ?? [];
      check(corner.length, "no bottom-right resize corner");
      const from = centreOf(corner);
      // Grow when there's room on the work area, else shrink.
      const room = {
        x: work.x + work.width - (before.x + before.width),
        y: work.y + work.height - (before.y + before.height),
      };
      const delta = {
        x: room.x >= 50 ? 40 : -40,
        y: room.y >= 40 ? 30 : -30,
      };
      check(
        before.width + delta.x >= 800 && before.height + delta.y >= 600,
        `no room to resize on a ${work.width}×${work.height} work area (${boundsText(before)})`
      );
      await playGesture(
        win32,
        dragGesture(from, { x: from.x + delta.x, y: from.y + delta.y })
      );
      const resized = await waitFor(() => {
        const now = w.getBounds();
        return (
          near(now.width - before.width, delta.x, DRAG_SLACK) &&
          near(now.height - before.height, delta.y, DRAG_SLACK)
        );
      }, 3_000);
      const after = w.getBounds();
      check(
        resized,
        `expected a resize of (${delta.x}, ${delta.y}); bounds went from ${boundsText(before)} to ${boundsText(after)}`
      );
      check(
        near(after.x, before.x, 1) && near(after.y, before.y, 1),
        `the top-left corner moved while resizing from the bottom-right: ${boundsText(before)} → ${boundsText(after)}`
      );
      return `${boundsText(before)} → ${boundsText(after)}`;
    }
  );

  await step(
    "main window: minimise, maximise and restore with its title-bar buttons (SendInput)",
    async () => {
      const w = live();
      const lines: string[] = [];
      await focus(hwndOf(w));
      const before = w.getBounds();

      const buttons = captionButtonsOf(win32, w);
      const minAt = buttons.minimise;
      await playGesture(win32, clickGesture(minAt));
      check(
        await waitFor(() => w.isMinimized(), 3_000),
        `clicking minimise at (${minAt.x}, ${minAt.y}) didn't minimise the window (${boundsText(w.getBounds())}, maximised: ${w.isMaximized()}; buttons ${buttons.text})`
      );
      lines.push(`buttons ${buttons.text}`, "minimise button → minimised");
      w.restore();
      check(
        await waitFor(() => !w.isMinimized() && w.isVisible(), 3_000),
        "the window didn't come back from minimised"
      );
      await focus(hwndOf(w));
      await sleep(300);
      lines.push("restored");

      await playGesture(
        win32,
        clickGesture(captionButtonsOf(win32, w).maximise)
      );
      check(
        await waitFor(() => w.isMaximized(), 3_000),
        "clicking maximise didn't maximise the window"
      );
      await sleep(400);
      const maxBounds = w.getBounds();
      lines.push(`maximise button → maximised (${boundsText(maxBounds)})`);
      const shot = await captureScreen();
      lines.push(
        saveWindowShot(shot, w, path.join(shotsDir, "main-window-maximised.png"))
      );

      // Maximised, the same button restores; it has moved with the window.
      await playGesture(
        win32,
        clickGesture(captionButtonsOf(win32, w).maximise)
      );
      check(
        await waitFor(() => !w.isMaximized(), 3_000),
        "clicking restore didn't un-maximise the window"
      );
      await sleep(300);
      const after = w.getBounds();
      check(
        near(after.x, before.x, 2) &&
          near(after.y, before.y, 2) &&
          near(after.width, before.width, 2) &&
          near(after.height, before.height, 2),
        `restore didn't bring back the bounds: ${boundsText(before)} → ${boundsText(after)}`
      );
      lines.push(`restore button → ${boundsText(after)}`);
      return lines.join("; ");
    }
  );

  await step(
    "main window: the menu's bar stays hidden, even after Alt and a new menu",
    async () => {
      const w = live();
      if (!(await focus(hwndOf(w)))) {
        skip("SetForegroundWindow was refused; no interactive desktop?");
      }
      check(electron.Menu.getApplicationMenu(), "the app menu is gone");
      // A language change sets the menu again.
      applyAppMenu(w);
      await sleep(300);
      await clickContent(win32, w);
      const before = w.getContentBounds();
      await pressAlt(win32);
      const visible = w.isMenuBarVisible();
      const after = w.getContentBounds();
      await leaveMenuMode(win32);
      check(!visible, "Alt brought up a menu bar");
      check(
        after.y === before.y && after.height === before.height,
        `the page moved after Alt (a menu bar took room): ${boundsText(before)} → ${boundsText(after)}`
      );
      const shot = await captureScreen();
      const file = saveWindowShot(
        shot,
        w,
        path.join(shotsDir, "main-window-after-alt.png")
      );
      return `no menu bar after Alt; the page stays at ${boundsText(after)}; ${file}`;
    }
  );

  await step(
    "main window: the hidden menu's shortcuts still work (Ctrl+- and Ctrl+0)",
    async () => {
      const w = live();
      if (!(await focus(hwndOf(w)))) {
        skip("SetForegroundWindow was refused; no interactive desktop?");
      }
      await clickContent(win32, w);
      const press = async (vk: number) => {
        win32.sendKeys([
          { vk: VK.LCONTROL, up: false },
          { vk, up: false },
          { vk, up: true },
          { vk: VK.LCONTROL, up: true },
        ]);
        await sleep(400);
      };
      const zoom = () => w.webContents.getZoomLevel();
      w.webContents.setZoomLevel(0);
      await press(VK_OEM_MINUS);
      const zoomedOut = zoom();
      check(zoomedOut < 0, `Ctrl+- didn't zoom out (level ${zoomedOut})`);
      await press(VK_0);
      const reset = zoom();
      check(reset === 0, `Ctrl+0 didn't reset the zoom (level ${reset})`);

      // For the record: what the same key does with no menu at all.
      electron.Menu.setApplicationMenu(null);
      await press(VK_OEM_MINUS);
      const withoutMenu = zoom();
      w.webContents.setZoomLevel(0);
      applyAppMenu(w);
      return `Ctrl+- → level ${zoomedOut}, Ctrl+0 → ${reset}; with no menu Ctrl+- gives level ${withoutMenu}`;
    }
  );

  const last = window as Electron.BrowserWindow | null;
  if (last && !last.isDestroyed()) last.destroy();
}
