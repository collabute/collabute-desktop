/**
 * Windows smoke test for the voice HUD (src/main/services/notch/windows-hud.ts)
 * on a real interactive desktop. It runs the real NotchService, WindowsHud
 * and Electron window code against the built HUD page and preload, so build
 * first:
 *
 *   bun run build:release
 *   bun x esbuild scripts/windows-hud-smoke.ts --bundle --platform=node \
 *     --format=cjs --external:electron --external:koffi \
 *     --outfile=out/windows-hud-smoke/smoke.js
 *   node out/windows-hud-smoke/smoke.js --require-interactive
 *
 * Under Node this is a launcher: it starts Electron on the same bundle with
 * COLLABUTE_WINDOWS_HUD unset (the HUD's default: on), reads the results the
 * harness writes, prints them, and exits 1 on any FAIL (and, with
 * --require-interactive, any SKIPPED). The harness starts more Electron
 * children for the off-switch checks. Screenshots and results.json go to --out (default
 * out/windows-hud-smoke/artifacts).
 *
 * It also runs the main window's frame checks (windows-main-window-smoke.ts):
 * a real window built with mainWindowChrome("win32", …) dragged, resized,
 * minimised, maximised and restored with SendInput, and Alt pressed.
 *
 * The target window is a WinForms form in its own PowerShell process: a real
 * app in front, which the HUD must never take focus from and which must get
 * every click outside the HUD's buttons. Each check has a negative twin that
 * shows the harness can see the failure it checks for.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import * as electron from "electron";
import type { NotchHudState } from "../src/shared/types/notch";
import {
  HUD_CARD_WIDTH,
  HUD_TOP_GAP,
  HUD_WINDOW_WIDTH,
} from "../src/shared/windows-hud";
import { setMainLanguage } from "../src/main/i18n";
import { loadKoffi } from "../src/main/services/dictation/load-koffi";
import { NotchService } from "../src/main/services/notch/notch-service";
import { WindowsHud } from "../src/main/services/notch/windows-hud";
import {
  createElectronHudDeps,
  HUD_ORIGIN,
  HUD_PAGE_FILE,
  HUD_PARTITION,
  HUD_PRELOAD_FILE,
  type HudAssets,
} from "../src/main/services/notch/windows-hud-electron";
import type { NotchJobsMessage } from "../src/main/services/voice/agent-jobs-service";
import { DEFAULT_DICTATION_SHORTCUT } from "../src/shared/dictation-shortcut";
import { WINDOWS_FLOW_ACCELERATOR } from "../src/shared/flow-shortcut";
import {
  encodeKeyboardInputs,
  inputLayoutForArch,
  VK,
} from "../src/main/services/dictation/win-input";
import { loadWinUser32 } from "../src/main/services/dictation/win-user32";
import { WindowsVoiceKeys } from "../src/main/services/dictation/windows-voice-keys";
import { createWindowsVoiceKeysDeps } from "../src/main/services/dictation/windows-voice-keys-electron";
import { runMainWindowSteps } from "./windows-main-window-smoke";

type Status = "PASS" | "FAIL" | "SKIPPED";

interface StepResult {
  name: string;
  status: Status;
  detail: string;
}

class Skip extends Error {}

const argValue = (name: string, fallback: string): string => {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1]
    ? process.argv[index + 1]
    : fallback;
};

const ROOT = process.cwd();
const OUT_DIR = path.resolve(
  argValue("--out", "out/windows-hud-smoke/artifacts")
);
const BUILD_DIR = path.resolve(argValue("--build", ".vite"));
const RESULTS_FILE = path.join(OUT_DIR, "results.json");
const requireInteractive = process.argv.includes("--require-interactive");

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function skip(reason: string): never {
  throw new Skip(reason);
}

async function waitFor(
  predicate: () => boolean | Promise<boolean>,
  timeoutMs: number,
  everyMs = 20
) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await sleep(everyMs);
  }
  return predicate();
}

// ---------------------------------------------------------------------------
// Launcher (plain Node)

function table(results: StepResult[]): string {
  return [
    "| Step | Result | Detail |",
    "| --- | --- | --- |",
    ...results.map(
      (r) =>
        `| ${r.name} | ${r.status} | ${r.detail.replace(/\|/g, "\\|").replace(/\n/g, " ")} |`
    ),
  ].join("\n");
}

async function runLauncher(): Promise<never> {
  // Under Node, require("electron") is the path to the binary.
  const electronBinary = electron as unknown as string | { default?: string };
  const binary =
    typeof electronBinary === "string"
      ? electronBinary
      : String(electronBinary.default);
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const script = process.argv[1];
  const args = [script, "--harness", "--out", OUT_DIR, "--build", BUILD_DIR];
  console.log(`[launcher] ${binary} ${args.join(" ")}`);
  // The switch unset, as a user's machine has it: the HUD is on by default.
  const env: Record<string, string | undefined> = {
    ...process.env,
    ELECTRON_ENABLE_LOGGING: "1",
  };
  delete env.COLLABUTE_WINDOWS_HUD;
  const child = spawn(binary, args, { cwd: ROOT, stdio: "inherit", env });
  const timeout = setTimeout(() => child.kill(), 12 * 60_000);
  const code = await new Promise<number | null>((resolve) =>
    child.on("exit", resolve)
  );
  clearTimeout(timeout);

  let results: StepResult[] = [];
  if (existsSync(RESULTS_FILE)) {
    results = (
      JSON.parse(readFileSync(RESULTS_FILE, "utf8")) as { steps: StepResult[] }
    ).steps;
  } else {
    results = [
      {
        name: "harness",
        status: "FAIL",
        detail: `Electron exited ${code} without writing results`,
      },
    ];
  }
  const lines = table(results);
  console.log(`\n${lines}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Windows voice HUD smoke (${process.arch})\n\n${lines}\n\n`
    );
  }
  const skipped = results.filter((r) => r.status === "SKIPPED");
  if (requireInteractive && skipped.length) {
    console.error(
      `\n--require-interactive: ${skipped.length} step(s) were SKIPPED, which fails this run: ${skipped.map((r) => r.name).join("; ")}`
    );
    process.exit(1);
  }
  const failed = results.some((r) => r.status === "FAIL") || code !== 0;
  process.exit(failed ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Packaged app (plain Node): the real Collabute.exe from electron-builder

/** Must match scripts/windows-hud-packaged-probe.ts. */
const HUD_PROBE_MARKER = "collabute-hud-packaged-probe-v1";

interface PackagedReport {
  marker: string;
  ok: boolean;
  error?: string;
  isPackaged: boolean;
  appPath: string;
  assets?: HudAssets;
  preloadExists?: boolean;
  available: boolean;
  windows: number;
  hudUrl?: string;
  ownSession?: boolean;
  card?: { width: number; height: number; shape: string; text: string } | null;
  views?: number;
  darkPixels?: number;
  brightPixels?: number;
}

async function runPackagedExe(
  exe: string,
  hudSwitch: string | undefined
): Promise<PackagedReport> {
  const out = path.join(
    OUT_DIR,
    `packaged-${hudSwitch ?? "unset"}-${Date.now()}.json`
  );
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== "ELECTRON_RUN_AS_NODE") env[key] = value;
  }
  delete env.COLLABUTE_WINDOWS_HUD;
  if (hudSwitch !== undefined) env.COLLABUTE_WINDOWS_HUD = hudSwitch;
  env.COLLABUTE_HUD_PROBE_OUT = out;
  env.ELECTRON_ENABLE_LOGGING = "1";
  const child = spawn(exe, [], { env, stdio: "inherit" });
  const timer = setTimeout(() => child.kill(), 90_000);
  const code = await new Promise<number | null>((resolve) =>
    child.on("exit", resolve)
  );
  clearTimeout(timer);
  check(existsSync(out), `the packaged app exited ${code} without a report`);
  const report = JSON.parse(readFileSync(out, "utf8")) as PackagedReport;
  check(report.marker === HUD_PROBE_MARKER, "the report isn't the HUD probe's");
  check(report.ok, `the probe failed: ${report.error}`);
  return report;
}

async function runPackaged(): Promise<never> {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const dir = path.resolve(argValue("--packaged", "out/release/win-unpacked"));
  const exe = path.join(dir, "Collabute.exe");
  const asar = path.join(dir, "resources", "app.asar");

  if (process.platform !== "win32") {
    await step("packaged app", () =>
      skip(`needs Windows, this is ${process.platform}`)
    );
  } else {
    await step(
      "packaged: the HUD probe and the real HUD build are in app.asar",
      () => {
        check(existsSync(exe), `missing ${exe}`);
        check(existsSync(asar), `missing ${asar}`);
        const bytes = readFileSync(asar);
        check(
          bytes.includes(HUD_PROBE_MARKER),
          "app.asar's entry isn't the HUD probe"
        );
        // The asar header: a pickled JSON tree of every file, after 16 bytes.
        type AsarDir = { files?: Record<string, AsarDir> };
        const header = JSON.parse(
          bytes.subarray(16, 16 + bytes.readUInt32LE(12)).toString("utf8")
        ) as AsarDir;
        const dir = (...parts: string[]): AsarDir | undefined =>
          parts.reduce<AsarDir | undefined>(
            (node, part) => node?.files?.[part],
            header
          );
        const build = dir("app-build", "build");
        const page = dir("app-build", "renderer", "main_window");
        const assetsDir = dir("app-build", "renderer", "main_window", "assets");
        check(
          build?.files?.["index.js"],
          "app.asar has no app-build/build/index.js"
        );
        check(
          build?.files?.[HUD_PRELOAD_FILE],
          `app.asar has no app-build/build/${HUD_PRELOAD_FILE}`
        );
        check(
          page?.files?.[HUD_PAGE_FILE],
          `app.asar has no app-build/renderer/main_window/${HUD_PAGE_FILE}`
        );
        const hudAssets = Object.keys(assetsDir?.files ?? {}).filter((name) =>
          /^hud-[\w-]+\.(?:js|css)$/.test(name)
        );
        check(
          hudAssets.some((name) => name.endsWith(".js")) &&
            hudAssets.some((name) => name.endsWith(".css")),
          `app.asar's HUD assets: ${hudAssets.join(", ") || "none"}`
        );
        return `${exe}; app.asar has the probe entry, app-build/build/${HUD_PRELOAD_FILE}, app-build/renderer/main_window/${HUD_PAGE_FILE} and ${hudAssets.join(", ")}`;
      }
    );

    await step(
      "packaged: with the switch unset (the default) the HUD loads from app.asar and renders",
      async () => {
        const report = await runPackagedExe(exe, undefined);
        const assets = report.assets;
        check(report.isPackaged, "app.isPackaged is false");
        check(
          /app\.asar$/.test(report.appPath),
          `app.getAppPath() is ${report.appPath}`
        );
        check(assets, "no default assets reported");
        check(
          assets.pageUrl === `${HUD_ORIGIN}/${HUD_PAGE_FILE}`,
          `the default page is ${assets.pageUrl}`
        );
        for (const [label, file] of [
          ["preload", assets.preloadPath],
          ["renderer", assets.rendererDir ?? ""],
        ] as const) {
          check(
            file.includes(`app.asar${path.sep}app-build${path.sep}`),
            `the default ${label} path isn't in app.asar/app-build: ${file}`
          );
        }
        check(report.preloadExists, `${assets.preloadPath} isn't there`);
        check(report.available, "isAvailable() is false");
        check(
          report.hudUrl === `${HUD_ORIGIN}/${HUD_PAGE_FILE}`,
          `the HUD window shows ${String(report.hudUrl)}`
        );
        check(report.ownSession, "the HUD page isn't in its own session");
        check(
          report.card?.shape === "card" &&
            Math.abs(report.card.width - HUD_CARD_WIDTH) < 2,
          `the card is ${JSON.stringify(report.card)}`
        );
        check((report.views ?? 0) > 0, "the page drew no view");
        check(
          (report.darkPixels ?? 0) > 20_000 && (report.brightPixels ?? 0) > 200,
          `the captured HUD has ${String(report.darkPixels)} card and ${String(report.brightPixels)} bright pixels`
        );
        return `isAvailable() true; ${report.hudUrl} in the HUD session; preload ${assets.preloadPath}; card ${report.card?.shape} ${Math.round(report.card?.width ?? 0)}×${Math.round(report.card?.height ?? 0)} "${report.card?.text.replace(/\s+/g, " ").slice(0, 40)}"; capture ${String(report.darkPixels)} card / ${String(report.brightPixels)} bright pixels`;
      }
    );

    await step(
      "packaged: with COLLABUTE_WINDOWS_HUD=0 the HUD stays off (the negative)",
      async () => {
        const report = await runPackagedExe(exe, "0");
        check(!report.available, "isAvailable() is true with the switch at 0");
        check(report.windows === 0, `${report.windows} window(s) were made`);
        return "isAvailable() false, 0 windows";
      }
    );
  }

  const lines = table(results);
  console.log(`\n${lines}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Windows voice HUD, packaged app (${process.arch})\n\n${lines}\n\n`
    );
  }
  const skipped = results.filter((r) => r.status === "SKIPPED");
  if (requireInteractive && skipped.length) {
    console.error(
      `\n--require-interactive: ${skipped.length} step(s) were SKIPPED, which fails this run`
    );
    process.exit(1);
  }
  process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Win32 through Koffi (the same Koffi the app loads)

interface Win {
  foreground(): bigint;
  focus(hwnd: bigint): Promise<boolean>;
  cursorTo(x: number, y: number): void;
  buttonDown(): void;
  buttonUp(): void;
  pidOf(hwnd: bigint): number;
}

function loadWin(): Win {
  const koffi = loadKoffi();
  if (!koffi) throw new Error("koffi did not load");
  const user32 = koffi.load("user32.dll");
  const GetForegroundWindow = user32.func(
    "intptr __stdcall GetForegroundWindow()"
  );
  const SetForegroundWindow = user32.func(
    "int __stdcall SetForegroundWindow(intptr hWnd)"
  );
  const BringWindowToTop = user32.func(
    "int __stdcall BringWindowToTop(intptr hWnd)"
  );
  const ShowWindow = user32.func(
    "int __stdcall ShowWindow(intptr hWnd, int nCmdShow)"
  );
  const SetCursorPos = user32.func("int __stdcall SetCursorPos(int X, int Y)");
  const GetSystemMetrics = user32.func(
    "int __stdcall GetSystemMetrics(int nIndex)"
  );
  const mouseEvent = user32.func(
    "void __stdcall mouse_event(uint32 dwFlags, int32 dx, int32 dy, uint32 dwData, uintptr dwExtraInfo)"
  );
  const keybdEvent = user32.func(
    "void __stdcall keybd_event(uint8 bVk, uint8 bScan, uint32 dwFlags, uintptr dwExtraInfo)"
  );
  const GetWindowThreadProcessId = user32.func(
    "uint32 __stdcall GetWindowThreadProcessId(intptr hWnd, _Out_ uint32 *lpdwProcessId)"
  );
  const VK_F24 = 0x87;
  const KEYUP = 0x2;
  const MOVE = 0x1;
  const ABSOLUTE = 0x8000;
  const LEFTDOWN = 0x2;
  const LEFTUP = 0x4;
  const foreground = () => BigInt(GetForegroundWindow() as number | bigint);
  return {
    foreground,
    async focus(hwnd) {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        // A key from this process lets it hand the foreground over.
        keybdEvent(VK_F24, 0, 0, 0);
        keybdEvent(VK_F24, 0, KEYUP, 0);
        ShowWindow(hwnd, 5);
        BringWindowToTop(hwnd);
        SetForegroundWindow(hwnd);
        await sleep(100);
        if (foreground() === hwnd) return true;
      }
      return false;
    },
    cursorTo(x, y) {
      SetCursorPos(x, y);
      // Injected, absolute: what the HUD's forwarded mouse hook sees.
      const width = Number(GetSystemMetrics(0));
      const height = Number(GetSystemMetrics(1));
      mouseEvent(
        MOVE | ABSOLUTE,
        Math.round((x * 65535) / Math.max(1, width - 1)),
        Math.round((y * 65535) / Math.max(1, height - 1)),
        0,
        0
      );
    },
    buttonDown: () => mouseEvent(LEFTDOWN, 0, 0, 0, 0),
    buttonUp: () => mouseEvent(LEFTUP, 0, 0, 0, 0),
    pidOf(hwnd) {
      const pid = [0];
      GetWindowThreadProcessId(hwnd, pid);
      return Number(pid[0]);
    },
  };
}

// ---------------------------------------------------------------------------
// The target window: a WinForms form in its own process

const FORM_SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Collabute HUD smoke target'
$form.FormBorderStyle = 'None'
$form.StartPosition = 'Manual'
$form.ShowInTaskbar = $true
$form.Bounds = $area
$form.BackColor = [System.Drawing.ColorTranslator]::FromHtml($env:SMOKE_BG)
$box = New-Object System.Windows.Forms.TextBox
$box.Width = 320
$box.Location = New-Object System.Drawing.Point(24, ($area.Height - 64))
$form.Controls.Add($box)
$form.Add_MouseDown({ param($s, $e) [Console]::Out.WriteLine("click $($e.X) $($e.Y)"); [Console]::Out.Flush() })
$form.Add_Shown({ $form.Activate(); $box.Focus() | Out-Null; [Console]::Out.WriteLine("hwnd $($form.Handle.ToInt64())"); [Console]::Out.Flush() })
[System.Windows.Forms.Application]::Run($form)
`;

interface Target {
  hwnd: bigint;
  pid: number;
  clicks: { x: number; y: number }[];
  close(): void;
}

async function openTarget(background: string): Promise<Target> {
  const encoded = Buffer.from(FORM_SCRIPT, "utf16le").toString("base64");
  const child: ChildProcessWithoutNullStreams = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-STA",
      "-ExecutionPolicy",
      "Bypass",
      "-EncodedCommand",
      encoded,
    ],
    { env: { ...process.env, SMOKE_BG: background } }
  );
  const clicks: { x: number; y: number }[] = [];
  let hwnd: bigint | null = null;
  let buffer = "";
  child.stdout.on("data", (chunk: Buffer) => {
    buffer += chunk.toString();
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      const handle = /^hwnd (\d+)$/.exec(line);
      if (handle) hwnd = BigInt(handle[1]);
      const click = /^click (-?\d+) (-?\d+)$/.exec(line);
      if (click) clicks.push({ x: Number(click[1]), y: Number(click[2]) });
      newline = buffer.indexOf("\n");
    }
  });
  child.stderr.on("data", (chunk: Buffer) =>
    console.warn(`[target] ${chunk.toString().trim()}`)
  );
  const shown = await waitFor(() => hwnd !== null, 20_000, 50);
  if (!shown || hwnd === null) {
    child.kill();
    throw new Error("the WinForms target window never showed");
  }
  return { hwnd, pid: child.pid ?? 0, clicks, close: () => child.kill() };
}

// ---------------------------------------------------------------------------
// Pixels

interface Capture {
  bitmap: Buffer;
  width: number;
  height: number;
  /** Image pixels per DIP. */
  sx: number;
  sy: number;
  image: Electron.NativeImage;
  display: Electron.Display;
}

async function captureDisplay(display: Electron.Display): Promise<Capture> {
  const width = Math.round(display.size.width * display.scaleFactor);
  const height = Math.round(display.size.height * display.scaleFactor);
  const sources = await electron.desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width, height },
  });
  const source =
    sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  check(source, "desktopCapturer found no screen");
  const image = source.thumbnail;
  const size = image.getSize();
  check(size.width > 0 && size.height > 0, "the screen capture is empty");
  return {
    bitmap: image.toBitmap(),
    width: size.width,
    height: size.height,
    sx: size.width / display.size.width,
    sy: size.height / display.size.height,
    image,
    display,
  };
}

interface CardPixels {
  found: boolean;
  bbox?: { x: number; y: number; width: number; height: number };
  /** Share of the card's inside that is the card's black. */
  darkRatio: number;
  /** Bright or coloured pixels inside the card: text, icons, buttons, glow. */
  ink: number;
  /** Anything visibly lighter than the card's black, dimmed content included. */
  faint: number;
}

/** Finds the black card in a region of the capture (image pixels, BGRA). */
function findCard(
  capture: Capture,
  region: { x: number; y: number; width: number; height: number }
): CardPixels {
  const DARK = 14;
  const { bitmap, width } = capture;
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const x1 = Math.min(capture.width, Math.ceil(region.x + region.width));
  const y1 = Math.min(capture.height, Math.ceil(region.y + region.height));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  let dark = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 4;
      if (Math.max(bitmap[i], bitmap[i + 1], bitmap[i + 2]) <= DARK) {
        dark += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (dark < 400) return { found: false, darkRatio: 0, ink: 0, faint: 0 };
  let inside = 0;
  let darkInside = 0;
  let ink = 0;
  let faint = 0;
  for (let y = minY + 3; y <= maxY - 3; y += 1) {
    for (let x = minX + 3; x <= maxX - 3; x += 1) {
      const i = (y * width + x) * 4;
      const b = bitmap[i];
      const g = bitmap[i + 1];
      const r = bitmap[i + 2];
      const high = Math.max(r, g, b);
      const low = Math.min(r, g, b);
      inside += 1;
      if (high <= DARK) darkInside += 1;
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luminance >= 140 || high - low >= 70) ink += 1;
      if (luminance >= 55 || high - low >= 40) faint += 1;
    }
  }
  return {
    found: true,
    bbox: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    darkRatio: inside ? darkInside / inside : 0,
    ink,
    faint,
  };
}

// ---------------------------------------------------------------------------
// Harness (inside Electron)

const results: StepResult[] = [];
const report: Record<string, unknown> = {};

async function step(
  name: string,
  run: () => Promise<string> | string
): Promise<Status> {
  let result: StepResult;
  try {
    result = { name, status: "PASS", detail: await run() };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    result = {
      name,
      status: error instanceof Skip ? "SKIPPED" : "FAIL",
      detail: message,
    };
  }
  results.push(result);
  console.log(`[${result.status}] ${name}: ${result.detail}`);
  writeResults();
  return result.status;
}

function writeResults(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    RESULTS_FILE,
    JSON.stringify({ steps: results, report }, null, 2)
  );
}

const RENDERER_DIR = () => path.join(BUILD_DIR, "renderer", "main_window");

/** The built page and preload, served by the HUD's own session handler. */
function hudAssets(): HudAssets {
  return {
    pageUrl: `${HUD_ORIGIN}/${HUD_PAGE_FILE}`,
    preloadPath: path.join(BUILD_DIR, "build", HUD_PRELOAD_FILE),
    rendererDir: RENDERER_DIR(),
  };
}

function hudBrowserWindow(): Electron.BrowserWindow | null {
  return (
    electron.BrowserWindow.getAllWindows().find(
      (window) =>
        !window.isDestroyed() &&
        window.webContents.getURL().endsWith(HUD_PAGE_FILE)
    ) ?? null
  );
}

async function inHud<T>(code: string): Promise<T> {
  const window = hudBrowserWindow();
  check(window, "no HUD window");
  return (await window.webContents.executeJavaScript(code, true)) as T;
}

interface DomCard {
  x: number;
  y: number;
  width: number;
  height: number;
  shape: string;
  dir: string;
  text: string;
}

const readCard = () =>
  inHud<DomCard | null>(`(() => {
    const card = document.querySelector('.card');
    if (!card) return null;
    const r = card.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, shape: card.dataset.shape || '',
      dir: document.getElementById('hud').dir, text: card.innerText.slice(0, 200) };
  })()`);

const JOBS: NotchJobsMessage = {
  running: 2,
  progress: 0.45,
  items: [
    {
      id: "j1",
      title: "Reply to the Acme thread",
      status: "needs_you",
      detail: "Send the draft to Dana?",
    },
    {
      id: "j2",
      title: "Book flights to Lisbon",
      status: "running",
      detail: "Comparing fares",
      progress: 0.6,
      watchable: true,
    },
    { id: "j3", title: "Summarise the board deck", status: "queued" },
    {
      id: "j4",
      title: "Clean up the CRM",
      status: "done",
      detail: "42 contacts merged",
    },
    {
      id: "j5",
      title: "Export Q3 numbers",
      status: "failed",
      detail: "The sheet is locked",
    },
    { id: "j6", title: "Old request", status: "cancelled" },
  ],
};

interface Scenario {
  name: string;
  /** States set in order; the last one is captured. */
  states: NotchHudState[];
  tray?: boolean;
  language?: "en" | "ar";
}

const SCENARIOS: Scenario[] = [
  { name: "dictating", states: [{ kind: "dictating" }] },
  {
    name: "dictating-caption",
    states: [
      {
        kind: "dictating",
        caption:
          "…so the quarterly numbers look good and we should ship it on Friday",
      },
    ],
  },
  { name: "finishing", states: [{ kind: "finishing" }] },
  {
    name: "finishing-caption",
    states: [{ kind: "finishing", caption: "ship it on Friday" }],
  },
  { name: "listening-empty", states: [{ kind: "agentListening" }] },
  {
    name: "listening",
    states: [
      {
        kind: "agentListening",
        transcript:
          "Find a time with Dana next week and send her the deck from Monday's review",
      },
    ],
  },
  {
    name: "working",
    states: [
      { kind: "agentListening", transcript: "Plan my trip to Lisbon" },
      {
        kind: "working",
        status: "Checking your calendar",
        actions: [{ id: "stop", label: "Stop" }],
      },
      {
        kind: "working",
        status: "Comparing flights",
        actions: [{ id: "stop", label: "Stop" }],
      },
      {
        kind: "working",
        status: "Holding a hotel",
        actions: [{ id: "stop", label: "Stop" }],
      },
    ],
  },
  {
    name: "speaking",
    states: [
      {
        kind: "speaking",
        title: "Send the deck to Dana?",
        detail:
          "She asked for it this morning. I'll attach the Monday version.",
        actions: [
          { id: "stop", label: "Stop" },
          { id: "cancel", label: "Not now", style: "secondary" },
          { id: "confirm", label: "Send", style: "primary" },
        ],
      },
    ],
  },
  {
    name: "notice-info",
    states: [
      {
        kind: "notice",
        title: "Flow is offline",
        detail: "Check your connection.",
        tone: "info",
      },
    ],
  },
  {
    name: "notice-success",
    states: [{ kind: "notice", title: "Sent to Dana", tone: "success" }],
  },
  {
    name: "notice-error",
    states: [
      {
        kind: "notice",
        title: "Couldn't reach Gmail",
        detail: "Reconnect it in Settings.",
        tone: "error",
        actions: [{ id: "connect", label: "Reconnect", style: "primary" }],
      },
    ],
  },
  { name: "job-tray", states: [{ kind: "idle" }], tray: true },
  {
    name: "notice-rtl",
    language: "ar",
    states: [
      {
        kind: "notice",
        title: "تم الإرسال إلى دانة",
        detail: "أرفقتُ نسخة الاثنين.",
        tone: "success",
      },
    ],
  },
  {
    name: "job-tray-rtl",
    language: "ar",
    states: [{ kind: "idle" }],
    tray: true,
  },
];

interface Harness {
  service: NotchService;
  hud: WindowsHud;
  win: Win;
  actions: string[];
}

function primaryDisplay(): Electron.Display {
  return electron.screen.getPrimaryDisplay();
}

function toPhysical(point: { x: number; y: number }): { x: number; y: number } {
  return electron.screen.dipToScreenPoint(point);
}

/** Expected card rect (DIP) for a view width. */
function expectedCard(width: number): { left: number; top: number } {
  const window = hudBrowserWindow();
  check(window, "no HUD window");
  const bounds = window.getBounds();
  return {
    left: bounds.x + (HUD_WINDOW_WIDTH - width) / 2,
    top: bounds.y + HUD_TOP_GAP,
  };
}

async function show(h: Harness, scenario: Scenario): Promise<void> {
  setMainLanguage(scenario.language ?? "en");
  if (scenario.tray) {
    h.service.setState({ kind: "idle" });
    h.service.setJobs(JOBS);
    if (!h.hud.isTrayOpen()) h.service.toggleJobs();
  } else {
    h.service.setJobs({ running: 0, progress: 0, items: [] });
    for (const state of scenario.states) {
      h.service.setState(state);
      await sleep(120);
    }
  }
  await settle(h);
}

/** Waits for the window, the page and the card's spring to come to rest. */
async function settle(h: Harness): Promise<void> {
  const view = h.hud.currentView();
  const shown = await waitFor(
    () => hudBrowserWindow()?.isVisible() === true,
    10_000,
    50
  );
  check(shown, `the HUD window didn't show for a ${view.shape} view`);
  let last = "";
  const stable = await waitFor(
    async () => {
      const card = await readCard();
      const key = card
        ? `${card.shape}:${card.width.toFixed(1)}x${card.height.toFixed(1)}`
        : "";
      const done =
        !!card &&
        card.shape === view.shape &&
        Math.abs(card.width - view.width) < 0.5 &&
        key === last;
      last = key;
      return done;
    },
    5_000,
    150
  );
  check(stable, `the card didn't settle at ${view.width}px (last ${last})`);
  await sleep(250);
}

/** Captures and checks the card for the view on screen; returns a summary. */
async function checkRender(name: string, background: string): Promise<string> {
  const card = await readCard();
  check(card, "no card in the page");
  const display = primaryDisplay();
  const capture = await captureDisplay(display);
  const window = hudBrowserWindow();
  check(window, "no HUD window");
  const bounds = window.getBounds();
  const region = {
    x: (bounds.x - display.bounds.x - 20) * capture.sx,
    y: (bounds.y - display.bounds.y) * capture.sy,
    width: (bounds.width + 40) * capture.sx,
    height: (bounds.height + 20) * capture.sy,
  };
  const crop = capture.image.crop({
    x: Math.max(0, Math.round(region.x)),
    y: Math.max(0, Math.round(region.y)),
    width: Math.min(
      capture.width - Math.max(0, Math.round(region.x)),
      Math.round(region.width)
    ),
    height: Math.min(
      capture.height - Math.max(0, Math.round(region.y)),
      Math.round(region.height)
    ),
  });
  mkdirSync(path.join(OUT_DIR, "screens"), { recursive: true });
  writeFileSync(
    path.join(OUT_DIR, "screens", `${name}-${background}.png`),
    crop.toPNG()
  );

  const pixels = findCard(capture, region);
  check(pixels.found && pixels.bbox, "blank: no card pixels on screen");
  const expected = expectedCard(card.width);
  const tolerance = 4;
  const want = {
    x: (expected.left - display.bounds.x) * capture.sx,
    y: (expected.top - display.bounds.y) * capture.sy,
    width: card.width * capture.sx,
    height: card.height * capture.sy,
  };
  const got = pixels.bbox;
  const off = (a: number, b: number) => Math.abs(a - b) > tolerance;
  check(
    !off(got.x, want.x) &&
      !off(got.y, want.y) &&
      !off(got.width, want.width) &&
      !off(got.height, want.height),
    `card at ${JSON.stringify(got)}, expected ${JSON.stringify(want)} (±${tolerance}px)`
  );
  check(
    pixels.darkRatio >= 0.4,
    `the card is only ${(pixels.darkRatio * 100).toFixed(0)}% black`
  );
  // Cards carry bright text; the capsule and caption can be all dimmed
  // (finishing), so there any visible content counts.
  const content =
    card.shape === "card"
      ? { count: pixels.ink, min: 60, kind: "bright" }
      : {
          count: pixels.faint,
          min: card.shape === "capsule" ? 12 : 60,
          kind: "visible",
        };
  check(
    content.count >= content.min,
    `blank: ${content.count} ${content.kind} content pixels in the card (want ≥ ${content.min})`
  );
  // Position by spec: centred on the work area, 8px below its top.
  const workArea = display.workArea;
  const centre = expected.left + card.width / 2;
  check(
    Math.abs(centre - (workArea.x + workArea.width / 2)) <= 1,
    `card centre ${centre} isn't the work area's`
  );
  check(
    Math.abs(expected.top - (workArea.y + HUD_TOP_GAP)) <= 1,
    `card top ${expected.top} isn't ${workArea.y + HUD_TOP_GAP}`
  );
  return `${card.shape} ${Math.round(card.width)}×${Math.round(card.height)} at (${Math.round(expected.left)},${expected.top}), ink ${pixels.ink}/${pixels.faint}, ${card.dir}`;
}

async function runHarness(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  report.platform = `${process.platform} ${process.arch}, Electron ${process.versions.electron}`;
  const display = primaryDisplay();
  report.display = {
    bounds: display.bounds,
    workArea: display.workArea,
    scaleFactor: display.scaleFactor,
  };
  writeResults();

  if (process.platform !== "win32") {
    await step("platform", () =>
      skip(`needs Windows, this is ${process.platform}`)
    );
    return;
  }

  await step("built HUD page and preload are there", () => {
    const assets = hudAssets();
    check(
      existsSync(assets.preloadPath),
      `missing ${assets.preloadPath}; run bun run build:release`
    );
    const page = path.join(RENDERER_DIR(), HUD_PAGE_FILE);
    check(existsSync(page), `missing ${page}`);
    const preload = readFileSync(assets.preloadPath, "utf8");
    check(
      /require\("electron"\)/.test(preload),
      "the preload doesn't load electron"
    );
    check(
      !/require\("(?!electron")/.test(preload),
      "the sandboxed preload requires something besides electron"
    );
    return `${assets.preloadPath}, ${page}`;
  });

  await step(
    "switch off: no window, isAvailable() false (=0 and =off)",
    async () => {
      const zero = await runChild("--child-switch", {
        COLLABUTE_WINDOWS_HUD: "0",
      });
      const off = await runChild("--child-switch", {
        COLLABUTE_WINDOWS_HUD: "off",
      });
      for (const [label, result] of [
        ["=0", zero],
        ["=off", off],
      ] as const) {
        check(
          result.available === false,
          `${label}: isAvailable() is ${String(result.available)}`
        );
        check(
          result.windows === 0,
          `${label}: ${String(result.windows)} window(s) were made`
        );
        check(result.hud === false, `${label}: the HUD backend was created`);
        check(
          result.ax === "HELPER_UNAVAILABLE",
          `${label}: ax() answered ${String(result.ax)}`
        );
      }
      return `=0 and =off: isAvailable() false, 0 windows, ax() ${String(zero.ax)}`;
    }
  );

  await step(
    "default on (the negative): unset and =1 make a window",
    async () => {
      const unset = await runChild("--child-switch", {
        COLLABUTE_WINDOWS_HUD: undefined,
      });
      const one = await runChild("--child-switch", {
        COLLABUTE_WINDOWS_HUD: "1",
      });
      for (const [label, result] of [
        ["unset", unset],
        ["=1", one],
      ] as const) {
        check(
          result.available === true,
          `${label}: isAvailable() is ${String(result.available)}`
        );
        check(
          typeof result.windows === "number" && result.windows > 0,
          `${label}: the probe counted ${String(result.windows)} windows`
        );
        check(result.hud === true, `${label}: no HUD backend`);
      }
      return `unset: ${String(unset.windows)} window(s), =1: ${String(one.windows)} window(s), isAvailable() true`;
    }
  );

  await step(
    "a page that doesn't load turns the HUD off; one that never says it's ready is retried",
    async () => {
      const lines: string[] = [];
      for (const which of Object.keys(BROKEN_CASES) as BrokenCase[]) {
        const result = await runChild("--child-broken", {
          COLLABUTE_WINDOWS_HUD: "1",
          HUD_BROKEN_CASE: which,
        });
        const why = (result.logs ?? []).join(" / ") || "nothing logged";
        if (which === "working") {
          // The control: the harness can tell a working page from a broken one.
          check(
            result.available === true && (result.windows ?? 0) > 0,
            `the working page turned the HUD off: ${why}`
          );
          lines.push(
            `working page: still on, ${String(result.windows)} window`
          );
          continue;
        }
        check(
          result.available === false,
          `${which}: isAvailable() is still ${String(result.available)} (${why})`
        );
        check(
          result.windows === 0,
          `${which}: ${String(result.windows)} window(s) left behind`
        );
        const expected = {
          "preload throws": /preload .* threw/,
          "page can't load": /collabute-hud-missing:/,
          "page never ready": /never said it was ready/,
        }[which];
        check(
          expected.test(why),
          `${which}: off, but for another reason: ${why}`
        );
        if (which === "page never ready") {
          // A stall may pass: after a wait the HUD tries a new window.
          check(
            result.backOnAfterMs !== null && result.backOnAfterMs !== undefined,
            `${which}: the HUD never came back on (${why})`
          );
          check(
            (result.windowsAfterRetry ?? 0) > 0,
            `${which}: no new window after the retry`
          );
          check(
            /trying a new window/.test(why),
            `${which}: no retry was logged: ${why}`
          );
          lines.push(
            `${which}: off after ${String(result.offAfterMs)} ms, back with a new window after ${String(result.backOnAfterMs)} ms (${why})`
          );
          continue;
        }
        // A page that can't load stays off: no retry, no window.
        check(
          result.backOnAfterMs === null,
          `${which}: came back on after ${String(result.backOnAfterMs)} ms`
        );
        check(
          result.windowsAfterRetry === 0,
          `${which}: ${String(result.windowsAfterRetry)} window(s) made later`
        );
        lines.push(
          `${which}: off after ${String(result.offAfterMs)} ms and stayed off (${why})`
        );
      }
      return lines.join("; ");
    }
  );

  let win: Win;
  try {
    win = loadWin();
  } catch (error) {
    await step("Win32 through Koffi", () => {
      throw error;
    });
    return;
  }

  const actions: string[] = [];
  const service = new NotchService({
    createWindowsHud: () => new WindowsHud(createElectronHudDeps(hudAssets())),
  });
  service.onAction((id) => actions.push(id));
  const hud = service.windowsHudForTesting();
  if (!hud) {
    await step("HUD backend", () => {
      throw new Error(
        "no Windows HUD backend with the switch unset (default on)"
      );
    });
    return;
  }
  const h: Harness = { service, hud, win, actions };
  await step("isAvailable() with the switch unset (default on)", () => {
    check(service.isAvailable(), "isAvailable() is false");
    return "true";
  });

  // Wake on the primary display: the pointer is what picks it.
  const centre = toPhysical({
    x: display.bounds.x + display.bounds.width / 2,
    y: display.bounds.y + display.bounds.height / 2,
  });
  win.cursorTo(centre.x, centre.y);

  for (const background of ["light", "dark"] as const) {
    let target: Target | null = null;
    const focused = await step(
      `target window in front (${background})`,
      async () => {
        target = await openTarget(
          background === "light" ? "#F3F3F3" : "#202020"
        );
        const ok = await win.focus(target.hwnd);
        if (!ok)
          skip(
            `SetForegroundWindow was refused (foreground is ${win.foreground()}); no interactive desktop?`
          );
        return `WinForms window ${target.hwnd} (pid ${target.pid}) is the foreground window`;
      }
    );
    if (focused !== "PASS" || !target) {
      (target as Target | null)?.close();
      continue;
    }
    const front: Target = target;
    win.cursorTo(centre.x, centre.y);

    for (const scenario of SCENARIOS) {
      await step(`renders ${scenario.name} (${background})`, async () => {
        await show(h, scenario);
        const summary = await checkRender(scenario.name, background);
        check(
          win.foreground() === front.hwnd,
          "the target lost the foreground"
        );
        return summary;
      });
    }
    setMainLanguage("en");
    service.setState({ kind: "idle" });
    service.setJobs({ running: 0, progress: 0, items: [] });
    if (hud.isTrayOpen()) service.toggleJobs();
    await sleep(400);

    if (background === "light") {
      await runInteractionSteps(h, front, centre);
    }
    front.close();
    await sleep(500);
  }

  await runSessionStep();
  await runFlowChordStep();
  // The app's main window frame on Windows (scripts/windows-main-window-smoke.ts).
  await runMainWindowSteps({
    step,
    skip,
    focus: (hwnd) => win.focus(hwnd),
    outDir: OUT_DIR,
  });
  await runPerfStep(h);
  service.stop();
}

async function runInteractionSteps(
  h: Harness,
  front: Target,
  centre: { x: number; y: number }
): Promise<void> {
  const { service, hud, win } = h;

  await step("negative: a blank HUD is caught", async () => {
    service.setState({ kind: "idle" });
    await waitFor(() => hudBrowserWindow()?.isVisible() !== true, 3_000, 50);
    await sleep(200);
    const capture = await captureDisplay(primaryDisplay());
    const bounds = hudBrowserWindow()?.getBounds();
    check(bounds, "no HUD window");
    const region = {
      x: bounds.x * capture.sx,
      y: bounds.y * capture.sy,
      width: bounds.width * capture.sx,
      height: bounds.height * capture.sy,
    };
    const hidden = findCard(capture, region);
    check(!hidden.found, "the card finder found a card on an empty screen");

    await show(h, SCENARIOS.find((s) => s.name === "speaking") as Scenario);
    // Blank: the card is there, nothing is drawn in it.
    await inHud(
      "for (const n of document.querySelectorAll('.inner, .glow')) n.style.visibility = 'hidden'"
    );
    await sleep(200);
    let caught = "";
    try {
      await checkRender("negative-blank-card", "light");
    } catch (error) {
      caught = error instanceof Error ? error.message : String(error);
    }
    await inHud(
      "for (const n of document.querySelectorAll('.inner, .glow')) n.style.visibility = ''"
    );
    check(
      caught.startsWith("blank"),
      caught
        ? `caught, but not as blank: ${caught}`
        : "a card with no content passed the render check"
    );
    return `no card on an empty screen; an empty card failed with "${caught}"`;
  });

  await step(
    "focus stays in the target while the HUD shows, updates and hides",
    async () => {
      check(await win.focus(front.hwnd), "couldn't put the target in front");
      const lost: string[] = [];
      const watch = setInterval(() => {
        const now = win.foreground();
        if (now !== front.hwnd) lost.push(`${now} (pid ${win.pidOf(now)})`);
      }, 4);
      try {
        service.setState({ kind: "idle" });
        await sleep(300);
        for (const scenario of SCENARIOS.filter((s) => !s.language)) {
          await show(h, scenario);
          for (let i = 0; i < 10; i += 1) {
            service.setLevel(Math.random());
            await sleep(50);
          }
        }
        service.setState({ kind: "idle" });
        if (hud.isTrayOpen()) service.toggleJobs();
        await waitFor(
          () => hudBrowserWindow()?.isVisible() !== true,
          3_000,
          50
        );
      } finally {
        clearInterval(watch);
      }
      check(
        lost.length === 0,
        `the foreground moved to ${[...new Set(lost)].slice(0, 3).join(", ")}`
      );
      check(
        win.foreground() === front.hwnd,
        "the target isn't in front at the end"
      );
      return `foreground stayed on ${front.hwnd} through ${SCENARIOS.length} states, levels and hide`;
    }
  );

  /** The centre of an action id's button: physical for the cursor, plus its DIP y. */
  const buttonPoint = async (
    id: string
  ): Promise<{ x: number; y: number; dipY: number }> => {
    const rect = await inHud<{
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>(`(() => {
      const node = document.querySelector('[data-action="${id}"]');
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    })()`);
    check(rect, `no ${id} button on the card`);
    const bounds = hudBrowserWindow()?.getBounds();
    check(bounds, "no HUD window");
    const dip = {
      x: bounds.x + rect.x + rect.width / 2,
      y: bounds.y + rect.y + rect.height / 2,
    };
    return { ...toPhysical(dip), dipY: dip.y };
  };

  /** Moves onto an action id's button and clicks it; returns the foreground changes. */
  const clickAction = async (id: string): Promise<string[]> => {
    const rect = await inHud<{
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>(`(() => {
      const node = document.querySelector('[data-action="${id}"]');
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    })()`);
    check(rect, `no ${id} button on the card`);
    const bounds = hudBrowserWindow()?.getBounds();
    check(bounds, "no HUD window");
    const point = toPhysical({
      x: bounds.x + rect.x + rect.width / 2,
      y: bounds.y + rect.y + rect.height / 2,
    });
    const lost: string[] = [];
    const watch = setInterval(() => {
      if (win.foreground() !== front.hwnd) lost.push(String(win.foreground()));
    }, 4);
    try {
      win.cursorTo(point.x - 6, point.y);
      await sleep(60);
      win.cursorTo(point.x, point.y);
      const hovered = await waitFor(() => hud.hoveredAction() === id, 2_000);
      check(
        hovered,
        `the HUD didn't see the pointer over ${id} (hovered: ${String(hud.hoveredAction())})`
      );
      const before = h.actions.length;
      win.buttonDown();
      await sleep(120);
      win.buttonUp();
      const arrived = await waitFor(() => h.actions.length > before, 2_000);
      check(arrived, `no action came through for ${id}`);
      check(
        h.actions.at(-1) === id,
        `action ${String(h.actions.at(-1))} came through, expected ${id}`
      );
      await sleep(150);
    } finally {
      clearInterval(watch);
    }
    return lost;
  };

  await step(
    "clicking a card button keeps focus and sends its id",
    async () => {
      check(await win.focus(front.hwnd), "couldn't put the target in front");
      await show(h, SCENARIOS.find((s) => s.name === "speaking") as Scenario);
      const clicksBefore = front.clicks.length;
      const lostConfirm = await clickAction("confirm");
      const lostStop = await clickAction("stop");
      check(
        lostConfirm.length === 0 && lostStop.length === 0,
        `the foreground moved to ${[...lostConfirm, ...lostStop][0]}`
      );
      check(
        win.foreground() === front.hwnd,
        "the target isn't in front after the clicks"
      );
      // Negative twin: a click on a button must not reach the window beneath.
      await sleep(300);
      check(
        front.clicks.length === clicksBefore,
        "a click on a HUD button also reached the target window"
      );
      return `confirm and stop came through; foreground stayed on the target; the target saw no click`;
    }
  );

  await step(
    "clicks outside the card's buttons reach the window beneath",
    async () => {
      check(await win.focus(front.hwnd), "couldn't put the target in front");
      await show(h, SCENARIOS.find((s) => s.name === "speaking") as Scenario);
      const card = await readCard();
      const bounds = hudBrowserWindow()?.getBounds();
      check(card && bounds, "no card");
      const points = [
        // On the card's title text.
        {
          label: "card text",
          x: bounds.x + card.x + 40,
          y: bounds.y + card.y + card.height * 0.45,
        },
        // In the window's margin, beside the card.
        { label: "window margin", x: bounds.x + 6, y: bounds.y + card.y + 20 },
        // Below the card, still inside the HUD window.
        {
          label: "below the card",
          x: bounds.x + bounds.width / 2,
          y: bounds.y + card.y + card.height + 12,
        },
      ];
      const missed: string[] = [];
      for (const point of points) {
        const before = front.clicks.length;
        const physical = toPhysical(point);
        win.cursorTo(physical.x, physical.y);
        await sleep(150);
        win.buttonDown();
        await sleep(80);
        win.buttonUp();
        const got = await waitFor(() => front.clicks.length > before, 1_500);
        if (!got) missed.push(point.label);
        check(
          hud.hoveredAction() === null,
          `the HUD caught the pointer at ${point.label}`
        );
      }
      check(
        missed.length === 0,
        `the target never got the click on: ${missed.join(", ")}`
      );
      check(win.foreground() === front.hwnd, "the target isn't in front");
      return `the target got all ${points.length} clicks (${points.map((p) => p.label).join(", ")})`;
    }
  );

  await step(
    "a HUD shown again under a moved pointer doesn't catch a click at the old spot",
    async () => {
      check(await win.focus(front.hwnd), "couldn't put the target in front");
      const speaking = SCENARIOS.find((s) => s.name === "speaking") as Scenario;
      const info = SCENARIOS.find((s) => s.name === "notice-info") as Scenario;
      // Where Send sits on the speaking card.
      await show(h, speaking);
      const send = await buttonPoint("confirm");
      // A card with no buttons; the pointer rests where Send will appear.
      await show(h, info);
      win.cursorTo(send.x - 6, send.y);
      await sleep(60);
      win.cursorTo(send.x, send.y);
      await sleep(300);
      check(
        hud.hoveredAction() === null,
        `the HUD caught the pointer over a card with no buttons (${String(hud.hoveredAction())})`
      );
      // Hide; while hidden the pointer moves onto the window's transparent
      // margin. The page sees none of that.
      service.setState({ kind: "idle" });
      check(
        await waitFor(() => hudBrowserWindow()?.isVisible() !== true, 3_000),
        "the HUD didn't hide"
      );
      const bounds = hudBrowserWindow()?.getBounds();
      check(bounds, "no HUD window");
      const margin = toPhysical({ x: bounds.x + 6, y: send.dipY });
      win.cursorTo(margin.x, margin.y);
      await sleep(200);
      // Send appears where the page last saw the pointer.
      await show(h, speaking);
      await sleep(300);
      check(
        hud.hoveredAction() === null,
        `the HUD reported ${String(hud.hoveredAction())} under a pointer that is on its margin`
      );
      const before = front.clicks.length;
      const actionsBefore = h.actions.length;
      win.buttonDown();
      await sleep(80);
      win.buttonUp();
      check(
        await waitFor(() => front.clicks.length > before, 1_500),
        "the HUD swallowed a click on its margin"
      );
      check(
        h.actions.length === actionsBefore,
        `an action came through: ${String(h.actions.at(-1))}`
      );
      check(win.foreground() === front.hwnd, "the target isn't in front");
      return "after hide → pointer moved → show, no hover; the margin click reached the target";
    }
  );

  await step(
    "a button that appears under a resting pointer lets the click through",
    async () => {
      check(await win.focus(front.hwnd), "couldn't put the target in front");
      const speaking = SCENARIOS.find((s) => s.name === "speaking") as Scenario;
      const info = SCENARIOS.find((s) => s.name === "notice-info") as Scenario;
      await show(h, speaking);
      const send = await buttonPoint("confirm");
      // The pointer comes to rest where Send will appear, over a card without it.
      await show(h, info);
      win.cursorTo(send.x - 6, send.y);
      await sleep(60);
      win.cursorTo(send.x, send.y);
      await sleep(300);
      // Send appears under the still pointer.
      await show(h, speaking);
      await sleep(300);
      check(
        hud.hoveredAction() === null,
        `Send took the hover without the pointer moving (${String(hud.hoveredAction())})`
      );
      const before = front.clicks.length;
      const actionsBefore = h.actions.length;
      win.buttonDown();
      await sleep(80);
      win.buttonUp();
      check(
        await waitFor(() => front.clicks.length > before, 1_500),
        "the click meant for the app beneath didn't reach it"
      );
      check(
        h.actions.length === actionsBefore,
        `an action came through: ${String(h.actions.at(-1))}`
      );
      // A real move onto Send makes it a target again.
      win.cursorTo(send.x - 6, send.y);
      await sleep(60);
      win.cursorTo(send.x, send.y);
      check(
        await waitFor(() => hud.hoveredAction() === "confirm", 2_000),
        `moving onto Send didn't hover it (${String(hud.hoveredAction())})`
      );
      check(win.foreground() === front.hwnd, "the target isn't in front");
      return "no hover until the pointer moved; the resting click reached the target";
    }
  );

  await step(
    "job tray: toggleJobs opens it, rows act, a click elsewhere closes it",
    async () => {
      check(await win.focus(front.hwnd), "couldn't put the target in front");
      service.setState({ kind: "idle" });
      service.setJobs(JOBS);
      check(service.toggleJobs() === true, "toggleJobs() didn't open the tray");
      await settle(h);
      const lost = await clickAction("approve:j1");
      check(lost.length === 0, "the foreground moved while approving");
      check(hud.isTrayOpen(), "clicking a row button closed the tray");
      // Elsewhere: far below the HUD.
      const elsewhere = toPhysical({
        x: centre.x,
        y: primaryDisplay().workArea.y + primaryDisplay().workArea.height * 0.6,
      });
      const clickElsewhere = async (): Promise<number> => {
        win.cursorTo(elsewhere.x, elsewhere.y);
        await sleep(150);
        const before = front.clicks.length;
        win.buttonDown();
        const pressedAt = Date.now();
        await sleep(120);
        win.buttonUp();
        const closed = await waitFor(() => !hud.isTrayOpen(), 1_500);
        check(closed, "a click elsewhere didn't close the tray");
        check(
          await waitFor(() => front.clicks.length > before, 1_500),
          "the click elsewhere didn't reach the target"
        );
        return pressedAt;
      };
      // The press that closes the tray is often on the control that toggles
      // it (the system tray, in stage 3), so a toggle within the grace period
      // after it must not reopen the tray.
      const firstPress = await clickElsewhere();
      const inGrace = Date.now() - firstPress;
      check(
        inGrace < 450,
        `the close was seen ${inGrace} ms after the press, too late to check the 500 ms grace`
      );
      check(
        service.toggleJobs() === false,
        `a toggle ${inGrace} ms after the closing press reopened the tray`
      );
      const hidden = await waitFor(
        () => hudBrowserWindow()?.isVisible() !== true,
        2_000
      );
      check(hidden, "the HUD stayed up after the tray closed");
      // That swallowed toggle used up the grace; the next one opens it.
      check(service.toggleJobs() === true, "the next toggle didn't open it");
      await settle(h);
      // Closed by a press again, then left past the grace: a toggle opens it.
      const secondPress = await clickElsewhere();
      const left = 650 - (Date.now() - secondPress);
      if (left > 0) await sleep(left);
      const afterGrace = Date.now() - secondPress;
      check(
        service.toggleJobs() === true,
        `a toggle ${afterGrace} ms after the closing press didn't open it`
      );
      await settle(h);
      check(service.toggleJobs() === false, "toggling again didn't close it");
      check(win.foreground() === front.hwnd, "the target isn't in front");
      return `opened, approve:j1 came through with the tray open, closed by a click elsewhere; a toggle ${inGrace} ms after that press stayed shut, one ${afterGrace} ms after the next press opened it`;
    }
  );

  await step("negative: a stolen focus is caught", async () => {
    check(await win.focus(front.hwnd), "couldn't put the target in front");
    const thief = new electron.BrowserWindow({
      width: 300,
      height: 200,
      show: false,
      title: "thief",
    });
    try {
      await thief.loadURL("data:text/html,<p>thief</p>");
      const handle = thief.getNativeWindowHandle();
      const hwnd =
        handle.length >= 8
          ? handle.readBigUInt64LE(0)
          : BigInt(handle.readUInt32LE(0));
      const lost: string[] = [];
      const watch = setInterval(() => {
        if (win.foreground() !== front.hwnd)
          lost.push(String(win.foreground()));
      }, 4);
      thief.show();
      await win.focus(hwnd);
      await sleep(200);
      clearInterval(watch);
      check(
        lost.length > 0,
        "a focusable window took the foreground and the watcher didn't notice"
      );
      return `the watcher saw the foreground move to ${lost[0]}`;
    } finally {
      thief.destroy();
      await win.focus(front.hwnd);
    }
  });
}

/** What a page could get: permissions and network. */
const PROBE_PAGE = (url: string) => `(async () => {
  const out = { violations: [] };
  document.addEventListener("securitypolicyviolation", (e) => out.violations.push(e.effectiveDirective));
  try { await navigator.mediaDevices.getUserMedia({ audio: true }); out.media = "granted"; }
  catch (e) { out.media = e.name; }
  try { out.microphone = (await navigator.permissions.query({ name: "microphone" })).state; }
  catch (e) { out.microphone = "error " + e.name; }
  try { out.notifications = await Notification.requestPermission(); }
  catch (e) { out.notifications = "error " + e.name; }
  try { await fetch(${JSON.stringify(url)} + "/fetch", { mode: "no-cors" }); out.fetch = "ok"; }
  catch (e) { out.fetch = e.name; }
  await new Promise((done) => { const img = new Image(); img.onload = img.onerror = done; img.src = ${JSON.stringify(url)} + "/img"; });
  await new Promise((done) => setTimeout(done, 300));
  return out;
})()`;

interface ProbeOut {
  violations: string[];
  media: string;
  microphone: string;
  notifications: string;
  fetch: string;
}

/**
 * Flow's chord through the app's own code (WindowsVoiceKeys, FlowChord and
 * the real Electron/Win32 deps), driven with SendInput: one press is one
 * step, and a held chord is one press however often Windows repeats it.
 */
async function runFlowChordStep(): Promise<void> {
  await step(
    `Flow's chord (${WINDOWS_FLOW_ACCELERATOR}): one press per hold`,
    async () => {
      const user32 = loadWinUser32();
      const layout = inputLayoutForArch(process.arch);
      check(user32 && layout, "user32 or the INPUT layout didn't load");
      const VK_SPACE = 0x20;
      const stroke = (vk: number, up: boolean) => ({
        vk,
        scan: user32.scanCodeFor(vk),
        up,
      });
      const send = (vk: number, up: boolean) =>
        check(
          user32.sendInput(
            encodeKeyboardInputs([stroke(vk, up)], layout),
            1,
            layout.size
          ) === 1,
          `SendInput(${vk.toString(16)} ${up ? "up" : "down"}) failed`
        );
      const chordDown = async () => {
        send(VK.LCONTROL, false);
        send(VK.LMENU, false);
        await sleep(20);
        send(VK_SPACE, false);
      };
      const chordUp = async () => {
        send(VK_SPACE, true);
        await sleep(20);
        send(VK.LMENU, true);
        send(VK.LCONTROL, true);
      };

      const calls: string[] = [];
      let open = false;
      const keys = new WindowsVoiceKeys(createWindowsVoiceKeysDeps(), {
        onSample: () => {},
        onCombo: () => {},
        flow: {
          paused: () => false,
          state: () => ({
            live: false,
            overSpeech: false,
            sessionOpen: open,
            mode: "agent",
          }),
          hangUp: () => calls.push("hang-up"),
          cutOff: () => calls.push("cut-off"),
          finish: () => {
            calls.push("finish");
            open = false;
          },
          start: () => {
            calls.push("start");
            open = true;
          },
        },
        onHealth: () => {},
      });
      try {
        keys.bind({
          shortcut: DEFAULT_DICTATION_SHORTCUT,
          flowAccelerator: WINDOWS_FLOW_ACCELERATOR,
        });
        check(
          keys.current.flow === "ok",
          `the chord didn't register (flow ${keys.current.flow}): another app has ${WINDOWS_FLOW_ACCELERATOR}?`
        );
        const chord = keys.flow;

        // One normal press.
        await chordDown();
        await sleep(60);
        await chordUp();
        await waitFor(() => chord.rawPresses >= 1, 2_000);
        await sleep(300);
        const single = chord.rawPresses;
        check(single === 1, `one press arrived ${single} times`);
        check(
          calls.join(",") === "start",
          `one press gave [${calls.join(",")}]`
        );

        // Held: the keyboard repeats Space while it's down (SendInput makes no
        // repeats of its own, so send them as a keyboard driver does).
        const REPEATS = 15;
        await sleep(300);
        await chordDown();
        for (let index = 0; index < REPEATS; index += 1) {
          await sleep(33);
          send(VK_SPACE, false);
        }
        await sleep(300);
        const heldRaw = chord.rawPresses - single;
        const heldCalls = calls.slice(1);
        await chordUp();
        await sleep(300);
        check(heldRaw >= 1, "the held chord never arrived");
        check(
          heldCalls.join(",") === "finish",
          `holding the chord gave [${heldCalls.join(",")}] from ${heldRaw} events`
        );

        // Let go and press again: it counts.
        await chordDown();
        await sleep(60);
        await chordUp();
        await sleep(300);
        check(
          calls.join(",") === "start,finish,start",
          `a press after the hold gave [${calls.join(",")}]`
        );
        const repeats =
          heldRaw > 1
            ? `Windows repeats the hotkey while held: ${heldRaw} events for 1 press + ${REPEATS} key repeats, counted once`
            : `Windows doesn't repeat the hotkey while held: 1 event for 1 press + ${REPEATS} key repeats`;
        return `one press arrived once (start); ${repeats} (finish); next press → start`;
      } finally {
        keys.release();
      }
    }
  );
}

async function runSessionStep(): Promise<void> {
  await step(
    "the HUD's own session refuses permission requests and network",
    async () => {
      const hits: string[] = [];
      const server = createServer((request, response) => {
        hits.push(request.url ?? "");
        response.setHeader("Content-Type", "text/html");
        response.end("<p>probe</p>");
      });
      await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve)
      );
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const twin = new electron.BrowserWindow({ show: false });
      try {
        const window = hudBrowserWindow();
        check(window, "no HUD window");
        check(
          window.webContents.session ===
            electron.session.fromPartition(HUD_PARTITION),
          "the HUD page isn't in its own session"
        );
        check(
          window.webContents.session !== electron.session.defaultSession,
          "the HUD shares the default session"
        );
        const hud = await inHud<ProbeOut>(PROBE_PAGE(url));
        const hudHits = hits.length;
        // With no audio input on the machine Chromium answers NotFoundError
        // before it asks; either way the HUD must never get a stream.
        check(
          hud.media === "NotAllowedError" || hud.media === "NotFoundError",
          `getUserMedia from the HUD gave ${hud.media}`
        );
        check(
          hud.microphone === "denied",
          `the HUD's microphone permission is ${hud.microphone}`
        );
        check(
          hud.notifications === "denied",
          `the HUD's notification permission is ${hud.notifications}`
        );
        check(
          hud.fetch === "TypeError",
          `fetch from the HUD gave ${hud.fetch}`
        );
        check(hudHits === 0, `the HUD reached the network: ${hits.join(", ")}`);
        check(
          hud.violations.includes("connect-src") &&
            hud.violations.includes("img-src"),
          `the policy reported ${JSON.stringify(hud.violations)}`
        );

        // The twin: the same probe from a page in the default session, which
        // the harness leaves open, gets through. So the checks above can fail.
        await twin.loadURL(`${url}/twin`);
        const open = (await twin.webContents.executeJavaScript(
          PROBE_PAGE(url),
          true
        )) as ProbeOut;
        check(
          hits.some((hit) => hit === "/fetch"),
          `the twin's fetch never reached the server (${open.fetch})`
        );
        check(
          open.microphone !== "denied" && open.notifications === "granted",
          `the twin got microphone ${open.microphone}, notifications ${open.notifications}, so the HUD checks can't tell`
        );
        return `HUD: getUserMedia ${hud.media}, microphone ${hud.microphone}, notifications ${hud.notifications}, fetch ${hud.fetch}, 0 requests, policy blocked ${[...new Set(hud.violations)].join(", ")}; default-session twin: microphone ${open.microphone}, getUserMedia ${open.media}, fetch ${open.fetch}, server saw ${hits.length - hudHits} request(s)`;
      } finally {
        twin.destroy();
        server.close();
      }
    }
  );
}

async function runPerfStep(h: Harness): Promise<void> {
  await step("60 s of setLevel at 20 Hz: HUD CPU, memory, frames", async () => {
    const { service } = h;
    service.setJobs({ running: 0, progress: 0, items: [] });
    service.setState({ kind: "dictating" });
    await settle(h);
    const window = hudBrowserWindow();
    check(window, "no HUD window");
    const pid = window.webContents.getOSProcessId();
    const levelsBefore = await inHud<number>(
      "window.__collabuteHudStats.levels"
    );

    const samples: {
      hud: number;
      gpu: number;
      main: number;
      memoryKb: number;
    }[] = [];
    electron.app.getAppMetrics(); // primes the CPU counters
    let sent = 0;
    let phase = 0;
    const levels = setInterval(() => {
      phase += 0.35;
      service.setLevel(0.5 + 0.45 * Math.sin(phase) * Math.random());
      sent += 1;
    }, 50);
    const sampler = setInterval(() => {
      const metrics = electron.app.getAppMetrics();
      const hud = metrics.find((m) => m.pid === pid);
      const gpu = metrics.find((m) => m.type === "GPU");
      const main = metrics.find((m) => m.type === "Browser");
      samples.push({
        hud: hud?.cpu.percentCPUUsage ?? 0,
        gpu: gpu?.cpu.percentCPUUsage ?? 0,
        main: main?.cpu.percentCPUUsage ?? 0,
        memoryKb: hud?.memory.workingSetSize ?? 0,
      });
    }, 1_000);
    await sleep(60_000);
    clearInterval(sampler);

    // Frames: a short second phase with a requestAnimationFrame probe, kept
    // out of the CPU numbers above because the probe itself draws every frame.
    await inHud(`(() => {
      const f = window.__hudFrames = { intervals: [], last: 0, on: true };
      const tick = (t) => { if (f.last) f.intervals.push(t - f.last); f.last = t; if (f.on) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    })()`);
    await sleep(10_000);
    clearInterval(levels);
    const frames = await inHud<number[]>(
      "(() => { window.__hudFrames.on = false; return window.__hudFrames.intervals; })()"
    );
    const levelsAfter = await inHud<number>(
      "window.__collabuteHudStats.levels"
    );
    service.setState({ kind: "idle" });

    const avg = (values: number[]) =>
      values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const max = (values: number[]) =>
      values.reduce((a, b) => Math.max(a, b), 0);
    const hudCpu = samples.map((s) => s.hud);
    const memory = samples.map((s) => s.memoryKb);
    const sorted = [...frames].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const dropped = frames.filter(
      (interval) => median > 0 && interval > median * 1.5
    ).length;
    const received = levelsAfter - levelsBefore;
    const perf = {
      seconds: 70,
      levelsSent: sent,
      levelsReceived: received,
      hudCpuAvg: Number(avg(hudCpu).toFixed(2)),
      hudCpuMax: Number(max(hudCpu).toFixed(2)),
      gpuCpuAvg: Number(avg(samples.map((s) => s.gpu)).toFixed(2)),
      mainCpuAvg: Number(avg(samples.map((s) => s.main)).toFixed(2)),
      hudMemoryStartMb: Number(((memory[0] ?? 0) / 1024).toFixed(1)),
      hudMemoryEndMb: Number(((memory.at(-1) ?? 0) / 1024).toFixed(1)),
      frames: frames.length,
      medianFrameMs: Number(median.toFixed(2)),
      framesOver1_5xMedian: dropped,
    };
    report.perf = perf;
    writeResults();
    check(samples.length >= 50, `only ${samples.length} CPU samples`);
    check(received >= sent * 0.9, `the HUD drew ${received} of ${sent} levels`);
    check(perf.hudCpuAvg < 25, `HUD renderer averaged ${perf.hudCpuAvg}% CPU`);
    check(
      perf.hudMemoryEndMb < 300,
      `HUD renderer uses ${perf.hudMemoryEndMb} MB`
    );
    check(
      perf.hudMemoryEndMb - perf.hudMemoryStartMb < 50,
      `HUD renderer grew ${perf.hudMemoryEndMb - perf.hudMemoryStartMb} MB`
    );
    return (
      `levels ${received}/${sent}; HUD renderer CPU avg ${perf.hudCpuAvg}% max ${perf.hudCpuMax}%, ` +
      `GPU ${perf.gpuCpuAvg}%, main ${perf.mainCpuAvg}%; HUD memory ${perf.hudMemoryStartMb}→${perf.hudMemoryEndMb} MB; ` +
      `frames ${frames.length} in 10 s, median ${perf.medianFrameMs} ms, ${dropped} over 1.5× median`
    );
  });
}

// ---------------------------------------------------------------------------
// Child: what notchService does with the switch as the environment sets it

interface ChildResult {
  available?: boolean;
  windows?: number;
  hud?: boolean;
  ax?: string;
  error?: string;
  /** --child-broken: what the HUD logged, and how long it took to turn off. */
  logs?: string[];
  offAfterMs?: number | null;
  /** --child-broken: when it was available again (a retry), or null. */
  backOnAfterMs?: number | null;
  /** --child-broken: live windows once the retry had time to make one. */
  windowsAfterRetry?: number;
}

async function runChild(
  mode: string,
  env: Record<string, string | undefined>
): Promise<ChildResult> {
  const out = path.join(
    OUT_DIR,
    `child-${Date.now()}-${Math.random().toString(36).slice(2)}.json`
  );
  const childEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries({ ...process.env, ...env })) {
    if (value !== undefined) childEnv[key] = value;
  }
  const child = spawn(
    process.execPath,
    [
      process.argv[1],
      mode,
      "--result",
      out,
      "--build",
      BUILD_DIR,
      "--out",
      OUT_DIR,
    ],
    {
      cwd: ROOT,
      env: childEnv,
      stdio: "inherit",
    }
  );
  const timer = setTimeout(() => child.kill(), 60_000);
  await new Promise((resolve) => child.on("exit", resolve));
  clearTimeout(timer);
  check(existsSync(out), `the ${mode} child wrote no result`);
  const result = JSON.parse(readFileSync(out, "utf8")) as ChildResult;
  check(!result.error, `the ${mode} child failed: ${result.error}`);
  return result;
}

/** A page or preload that can't work, one per --child-broken run. */
const BROKEN_CASES = {
  /** The control: the real page and preload. It must stay on. */
  working: () => hudAssets(),
  /** A preload that throws: preload-error. */
  "preload throws": () => {
    const preloadPath = path.join(OUT_DIR, "broken-hud-preload.js");
    writeFileSync(preloadPath, 'throw new Error("broken HUD preload");\n');
    return { ...hudAssets(), preloadPath };
  },
  /** A page nobody can load: did-fail-load. */
  "page can't load": () => ({
    ...hudAssets(),
    pageUrl: "collabute-hud-missing://nowhere/hud.html",
  }),
  /** A page that loads but never says it's ready: the ready timeout. */
  "page never ready": () => {
    const preloadPath = path.join(OUT_DIR, "silent-hud-preload.js");
    writeFileSync(
      preloadPath,
      "// exposes nothing, so the page never says it's ready\n"
    );
    return { ...hudAssets(), preloadPath };
  },
} satisfies Record<string, () => HudAssets>;

type BrokenCase = keyof typeof BROKEN_CASES;

async function runBrokenChild(): Promise<void> {
  const out = argValue("--result", path.join(OUT_DIR, "child.json"));
  const which = process.env.HUD_BROKEN_CASE as BrokenCase;
  const result: ChildResult = { logs: [] };
  try {
    const make = BROKEN_CASES[which];
    if (!make) throw new Error(`no case ${which}`);
    const hud = new WindowsHud(
      {
        ...createElectronHudDeps(make()),
        log: (message, ...rest) =>
          result.logs?.push([message, ...rest.map(String)].join(" ")),
      },
      { readyTimeoutMs: 4_000, readyRetryMs: 3_000 }
    );
    const started = Date.now();
    hud.setState({
      kind: "speaking",
      title: "Send it?",
      actions: [{ id: "confirm", label: "Send", style: "primary" }],
    });
    const off = await waitFor(() => !hud.isAvailable(), 8_000, 50);
    result.offAfterMs = off ? Date.now() - started : null;
    await sleep(300);
    const liveWindows = () =>
      electron.BrowserWindow.getAllWindows().filter(
        (window) => !window.isDestroyed()
      ).length;
    result.available = hud.isAvailable();
    result.windows = liveWindows();
    // A stuck page is retried after readyRetryMs; a broken one stays off.
    const back = off ? await waitFor(() => hud.isAvailable(), 6_000, 50) : true;
    result.backOnAfterMs = off && back ? Date.now() - started : null;
    await sleep(500);
    result.windowsAfterRetry = liveWindows();
    hud.stop();
  } catch (error) {
    result.error =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
  }
  writeFileSync(out, JSON.stringify(result));
}

async function runSwitchChild(): Promise<void> {
  const out = argValue("--result", path.join(OUT_DIR, "child.json"));
  const result: ChildResult = {};
  try {
    // The real switch, read from this child's environment; with the HUD on,
    // the built page, so the probe has a real window to count.
    const service = new NotchService({
      createWindowsHud: () =>
        new WindowsHud(createElectronHudDeps(hudAssets())),
    });
    service.setState({ kind: "dictating" });
    service.setLevel(0.5);
    service.setState({
      kind: "speaking",
      title: "Hi",
      actions: [{ id: "stop", label: "Stop" }],
    });
    service.setJobs(JOBS);
    service.toggleJobs();
    await sleep(1_500);
    result.available = service.isAvailable();
    result.windows = electron.BrowserWindow.getAllWindows().length;
    result.hud = service.windowsHudForTesting() !== null;
    result.ax = String((await service.ax("tree", {}, 1_000)).code);
    service.stop();
  } catch (error) {
    result.error =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
  }
  writeFileSync(out, JSON.stringify(result));
}

// ---------------------------------------------------------------------------

if (!process.versions.electron) {
  if (process.argv.includes("--packaged")) void runPackaged();
  else void runLauncher();
} else {
  electron.protocol.registerSchemesAsPrivileged([
    {
      scheme: "collabute-app",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
  // Every check closes its own windows; don't quit when they do.
  electron.app.on("window-all-closed", () => {});
  void electron.app.whenReady().then(async () => {
    try {
      if (process.argv.includes("--child-switch")) {
        await runSwitchChild();
      } else if (process.argv.includes("--child-broken")) {
        await runBrokenChild();
      } else {
        await runHarness();
      }
    } catch (error) {
      results.push({
        name: "harness",
        status: "FAIL",
        detail:
          error instanceof Error
            ? (error.stack ?? error.message)
            : String(error),
      });
      if (!process.argv.some((arg) => arg.startsWith("--child-"))) {
        writeResults();
      }
    }
    electron.app.exit(0);
  });
}
