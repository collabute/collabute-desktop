import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import type { WinUser32 } from "./win-user32";

let clipboardText = "";
const isTrustedAccessibilityClient = mock(() => true);
const notifications: string[] = [];
const postCommandV = mock(() => true);
let user32: WinUser32 | null = null;

// Bun shares module mocks across test files in one run, so this lists the
// exports the other electron mocks provide too.
mock.module("electron", () => ({
  app: { isPackaged: false },
  BrowserWindow: class {},
  WebContentsView: class {},
  session: {},
  shell: { openExternal: mock(async () => undefined) },
  clipboard: {
    readText: () => clipboardText,
    writeText: (text: string) => {
      clipboardText = text;
    },
  },
  Notification: class {
    constructor(private readonly options: { title: string }) {}
    show() {
      notifications.push(this.options.title);
    }
  },
  systemPreferences: { isTrustedAccessibilityClient },
}));
mock.module("./post-command-v", () => ({ postCommandV }));
mock.module("./win-user32", () => ({ loadWinUser32: () => user32 }));

const { pasteDictationText } = await import("./paste-text");

const realPlatform = process.platform;

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", { value: platform });
}

function fakeUser32(sendInput: WinUser32["sendInput"]): WinUser32 {
  return {
    sendInput,
    isKeyDown: () => false,
    scanCodeFor: () => 0,
    foregroundProcess: () => null,
  };
}

beforeEach(() => {
  clipboardText = "what was there";
  notifications.length = 0;
  isTrustedAccessibilityClient.mockClear();
  isTrustedAccessibilityClient.mockImplementation(() => true);
  postCommandV.mockClear();
  user32 = null;
});

afterEach(() => {
  setPlatform(realPlatform);
});

describe("pasteDictationText on Windows", () => {
  beforeEach(() => setPlatform("win32"));

  it("sends Ctrl+V without asking for macOS Accessibility", async () => {
    const sendInput = mock((_inputs: Buffer, count: number) => count);
    user32 = fakeUser32(sendInput);

    expect(await pasteDictationText("hello there")).toBe("pasted");
    expect(isTrustedAccessibilityClient).not.toHaveBeenCalled();
    expect(postCommandV).not.toHaveBeenCalled();
    expect(sendInput).toHaveBeenCalledTimes(1);
    expect(clipboardText).toBe("hello there");

    // The previous clipboard comes back once the paste has landed.
    await Bun.sleep(250);
    expect(clipboardText).toBe("what was there");
  });

  it("falls back to copied when SendInput can't paste", async () => {
    user32 = fakeUser32(() => 0);
    expect(await pasteDictationText("hello there")).toBe("copied");
    expect(clipboardText).toBe("hello there");
    expect(notifications).toEqual(["Dictation copied"]);
  });

  it("falls back to copied without user32", async () => {
    expect(await pasteDictationText("hello there")).toBe("copied");
    expect(isTrustedAccessibilityClient).not.toHaveBeenCalled();
  });
});

describe("pasteDictationText on macOS", () => {
  beforeEach(() => setPlatform("darwin"));

  it("still checks Accessibility and sends ⌘V", async () => {
    expect(await pasteDictationText("hello there")).toBe("pasted");
    expect(isTrustedAccessibilityClient).toHaveBeenCalledWith(false);
    expect(postCommandV).toHaveBeenCalledTimes(1);
  });

  it("still copies when Accessibility isn't granted", async () => {
    isTrustedAccessibilityClient.mockImplementation(() => false);
    expect(await pasteDictationText("hello there")).toBe("copied");
    expect(postCommandV).not.toHaveBeenCalled();
  });
});
