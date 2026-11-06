/**
 * Stand-in main entry for the Windows smoke test's packaged-app check.
 *
 * CI bundles this to app-build/build/index.js, where the real main bundle
 * goes, and packages the app around it:
 *
 *   bun x esbuild scripts/windows-koffi-probe.ts --bundle --platform=node \
 *     --format=cjs --external:koffi --external:electron \
 *     --outfile=app-build/build/index.js
 *
 * esbuild, not bun build: like the app's Vite build it leaves __filename to
 * runtime, so loadKoffi's createRequire starts from app.asar. bun build
 * inlines the source path, which would resolve the repo's node_modules.
 *
 * The smoke test then starts the packaged Collabute.exe (real Electron, not
 * ELECTRON_RUN_AS_NODE) with COLLABUTE_KOFFI_PROBE_OUT set. This entry loads
 * Koffi through the app's own loadKoffi, from inside app.asar, with the
 * resourcesPath Electron sets, and writes a JSON report: which module path
 * resolved, and which koffi.node file Windows really mapped into the process.
 * Without the variable it exits at once, so it never acts like the app.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  loadKoffi,
  resolveKoffiModulePath,
} from "../src/main/services/dictation/load-koffi";

/** The smoke test looks for this in app.asar before it starts the exe. */
const KOFFI_PROBE_MARKER = "collabute-koffi-probe-v1";

const out = process.env.COLLABUTE_KOFFI_PROBE_OUT;

interface ProbeReport {
  marker: string;
  ok: boolean;
  error?: string;
  electron?: string;
  execPath: string;
  resourcesPath?: string;
  entry: string;
  resolved: string | null;
  version?: string;
  /** Module cache keys that mention koffi, as Node recorded them. */
  cached: string[];
  /** Every loaded *.node file, from K32EnumProcessModules. */
  nativeModules: string[];
  pid?: number;
  ownPid: number;
}

function report(value: ProbeReport): never {
  writeFileSync(out!, JSON.stringify(value));
  process.exit(0);
}

/** File names of every module (DLL or .node) loaded in this process. */
function loadedModuleFiles(koffi: NonNullable<ReturnType<typeof loadKoffi>>) {
  const kernel32 = koffi.load("kernel32.dll");
  const GetCurrentProcess = kernel32.func(
    "void * __stdcall GetCurrentProcess()"
  );
  const EnumProcessModules = kernel32.func(
    "int __stdcall K32EnumProcessModules(void *hProcess, void *lphModule, uint32 cb, _Out_ uint32 *lpcbNeeded)"
  );
  const GetModuleFileNameW = kernel32.func(
    "uint32 __stdcall GetModuleFileNameW(uintptr hModule, void *lpFilename, uint32 nSize)"
  );
  const pointerSize = process.arch === "ia32" ? 4 : 8;
  const handles = Buffer.alloc(pointerSize * 4096);
  const needed = [0];
  if (!EnumProcessModules(GetCurrentProcess(), handles, handles.length, needed)) {
    throw new Error("K32EnumProcessModules failed");
  }
  const count = Math.min(needed[0]!, handles.length) / pointerSize;
  const files: string[] = [];
  const name = Buffer.alloc(2 * 32768);
  for (let index = 0; index < count; index += 1) {
    const handle =
      pointerSize === 8
        ? handles.readBigUInt64LE(index * 8)
        : BigInt(handles.readUInt32LE(index * 4));
    const length = Number(GetModuleFileNameW(handle, name, 32768));
    if (length > 0) files.push(name.toString("utf16le", 0, length * 2));
  }
  return files;
}

function probe(): never {
  const base = {
    marker: KOFFI_PROBE_MARKER,
    electron: process.versions.electron,
    execPath: process.execPath,
    resourcesPath: process.resourcesPath,
    entry: __filename,
    ownPid: process.pid,
  };
  const cachedKoffi = () =>
    Object.keys(createRequire(__filename).cache).filter((file) =>
      /koffi/i.test(file)
    );
  let resolved: string | null = null;
  try {
    // The same two calls the app makes: dictation, the hook and SendInput
    // all go through loadKoffi.
    resolved = resolveKoffiModulePath();
    const koffi = loadKoffi();
    if (!koffi) throw new Error("loadKoffi returned null");
    const getPid = koffi
      .load("kernel32.dll")
      .func("uint32 __stdcall GetCurrentProcessId()");
    const nativeModules = loadedModuleFiles(koffi).filter((file) =>
      file.toLowerCase().endsWith(".node")
    );
    return report({
      ...base,
      ok: true,
      resolved,
      version: (koffi as { version?: string }).version,
      cached: cachedKoffi(),
      nativeModules,
      pid: Number(getPid()),
    });
  } catch (error) {
    return report({
      ...base,
      ok: false,
      error: error instanceof Error ? (error.stack ?? error.message) : String(error),
      resolved,
      cached: cachedKoffi(),
      nativeModules: [],
    });
  }
}

if (out) {
  probe();
} else {
  // Started without the smoke test: never act like the app.
  process.exit(2);
}
