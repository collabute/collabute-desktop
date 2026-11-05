import { describe, expect, it } from "bun:test";
import {
  DEFAULT_DICTATION_SHORTCUT,
  WINDOWS_KEY_ERROR,
} from "../../../shared/dictation-shortcut";
import { WINDOWS_FLOW_ACCELERATOR } from "../../../shared/flow-shortcut";
import { keyTapFor } from "./key-tap";
import { startMacCommandTap } from "./mac-command-tap";
import { startWinKeyTap } from "./win-key-tap";
import {
  dictationFinishHintOn,
  flowBlockedOn,
  flowChordAction,
  flowFinishHintOn,
  flowShortcutFor,
  needsAccessibility,
  shortcutErrorOn,
  voiceSupported,
} from "./voice-platform";

/** Fills in the placeholders, as tMain does for English. */
const t = (
  source: string,
  values?: Readonly<Record<string, string | number>>
) => source.replace(/\{(\w+)\}/g, (_, key: string) => String(values?.[key]));

const MAC_GLYPHS = /[⌘⌥⌃⇧]/;

describe("voice on each platform", () => {
  it("runs on macOS and Windows only", () => {
    expect(voiceSupported("darwin")).toBe(true);
    expect(voiceSupported("win32")).toBe(true);
    expect(voiceSupported("linux")).toBe(false);
  });

  it("waits on Accessibility on macOS only", () => {
    expect(needsAccessibility("darwin")).toBe(true);
    expect(needsAccessibility("win32")).toBe(false);
  });

  it("listens with the CGEventTap on macOS and the keyboard hook on Windows", () => {
    expect(keyTapFor("darwin")).toBe(startMacCommandTap);
    expect(keyTapFor("win32")).toBe(startWinKeyTap);
  });

  it("starts Flow with a ⌘ double-tap on macOS and Ctrl+Alt+Space on Windows", () => {
    expect(flowShortcutFor("darwin")).toEqual({
      kind: "double-tap",
      modifier: "command",
    });
    expect(flowShortcutFor("win32")).toEqual({
      kind: "chord",
      accelerator: WINDOWS_FLOW_ACCELERATOR,
    });
  });

  it("turns Flow off when dictation takes its gesture", () => {
    expect(
      flowBlockedOn("darwin", { kind: "modifier", modifier: "command" })
    ).toBe(true);
    expect(flowBlockedOn("darwin", DEFAULT_DICTATION_SHORTCUT)).toBe(false);
    expect(
      flowBlockedOn("win32", {
        kind: "combo",
        accelerator: "Control+Alt+Space",
      })
    ).toBe(true);
    expect(
      flowBlockedOn("win32", { kind: "combo", accelerator: "Control+Space" })
    ).toBe(false);
    expect(flowBlockedOn("win32", DEFAULT_DICTATION_SHORTCUT)).toBe(false);
  });

  it("refuses the Windows key as dictation's double-tap on Windows", () => {
    const win = { kind: "modifier", modifier: "command" } as const;
    expect(shortcutErrorOn("win32", win)).toBe(WINDOWS_KEY_ERROR);
    expect(shortcutErrorOn("darwin", win)).toBeNull();
  });
});

describe("finish hints", () => {
  it("keep the Mac's lines exactly", () => {
    expect(dictationFinishHintOn("darwin", DEFAULT_DICTATION_SHORTCUT, t)).toBe(
      "Tap ⌃ once to finish"
    );
    expect(
      dictationFinishHintOn(
        "darwin",
        { kind: "combo", accelerator: "Command+K" },
        t
      )
    ).toBe("Press ⌘ K to finish");
    expect(flowFinishHintOn("darwin", t)).toBe("Tap ⌘ to finish");
  });

  it("name Windows keys on Windows", () => {
    expect(dictationFinishHintOn("win32", DEFAULT_DICTATION_SHORTCUT, t)).toBe(
      "Tap Ctrl once to finish"
    );
    expect(
      dictationFinishHintOn(
        "win32",
        { kind: "combo", accelerator: "Control+Shift+D" },
        t
      )
    ).toBe("Press Ctrl+Shift+D to finish");
    expect(flowFinishHintOn("win32", t)).toBe("Press Ctrl+Alt+Space to finish");
    expect(flowFinishHintOn("win32", t)).not.toMatch(MAC_GLYPHS);
  });
});

describe("flowChordAction", () => {
  const idle = {
    live: false,
    overSpeech: false,
    speaking: false,
    sessionOpen: false,
    mode: "dictate" as const,
  };

  it("starts Flow when nothing is open", () => {
    expect(flowChordAction(idle)).toBe("start");
  });

  it("finishes Flow's listen, and leaves dictation alone", () => {
    expect(flowChordAction({ ...idle, sessionOpen: true, mode: "agent" })).toBe(
      "finish"
    );
    expect(
      flowChordAction({ ...idle, sessionOpen: true, mode: "dictate" })
    ).toBe("ignore");
  });

  it("cuts Flow off mid-reply and hangs up a live call first", () => {
    expect(
      flowChordAction({
        ...idle,
        overSpeech: true,
        sessionOpen: true,
        mode: "agent",
      })
    ).toBe("cut-off");
    expect(
      flowChordAction({
        ...idle,
        live: true,
        overSpeech: true,
        sessionOpen: true,
        mode: "agent",
      })
    ).toBe("hang-up");
  });

  it("stops Flow saying a short acknowledgement instead of starting a listen", () => {
    expect(flowChordAction({ ...idle, speaking: true })).toBe("cut-off");
    expect(flowChordAction({ ...idle, speaking: true, mode: "agent" })).toBe(
      "cut-off"
    );
  });

  it("still finishes an open listen, and ignores dictation, while Flow speaks", () => {
    expect(
      flowChordAction({
        ...idle,
        speaking: true,
        sessionOpen: true,
        mode: "agent",
      })
    ).toBe("finish");
    expect(
      flowChordAction({
        ...idle,
        speaking: true,
        sessionOpen: true,
        mode: "dictate",
      })
    ).toBe("ignore");
  });
});
