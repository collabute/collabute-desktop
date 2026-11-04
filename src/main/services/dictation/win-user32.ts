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
}

const MAPVK_VK_TO_VSC = 0;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MAX_IMAGE_PATH = 32_768;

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

    cached = {
      sendInput: (inputs, count, structSize) =>
        Number(SendInput(count, inputs, structSize)),
      // The high bit is "down now"; the low bit (pressed since last call) is
      // shared with every other caller, so it is ignored.
      isKeyDown: (vk) => (Number(GetAsyncKeyState(vk)) & 0x8000) !== 0,
      scanCodeFor: (vk) => Number(MapVirtualKeyW(vk, MAPVK_VK_TO_VSC)),
      foregroundProcess: () => {
        const hwnd = GetForegroundWindow();
        if (isNullPointer(hwnd)) return null;
        const pidOut = [0];
        GetWindowThreadProcessId(hwnd, pidOut);
        const pid = Number(pidOut[0]);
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
