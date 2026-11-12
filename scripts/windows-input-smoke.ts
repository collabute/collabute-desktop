/**
 * Windows smoke test for the dictation input layer: the WH_KEYBOARD_LL tap,
 * Ctrl+V through SendInput, the front-app lookup, and Koffi packaging, plus
 * the meeting detector's foreground-window and window-list probe.
 *
 * It runs the real modules on a real Windows desktop, under Node like
 * Electron's main process, so it is bundled first:
 *
 *   bun build scripts/windows-input-smoke.ts --target=node --format=cjs \
 *     --external koffi --outfile out/windows-input-smoke/smoke.cjs
 *   node out/windows-input-smoke/smoke.cjs
 *   node out/windows-input-smoke/smoke.cjs --packaged out/release/win-unpacked
 *
 * For --packaged, package the app with scripts/windows-koffi-probe.ts bundled
 * as its main entry first (see that file and windows-input-smoke.yml); the
 * app.asar steps start the packaged exe, which then runs only that probe.
 *
 * Each step prints PASS, FAIL or SKIPPED with the reason. A step that needs
 * an interactive desktop reports SKIPPED when the runner has none; it never
 * passes without having checked. Exits 1 if any step failed, and with
 * --require-interactive (as CI runs it) also if any step was skipped.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  appendFileSync,
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";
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
import {
  createWindowsWindowProbe,
  loadWinWindowBinding,
  runPowerShellProcessWindowsQuery,
} from "../src/main/services/meeting-detector-windows";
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
  // win32_<arch>: this script only runs on Windows (see the platform check
  // near the end), and the package is built for the runner's arch.
  const nativeDir = koffiNativeDir(process.platform, process.arch);
  const tempRoot = process.env.RUNNER_TEMP ?? tmpdir();

  await step("packaged app.asar layout for Koffi", () =>
    describeAsarLayout(resources, nativeDir)
  );

  // What the shipped app really does first: loadKoffi resolves koffi from
  // inside app.asar, whose loader takes the binary from app.asar.unpacked.
  await step("packaged app loads Koffi through app.asar, as it does at launch", () =>
    withAppCopy(appDir, tempRoot, (copy, work) => verifyAppKoffi(copy, work))
  );

  // The check above must be able to fail: without the unpacked binary, Koffi
  // falls back to resources/koffi, and the check must notice.
  await step("app.asar Koffi check rejects a missing unpacked binary", () =>
    withAppCopy(appDir, tempRoot, (copy, work) => {
      rmSync(unpackedKoffiBinary(path.join(copy, "resources"), nativeDir));
      return expectRejected(() => verifyAppKoffi(copy, work));
    })
  );

  // The rest checks the fallback: resources/koffi, which Koffi uses when the
  // app.asar copy can't load. A plain Node process stands in for the app,
  // so these steps prove that fallback and nothing about app.asar.
  await step("packaged Koffi fallback files (resources/koffi)", () => {
    const binary = path.join(resources, "koffi", nativeDir, "koffi.node");
    const entry = path.join(resources, "koffi", "index.cjs");
    check(existsSync(entry), `missing ${entry}`);
    check(existsSync(binary), `missing ${binary}`);
    return `found ${path.relative(appDir, binary)}`;
  });

  // Copied out of the repo first: win-unpacked sits inside it, and Koffi
  // tries require("@koromix/koffi-win32-<arch>") before resourcesPath, which
  // would find the repo's own node_modules and prove nothing.
  await step("packaged Koffi fallback (resources/koffi) loads its own binary", () =>
    withResourcesCopy(resources, tempRoot, (copy, work) =>
      verifyPackagedKoffi(copy, work)
    )
  );

  // The check above must be able to fail. Each case breaks the copy and
  // expects verifyPackagedKoffi to reject it.
  await step("packaged Koffi fallback check rejects a missing binary", () => {
    // Inside the repo, so Koffi can fall back to the repo's node_modules: the
    // exact case the check exists to catch.
    const inRepo = path.join(process.cwd(), "out");
    mkdirSync(inRepo, { recursive: true });
    return withResourcesCopy(resources, inRepo, (copy, work) => {
      rmSync(path.join(copy, "koffi", nativeDir, "koffi.node"));
      return expectRejected(() => verifyPackagedKoffi(copy, work));
    });
  });

  await step("packaged Koffi fallback check rejects a corrupt binary", () =>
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

/** Must match KOFFI_PROBE_MARKER in scripts/windows-koffi-probe.ts. */
const KOFFI_PROBE_MARKER = "collabute-koffi-probe-v1";

interface AsarEntry {
  files?: Record<string, AsarEntry>;
  size?: number;
  offset?: string;
  unpacked?: boolean;
  link?: string;
}

/**
 * Reads an asar archive's header: an 8-byte pickle holding the header size,
 * then a pickle holding one JSON string. File data starts after the header.
 */
function readAsarHeader(archive: string): {
  root: AsarEntry;
  dataStart: number;
} {
  const fd = openSync(archive, "r");
  try {
    const sizes = Buffer.alloc(8);
    readSync(fd, sizes, 0, 8, 0);
    const headerSize = sizes.readUInt32LE(4);
    const header = Buffer.alloc(headerSize);
    readSync(fd, header, 0, headerSize, 8);
    const jsonLength = header.readUInt32LE(4);
    const root = JSON.parse(
      header.toString("utf8", 8, 8 + jsonLength)
    ) as AsarEntry;
    return { root, dataStart: 8 + headerSize };
  } finally {
    closeSync(fd);
  }
}

/** Every file in the archive as a /-separated path. */
function listAsar(root: AsarEntry, prefix = ""): { file: string; entry: AsarEntry }[] {
  return Object.entries(root.files ?? {}).flatMap(([name, entry]) => {
    const file = prefix ? `${prefix}/${name}` : name;
    return entry.files ? listAsar(entry, file) : [{ file, entry }];
  });
}

function findAsarEntry(root: AsarEntry, file: string): AsarEntry | null {
  let entry: AsarEntry | undefined = root;
  for (const part of file.split("/").filter(Boolean)) {
    entry = entry?.files?.[part];
    if (!entry) return null;
  }
  return entry ?? null;
}

/** A file's bytes, from the archive or from app.asar.unpacked. */
function readAsarFile(archive: string, file: string): Buffer {
  const { root, dataStart } = readAsarHeader(archive);
  const entry = findAsarEntry(root, file);
  if (!entry || entry.files || entry.size === undefined) {
    throw new Error(`${file} isn't a file in ${archive}`);
  }
  if (entry.unpacked) {
    return readFileSync(path.join(`${archive}.unpacked`, ...file.split("/")));
  }
  const data = Buffer.alloc(entry.size);
  const fd = openSync(archive, "r");
  try {
    readSync(fd, data, 0, entry.size, dataStart + Number(entry.offset));
  } finally {
    closeSync(fd);
  }
  return data;
}

/** app.asar.unpacked/node_modules/@koromix/koffi-<platform>-<arch>/<dir>/koffi.node */
function unpackedKoffiBinary(resources: string, nativeDir: string): string {
  return path.join(
    resources,
    "app.asar.unpacked",
    "node_modules",
    "@koromix",
    `koffi-${process.platform}-${process.arch}`,
    nativeDir,
    "koffi.node"
  );
}

/** Lists what the package holds for Koffi, inside app.asar and beside it. */
function describeAsarLayout(resources: string, nativeDir: string): string {
  const archive = path.join(resources, "app.asar");
  check(existsSync(archive), `missing ${archive}`);
  const slash = (file: string) => file.split(path.sep).join("/");
  const { root } = readAsarHeader(archive);
  const listed = listAsar(root);
  const packed = listed
    .filter(({ file }) => /koffi/i.test(file))
    .map(({ file, entry }) => (entry.unpacked ? `${file} (unpacked)` : file));
  const unpackedRoot = path.join(resources, "app.asar.unpacked");
  const unpacked = existsSync(unpackedRoot)
    ? (readdirSync(unpackedRoot, { recursive: true }) as string[])
        .map(slash)
        .filter((file) => /koffi/i.test(file))
    : [];
  console.log(
    `app.asar entries about koffi (${packed.length}):\n  ${packed.join("\n  ")}`
  );
  console.log(
    `app.asar.unpacked entries about koffi (${unpacked.length}):\n  ${unpacked.join("\n  ")}`
  );

  const pkg = `node_modules/@koromix/koffi-${process.platform}-${process.arch}`;
  const binary = `${pkg}/${nativeDir}/koffi.node`;
  const has = (file: string) => findAsarEntry(root, file) !== null;
  check(
    has("node_modules/koffi/package.json"),
    "app.asar has no node_modules/koffi"
  );
  check(has(`${pkg}/package.json`), `app.asar has no ${pkg}`);
  const entry = findAsarEntry(root, binary);
  check(entry !== null, `app.asar lists no ${binary}`);
  check(
    entry.unpacked === true,
    `app.asar packs ${binary} instead of unpacking it`
  );
  check(
    existsSync(unpackedKoffiBinary(resources, nativeDir)),
    `app.asar marks ${binary} unpacked, but app.asar.unpacked has no such file`
  );
  const nodeFiles = unpacked.filter((file) => file.endsWith(".node"));
  return `app.asar holds node_modules/koffi and ${pkg}; ${binary} is marked unpacked; app.asar.unpacked holds ${nodeFiles.length} koffi .node file(s): ${nodeFiles.join(", ")}`;
}

/**
 * Starting the packaged exe runs whatever app.asar's main entry is. Only do
 * it when that entry is the Koffi probe, never the real app.
 */
function requireProbeEntry(resources: string): void {
  const archive = path.join(resources, "app.asar");
  check(existsSync(archive), `missing ${archive}`);
  const pkg = JSON.parse(
    readAsarFile(archive, "package.json").toString("utf8")
  ) as { main?: string };
  const main = (pkg.main ?? "index.js").replace(/^\.\//, "");
  const source = readAsarFile(archive, main).toString("utf8");
  if (!source.includes(KOFFI_PROBE_MARKER)) {
    skip(
      `app.asar's main entry ${main} isn't scripts/windows-koffi-probe.ts, so the exe would start the real app; bundle the probe there before packaging`
    );
  }
}

/** Copies the whole app folder out of the repo, runs, cleans up. */
function withAppCopy(
  appDir: string,
  parent: string,
  run: (copy: string, work: string) => string
): string {
  requireProbeEntry(path.resolve(appDir, "resources"));
  const work = mkdtempSync(path.join(parent, "koffi-app-"));
  try {
    const copy = path.join(work, "app");
    cpSync(appDir, copy, { recursive: true });
    return run(copy, work);
  } finally {
    try {
      rmSync(work, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
    } catch (error) {
      console.warn(`could not remove ${work}: ${String(error)}`);
    }
  }
}

interface KoffiProbeReport {
  marker: string;
  ok: boolean;
  error?: string;
  electron?: string;
  execPath: string;
  resourcesPath?: string;
  entry: string;
  resolved: string | null;
  version?: string;
  cached: string[];
  nativeModules: string[];
  pid?: number;
  ownPid: number;
}

/**
 * Starts the packaged exe from a copy outside the repo, as real Electron with
 * the probe as its main entry, and checks what the probe reports: loadKoffi
 * resolved koffi inside app.asar, and the one koffi.node Windows mapped into
 * the process is app.asar.unpacked's.
 */
function verifyAppKoffi(copy: string, work: string): string {
  const exes = readdirSync(copy).filter(
    (file) =>
      file.toLowerCase().endsWith(".exe") &&
      !/^(elevate|uninstall)/i.test(file)
  );
  check(exes.length === 1, `expected one app exe in ${copy}, found ${JSON.stringify(exes)}`);
  const exe = path.join(copy, exes[0]!);
  const resources = path.join(copy, "resources");
  const nativeDir = koffiNativeDir(process.platform, process.arch);
  const outFile = path.join(work, "koffi-probe.json");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    COLLABUTE_KOFFI_PROBE_OUT: outFile,
  };
  // Real Electron, as the app starts: not Node mode, no injected modules.
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  const child = spawnSync(exe, [], {
    cwd: work,
    env,
    encoding: "utf8",
    timeout: 60_000,
    windowsHide: true,
  });
  if (!existsSync(outFile)) {
    throw new Error(
      `${exes[0]} wrote no report (exit ${child.status}, signal ${child.signal}${child.error ? `, ${child.error.message}` : ""}): ${`${child.stdout ?? ""}${child.stderr ?? ""}`.trim().slice(-400)}`
    );
  }
  const report = JSON.parse(readFileSync(outFile, "utf8")) as KoffiProbeReport;
  console.log(`Koffi probe report: ${JSON.stringify(report)}`);

  const norm = (file: string) =>
    path.resolve(file.replace(/^\\\\\?\\/, "")).toLowerCase();
  const inside = (file: string, dir: string) =>
    norm(file).startsWith(norm(dir) + path.sep);
  const rel = (file: string) => path.relative(copy, file);
  check(report.marker === KOFFI_PROBE_MARKER, "the report isn't the probe's");
  if (!report.ok) {
    throw new Error(
      `Koffi failed to load in the packaged app: ${report.error}; resolved ${report.resolved}`
    );
  }
  check(
    typeof report.electron === "string",
    "the probe ran without Electron, not as the app runs"
  );
  check(
    report.resourcesPath !== undefined &&
      norm(report.resourcesPath) === norm(resources),
    `process.resourcesPath was ${report.resourcesPath}, expected ${resources}`
  );
  check(
    report.resolved !== null &&
      inside(report.resolved, path.join(resources, "app.asar", "node_modules", "koffi")),
    `loadKoffi resolved ${report.resolved}, not koffi inside app.asar`
  );
  const koffiNatives = report.nativeModules.filter(
    (file) => path.basename(file).toLowerCase() === "koffi.node"
  );
  const expected = unpackedKoffiBinary(resources, nativeDir);
  check(
    koffiNatives.length === 1 && norm(koffiNatives[0]!) === norm(expected),
    `Windows mapped ${JSON.stringify(koffiNatives)}, expected only ${expected}`
  );
  check(
    report.pid === report.ownPid,
    `GetCurrentProcessId gave ${report.pid}, expected ${report.ownPid}`
  );
  const cachedNative = report.cached.filter((file) => file.endsWith(".node"));
  return `Electron ${report.electron}, koffi ${report.version}: loadKoffi resolved ${rel(report.resolved!)}; Windows mapped ${rel(koffiNatives[0]!)}; Node cached it as ${cachedNative.map(rel).join(", ") || "nothing"}`;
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
  /** Moves the pointer to the middle of a window. */
  pointAtWindow: (hwnd: bigint) => boolean;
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
  koffi.struct("SMOKE_RECT", {
    left: "int32",
    top: "int32",
    right: "int32",
    bottom: "int32",
  });
  const GetWindowRect = user32.func(
    "int __stdcall GetWindowRect(void *hWnd, _Out_ SMOKE_RECT *lpRect)"
  );
  const SetCursorPos = user32.func("int __stdcall SetCursorPos(int X, int Y)");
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
    pointAtWindow: (hwnd) => {
      const rect: { left?: number; top?: number; right?: number; bottom?: number } = {};
      if (!GetWindowRect(hwnd, rect)) return false;
      const x = Math.round(((rect.left ?? 0) + (rect.right ?? 0)) / 2);
      const y = Math.round(((rect.top ?? 0) + (rect.bottom ?? 0)) / 2);
      return !!SetCursorPos(x, y);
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

const INPUT_MOUSE = 0;
const MOUSEEVENTF_LEFTDOWN = 0x0002;
const MOUSEEVENTF_LEFTUP = 0x0004;

/**
 * One left button press or release where the pointer is, through SendInput.
 * MOUSEINPUT shares INPUT's union with KEYBDINPUT; its dwFlags sits 12 bytes
 * in (after dx, dy and mouseData) on both 32- and 64-bit Windows.
 */
function sendLeftButton(down: boolean): number {
  const native = loadWinUser32();
  const layout = inputLayoutForArch(process.arch);
  if (!native || !layout) throw new Error("user32 or INPUT layout missing");
  const buffer = Buffer.alloc(layout.size);
  buffer.writeUInt32LE(INPUT_MOUSE, layout.type);
  buffer.writeUInt32LE(
    down ? MOUSEEVENTF_LEFTDOWN : MOUSEEVENTF_LEFTUP,
    layout.ki + 12
  );
  return native.sendInput(buffer, 1, layout.size);
}

interface TapRecorder {
  events: string[];
  injected: { vkCode: number; down: boolean; at: number }[];
  ready: boolean;
  failed: string | null;
  exitCode: number | null;
  timings: WinHookTimings | null;
  /** Whether the mouse hook installed beside the keyboard hook. */
  mouseHook: boolean | null;
  stop: () => void;
}

function startRecordingTap(
  modifier: DictationModifier,
  testing: Omit<
    WinKeyTapTesting,
    "onInjectedKey" | "onExit" | "onHookTimings" | "onMouseHook"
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
    mouseHook: null,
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
      watchdog: testing.watchdog,
      exposeRehook: testing.exposeRehook,
      onRehook: testing.onRehook,
      onInjectedKey: testing.reportInjected
        ? (event) => recorder.injected.push({ ...event, at: Date.now() })
        : undefined,
      onExit: (code) => {
        recorder.exitCode = code;
      },
      onMouseHook: (installed) => {
        recorder.mouseHook = installed;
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

/**
 * A second WH_KEYBOARD_LL hook that swallows some keys (returns 1 without
 * CallNextHookEx), as PowerToys Keyboard Manager or an AutoHotkey remap do.
 * Windows calls the newest hook first, so installing this before our tap
 * makes it run after ours: we see the key, the rest of the system doesn't.
 */
const SWALLOW_HOOK_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const koffi = require(workerData.koffiPath);
const control = new Int32Array(workerData.controlSab);
const user32 = koffi.load("user32.dll");
const kernel32 = koffi.load("kernel32.dll");
const INFO = koffi.struct({ vkCode: "uint32", scanCode: "uint32", flags: "uint32", time: "uint32", dwExtraInfo: "uintptr" });
const Proto = koffi.proto("intptr __stdcall SmokeSwallowProc(int nCode, uintptr wParam, void *lParam)");
const SetWindowsHookExW = user32.func("void * __stdcall SetWindowsHookExW(int idHook, SmokeSwallowProc *lpfn, void *hmod, uint32 dwThreadId)");
const CallNextHookEx = user32.func("intptr __stdcall CallNextHookEx(void *hhk, int nCode, uintptr wParam, void *lParam)");
const UnhookWindowsHookEx = user32.func("int __stdcall UnhookWindowsHookEx(void *hhk)");
const MsgWaitForMultipleObjectsEx = user32.func("uint32 __stdcall MsgWaitForMultipleObjectsEx(uint32 nCount, void *pHandles, uint32 dwMilliseconds, uint32 dwWakeMask, uint32 dwFlags)");
// MSG is 48 bytes on 64-bit Windows; the pump never reads it.
const PeekMessageW = user32.func("int __stdcall PeekMessageW(void *lpMsg, void *hWnd, uint32 wMsgFilterMin, uint32 wMsgFilterMax, uint32 wRemoveMsg)");
const GetModuleHandleW = kernel32.func("void * __stdcall GetModuleHandleW(const char16_t *lpModuleName)");
const swallow = new Set(workerData.vks);
let swallowed = 0;
let hook = null;
const callback = koffi.register((nCode, wParam, lParam) => {
  if (nCode >= 0) {
    try {
      if (swallow.has(koffi.decode(lParam, INFO).vkCode)) {
        swallowed += 1;
        return 1;
      }
    } catch {}
  }
  return CallNextHookEx(hook, nCode, wParam, lParam);
}, koffi.pointer(Proto));
hook = SetWindowsHookExW(13, callback, GetModuleHandleW(null), 0);
if (hook == null || hook === 0 || hook === 0n) {
  koffi.unregister(callback);
  parentPort.postMessage({ type: "error" });
} else {
  parentPort.postMessage({ type: "ready" });
  const msg = Buffer.alloc(64);
  while (Atomics.load(control, 0) === 0) {
    MsgWaitForMultipleObjectsEx(0, null, 100, 0x04ff, 0x0004);
    while (Atomics.load(control, 0) === 0 && PeekMessageW(msg, null, 0, 0, 1)) {}
  }
  UnhookWindowsHookEx(hook);
  koffi.unregister(callback);
  parentPort.postMessage({ type: "done", swallowed });
}
`;

interface SwallowHook {
  /** Unhooks, and resolves with how many key events it swallowed. */
  stop: () => Promise<number>;
}

async function startSwallowHook(vks: readonly number[]): Promise<SwallowHook> {
  const koffiPath = resolveKoffiModulePath();
  check(koffiPath, "Koffi didn't resolve for the swallowing hook");
  const control = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(SWALLOW_HOOK_SOURCE, {
    eval: true,
    workerData: { koffiPath, controlSab: control.buffer, vks: [...vks] },
  });
  // Set from worker events, so kept in an object TypeScript won't narrow.
  const status: {
    state: "starting" | "ready" | "error";
    swallowed: number | null;
  } = { state: "starting", swallowed: null };
  worker.on("message", (message: { type: string; swallowed?: number }) => {
    if (message.type === "ready") status.state = "ready";
    if (message.type === "error") status.state = "error";
    if (message.type === "done") status.swallowed = message.swallowed ?? 0;
  });
  worker.on("error", () => {
    status.state = "error";
  });
  const stop = async () => {
    Atomics.store(control, 0, 1);
    await waitFor(() => status.swallowed !== null, 3000);
    await worker.terminate();
    const swallowed = status.swallowed;
    check(swallowed !== null, "the swallowing hook never reported back");
    return swallowed;
  };
  await waitFor(() => status.state !== "starting", 5000);
  if (status.state !== "ready") {
    await worker.terminate();
    throw new Error("the swallowing hook didn't install");
  }
  return { stop };
}

/**
 * Feeds a recorder's events to the app's double-tap detector as they arrive,
 * the way system-dictation.ts does, and collects what it decides.
 */
function detectorFor(recorder: TapRecorder) {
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
  return { actions, feed };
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

  await step("watchdog: a hook reinstall leaves the double-tap working", async () => {
    // Windows silently removes a hook that is too slow; the worker's watchdog
    // then reinstalls both hooks. Here the reinstall is forced, then a real
    // double-tap must still come through the new hook. Before that, keys the
    // hook does see must never set the watchdog off.
    needDesktop();
    const watch: { rehook: (() => void) | null; rehooks: boolean[] } = {
      rehook: null,
      rehooks: [],
    };
    const recorder = startRecordingTap("control", {
      includeInjected: true,
      watchdog: {
        checkMs: 100,
        staleMs: 500,
        minReinstallMs: 60_000,
        reinstallAttempts: 3,
      },
      exposeRehook: (rehook) => {
        watch.rehook = rehook;
      },
      onRehook: (mouse) => watch.rehooks.push(mouse),
    });
    // A function, so a check on one count doesn't narrow the next.
    const rehookCount = (): number => watch.rehooks.length;
    try {
      await waitReady(recorder, "control");
      for (let i = 0; i < 10; i += 1) {
        check(sendKeys(tap(VK.F24)) === 2, "SendInput failed");
        await sleep(150);
      }
      await sleep(300);
      check(
        rehookCount() === 0,
        `the watchdog reinstalled ${rehookCount()} time(s) while the hook saw every key`
      );

      const rehook = watch.rehook;
      check(rehook, "the tap never handed over its reinstall switch");
      rehook();
      await waitFor(
        () => rehookCount() > 0 || recorder.failed !== null,
        3000
      );
      check(!recorder.failed, `the reinstall failed: ${recorder.failed}`);
      check(
        rehookCount() === 1,
        `expected one reinstall, saw ${rehookCount()}`
      );

      const { actions, feed } = detectorFor(recorder);
      const start = recorder.events.length;
      for (const stroke of [...tap(VK.LCONTROL), ...tap(VK.LCONTROL)]) {
        check(sendKeys([stroke]) === 1, "SendInput failed");
        await sleep(40);
        feed();
      }
      await sleep(100);
      feed();
      const after = recorder.events.slice(start).join(",");
      check(
        actions.includes("start"),
        `a double-tap after the reinstall gave [${actions.join(",")}] (events ${after})`
      );
      check(!recorder.failed, `the tap failed after the reinstall: ${recorder.failed}`);
      return `10 seen keys: no reinstall; forced reinstall (mouse hook ${watch.rehooks[0] ? "back in" : "missing"}); double-tap after it → ${actions.join(",")} (events ${after})`;
    } finally {
      recorder.stop();
    }
  });

  await step("a key another hook swallows: held repeats are no taps", async () => {
    needDesktop();
    const user32 = loadWinUser32();
    check(user32, "user32 did not load");
    // Installed first, so it runs after our tap: we see Ctrl, nothing else does.
    const swallower = await startSwallowHook([VK.LCONTROL]);
    let swallowed = -1;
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
      const send = async (stroke: WinKeyStroke, thenMs: number) => {
        check(sendKeys([stroke]) === 1, "SendInput failed");
        await sleep(thenMs);
        feed();
      };
      let ctrlSent = 0;
      const ctrl = async (up: boolean, thenMs: number) => {
        ctrlSent += 1;
        await send(key(VK.LCONTROL, up), thenMs);
      };

      // 1. Hold Ctrl for ~1.5 s, repeating like Windows: 250 ms, then ~33 ms.
      await ctrl(false, 250);
      const osDuringHold = user32.isKeyDown(VK.LCONTROL);
      const holdUntil = Date.now() + 1250;
      while (Date.now() < holdUntil) await ctrl(false, 33);
      await ctrl(true, 80);
      const hold = recorder.events.slice(0, fed).join(",");
      check(
        hold === "command:true,command:false",
        `holding a swallowed Ctrl gave ${hold}`
      );
      check(actions.length === 0, `holding Ctrl gave [${actions.join(",")}]`);

      // 2. Hold, F24, release, then one quick tap.
      await sleep(500);
      const chordStart = fed;
      await ctrl(false, 60);
      await send(key(VK.F24, false), 30);
      await send(key(VK.F24, true), 30);
      await ctrl(true, 120);
      await ctrl(false, 60);
      await ctrl(true, 80);
      const chord = recorder.events.slice(chordStart, fed).join(",");
      check(
        chord ===
          "command:true,other,command:false,command:true,command:false",
        `hold, F24, release, tap gave ${chord}`
      );
      check(
        actions.length === 0,
        `hold, F24, release, tap gave [${actions.join(",")}]`
      );

      // 3. A real double-tap of the swallowed key still starts.
      await sleep(600);
      await ctrl(false, 50);
      await ctrl(true, 120);
      await ctrl(false, 50);
      await ctrl(true, 80);
      check(
        actions.join(",") === "start",
        `a double-tap of the swallowed Ctrl gave [${actions.join(",")}]`
      );

      recorder.stop();
      swallowed = await swallower.stop();
      check(
        swallowed === ctrlSent,
        `the other hook swallowed ${swallowed} of ${ctrlSent} Ctrl events`
      );
      return `the other hook swallowed all ${swallowed} Ctrl events; GetAsyncKeyState read Ctrl as ${osDuringHold ? "DOWN" : "UP"} during the hold; hold → ${hold}; hold, F24, release, tap → ${chord}; detector: ${actions.join(",")}`;
    } finally {
      recorder.stop();
      if (swallowed < 0) await swallower.stop().catch(() => 0);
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

  await step("two quick Ctrl+clicks are no double-tap; two Ctrl taps are", async () => {
    const win = needFocus();
    win.setWindowText(hwnd, "");
    win.focus(hwnd);
    check(win.pointAtWindow(hwnd), "couldn't move the pointer onto the test window");
    const recorder = startRecordingTap("control", { includeInjected: true });
    try {
      await waitReady(recorder, "control");
      check(recorder.mouseHook === true, "the mouse hook didn't install");
      const { actions, feed } = detectorFor(recorder);
      const send = async (run: () => number, label: string, gap = 30) => {
        check(run() === 1, `SendInput(${label}) failed`);
        await sleep(gap);
        feed();
      };
      // Each one is short enough to be a tap (under 280 ms) if the click
      // didn't count, and the two are close enough to be a double-tap.
      const ctrlClick = async () => {
        await send(() => sendKeys([key(VK.LCONTROL, false)]), "Ctrl down");
        await send(() => sendLeftButton(true), "left down", 15);
        await send(() => sendLeftButton(false), "left up");
        await send(() => sendKeys([key(VK.LCONTROL, true)]), "Ctrl up");
      };
      const startedAt = Date.now();
      await ctrlClick();
      await sleep(60);
      await ctrlClick();
      const tookMs = Date.now() - startedAt;
      const clicks = recorder.events.slice();
      check(
        clicks.filter((event) => event === "other").length === 2,
        `the clicks weren't seen while Ctrl was held: events ${clicks.join(",")}`
      );
      check(
        actions.length === 0,
        `two Ctrl+clicks gave [${actions.join(",")}] (events ${clicks.join(",")})`
      );

      // Negative twin: the same timing without the clicks is a double-tap.
      await sleep(600);
      await send(() => sendKeys([key(VK.LCONTROL, false)]), "Ctrl down", 60);
      await send(() => sendKeys([key(VK.LCONTROL, true)]), "Ctrl up", 60);
      await send(() => sendKeys([key(VK.LCONTROL, false)]), "Ctrl down", 60);
      await send(() => sendKeys([key(VK.LCONTROL, true)]), "Ctrl up", 30);
      check(
        actions.join(",") === "start",
        `a plain Ctrl double-tap gave [${actions.join(",")}] (events ${recorder.events.join(",")})`
      );
      return `Ctrl+click twice in ${tookMs} ms: events ${clicks.join(",")}, no tap; plain double-tap → ${actions.join(",")}`;
    } finally {
      recorder.stop();
    }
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

  await step("meeting detector: foreground window and window list (Koffi)", async () => {
    const win = needFocus();
    const title = `Collabute meeting probe ${process.pid}`;
    win.setWindowText(hwnd, title);
    win.focus(hwnd);
    const binding = loadWinWindowBinding();
    check(binding, "loadWinWindowBinding() returned null");
    const probe = createWindowsWindowProbe(binding);

    const startedAt = performance.now();
    const foreground = probe.foregroundWindow();
    const foregroundMs = performance.now() - startedAt;
    check(foreground, "foregroundWindow() returned null");
    const [processName = "", windowTitle = ""] = foreground.split("||");
    check(
      processName.toLowerCase() === "node",
      `foreground process name ${JSON.stringify(processName)}, expected node`
    );
    check(
      windowTitle === title,
      `foreground title ${JSON.stringify(windowTitle)}, expected ${JSON.stringify(title)}`
    );

    const listStartedAt = performance.now();
    const listed = probe.processWindows(["NODE"]);
    const listMs = performance.now() - listStartedAt;
    const titles = listed.split("\n").map((line) => line.trim());
    check(
      titles.includes(title),
      `window list for node is ${JSON.stringify(listed)}, expected it to include ${JSON.stringify(title)}`
    );

    return `${JSON.stringify(foreground)} in ${foregroundMs.toFixed(2)} ms; node windows ${JSON.stringify(titles)} in ${listMs.toFixed(2)} ms`;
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
  const lowChild = async (mode: string, extra: string[] = []) => {
    if (!lowNode) {
      const dir = mkdtempSync(path.join(tmpdir(), "collabute-smoke-low-"));
      lowNode = path.join(dir, "node-low.exe");
      copyFileSync(process.execPath, lowNode);
      execFileSync("icacls.exe", [lowNode, "/setintegritylevel", "low"], {
        stdio: "ignore",
      });
    }
    return runChild(lowNode, [process.argv[1]!, mode, ...extra]);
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

  await step("a normal-level hook while a higher-level window is in front (admin app)", async () => {
    // Behind step 14 of docs/windows-voice-test-checklist.md: a
    // low-integrity copy of node runs the app's hook while our (medium)
    // window is in front, as a normal Collabute does while an administrator
    // window is in front. Run 41973249994 saw 0 of 4 Ctrl events, which the
    // checklist now gives as the expected result. Either outcome passes; the
    // detail says which one Windows chose.
    const win = needFocus();
    win.focus(hwnd);
    const readyFile = path.join(
      mkdtempSync(path.join(tmpdir(), "collabute-smoke-hook-")),
      "ready"
    );
    const child = lowChild("--child-hook-watch", [readyFile]);
    const ready = await waitFor(() => existsSync(readyFile), 10_000);
    if (!ready) {
      const result = await child;
      skip(
        `the low-integrity hook never got ready (exit ${result.code}): ${result.output.slice(-400)}`
      );
    }
    const own = startRecordingTap("control", { includeInjected: true });
    try {
      await waitReady(own, "control");
      check(win.focus(hwnd), "lost focus before sending");
      for (const stroke of [...tap(VK.LCONTROL), ...tap(VK.LCONTROL)]) {
        check(sendKeys([stroke]) === 1, "SendInput failed");
        await sleep(60);
      }
      await sleep(200);
    } finally {
      own.stop();
    }
    const result = await child;
    check(
      result.result,
      `the low-integrity child gave no result (exit ${result.code}): ${result.output.slice(-400)}`
    );
    const { level, events, failed, rehooks } = result.result as {
      level: number | null;
      events: string[];
      failed: string | null;
      rehooks?: number;
    };
    check(!failed, `the low-integrity hook failed: ${failed}`);
    check(
      level !== null && ownLevel !== null && level < ownLevel,
      `the child runs at ${integrityName(level)}, not below us (${integrityName(ownLevel)})`
    );
    check(
      own.events.filter((event) => event.startsWith("command:")).length === 4,
      `our own hook didn't see the four Ctrl events: ${own.events.join(",")}`
    );
    const seen = events.filter((event) => event.startsWith("command:")).length;
    // The child runs a fast watchdog: input it never saw may make it
    // reinstall its hooks, which must not fail (checked above).
    const watchdog = `its watchdog reinstalled the hooks ${rehooks ?? 0} time(s), without failing`;
    return seen === 0
      ? `Windows gives a lower-level hook nothing while a higher-level window is in front: 0 of 4 Ctrl events (so double-tap Ctrl does nothing over an admin window); ${watchdog}`
      : `the lower-level hook saw ${seen} of 4 Ctrl events (${events.join(",")}) with a higher-level window in front; ${watchdog}`;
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

  await step("meeting detector: another process's windows match PowerShell", async () => {
    needDesktop();
    const binding = loadWinWindowBinding();
    check(binding, "loadWinWindowBinding() returned null");
    const probe = createWindowsWindowProbe(binding);
    const child = spawn("notepad.exe", [], {
      detached: false,
      stdio: "ignore",
    });
    try {
      let listed = "";
      const appeared = await waitFor(() => {
        listed = probe.processWindows(["notepad"]);
        return listed.length > 0;
      }, 8000);
      if (!appeared) skip("no visible Notepad window appeared");
      // Let the title settle before comparing with the slower PowerShell run.
      await sleep(500);
      listed = probe.processWindows(["notepad"]);
      const koffiTitles = listed
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      const powershell = await runPowerShellProcessWindowsQuery(["notepad"]);
      check(powershell.ok, "PowerShell window query failed");
      const powershellTitles = powershell.value
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      check(
        JSON.stringify(koffiTitles) === JSON.stringify(powershellTitles),
        `Koffi ${JSON.stringify(koffiTitles)} != PowerShell ${JSON.stringify(powershellTitles)}`
      );
      const foreground = probe.foregroundWindow();
      return `notepad windows ${JSON.stringify(koffiTitles)} match PowerShell; foreground ${JSON.stringify(foreground)}`;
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
  if (mode === "--child-hook-watch") {
    // Runs the app's hook, says when it's in, and reports what it saw.
    const readyFile = process.argv[process.argv.indexOf(mode) + 1];
    const watch = { rehooks: 0 };
    // A fast watchdog, so the 2.5 s here is long enough for it to act on
    // input the hook doesn't get.
    const recorder = startRecordingTap("control", {
      includeInjected: true,
      watchdog: {
        checkMs: 100,
        staleMs: 100,
        minReinstallMs: 60_000,
        reinstallAttempts: 3,
      },
      onRehook: () => {
        watch.rehooks += 1;
      },
    });
    await waitFor(() => recorder.ready || recorder.failed !== null, 8000);
    if (recorder.ready && readyFile) writeFileSync(readyFile, "ready");
    await sleep(recorder.ready ? 2500 : 0);
    recorder.stop();
    console.log(
      JSON.stringify({
        level: user32.ownIntegrity(),
        events: recorder.events,
        failed: recorder.failed ?? (recorder.ready ? null : "not ready"),
        rehooks: watch.rehooks,
      })
    );
    process.exit(0);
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
