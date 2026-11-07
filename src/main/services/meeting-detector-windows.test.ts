import { describe, expect, it } from "bun:test";
import {
  createWindowsWindowProbe,
  createWindowsWindowQueries,
  processNameFromImagePath,
  type WinWindowBinding,
  type WindowsProcessWindowsResult,
} from "./meeting-detector-windows";

interface FakeWindow {
  hwnd: number;
  title: string;
  pid: number;
  visible?: boolean;
}

function fakeBinding(options: {
  windows: FakeWindow[];
  foreground?: number | null;
  images: Record<number, string | null>;
}) {
  const opened: number[] = [];
  const byHandle = new Map(options.windows.map((w) => [w.hwnd, w]));
  const binding: WinWindowBinding = {
    getForegroundWindow: () => options.foreground ?? null,
    getWindowText: (hwnd) => byHandle.get(hwnd as number)?.title ?? "",
    getWindowProcessId: (hwnd) => byHandle.get(hwnd as number)?.pid ?? 0,
    isWindowVisible: (hwnd) => byHandle.get(hwnd as number)?.visible ?? true,
    enumWindows: (visit) => {
      for (const w of options.windows) visit(w.hwnd);
    },
    processImagePath: (pid) => {
      opened.push(pid);
      return options.images[pid] ?? null;
    },
  };
  return { binding, opened };
}

describe("processNameFromImagePath", () => {
  it("matches Get-Process ProcessName", () => {
    expect(processNameFromImagePath("C:\\Program Files\\Zoom\\bin\\Zoom.exe")).toBe("Zoom");
    expect(processNameFromImagePath("C:\\Apps\\ms-teams.EXE")).toBe("ms-teams");
    expect(processNameFromImagePath("C:/x/chrome.exe")).toBe("chrome");
    expect(processNameFromImagePath("")).toBe("");
  });
});

describe("Windows foreground window probe", () => {
  it("returns processName||title like the PowerShell script", () => {
    const { binding } = fakeBinding({
      windows: [{ hwnd: 1, title: "Zoom Meeting", pid: 42 }],
      foreground: 1,
      images: { 42: "C:\\Program Files\\Zoom\\bin\\Zoom.exe" },
    });
    expect(createWindowsWindowProbe(binding).foregroundWindow()).toBe(
      "Zoom||Zoom Meeting"
    );
  });

  it("returns null when there is no foreground window", () => {
    const { binding } = fakeBinding({ windows: [], foreground: null, images: {} });
    expect(createWindowsWindowProbe(binding).foregroundWindow()).toBeNull();
  });

  it("leaves the process name empty when the process can't be opened", () => {
    const { binding } = fakeBinding({
      windows: [{ hwnd: 1, title: "Secret", pid: 7 }],
      foreground: 1,
      images: { 7: null },
    });
    expect(createWindowsWindowProbe(binding).foregroundWindow()).toBe(
      "||Secret"
    );
  });

  it("keeps the separator when the title is empty", () => {
    const { binding } = fakeBinding({
      windows: [{ hwnd: 1, title: "", pid: 42 }],
      foreground: 1,
      images: { 42: "C:\\x\\Teams.exe" },
    });
    expect(createWindowsWindowProbe(binding).foregroundWindow()).toBe(
      "Teams||"
    );
  });
});

describe("Windows process windows probe", () => {
  it("lists visible, titled windows of the target processes in EnumWindows order", () => {
    const { binding, opened } = fakeBinding({
      windows: [
        { hwnd: 1, title: "Meeting | Microsoft Teams", pid: 10 },
        { hwnd: 2, title: "Hidden", pid: 10, visible: false },
        { hwnd: 3, title: "   ", pid: 10 },
        { hwnd: 4, title: "Inbox - Outlook", pid: 20 },
        { hwnd: 5, title: "Chat | Microsoft Teams", pid: 10 },
        { hwnd: 6, title: "Zoom Workplace", pid: 30 },
        { hwnd: 7, title: "Gone", pid: 99 },
      ],
      images: {
        10: "C:\\Apps\\MS-Teams.exe",
        20: "C:\\Office\\OUTLOOK.EXE",
        30: "C:\\Zoom\\Zoom.exe",
        99: null,
      },
    });
    const result = createWindowsWindowProbe(binding).processWindows([
      "ms-teams",
      "Zoom",
    ]);
    expect(result).toBe(
      "Meeting | Microsoft Teams\nChat | Microsoft Teams\nZoom Workplace"
    );
    // Each process is opened once per query.
    expect(opened.sort()).toEqual([10, 20, 30, 99]);
  });

  it("returns an empty string when nothing matches", () => {
    const { binding } = fakeBinding({
      windows: [{ hwnd: 1, title: "Notes", pid: 1 }],
      images: { 1: "C:\\notepad.exe" },
    });
    expect(createWindowsWindowProbe(binding).processWindows(["zoom"])).toBe("");
  });
});

describe("createWindowsWindowQueries", () => {
  const powershellCalls: string[] = [];
  const powershell = {
    foregroundWindow: async () => {
      powershellCalls.push("foreground");
      return "ps||title";
    },
    processWindows: async (
      names: string[]
    ): Promise<WindowsProcessWindowsResult> => {
      powershellCalls.push(`windows:${names.join(",")}`);
      return { ok: true, value: "ps title" };
    },
  };

  it("uses Koffi and never starts PowerShell when the binding loads", async () => {
    powershellCalls.length = 0;
    const { binding } = fakeBinding({
      windows: [{ hwnd: 1, title: "Zoom Meeting", pid: 42 }],
      foreground: 1,
      images: { 42: "C:\\Zoom\\Zoom.exe" },
    });
    const warnings: string[] = [];
    const queries = createWindowsWindowQueries({
      loadBinding: () => binding,
      powershell,
      warn: (message) => warnings.push(message),
    });
    expect(await queries.foregroundWindow()).toBe("Zoom||Zoom Meeting");
    expect(await queries.processWindows(["zoom"])).toEqual({
      ok: true,
      value: "Zoom Meeting",
    });
    expect(powershellCalls).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it("falls back to PowerShell when Koffi can't load, logging once", async () => {
    powershellCalls.length = 0;
    let loads = 0;
    const warnings: string[] = [];
    const queries = createWindowsWindowQueries({
      loadBinding: () => {
        loads += 1;
        return null;
      },
      powershell,
      warn: (message) => warnings.push(message),
    });
    expect(await queries.foregroundWindow()).toBe("ps||title");
    expect(await queries.foregroundWindow()).toBe("ps||title");
    expect(await queries.processWindows(["zoom"])).toEqual({
      ok: true,
      value: "ps title",
    });
    expect(loads).toBe(1);
    expect(warnings).toHaveLength(1);
    expect(powershellCalls).toEqual([
      "foreground",
      "foreground",
      "windows:zoom",
    ]);
  });

  it("falls back to PowerShell for a call when a native call throws", async () => {
    powershellCalls.length = 0;
    const { binding } = fakeBinding({ windows: [], foreground: 1, images: {} });
    binding.getWindowText = () => {
      throw new Error("boom");
    };
    const warnings: string[] = [];
    const queries = createWindowsWindowQueries({
      loadBinding: () => binding,
      powershell,
      warn: (message) => warnings.push(message),
    });
    expect(await queries.foregroundWindow()).toBe("ps||title");
    expect(await queries.foregroundWindow()).toBe("ps||title");
    expect(warnings).toHaveLength(1);
  });

  it("reports no result for an empty process list, as before", async () => {
    const queries = createWindowsWindowQueries({
      loadBinding: () => null,
      powershell,
      warn: () => {},
    });
    expect(await queries.processWindows([])).toEqual({ ok: false });
  });
});
