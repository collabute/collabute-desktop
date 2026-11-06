import { loadKoffi } from "./load-koffi";

// Win32 BOOL is a 4-byte int, so it is declared as int (not C bool) below.

/**
 * The few user32/kernel32 calls dictation needs on Windows, behind plain JS
 * functions so the logic around them can be tested with fakes. Loaded once,
 * lazily; null on other platforms or when Koffi is missing.
 */
export interface WinUser32 {
  /** Returns how many INPUT records were inserted. */
  sendInput: (inputs: Buffer, count: number, structSize: number) => number;
  isKeyDown: (vk: number) => boolean;
  scanCodeFor: (vk: number) => number;
  /** Image path and pid of the process that owns the foreground window. */
  foregroundProcess: () => { pid: number; imagePath: string } | null;
  /**
   * Mandatory integrity level (an RID such as 0x2000 medium, 0x3000 high) of
   * the process that owns the foreground window. null when no window is in
   * front; "unknown" when there is one but its token can't be read.
   */
  foregroundIntegrity: () => number | "unknown" | null;
  /** Integrity level of this process; null if its token can't be read. */
  ownIntegrity: () => number | null;
}

/** Integrity level RIDs (winnt.h SECURITY_MANDATORY_*_RID). */
export const INTEGRITY = {
  LOW: 0x1000,
  MEDIUM: 0x2000,
  HIGH: 0x3000,
  SYSTEM: 0x4000,
} as const;

const MAPVK_VK_TO_VSC = 0;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MAX_IMAGE_PATH = 32_768;
const TOKEN_QUERY = 0x0008;
const TOKEN_INTEGRITY_LEVEL = 25;
// TOKEN_MANDATORY_LABEL plus one SID with one sub-authority needs 28 bytes.
const TOKEN_LABEL_BYTES = 256;

let cached: WinUser32 | null | undefined;

export function loadWinUser32(): WinUser32 | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (process.platform !== "win32") return null;

  const koffi = loadKoffi();
  if (!koffi) return null;

  try {
    const user32 = koffi.load("user32.dll");
    const kernel32 = koffi.load("kernel32.dll");

    const SendInput = user32.func(
      "uint32 __stdcall SendInput(uint32 cInputs, void *pInputs, int cbSize)"
    );
    const GetAsyncKeyState = user32.func(
      "int16 __stdcall GetAsyncKeyState(int vKey)"
    );
    const MapVirtualKeyW = user32.func(
      "uint32 __stdcall MapVirtualKeyW(uint32 uCode, uint32 uMapType)"
    );
    const GetForegroundWindow = user32.func(
      "void * __stdcall GetForegroundWindow()"
    );
    const GetWindowThreadProcessId = user32.func(
      "uint32 __stdcall GetWindowThreadProcessId(void *hWnd, _Out_ uint32 *lpdwProcessId)"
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
    const GetCurrentProcess = kernel32.func(
      "void * __stdcall GetCurrentProcess()"
    );
    const advapi32 = koffi.load("advapi32.dll");
    const OpenProcessToken = advapi32.func(
      "int __stdcall OpenProcessToken(void *ProcessHandle, uint32 DesiredAccess, _Out_ void **TokenHandle)"
    );
    const GetTokenInformation = advapi32.func(
      "int __stdcall GetTokenInformation(void *TokenHandle, int TokenInformationClass, void *TokenInformation, uint32 TokenInformationLength, _Out_ uint32 *ReturnLength)"
    );
    const GetSidSubAuthorityCount = advapi32.func(
      "uint8 * __stdcall GetSidSubAuthorityCount(void *pSid)"
    );
    const GetSidSubAuthority = advapi32.func(
      "uint32 * __stdcall GetSidSubAuthority(void *pSid, uint32 nSubAuthority)"
    );

    /** The last sub-authority of the token's mandatory label SID. */
    const integrityOf = (processHandle: unknown): number | null => {
      const tokenOut: unknown[] = [null];
      if (!OpenProcessToken(processHandle, TOKEN_QUERY, tokenOut)) return null;
      const token = tokenOut[0];
      if (isNullPointer(token)) return null;
      // A pointer that won't move: the label points into its own buffer.
      const label = koffi.alloc("uint8", TOKEN_LABEL_BYTES);
      try {
        const needed = [0];
        if (
          !GetTokenInformation(
            token,
            TOKEN_INTEGRITY_LEVEL,
            label,
            TOKEN_LABEL_BYTES,
            needed
          )
        ) {
          return null;
        }
        const sid = koffi.decode(label, "void *");
        if (isNullPointer(sid)) return null;
        const count = Number(
          koffi.decode(GetSidSubAuthorityCount(sid), "uint8")
        );
        if (count < 1) return null;
        const rid = Number(
          koffi.decode(GetSidSubAuthority(sid, count - 1), "uint32")
        );
        return Number.isFinite(rid) ? rid : null;
      } finally {
        koffi.free(label);
        CloseHandle(token);
      }
    };

    const foregroundPid = (): number | null => {
      const hwnd = GetForegroundWindow();
      if (isNullPointer(hwnd)) return null;
      const pidOut = [0];
      GetWindowThreadProcessId(hwnd, pidOut);
      return Number(pidOut[0]);
    };

    cached = {
      sendInput: (inputs, count, structSize) =>
        Number(SendInput(count, inputs, structSize)),
      // The high bit is "down now"; the low bit (pressed since last call) is
      // shared with every other caller, so it is ignored.
      isKeyDown: (vk) => (Number(GetAsyncKeyState(vk)) & 0x8000) !== 0,
      scanCodeFor: (vk) => Number(MapVirtualKeyW(vk, MAPVK_VK_TO_VSC)),
      foregroundProcess: () => {
        const pid = foregroundPid();
        if (!pid) return null;

        const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if (isNullPointer(handle)) return null;
        try {
          const buffer = Buffer.alloc(MAX_IMAGE_PATH * 2);
          const size = [MAX_IMAGE_PATH];
          if (!QueryFullProcessImageNameW(handle, 0, buffer, size)) return null;
          const length = Math.min(Number(size[0]), MAX_IMAGE_PATH);
          const imagePath = buffer.toString("utf16le", 0, length * 2);
          return imagePath ? { pid, imagePath } : null;
        } finally {
          CloseHandle(handle);
        }
      },
      foregroundIntegrity: () => {
        const pid = foregroundPid();
        if (pid === null) return null;
        if (!pid) return "unknown";
        const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if (isNullPointer(handle)) return "unknown";
        try {
          return integrityOf(handle) ?? "unknown";
        } catch {
          return "unknown";
        } finally {
          CloseHandle(handle);
        }
      },
      // The pseudo handle from GetCurrentProcess needs no CloseHandle.
      ownIntegrity: () => {
        try {
          return integrityOf(GetCurrentProcess());
        } catch {
          return null;
        }
      },
    };
  } catch (error) {
    console.warn("[Dictation] user32 is unavailable", error);
    cached = null;
  }
  return cached;
}

function isNullPointer(value: unknown): boolean {
  return value == null || value === 0 || value === 0n;
}
