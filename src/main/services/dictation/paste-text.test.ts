import { beforeEach, describe, expect, it, mock } from "bun:test";
import {
  type DictationPasteDeps,
  PASTE_SETTLE_MS,
  runDictationPaste,
  WIN_CLIPBOARD_ATTEMPTS,
  WIN_PASTE_SETTLE_MS,
} from "./paste-flow";
import { postControlV } from "./post-control-v";
import { INTEGRITY, type WinUser32 } from "./win-user32";

/**
 * The paste steps run against injected fakes, not module mocks: Bun shares
 * module mocks across test files, so a mocked "electron" here would depend on
 * which other file mocked it first. On Windows the real postControlV runs
 * against a fake user32, so the elevated-app check is the real one.
 */

interface FakeClipboard {
  text: string;
  writes: string[];
  reads: number;
  /** Return false to drop a write, as a held clipboard does. */
  accept: (attempt: number) => boolean;
}

let board: FakeClipboard;
let notifications: number;
let failures: number;
let timers: { ms: number; run: () => void }[];
let sleeps: number[];
const integrity: {
  foreground: number | "unknown" | null;
  own: number | null;
} = { foreground: INTEGRITY.MEDIUM, own: INTEGRITY.MEDIUM };

beforeEach(() => {
  board = {
    text: "what was there",
    writes: [],
    reads: 0,
    accept: () => true,
  };
  notifications = 0;
  failures = 0;
  timers = [];
  sleeps = [];
  integrity.foreground = INTEGRITY.MEDIUM;
  integrity.own = INTEGRITY.MEDIUM;
});

function fakeUser32(sendInput: WinUser32["sendInput"]): WinUser32 {
  return {
    sendInput,
    isKeyDown: () => false,
    scanCodeFor: () => 0,
    foregroundProcess: () => null,
    foregroundIntegrity: () => integrity.foreground,
    ownIntegrity: () => integrity.own,
  };
}

function deps(
  platform: NodeJS.Platform,
  overrides: Partial<DictationPasteDeps> = {}
): DictationPasteDeps {
  return {
    platform,
    clipboard: {
      readText: () => {
        board.reads += 1;
        return board.text;
      },
      writeText: (text) => {
        board.writes.push(text);
        if (board.accept(board.writes.length)) board.text = text;
      },
    },
    isAccessibilityTrusted: () => true,
    sendPasteKeystroke: () => true,
    notifyCopied: () => {
      notifications += 1;
    },
    notifyFailed: () => {
      failures += 1;
    },
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    setTimer: (run, ms) => {
      timers.push({ ms, run });
    },
    ...overrides,
  };
}

/** Windows deps whose keystroke is the real postControlV on a fake user32. */
function windowsDeps(
  native: WinUser32 | null,
  overrides: Partial<DictationPasteDeps> = {}
): DictationPasteDeps {
  return deps("win32", {
    isAccessibilityTrusted: () => {
      throw new Error("Accessibility is macOS only");
    },
    sendPasteKeystroke: () => postControlV({ native, arch: "x64" }),
    ...overrides,
  });
}

const accepted = () => mock((_inputs: Buffer, count: number) => count);

describe("pasteDictationText on Windows", () => {
  it("sends Ctrl+V without asking for macOS Accessibility", async () => {
    const sendInput = accepted();
    const result = await runDictationPaste(
      "hello there",
      windowsDeps(fakeUser32(sendInput))
    );
    expect(result).toBe("pasted");
    expect(sendInput).toHaveBeenCalledTimes(1);
    expect(board.text).toBe("hello there");

    // The previous clipboard comes back once the paste has landed.
    expect(timers.map((timer) => timer.ms)).toEqual([WIN_PASTE_SETTLE_MS]);
    timers[0]!.run();
    expect(board.text).toBe("what was there");
  });

  it("waits 500 ms before restoring the clipboard, so a busy app pastes ours", async () => {
    expect(WIN_PASTE_SETTLE_MS).toBe(500);
    await runDictationPaste(
      "hello there",
      windowsDeps(fakeUser32(accepted()), {
        setTimer: undefined,
        sleep: undefined,
      })
    );
    // With real timers: still ours after macOS's 180 ms, restored after 500.
    await Bun.sleep(PASTE_SETTLE_MS + 120);
    expect(board.text).toBe("hello there");
    await Bun.sleep(WIN_PASTE_SETTLE_MS - PASTE_SETTLE_MS);
    expect(board.text).toBe("what was there");
  });

  it("puts back a copied image, not just text", async () => {
    const saved = { text: "", image: "a picture" };
    const restored: unknown[] = [];
    const base = windowsDeps(fakeUser32(accepted()));
    const result = await runDictationPaste("hello there", {
      ...base,
      clipboard: {
        ...base.clipboard,
        save: () => saved,
        restore: (value) => {
          restored.push(value);
          board.text = "";
        },
      },
    });
    expect(result).toBe("pasted");
    timers[0]!.run();
    expect(restored).toEqual([saved]);
    expect(board.text).toBe("");
  });

  it("falls back to the text when saving or restoring the clipboard throws", async () => {
    const base = windowsDeps(fakeUser32(accepted()));
    await runDictationPaste("hello there", {
      ...base,
      clipboard: {
        ...base.clipboard,
        save: () => ({ text: "what was there" }),
        restore: () => {
          throw new Error("clipboard busy");
        },
      },
    });
    timers[0]!.run();
    expect(board.text).toBe("what was there");

    board.text = "before";
    timers = [];
    await runDictationPaste("again", {
      ...base,
      clipboard: {
        ...base.clipboard,
        save: () => {
          throw new Error("can't read");
        },
        restore: () => {
          throw new Error("never called");
        },
      },
    });
    timers[0]!.run();
    expect(board.text).toBe("before");
  });

  it("doesn't restore over something the user copied meanwhile", async () => {
    await runDictationPaste("hello there", windowsDeps(fakeUser32(accepted())));
    board.text = "copied later";
    timers[0]!.run();
    expect(board.text).toBe("copied later");
  });

  it("falls back to copied when SendInput can't paste", async () => {
    const result = await runDictationPaste(
      "hello there",
      windowsDeps(fakeUser32(() => 0))
    );
    expect(result).toBe("copied");
    expect(board.text).toBe("hello there");
    expect(notifications).toBe(1);
    expect(timers).toHaveLength(0);
  });

  it("copies instead of pasting into an elevated app, and keeps the text", async () => {
    // UIPI would drop the keystroke while SendInput still reports success.
    const sendInput = accepted();
    integrity.foreground = INTEGRITY.HIGH;

    const result = await runDictationPaste(
      "hello there",
      windowsDeps(fakeUser32(sendInput))
    );
    expect(result).toBe("copied");
    expect(sendInput).not.toHaveBeenCalled();
    expect(notifications).toBe(1);
    // No restore: the dictated text stays on the clipboard to paste by hand.
    expect(timers).toHaveLength(0);
    expect(board.text).toBe("hello there");
  });

  it("copies when the front app's token can't be read, even when we're elevated", async () => {
    for (const own of [INTEGRITY.MEDIUM, INTEGRITY.HIGH, null]) {
      const sendInput = accepted();
      integrity.foreground = "unknown";
      integrity.own = own;
      const result = await runDictationPaste(
        "hello there",
        windowsDeps(fakeUser32(sendInput))
      );
      expect(result).toBe("copied");
      expect(sendInput).not.toHaveBeenCalled();
    }
    expect(timers).toHaveLength(0);
    expect(board.text).toBe("hello there");
  });

  it("copies when our own token can't be read and the front app is medium", async () => {
    const sendInput = accepted();
    integrity.own = null;
    const result = await runDictationPaste(
      "hello there",
      windowsDeps(fakeUser32(sendInput))
    );
    expect(result).toBe("copied");
    expect(sendInput).not.toHaveBeenCalled();
  });

  it("pastes into an elevated app when Collabute is elevated too", async () => {
    const sendInput = accepted();
    integrity.foreground = INTEGRITY.HIGH;
    integrity.own = INTEGRITY.HIGH;

    const result = await runDictationPaste(
      "hello there",
      windowsDeps(fakeUser32(sendInput))
    );
    expect(result).toBe("pasted");
    expect(sendInput).toHaveBeenCalledTimes(1);
  });

  it("falls back to copied without user32", async () => {
    expect(await runDictationPaste("hello there", windowsDeps(null))).toBe(
      "copied"
    );
  });

  describe("when the clipboard doesn't take the text", () => {
    it("retries the write and pastes once the text is there", async () => {
      board.accept = (attempt) => attempt >= 3;
      const sendInput = accepted();
      const result = await runDictationPaste(
        "hello there",
        windowsDeps(fakeUser32(sendInput))
      );
      expect(result).toBe("pasted");
      expect(board.writes).toEqual([
        "hello there",
        "hello there",
        "hello there",
      ]);
      expect(sendInput).toHaveBeenCalledTimes(1);
      // Two short waits between the three writes, then the 40 ms settle.
      expect(sleeps).toEqual([30, 30, 40]);
    });

    it("sends no keystroke, doesn't claim it copied, and says it failed", async () => {
      // A clipboard manager or remote-desktop client holds the clipboard.
      board.accept = () => false;
      const sendInput = accepted();
      const result = await runDictationPaste(
        "hello there",
        windowsDeps(fakeUser32(sendInput))
      );
      expect(result).toBe("failed");
      expect(board.writes).toHaveLength(WIN_CLIPBOARD_ATTEMPTS);
      // Ctrl+V would paste the old contents, so it isn't sent.
      expect(sendInput).not.toHaveBeenCalled();
      // "Dictation copied" would be untrue; the user hears it failed instead.
      expect(notifications).toBe(0);
      expect(failures).toBe(1);
      expect(timers).toHaveLength(0);
      expect(board.text).toBe("what was there");
    });

    it("tells the user once, with its own notice", async () => {
      board.accept = () => false;
      let failedNotices = 0;
      const result = await runDictationPaste(
        "hello there",
        windowsDeps(fakeUser32(accepted()), {
          notifyFailed: () => {
            failedNotices += 1;
          },
        })
      );
      expect(result).toBe("failed");
      expect(failedNotices).toBe(1);
      expect(notifications).toBe(0);
    });

    it("treats a throwing clipboard as one that didn't take the text", async () => {
      const sendInput = accepted();
      const result = await runDictationPaste(
        "hello there",
        windowsDeps(fakeUser32(sendInput), {
          clipboard: {
            readText: () => "what was there",
            writeText: () => {
              throw new Error("OpenClipboard failed");
            },
          },
        })
      );
      expect(result).toBe("failed");
      expect(sendInput).not.toHaveBeenCalled();
      expect(notifications).toBe(0);
      expect(failures).toBe(1);
    });
  });
});

describe("pasteDictationText on macOS", () => {
  it("still checks Accessibility, sends ⌘V and restores after 180 ms", async () => {
    const isAccessibilityTrusted = mock(() => true);
    const sendPasteKeystroke = mock(() => true);
    const result = await runDictationPaste(
      "hello there",
      deps("darwin", { isAccessibilityTrusted, sendPasteKeystroke })
    );
    expect(result).toBe("pasted");
    expect(isAccessibilityTrusted).toHaveBeenCalledTimes(1);
    expect(sendPasteKeystroke).toHaveBeenCalledTimes(1);
    // One read for the old clipboard and one write: no Windows read-back.
    expect(board.reads).toBe(1);
    expect(board.writes).toEqual(["hello there"]);
    expect(sleeps).toEqual([40]);
    expect(timers.map((timer) => timer.ms)).toEqual([180]);
    timers[0]!.run();
    expect(board.text).toBe("what was there");
    expect(failures).toBe(0);
  });

  it("restores after exactly 180 ms with real timers", async () => {
    expect(PASTE_SETTLE_MS).toBe(180);
    await runDictationPaste(
      "hello there",
      deps("darwin", { setTimer: undefined, sleep: undefined })
    );
    await Bun.sleep(100);
    expect(board.text).toBe("hello there");
    await Bun.sleep(150);
    expect(board.text).toBe("what was there");
  });

  it("still copies when Accessibility isn't granted", async () => {
    const sendPasteKeystroke = mock(() => true);
    const result = await runDictationPaste(
      "hello there",
      deps("darwin", {
        isAccessibilityTrusted: () => false,
        sendPasteKeystroke,
      })
    );
    expect(result).toBe("copied");
    expect(sendPasteKeystroke).not.toHaveBeenCalled();
    expect(notifications).toBe(1);
    expect(sleeps).toEqual([]);
  });

  it("never saves or restores more than text, as before", async () => {
    const base = deps("darwin");
    let saves = 0;
    await runDictationPaste("hello there", {
      ...base,
      clipboard: {
        ...base.clipboard,
        save: () => {
          saves += 1;
          return {};
        },
        restore: () => {
          throw new Error("not on the Mac");
        },
      },
    });
    timers[0]!.run();
    expect(saves).toBe(0);
    expect(board.text).toBe("what was there");
  });

  it("doesn't verify the clipboard write, as before", async () => {
    board.accept = () => false;
    const result = await runDictationPaste("hello there", deps("darwin"));
    expect(result).toBe("pasted");
    expect(board.writes).toEqual(["hello there"]);
    // macOS never reports "failed", so it never says the paste failed.
    expect(failures).toBe(0);
  });
});

describe("pasteDictationText with nothing to paste", () => {
  it("returns empty and leaves the clipboard alone", async () => {
    for (const platform of ["darwin", "win32"] as const) {
      expect(await runDictationPaste("   ", deps(platform))).toBe("empty");
    }
    expect(board.writes).toEqual([]);
    expect(board.reads).toBe(0);
  });
});
