/**
 * Windows smoke test for the dictation input layer: the WH_KEYBOARD_LL tap,
 * Ctrl+V through SendInput, the front-app lookup, and Koffi packaging.
 *
 * It runs the real modules on a real Windows desktop, under Node like
 * Electron's main process, so it is bundled first:
 *
 *   bun build scripts/windows-input-smoke.ts --target=node --format=cjs \
 *     --external koffi --outfile out/windows-input-smoke/smoke.cjs
 *   node out/windows-input-smoke/smoke.cjs
 *   node out/windows-input-smoke/smoke.cjs --packaged out/release/win-unpacked
 *
 * Each step prints PASS, FAIL or SKIPPED with the reason. A step that needs
 * an interactive desktop reports SKIPPED when the runner has none; it never
 * passes without having checked. Exits 1 if any step failed, and with
 * --require-interactive (as CI runs it) also if any step was skipped.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDictationTapDetector } from "../src/main/services/dictation/command-double-tap";
import {
  koffiNativeDir,
  loadKoffi,
  resolveKoffiModulePath,
} from "../src/main/services/dictation/load-koffi";
import {
  foregroundIsAboveUs,
  postControlV,
} from "../src/main/services/dictation/post-control-v";
import {
  encodeKeyboardInputs,
  inputLayoutForArch,
  VK,
  type WinKeyStroke,
} from "../src/main/services/dictation/win-input";
import {
  startWinKeyTap,
  type WinHookTimings,
  type WinKeyTapTesting,
} from "../src/main/services/dictation/win-key-tap";
import { loadWinUser32 } from "../src/main/services/dictation/win-user32";
import { captureWindowsVoiceContext } from "../src/main/services/voice/context-snapshot";
import type { DictationModifier } from "../src/shared/dictation-shortcut";

type Status = "PASS" | "FAIL" | "SKIPPED";

interface StepResult {
  name: string;
  status: Status;
  detail: string;
}

class Skip extends Error {}

const results: StepResult[] = [];

async function step(name: string, run: () => Promise<string> | string) {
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
  return result.status;
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function skip(reason: string): never {
  throw new Skip(reason);
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(
  predicate: () => boolean,
  timeoutMs: number
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(5);
  }
  return predicate();
}

/**
 * CI passes --require-interactive: there a step that skips because the runner
 * has no desktop is a failure, so the job can't go green without evidence.
 * Local runs without the flag still report SKIPPED and exit 0.
 */
const requireInteractive = process.argv.includes("--require-interactive");

function finish(): never {
  const lines = [
    "| Step | Result | Detail |",
    "| --- | --- | --- |",
    ...results.map(
      (result) =>
        `| ${result.name} | ${result.status} | ${result.detail.replace(/\|/g, "\\|")} |`
    ),
  ];
  console.log(`\n${lines.join("\n")}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Windows input smoke (${process.arch})\n\n${lines.join("\n")}\n\n`
    );
  }
  const skipped = results.filter((result) => result.status === "SKIPPED");
  if (requireInteractive && skipped.length > 0) {
    console.error(
      `\n--require-interactive: ${skipped.length} step(s) were SKIPPED, which fails this run: ${skipped.map((result) => result.name).join("; ")}`
    );
    process.exit(1);
  }
  process.exit(results.some((result) => result.status === "FAIL") ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Packaged-app mode: is Koffi's Windows binary where the packaged app looks?

async function checkPackagedApp(appDir: string) {
  const resources = path.resolve(appDir, "resources");
  // win32_<arch> in CI. Using the host platform lets the checks below run
  // against a hand-made resources folder on another OS too.
  const nativeDir = koffiNativeDir(process.platform, process.arch);

  await step("packaged Koffi files", () => {
    const binary = path.join(resources, "koffi", nativeDir, "koffi.node");
    const entry = path.join(resources, "koffi", "index.cjs");
    check(existsSync(entry), `missing ${entry}`);
    check(existsSync(binary), `missing ${binary}`);
    return `found ${path.relative(appDir, binary)}`;
  });

  // Copied out of the repo first: win-unpacked sits inside it, and Koffi
  // tries require("@koromix/koffi-win32-<arch>") before resourcesPath, which
  // would find the repo's own node_modules and prove nothing.
  const tempRoot = process.env.RUNNER_TEMP ?? tmpdir();

  await step("packaged Koffi loads its own binary", () =>
    withResourcesCopy(resources, tempRoot, (copy, work) =>
      verifyPackagedKoffi(copy, work)
    )
  );

  // The check above must be able to fail. Each case breaks the copy and
  // expects verifyPackagedKoffi to reject it.
  await step("packaged Koffi check rejects a missing binary", () => {
    // Inside the repo, so Koffi can fall back to the repo's node_modules: the
    // exact case the check exists to catch.
    const inRepo = path.join(process.cwd(), "out");
    mkdirSync(inRepo, { recursive: true });
    return withResourcesCopy(resources, inRepo, (copy, work) => {
      rmSync(path.join(copy, "koffi", nativeDir, "koffi.node"));
      return expectRejected(() => verifyPackagedKoffi(copy, work));
    });
  });

  await step("packaged Koffi check rejects a corrupt binary", () =>
    withResourcesCopy(resources, tempRoot, (copy, work) => {
      writeFileSync(
        path.join(copy, "koffi", nativeDir, "koffi.node"),
        "not a DLL"
      );
      return expectRejected(() => verifyPackagedKoffi(copy, work));
    })
  );

  finish();
}

/** Copies resources/ into a fresh folder under `parent`, runs, cleans up. */
function withResourcesCopy(
  resources: string,
  parent: string,
  run: (copy: string, work: string) => string
): string {
  const work = mkdtempSync(path.join(parent, "koffi-packaged-"));
  try {
    const copy = path.join(work, "resources");
    cpSync(resources, copy, { recursive: true });
    return run(copy, work);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Runs in a child Node started outside the repo; prints what it loaded. */
const PACKAGED_KOFFI_CHILD = `
const path = require("node:path");
const resources = process.argv[2];
Object.assign(process, { resourcesPath: resources });
let result;
try {
  const koffi = require(path.join(resources, "koffi"));
  if (typeof koffi.load !== "function") throw new Error("koffi.load is missing");
  // Use the binary, not just load it.
  if (koffi.sizeof("uint32") !== 4) throw new Error("koffi.sizeof is wrong");
  let pid = null;
  if (process.platform === "win32") {
    const getPid = koffi.load("kernel32.dll").func("uint32 __stdcall GetCurrentProcessId()");
    pid = Number(getPid());
  }
  result = { ok: true, version: koffi.version, pid, ownPid: process.pid, loaded: Object.keys(require.cache) };
} catch (error) {
  result = { ok: false, error: String(error && error.message || error), loaded: Object.keys(require.cache) };
}
console.log(JSON.stringify(result));
`;

/**
 * Loads Koffi from a copy of the packaged resources in a fresh Node process
 * whose working directory is `work`, then checks which koffi.node it loaded.
 * Throws unless that is resources/koffi/<platform>_<arch>/koffi.node and every
 * module it loaded came from that copy.
 */
function verifyPackagedKoffi(
  resources: string,
  work: string,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): string {
  const script = path.join(work, "check-packaged-koffi.cjs");
  writeFileSync(script, PACKAGED_KOFFI_CHILD);
  const env = { ...process.env };
  delete env.NODE_PATH;
  const child = spawnSync(process.execPath, [script, resources], {
    cwd: work,
    env,
    encoding: "utf8",
    timeout: 30_000,
  });
  const last = (child.stdout ?? "").trim().split(/\r?\n/).pop() ?? "";
  let report: {
    ok: boolean;
    error?: string;
    version?: string;
    pid?: number | null;
    ownPid?: number;
    loaded: string[];
  };
  try {
    report = JSON.parse(last) as typeof report;
  } catch {
    throw new Error(
      `the child Node printed no report (exit ${child.status}): ${(child.stderr ?? "").trim().slice(-400)}`
    );
  }
  const same = (a: string, b: string) =>
    platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  const root = realpathSync(resources);
  const expected = path.join(
    root,
    "koffi",
    koffiNativeDir(platform, arch),
    "koffi.node"
  );
  const natives = report.loaded.filter((file) => file.endsWith(".node"));
  if (!report.ok) {
    throw new Error(
      `Koffi failed to load: ${report.error}; native modules loaded: ${JSON.stringify(natives)}`
    );
  }
  check(
    natives.length === 1 && same(natives[0]!, expected),
    `loaded ${JSON.stringify(natives)}, expected only ${expected}`
  );
  const outside = report.loaded.filter(
    (file) =>
      !same(file, realpathSync(script)) &&
      !same(file.slice(0, root.length + 1), root + path.sep)
  );
  check(
    outside.length === 0,
    `loaded modules from outside the packaged resources: ${JSON.stringify(outside)}`
  );
  if (platform === "win32") {
    check(
      report.pid === report.ownPid,
      `GetCurrentProcessId gave ${report.pid}, expected ${report.ownPid}`
    );
  }
  return `koffi ${report.version} loaded ${path.relative(root, natives[0]!)} from a copy at ${root}, and nothing outside it`;
}

function expectRejected(run: () => string): string {
  let passed: string;
  try {
    passed = run();
  } catch (error) {
    return `rejected as expected: ${error instanceof Error ? error.message : String(error)}`;
  }
  throw new Error(`the check passed when it should have failed: ${passed}`);
}

// ---------------------------------------------------------------------------
// Native helpers the smoke test needs on top of the app's own.

interface SmokeNative {
  createEditWindow: () => bigint;
  destroyWindow: (hwnd: bigint) => void;
  focus: (hwnd: bigint) => boolean;
  foregroundWindow: () => bigint;
  windowText: (hwnd: bigint) => string;
  setWindowText: (hwnd: bigint, text: string) => void;
  pumpMessages: () => void;
  inputDesktopName: () => string | null;
  sessionId: () => number | null;
}

function loadSmokeNative(): SmokeNative {
  const koffi = loadKoffi();
  if (!koffi) throw new Error("koffi did not load");
  const user32 = koffi.load("user32.dll");
  const kernel32 = koffi.load("kernel32.dll");
  const POINT = koffi.struct("SMOKE_POINT", { x: "int32", y: "int32" });
  koffi.struct("SMOKE_MSG", {
    hwnd: "void *",
    message: "uint32",
    wParam: "uintptr",
    lParam: "intptr",
    time: "uint32",
    pt: POINT,
    lPrivate: "uint32",
  });

  const CreateWindowExW = user32.func(
    "void * __stdcall CreateWindowExW(uint32 dwExStyle, const char16_t *lpClassName, const char16_t *lpWindowName, uint32 dwStyle, int X, int Y, int nWidth, int nHeight, void *hWndParent, void *hMenu, void *hInstance, void *lpParam)"
  );
  const DestroyWindow = user32.func("int __stdcall DestroyWindow(void *hWnd)");
  const ShowWindow = user32.func(
    "int __stdcall ShowWindow(void *hWnd, int nCmdShow)"
  );
  const SetForegroundWindow = user32.func(
    "int __stdcall SetForegroundWindow(void *hWnd)"
  );
  const BringWindowToTop = user32.func(
    "int __stdcall BringWindowToTop(void *hWnd)"
  );
  const SetFocus = user32.func("void * __stdcall SetFocus(void *hWnd)");
  const GetForegroundWindow = user32.func(
    "void * __stdcall GetForegroundWindow()"
  );
  const GetWindowTextW = user32.func(
    "int __stdcall GetWindowTextW(void *hWnd, void *lpString, int nMaxCount)"
  );
  const SetWindowTextW = user32.func(
    "int __stdcall SetWindowTextW(void *hWnd, const char16_t *lpString)"
  );
  const PeekMessageW = user32.func(
    "int __stdcall PeekMessageW(_Out_ SMOKE_MSG *lpMsg, void *hWnd, uint32 wMsgFilterMin, uint32 wMsgFilterMax, uint32 wRemoveMsg)"
  );
  const TranslateMessage = user32.func(
    "int __stdcall TranslateMessage(const SMOKE_MSG *lpMsg)"
  );
  const DispatchMessageW = user32.func(
    "intptr __stdcall DispatchMessageW(const SMOKE_MSG *lpMsg)"
  );
  const OpenInputDesktop = user32.func(
    "void * __stdcall OpenInputDesktop(uint32 dwFlags, int fInherit, uint32 dwDesiredAccess)"
  );
  const CloseDesktop = user32.func(
    "int __stdcall CloseDesktop(void *hDesktop)"
  );
  const GetUserObjectInformationW = user32.func(
    "int __stdcall GetUserObjectInformationW(void *hObj, int nIndex, void *pvInfo, uint32 nLength, _Out_ uint32 *lpnLengthNeeded)"
  );
  const GetModuleHandleW = kernel32.func(
    "void * __stdcall GetModuleHandleW(const char16_t *lpModuleName)"
  );
  const ProcessIdToSessionId = kernel32.func(
    "int __stdcall ProcessIdToSessionId(uint32 dwProcessId, _Out_ uint32 *pSessionId)"
  );

  const WS_OVERLAPPEDWINDOW = 0x00cf0000;
  const WS_VISIBLE = 0x10000000;
  const ES_MULTILINE = 0x0004;
  const SW_SHOW = 5;
  const PM_REMOVE = 1;
  const UOI_NAME = 2;
  const DESKTOP_READOBJECTS = 0x0001;

  const toPointer = (value: unknown): bigint =>
    value == null ? 0n : BigInt(value as bigint | number);

  return {
    createEditWindow: () => {
      const hwnd = toPointer(
        CreateWindowExW(
          0,
          "EDIT",
          "",
          WS_OVERLAPPEDWINDOW | WS_VISIBLE | ES_MULTILINE,
          120,
          120,
          480,
          240,
          null,
          null,
          GetModuleHandleW(null),
          null
        )
      );
      if (hwnd) ShowWindow(hwnd, SW_SHOW);
      return hwnd;
    },
    destroyWindow: (hwnd) => {
      DestroyWindow(hwnd);
    },
    focus: (hwnd) => {
      BringWindowToTop(hwnd);
      SetForegroundWindow(hwnd);
      SetFocus(hwnd);
      return toPointer(GetForegroundWindow()) === hwnd;
    },
    foregroundWindow: () => toPointer(GetForegroundWindow()),
    windowText: (hwnd) => {
      const buffer = Buffer.alloc(4096 * 2);
      const length = Number(GetWindowTextW(hwnd, buffer, 4096));
      return buffer.toString("utf16le", 0, Math.max(0, length) * 2);
    },
    setWindowText: (hwnd, text) => {
      SetWindowTextW(hwnd, text);
    },
    pumpMessages: () => {
      const msg = {};
      for (let index = 0; index < 200; index += 1) {
        if (!PeekMessageW(msg, null, 0, 0, PM_REMOVE)) break;
        TranslateMessage(msg);
        DispatchMessageW(msg);
      }
    },
    inputDesktopName: () => {
      const desktop = OpenInputDesktop(0, 0, DESKTOP_READOBJECTS);
      if (!toPointer(desktop)) return null;
      try {
        const buffer = Buffer.alloc(512);
        const needed = [0];
        if (
          !GetUserObjectInformationW(desktop, UOI_NAME, buffer, 512, needed)
        ) {
          return "";
        }
        return buffer.toString("utf16le").replace(/\0.*$/s, "");
      } finally {
        CloseDesktop(desktop);
      }
    },
    sessionId: () => {
      const out = [0];
      return ProcessIdToSessionId(process.pid, out) ? Number(out[0]) : null;
    },
  };
}

// ---------------------------------------------------------------------------
// Live mode.

function sendKeys(strokes: WinKeyStroke[]): number {
  const native = loadWinUser32();
  const layout = inputLayoutForArch(process.arch);
  if (!native || !layout) throw new Error("user32 or INPUT layout missing");
  return native.sendInput(
    encodeKeyboardInputs(strokes, layout),
    strokes.length,
    layout.size
  );
}

function key(vk: number, up: boolean, extended = false): WinKeyStroke {
  const scan = loadWinUser32()?.scanCodeFor(vk) ?? 0;
  return { vk, scan, up, extended };
}

function tap(vk: number, extended = false): WinKeyStroke[] {
  return [key(vk, false, extended), key(vk, true, extended)];
}

interface TapRecorder {
  events: string[];
  injected: { vkCode: number; down: boolean; at: number }[];
  ready: boolean;
  failed: string | null;
  exitCode: number | null;
  timings: WinHookTimings | null;
  stop: () => void;
}

function startRecordingTap(
  modifier: DictationModifier,
  testing: Omit<
    WinKeyTapTesting,
    "onInjectedKey" | "onExit" | "onHookTimings"
  > & {
    reportInjected?: boolean;
    measure?: boolean;
  } = {}
): TapRecorder {
  const recorder: TapRecorder = {
    events: [],
    injected: [],
    ready: false,
    failed: null,
    exitCode: null,
    timings: null,
    stop: () => {},
  };
  recorder.stop = startWinKeyTap(
    {
      onReady: () => {
        recorder.ready = true;
      },
      onCommandFlag: (down) => recorder.events.push(`command:${down}`),
      onOtherKeyDown: () => recorder.events.push("other"),
      onFailed: (error) => {
        recorder.failed = error.name;
      },
    },
    modifier,
    {
      includeInjected: testing.includeInjected,
      onInjectedKey: testing.reportInjected
        ? (event) => recorder.injected.push({ ...event, at: Date.now() })
        : undefined,
      onExit: (code) => {
        recorder.exitCode = code;
      },
      onHookTimings: testing.measure
        ? (timings) => {
            recorder.timings = timings;
          }
        : undefined,
    }
  );
  return recorder;
}

async function waitReady(recorder: TapRecorder, label: string) {
  await waitFor(() => recorder.ready || recorder.failed !== null, 5000);
  check(!recorder.failed, `${label} tap failed: ${recorder.failed}`);
  check(recorder.ready, `${label} tap never became ready`);
}

function median(values: number[]): number {
  return percentile(values, 50);
}

/** Nearest-rank percentile. */
function percentile(values: number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!;
}

const ms = (value: number) => `${value.toFixed(3)} ms`;

const integrityName = (level: number | "unknown" | null) =>
  level === null
    ? "none"
    : level === "unknown"
      ? "unknown"
      : ({
          0x0000: "untrusted",
          0x1000: "low",
          0x2000: "medium",
          0x2100: "medium+",
          0x3000: "high",
          0x4000: "system",
        }[level] ?? "0x" + level.toString(16)) + ` (0x${level.toString(16)})`;

/** Output of a child smoke process, one JSON object on its last stdout line. */
async function runChild(
  exe: string,
  args: string[],
  timeoutMs = 20_000
): Promise<{
  code: number | null;
  result: Record<string, unknown> | null;
  output: string;
}> {
  return new Promise((resolve) => {
    const child = spawn(exe, args, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      output += String(chunk);
    });
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on("exit", (code) => {
      clearTimeout(timer);
      const last = output.trim().split(/\r?\n/).pop() ?? "";
      let result: Record<string, unknown> | null = null;
      try {
        result = JSON.parse(last) as Record<string, unknown>;
      } catch {
        result = null;
      }
      resolve({ code, result, output });
    });
  });
}

async function runLive() {
  let interactive = false;
  let native: SmokeNative | null = null;

  const koffiOk = await step("Koffi native module", () => {
    const modulePath = resolveKoffiModulePath();
    check(modulePath, "koffi does not resolve");
    check(loadKoffi(), "koffi does not load");
    const nativeDir = koffiNativeDir();
    const binary = path.join(
      "node_modules",
      "@koromix",
      `koffi-win32-${process.arch}`,
      nativeDir,
      "koffi.node"
    );
    check(existsSync(binary), `bun install did not fetch ${binary}`);
    return `loaded; ${binary} present`;
  });
  if (koffiOk !== "PASS") finish();

  await step("INPUT and KBDLLHOOKSTRUCT layout", () => {
    const koffi = loadKoffi()!;
    const layout = inputLayoutForArch(process.arch);
    check(layout, `no INPUT layout for ${process.arch}`);
    const KEYBDINPUT = koffi.struct({
      wVk: "uint16",
      wScan: "uint16",
      dwFlags: "uint32",
      time: "uint32",
      dwExtraInfo: "uintptr",
    });
    const MOUSEINPUT = koffi.struct({
      dx: "int32",
      dy: "int32",
      mouseData: "uint32",
      dwFlags: "uint32",
      time: "uint32",
      dwExtraInfo: "uintptr",
    });
    const INPUT = koffi.struct({
      type: "uint32",
      u: koffi.union({ mi: MOUSEINPUT, ki: KEYBDINPUT }),
    });
    const KBDLLHOOKSTRUCT = koffi.struct({
      vkCode: "uint32",
      scanCode: "uint32",
      flags: "uint32",
      time: "uint32",
      dwExtraInfo: "uintptr",
    });
    const size = koffi.sizeof(INPUT);
    const ki = koffi.offsetof(INPUT, "u");
    check(size === layout.size, `sizeof(INPUT) ${size} != ${layout.size}`);
    check(ki === layout.ki, `INPUT.ki at ${ki} != ${layout.ki}`);
    check(
      ki + koffi.offsetof(KEYBDINPUT, "dwExtraInfo") === layout.dwExtraInfo,
      "KEYBDINPUT.dwExtraInfo offset differs"
    );
    const hookSize = koffi.sizeof(KBDLLHOOKSTRUCT);
    check(
      hookSize === (layout.pointerSize === 8 ? 24 : 20),
      `sizeof(KBDLLHOOKSTRUCT) ${hookSize}`
    );
    return `${process.arch}: sizeof(INPUT)=${size}, ki@${ki}, sizeof(KBDLLHOOKSTRUCT)=${hookSize}`;
  });

  // Needs no input desktop: the hook installs, pumps and unhooks in any session.
  await step("hook installs, pumps and stops", async () => {
    // The app runs the dictation and agent taps at once; so does this.
    const dictation = startRecordingTap("control");
    const agent = startRecordingTap("command");
    await waitReady(dictation, "control");
    await waitReady(agent, "command");
    await sleep(300);
    const stoppedAt = Date.now();
    dictation.stop();
    agent.stop();
    const exited = await waitFor(
      () => dictation.exitCode !== null && agent.exitCode !== null,
      2000
    );
    check(exited, "a hook worker did not exit within 2 s of stop()");
    check(
      dictation.exitCode === 0 && agent.exitCode === 0,
      `worker exit codes ${dictation.exitCode}, ${agent.exitCode}`
    );
    const elapsed = Date.now() - stoppedAt;
    // A fresh tap must install fine after the old hooks are gone.
    const again = startRecordingTap("control");
    try {
      await waitReady(again, "second control");
    } finally {
      again.stop();
    }
    return `two hooks installed at once; both workers unhooked and exited 0 within ${elapsed} ms; a new tap installs`;
  });

  await step("front app lookup runs", () => {
    const front = loadWinUser32()?.foregroundProcess() ?? null;
    const context = captureWindowsVoiceContext();
    check(
      typeof context === "object" &&
        (Object.keys(context).length === 0 ||
          typeof context.appName === "string"),
      `unexpected context ${JSON.stringify(context)}`
    );
    if (!front) {
      check(
        Object.keys(context).length === 0,
        `no foreground window, but got ${JSON.stringify(context)}`
      );
      return "no foreground window here; real GetForegroundWindow path returns {}";
    }
    return `front ${front.imagePath} (pid ${front.pid}) → ${JSON.stringify(context)}`;
  });

  await step("interactive desktop", () => {
    native = loadSmokeNative();
    const session = native.sessionId();
    const desktop = native.inputDesktopName();
    const user = process.env.USERNAME ?? "unknown";
    const own = integrityName(loadWinUser32()?.ownIntegrity() ?? null);
    if (session === 0) {
      skip(`running in session 0 (a service) as ${user}, ${own}; no input`);
    }
    if (desktop === null) skip("OpenInputDesktop failed; no input desktop");
    interactive = true;
    return `session ${session}, input desktop "${desktop}", user ${user}, integrity ${own}`;
  });

  const needDesktop = () => {
    if (!interactive || !native) {
      skip("needs an interactive desktop (see the step above)");
    }
    return native as SmokeNative;
  };

  await step("hook fires and ignores injected keys", async () => {
    needDesktop();
    // The app runs the dictation and agent taps at once; so does this.
    const dictation = startRecordingTap("control", { reportInjected: true });
    const agent = startRecordingTap("command");
    try {
      await waitReady(dictation, "control");
      await waitReady(agent, "command");

      const latencies: number[] = [];
      const sends: [string, WinKeyStroke[]][] = [
        ["LCtrl down", [key(VK.LCONTROL, false)]],
        ["LCtrl up", [key(VK.LCONTROL, true)]],
        ["RCtrl down", [key(VK.RCONTROL, false, true)]],
        ["RCtrl up", [key(VK.RCONTROL, true, true)]],
        ["F24 down", [key(VK.F24, false)]],
        ["F24 up", [key(VK.F24, true)]],
      ];
      for (const [label, strokes] of sends) {
        const before = dictation.injected.length;
        const sentAt = Date.now();
        const sent = sendKeys(strokes);
        check(sent === strokes.length, `SendInput(${label}) returned ${sent}`);
        const seen = await waitFor(
          () => dictation.injected.length > before,
          1000
        );
        check(seen, `the hook never saw the injected ${label}`);
        latencies.push(dictation.injected[before]!.at - sentAt);
        await sleep(37);
      }

      const seen = dictation.injected.map(
        (event) => `${event.vkCode.toString(16)}:${event.down ? "down" : "up"}`
      );
      check(
        seen.join(",") === "a2:down,a2:up,a3:down,a3:up,0:down,0:up",
        `unexpected injected events: ${seen.join(",")}`
      );
      check(
        dictation.events.length === 0 && agent.events.length === 0,
        `injected keys reached the detector: ${[...dictation.events, ...agent.events].join(",")}`
      );
      // If the pump only woke on its 100 ms timeout, the median would be ~50 ms.
      const mid = median(latencies);
      check(mid < 30, `hook latency median ${mid} ms; the pump is not woken`);
      return `saw ${seen.join(", ")}; 0 taps from injected input; latency median ${mid} ms, max ${Math.max(...latencies)} ms`;
    } finally {
      dictation.stop();
      agent.stop();
    }
  });

  await step("hook drives the double-tap (test mode)", async () => {
    needDesktop();
    const recorder = startRecordingTap("control", { includeInjected: true });
    try {
      await waitReady(recorder, "control");
      const detector = createDictationTapDetector();
      const actions: string[] = [];
      let fed = 0;
      const feed = () => {
        for (; fed < recorder.events.length; fed += 1) {
          const event = recorder.events[fed]!;
          const action = detector.push(
            event === "other"
              ? { at: Date.now(), commandDown: true, otherKey: true }
              : {
                  at: Date.now(),
                  commandDown: event === "command:true",
                  otherKey: false,
                },
            false
          );
          if (action) actions.push(action);
        }
      };
      const sendAndFeed = async (strokes: WinKeyStroke[], gap = 40) => {
        for (const stroke of strokes) {
          check(sendKeys([stroke]) === 1, "SendInput failed");
          await sleep(gap);
          feed();
        }
      };

      await sendAndFeed(tap(VK.LCONTROL));
      await sleep(60);
      await sendAndFeed(tap(VK.RCONTROL, true));
      check(
        actions.join(",") === "start",
        `left then right Ctrl taps gave [${actions.join(",")}] (events ${recorder.events.join(",")})`
      );

      await sleep(500);
      const chordStart = recorder.events.length;
      await sendAndFeed([
        key(VK.LCONTROL, false),
        ...tap(VK.F24),
        key(VK.LCONTROL, true),
      ]);
      const chord = recorder.events.slice(chordStart).join(",");
      check(
        chord === "command:true,other,command:false",
        `Ctrl+F24 gave ${chord}`
      );

      const shiftStart = recorder.events.length;
      await sendAndFeed(tap(VK.LSHIFT));
      check(
        recorder.events.length === shiftStart,
        "Shift reached the Ctrl tap"
      );
      return `events ${recorder.events.join(",")}; detector: ${actions.join(",")}`;
    } finally {
      recorder.stop();
    }
  });

  await step("hook cost: 1,000 keys through the real hook", async () => {
    needDesktop();
    // Both taps, as the app runs them, each timing every call it gets.
    const dictation = startRecordingTap("control", {
      includeInjected: true,
      measure: true,
    });
    const agent = startRecordingTap("command", {
      includeInjected: true,
      measure: true,
    });
    const KEYS = 1000;
    const KEYS_PER_BATCH = 5;
    const batches: { sentAt: number; events: number }[] = [];
    try {
      await waitReady(dictation, "control");
      await waitReady(agent, "command");
      for (let first = 0; first < KEYS; first += KEYS_PER_BATCH) {
        const strokes: WinKeyStroke[] = [];
        for (let index = first; index < first + KEYS_PER_BATCH; index += 1) {
          // Every tenth key is a Ctrl tap, so the state machine posts too.
          strokes.push(...(index % 10 === 9 ? tap(VK.LCONTROL) : tap(VK.F24)));
        }
        const sentAt = performance.timeOrigin + performance.now();
        const sent = sendKeys(strokes);
        check(sent === strokes.length, `SendInput returned ${sent}`);
        batches.push({ sentAt, events: sent });
        await sleep(2);
      }
      await sleep(500);
    } finally {
      dictation.stop();
      agent.stop();
    }
    await waitFor(
      () => dictation.timings !== null && agent.timings !== null,
      3000
    );
    const sentEvents = batches.reduce((sum, batch) => sum + batch.events, 0);
    const report: string[] = [`${KEYS} keys = ${sentEvents} hook events`];
    let worstP99 = 0;
    for (const [label, recorder] of [
      ["control tap", dictation],
      ["command tap", agent],
    ] as const) {
      const timings = recorder.timings;
      check(timings, `the ${label} never reported its timings`);
      check(timings.dropped === 0, `${label} dropped ${timings.dropped}`);
      check(
        timings.callbackMs.length === sentEvents,
        `the ${label} timed ${timings.callbackMs.length} calls for ${sentEvents} events`
      );
      const callback = timings.callbackMs;
      const p99 = percentile(callback, 99);
      worstP99 = Math.max(worstP99, p99);

      // SendInput → our callback starting, per event, on one clock.
      const delivery: number[] = [];
      let index = 0;
      for (const batch of batches) {
        for (let n = 0; n < batch.events; n += 1, index += 1) {
          delivery.push(timings.startedAtMs[index]! - batch.sentAt);
        }
      }
      let longestGap = 0;
      for (let n = 1; n < timings.startedAtMs.length; n += 1) {
        longestGap = Math.max(
          longestGap,
          timings.startedAtMs[n]! - timings.startedAtMs[n - 1]!
        );
      }
      report.push(
        `${label}: callback p50 ${ms(percentile(callback, 50))}, p99 ${ms(p99)}, max ${ms(Math.max(...callback))}; ` +
          `SendInput→callback p50 ${ms(percentile(delivery, 50))}, p99 ${ms(percentile(delivery, 99))}, max ${ms(Math.max(...delivery))}; ` +
          `longest gap between calls ${ms(longestGap)} (sender pauses ~2 ms per ${KEYS_PER_BATCH * 2} events)`
      );
    }
    check(
      worstP99 < 20,
      `callback p99 ${ms(worstP99)} is over 20 ms: ${report.join("; ")}`
    );
    return report.join("; ");
  });

  let hwnd = 0n;
  let pump: NodeJS.Timeout | null = null;
  let focused = false;
  const pasteText = `Collabute smoke ${process.pid} ✓ é`;

  await step("test window takes focus", async () => {
    const win = needDesktop();
    hwnd = win.createEditWindow();
    check(hwnd !== 0n, "CreateWindowExW(EDIT) failed");
    pump = setInterval(() => win.pumpMessages(), 5);
    await sleep(200);
    // Windows lets the process that sent the last input take the foreground.
    sendKeys(tap(VK.F24));
    await sleep(50);
    for (let attempt = 0; attempt < 10 && !focused; attempt += 1) {
      focused = win.focus(hwnd);
      if (!focused) await sleep(100);
    }
    if (!focused) {
      skip(
        `SetForegroundWindow was refused (foreground is ${win.foregroundWindow()})`
      );
    }
    return `EDIT window ${hwnd} is the foreground window`;
  });

  const needFocus = () => {
    const win = needDesktop();
    if (!focused) skip("needs the test window in front (see above)");
    return win;
  };

  const setClipboard = (text: string) => {
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "Set-Clipboard -Value $env:SMOKE_CLIPBOARD; (Get-Clipboard -Raw)",
      ],
      { env: { ...process.env, SMOKE_CLIPBOARD: text }, encoding: "utf8" }
    );
  };

  await step("Ctrl+V pastes into the focused window", async () => {
    const win = needFocus();
    win.setWindowText(hwnd, "");
    setClipboard(pasteText);
    win.focus(hwnd);
    const ok = await postControlV();
    check(ok, "postControlV() returned false");
    const arrived = await waitFor(
      () => win.windowText(hwnd).includes(pasteText),
      2000
    );
    check(
      arrived,
      `window text is ${JSON.stringify(win.windowText(hwnd))}, expected the clipboard`
    );
    return `pasted ${JSON.stringify(pasteText)}`;
  });

  await step("Ctrl+V waits for a held modifier", async () => {
    const win = needFocus();
    win.setWindowText(hwnd, "");
    win.focus(hwnd);
    check(sendKeys([key(VK.LSHIFT, false)]) === 1, "SendInput(Shift) failed");
    const startedAt = Date.now();
    let resolvedAt = 0;
    const paste = postControlV().then((ok) => {
      resolvedAt = Date.now();
      return ok;
    });
    await sleep(250);
    const textWhileHeld = win.windowText(hwnd);
    const pendingWhileHeld = resolvedAt === 0;
    sendKeys([key(VK.LSHIFT, true)]);
    const ok = await paste;
    check(pendingWhileHeld, "paste did not wait for Shift to be released");
    check(textWhileHeld === "", "something was pasted while Shift was held");
    check(ok, "postControlV() returned false after Shift was released");
    const arrived = await waitFor(
      () => win.windowText(hwnd).includes(pasteText),
      2000
    );
    check(arrived, `window text is ${JSON.stringify(win.windowText(hwnd))}`);
    return `waited ${resolvedAt - startedAt} ms for Shift, then pasted`;
  });

  await step("front app: our own window", () => {
    const win = needFocus();
    win.focus(hwnd);
    const front = loadWinUser32()?.foregroundProcess();
    check(front, "foregroundProcess() returned null");
    check(
      front.pid === process.pid,
      `front pid ${front.pid} != ${process.pid}`
    );
    check(
      /node(\.exe)?$/i.test(front.imagePath),
      `unexpected image ${front.imagePath}`
    );
    const context = captureWindowsVoiceContext();
    check(
      Object.keys(context).length === 0,
      `own window should give {}, got ${JSON.stringify(context)}`
    );
    return `${front.imagePath} (pid ${front.pid}); captureVoiceContext → {}`;
  });

  let ownLevel: number | null = null;
  await step("integrity levels read from real tokens", () => {
    const win = needFocus();
    win.focus(hwnd);
    const user32 = loadWinUser32();
    check(user32, "user32 did not load");
    ownLevel = user32.ownIntegrity();
    check(ownLevel !== null, "ownIntegrity() could not read our token");
    check(
      ownLevel >= 0x1000 && ownLevel <= 0x4000,
      `implausible own level 0x${ownLevel.toString(16)}`
    );
    const front = user32.foregroundIntegrity();
    check(
      front === ownLevel,
      `our own window reads ${integrityName(front)}, we are ${integrityName(ownLevel)}`
    );
    check(!foregroundIsAboveUs(user32), "our own window counts as above us");
    return `we run at ${integrityName(ownLevel)}; our window in front reads the same; not above us`;
  });

  // A copy of node.exe labelled low integrity starts at low integrity, so our
  // window (medium or high) is "elevated" relative to it, like an admin app is
  // to a normal Collabute. It runs the app's own postControlV.
  let lowNode: string | null = null;
  const lowChild = async (mode: string) => {
    if (!lowNode) {
      const dir = mkdtempSync(path.join(tmpdir(), "collabute-smoke-low-"));
      lowNode = path.join(dir, "node-low.exe");
      copyFileSync(process.execPath, lowNode);
      execFileSync("icacls.exe", [lowNode, "/setintegritylevel", "low"], {
        stdio: "ignore",
      });
    }
    return runChild(lowNode, [process.argv[1]!, mode]);
  };

  await step("elevated front app: Ctrl+V is not sent", async () => {
    const win = needFocus();
    win.setWindowText(hwnd, "");
    setClipboard(pasteText);
    check(win.focus(hwnd), "lost focus before the check");
    const child = await lowChild("--child-paste-check");
    check(
      child.result,
      `the low-integrity child gave no result (exit ${child.code}): ${child.output.slice(-400)}`
    );
    const { own, front, above, pasted } = child.result as {
      own: number | null;
      front: number | "unknown" | null;
      above: boolean;
      pasted: boolean;
    };
    check(
      own !== null && ownLevel !== null && own < ownLevel,
      `the child runs at ${integrityName(own)}, not below us (${integrityName(ownLevel)})`
    );
    check(
      above,
      `the child sees ${integrityName(front)} in front and doesn't count it as above ${integrityName(own)}`
    );
    check(!pasted, "postControlV() returned true into a higher window");
    await sleep(300);
    const text = win.windowText(hwnd);
    check(text === "", `text arrived anyway: ${JSON.stringify(text)}`);
    return `child at ${integrityName(own)} sees ${integrityName(front)} in front → above us; postControlV() returned false and sent nothing`;
  });

  await step("UIPI drops a raw Ctrl+V and still reports success", async () => {
    // The reason for the check above: without it, SendInput says 4 of 4 and
    // the text never arrives, so the app would report "pasted".
    const win = needFocus();
    win.setWindowText(hwnd, "");
    setClipboard(pasteText);
    check(win.focus(hwnd), "lost focus before the raw send");
    const child = await lowChild("--child-raw-control-v");
    check(
      child.result,
      `the low-integrity child gave no result (exit ${child.code}): ${child.output.slice(-400)}`
    );
    const { sent } = child.result as { sent: number };
    // The point of this step: SendInput claims all four went in.
    check(
      sent === 4,
      `SendInput returned ${sent} of 4, so it didn't report success`
    );
    await sleep(500);
    const text = win.windowText(hwnd);
    check(
      !text.includes(pasteText),
      `UIPI didn't block it: SendInput returned ${sent} and the text arrived`
    );
    return `SendInput returned ${sent} of 4, and nothing arrived (window text ${JSON.stringify(text)})`;
  });

  if (pump) clearInterval(pump);
  if (hwnd && native) (native as SmokeNative).destroyWindow(hwnd);

  await step("front app: another process", async () => {
    needDesktop();
    const child = spawn("notepad.exe", [], {
      detached: false,
      stdio: "ignore",
    });
    try {
      let context: { appName?: string } = {};
      const named = await waitFor(() => {
        context = captureWindowsVoiceContext();
        return /notepad/i.test(context.appName ?? "");
      }, 8000);
      if (!named) {
        const front = loadWinUser32()?.foregroundProcess();
        skip(
          `Notepad never came to the front (front is ${front?.imagePath ?? "unknown"}, context ${JSON.stringify(context)})`
        );
      }
      return `captureVoiceContext → ${JSON.stringify(context)}`;
    } finally {
      child.kill();
      try {
        execFileSync("taskkill.exe", ["/F", "/IM", "notepad.exe"], {
          stdio: "ignore",
        });
      } catch {
        // Already gone.
      }
    }
  });

  finish();
}

if (process.platform !== "win32") {
  console.error("windows-input-smoke runs on Windows only.");
  process.exit(1);
}

// Child modes, run by the elevated-front-app steps from a low-integrity copy
// of node.exe. Each prints one JSON line.
async function runChildMode(mode: string) {
  const user32 = loadWinUser32();
  if (!user32) {
    console.log(JSON.stringify({ error: "user32 did not load" }));
    process.exit(1);
  }
  if (mode === "--child-paste-check") {
    const own = user32.ownIntegrity();
    const front = user32.foregroundIntegrity();
    const above = foregroundIsAboveUs(user32);
    const pasted = await postControlV({ native: user32 });
    console.log(JSON.stringify({ own, front, above, pasted }));
  } else {
    const strokes = [
      key(VK.CONTROL, false),
      key(VK.V, false),
      key(VK.V, true),
      key(VK.CONTROL, true),
    ];
    console.log(JSON.stringify({ sent: sendKeys(strokes) }));
  }
  process.exit(0);
}

const childMode = process.argv.find((arg) => arg.startsWith("--child-"));
const packagedIndex = process.argv.indexOf("--packaged");
if (childMode) {
  void runChildMode(childMode);
} else if (packagedIndex !== -1) {
  const appDir = process.argv[packagedIndex + 1];
  if (!appDir) {
    console.error("Usage: smoke.cjs --packaged <win-unpacked dir>");
    process.exit(1);
  }
  void checkPackagedApp(appDir);
} else {
  void runLive();
}
