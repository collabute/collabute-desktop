import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { loadKoffi } from "./dictation/load-koffi";

const execFileAsync = promisify(execFile);

/**
 * Window queries the meeting detector runs on Windows every poll: the
 * foreground window (title + owning process name) and the visible window
 * titles of a set of processes.
 *
 * They go through user32/kernel32 via Koffi. The detector used to start
 * powershell.exe and compile C# with Add-Type for each query, every 5 seconds;
 * that path stays only as a fallback for when Koffi can't load.
 *
 * Both queries return exactly what the PowerShell scripts printed, so the
 * detector's parsing is unchanged:
 * - foreground: `"<processName>||<title>"` (null when there's no window);
 * - process windows: one title per line.
 */

/** Win32 calls the probe needs, behind plain functions so tests can fake them. */
export interface WinWindowBinding {
  /** The foreground window handle, or null when there is none. */
  getForegroundWindow: () => unknown;
  getWindowText: (hwnd: unknown) => string;
  /** Owning process id; 0 when it can't be read. */
  getWindowProcessId: (hwnd: unknown) => number;
  isWindowVisible: (hwnd: unknown) => boolean;
  /** Calls `visit` for every top-level window, in EnumWindows order. */
  enumWindows: (visit: (hwnd: unknown) => void) => void;
  /** Full image path of a process, or null if it can't be opened. */
  processImagePath: (pid: number) => string | null;
}

export type WindowsProcessWindowsResult =
  | { ok: true; value: string }
  | { ok: false };

/**
 * Get-Process's ProcessName: the image file name without its `.exe`.
 * `C:\\Program Files\\Zoom\\bin\\Zoom.exe` → `Zoom`.
 */
export function processNameFromImagePath(imagePath: string): string {
  const base = imagePath.split(/[\\/]/).pop() ?? "";
  return base.replace(/\.exe$/i, "");
}

export interface WindowsWindowProbe {
  foregroundWindow: () => string | null;
  processWindows: (processNames: string[]) => string;
}

export function createWindowsWindowProbe(
  binding: WinWindowBinding
): WindowsWindowProbe {
  const processNameOf = (pid: number): string => {
    if (!pid) return "";
    const imagePath = binding.processImagePath(pid);
    return imagePath ? processNameFromImagePath(imagePath) : "";
  };

  return {
    foregroundWindow: () => {
      const hwnd = binding.getForegroundWindow();
      if (isNullPointer(hwnd)) return null;
      const title = binding.getWindowText(hwnd);
      const processName = processNameOf(binding.getWindowProcessId(hwnd));
      const value = `${processName}||${title}`.trim();
      return value.length > 0 ? value : null;
    },

    processWindows: (processNames) => {
      const targets = new Set(processNames.map((name) => name.toLowerCase()));
      // Many windows share a process; open each process once per query.
      const names = new Map<number, string>();
      const titles: string[] = [];
      binding.enumWindows((hwnd) => {
        if (!binding.isWindowVisible(hwnd)) return;
        const title = binding.getWindowText(hwnd);
        if (title.trim().length === 0) return;
        const pid = binding.getWindowProcessId(hwnd);
        let name = names.get(pid);
        if (name === undefined) {
          name = processNameOf(pid).toLowerCase();
          names.set(pid, name);
        }
        if (name && targets.has(name)) titles.push(title);
      });
      return titles.join("\n").trim();
    },
  };
}

// GetWindowText with the same 2048-char buffer the PowerShell script used.
const WINDOW_TEXT_CHARS = 2048;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MAX_IMAGE_PATH = 32_768;

/** EnumWindows as Koffi exposes it: the callback returns a Win32 BOOL. */
export type NativeEnumWindows = (
  callback: (hwnd: unknown) => number,
  lParam: number
) => unknown;

/**
 * Runs `visit` for each window through EnumWindows. If `visit` throws, Koffi
 * would hand 0 back to Win32 and the enumeration would end quietly with a
 * partial list, so stop enumerating ourselves and rethrow once EnumWindows
 * returns. The caller then falls back to PowerShell for that poll.
 */
export function enumWindowsWithCallback(
  nativeEnumWindows: NativeEnumWindows,
  visit: (hwnd: unknown) => void
): void {
  let failure: { error: unknown } | null = null;
  nativeEnumWindows((hwnd) => {
    try {
      visit(hwnd);
      return 1;
    } catch (error) {
      failure = { error };
      return 0;
    }
  }, 0);
  if (failure) throw (failure as { error: unknown }).error;
}

let cachedBinding: WinWindowBinding | null | undefined;

/** Loads the user32/kernel32 binding once; null off Windows or without Koffi. */
export function loadWinWindowBinding(): WinWindowBinding | null {
  if (cachedBinding !== undefined) return cachedBinding;
  cachedBinding = null;
  if (process.platform !== "win32") return null;

  const koffi = loadKoffi();
  if (!koffi) return null;

  try {
    const user32 = koffi.load("user32.dll");
    const kernel32 = koffi.load("kernel32.dll");

    // Win32 BOOL is a 4-byte int.
    // Named so the EnumWindows declaration below can refer to it.
    koffi.proto(
      "int __stdcall MeetingDetectorEnumWindowsProc(void *hWnd, intptr lParam)"
    );
    const EnumWindows = user32.func(
      "int __stdcall EnumWindows(MeetingDetectorEnumWindowsProc *lpEnumFunc, intptr lParam)"
    );
    const GetForegroundWindow = user32.func(
      "void * __stdcall GetForegroundWindow()"
    );
    const GetWindowTextW = user32.func(
      "int __stdcall GetWindowTextW(void *hWnd, void *lpString, int nMaxCount)"
    );
    const GetWindowThreadProcessId = user32.func(
      "uint32 __stdcall GetWindowThreadProcessId(void *hWnd, _Out_ uint32 *lpdwProcessId)"
    );
    const IsWindowVisible = user32.func(
      "int __stdcall IsWindowVisible(void *hWnd)"
    );
    const OpenProcess = kernel32.func(
      "void * __stdcall OpenProcess(uint32 dwDesiredAccess, int bInheritHandle, uint32 dwProcessId)"
    );
    const QueryFullProcessImageNameW = kernel32.func(
      "int __stdcall QueryFullProcessImageNameW(void *hProcess, uint32 dwFlags, void *lpExeName, _Inout_ uint32 *lpdwSize)"
    );
    const CloseHandle = kernel32.func(
      "int __stdcall CloseHandle(void *hObject)"
    );

    const textBuffer = Buffer.alloc(WINDOW_TEXT_CHARS * 2);
    const imageBuffer = Buffer.alloc(MAX_IMAGE_PATH * 2);

    cachedBinding = {
      getForegroundWindow: () => GetForegroundWindow(),
      getWindowText: (hwnd) => {
        const length = Number(
          GetWindowTextW(hwnd, textBuffer, WINDOW_TEXT_CHARS)
        );
        if (length <= 0) return "";
        return textBuffer.toString(
          "utf16le",
          0,
          Math.min(length, WINDOW_TEXT_CHARS) * 2
        );
      },
      getWindowProcessId: (hwnd) => {
        const pidOut = [0];
        GetWindowThreadProcessId(hwnd, pidOut);
        return Number(pidOut[0]);
      },
      isWindowVisible: (hwnd) => Number(IsWindowVisible(hwnd)) !== 0,
      // A transient callback: EnumWindows calls it only while it runs.
      enumWindows: (visit) => enumWindowsWithCallback(EnumWindows, visit),
      processImagePath: (pid) => {
        const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if (isNullPointer(handle)) return null;
        try {
          const size = [MAX_IMAGE_PATH];
          if (!QueryFullProcessImageNameW(handle, 0, imageBuffer, size)) {
            return null;
          }
          const length = Math.min(Number(size[0]), MAX_IMAGE_PATH);
          return imageBuffer.toString("utf16le", 0, length * 2) || null;
        } finally {
          CloseHandle(handle);
        }
      },
    };
  } catch (error) {
    console.warn("[MeetingDetector] user32 window binding is unavailable", error);
    cachedBinding = null;
  }
  return cachedBinding;
}

function isNullPointer(value: unknown): boolean {
  return value == null || value === 0 || value === 0n;
}

export interface WindowsWindowQueries {
  foregroundWindow: () => Promise<string | null>;
  processWindows: (
    processNames: string[]
  ) => Promise<WindowsProcessWindowsResult>;
}

export interface WindowsWindowQueriesDeps {
  loadBinding?: () => WinWindowBinding | null;
  powershell?: {
    foregroundWindow: () => Promise<string | null>;
    processWindows: (
      processNames: string[]
    ) => Promise<WindowsProcessWindowsResult>;
  };
  warn?: (message: string, error?: unknown) => void;
}

/**
 * The detector's Windows queries: Koffi first, PowerShell only when Koffi
 * isn't available (logged once) or a native call throws.
 */
export function createWindowsWindowQueries(
  deps: WindowsWindowQueriesDeps = {}
): WindowsWindowQueries {
  const loadBinding = deps.loadBinding ?? loadWinWindowBinding;
  const powershell = deps.powershell ?? {
    foregroundWindow: runPowerShellForegroundWindowQuery,
    processWindows: runPowerShellProcessWindowsQuery,
  };
  const warn =
    deps.warn ??
    ((message: string, error?: unknown) =>
      error === undefined
        ? console.warn(message)
        : console.warn(message, error));

  let probe: WindowsWindowProbe | null | undefined;
  let warnedUnavailable = false;
  let warnedCallFailed = false;

  const getProbe = (): WindowsWindowProbe | null => {
    if (probe !== undefined) return probe;
    const binding = loadBinding();
    probe = binding ? createWindowsWindowProbe(binding) : null;
    if (!probe && !warnedUnavailable) {
      warnedUnavailable = true;
      warn(
        "[MeetingDetector] Koffi window probe unavailable; using PowerShell for Windows meeting detection"
      );
    }
    return probe;
  };

  const callFailed = (error: unknown) => {
    if (warnedCallFailed) return;
    warnedCallFailed = true;
    warn(
      "[MeetingDetector] Koffi window probe failed; using PowerShell for this poll",
      error
    );
  };

  return {
    foregroundWindow: async () => {
      const native = getProbe();
      if (native) {
        try {
          return native.foregroundWindow();
        } catch (error) {
          callFailed(error);
        }
      }
      return powershell.foregroundWindow();
    },
    processWindows: async (processNames) => {
      if (processNames.length === 0) return { ok: false };
      const native = getProbe();
      if (native) {
        try {
          return { ok: true, value: native.processWindows(processNames) };
        } catch (error) {
          callFailed(error);
        }
      }
      return powershell.processWindows(processNames);
    },
  };
}

// ---------------------------------------------------------------------------
// PowerShell fallback (the previous implementation, unchanged).

const SCRIPT_TIMEOUT_MS = 1800;
const TAB_ENUM_SCRIPT_TIMEOUT_MS = 4500;

const POWERSHELL_ARGS = [
  "-NoProfile",
  "-NonInteractive",
  "-ExecutionPolicy",
  "Bypass",
  "-Command",
];

export async function runPowerShellForegroundWindowQuery(): Promise<
  string | null
> {
  if (process.platform !== "win32") {
    return null;
  }

  const script = `
$signature = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Win32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", SetLastError=true)]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@
Add-Type -TypeDefinition $signature | Out-Null
$hwnd = [Win32]::GetForegroundWindow()
if ($hwnd -eq [IntPtr]::Zero) { return }
$builder = New-Object System.Text.StringBuilder 2048
[void][Win32]::GetWindowText($hwnd, $builder, $builder.Capacity)
$title = $builder.ToString()
[uint32]$processId = 0
[void][Win32]::GetWindowThreadProcessId($hwnd, [ref]$processId)
$processName = ""
try {
  $proc = Get-Process -Id $processId -ErrorAction Stop
  $processName = $proc.ProcessName
} catch {}
Write-Output ("{0}||{1}" -f $processName, $title)
`;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [...POWERSHELL_ARGS, script],
      { timeout: SCRIPT_TIMEOUT_MS }
    );
    const value = stdout.trim();
    return value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export async function runPowerShellProcessWindowsQuery(
  processNames: string[]
): Promise<WindowsProcessWindowsResult> {
  if (process.platform !== "win32" || processNames.length === 0) {
    return { ok: false };
  }

  const namesLiteral = processNames
    .map((name) => `"${name.replace(/"/g, '`"')}"`)
    .join(",");

  const script = `
$targetNames = @(${namesLiteral}) | ForEach-Object { $_.ToLowerInvariant() }
$signature = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
public static class Win32Enum {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", SetLastError=true)]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@
Add-Type -TypeDefinition $signature | Out-Null
$titles = New-Object System.Collections.Generic.List[string]
$callback = [Win32Enum+EnumWindowsProc]{
  param([IntPtr]$hWnd, [IntPtr]$lParam)
  if (-not [Win32Enum]::IsWindowVisible($hWnd)) { return $true }
  $builder = New-Object System.Text.StringBuilder 2048
  [void][Win32Enum]::GetWindowText($hWnd, $builder, $builder.Capacity)
  $title = $builder.ToString()
  if ([string]::IsNullOrWhiteSpace($title)) { return $true }
  [uint32]$processId = 0
  [void][Win32Enum]::GetWindowThreadProcessId($hWnd, [ref]$processId)
  try {
    $proc = Get-Process -Id $processId -ErrorAction Stop
    if ($targetNames -contains $proc.ProcessName.ToLowerInvariant()) {
      $titles.Add($title) | Out-Null
    }
  } catch {}
  return $true
}
[void][Win32Enum]::EnumWindows($callback, [IntPtr]::Zero)
$titles | ForEach-Object { Write-Output $_ }
`;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [...POWERSHELL_ARGS, script],
      { timeout: TAB_ENUM_SCRIPT_TIMEOUT_MS }
    );
    return { ok: true, value: stdout.trim() };
  } catch {
    return { ok: false };
  }
}
