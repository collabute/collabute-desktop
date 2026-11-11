import { describe, expect, it, mock } from "bun:test";
import {
  canPasteBack,
  copySelection,
  pasteOverSelection,
  runSelectionTransform,
  withDeadline,
  type SelectionTargetLike,
  type SnapshotClipboard,
} from "./selection-flow";
import type { DictationTransformResult } from "./dictation-transform-client";

/** A clipboard with text plus one rich format, so restores can be checked. */
function fakeClipboard(text = "old", html = "<b>old</b>") {
  const state = { text, html };
  const clipboard: SnapshotClipboard<{ text: string; html: string }> = {
    readText: () => state.text,
    writeText: (value) => {
      state.text = value;
      state.html = "";
    },
    snapshot: () => ({ ...state }),
    restore: (saved) => {
      state.text = saved.text;
      state.html = saved.html;
    },
  };
  return { state, clipboard };
}

const noSleep = () => Promise.resolve();

describe("copySelection", () => {
  it("returns what ⌘C copied and restores the whole clipboard", async () => {
    const { state, clipboard } = fakeClipboard();
    const sendCopy = mock(() => {
      state.text = "selected words";
      return true;
    });
    const text = await copySelection({ clipboard, sendCopy, marker: "@@", sleep: noSleep });
    expect(text).toBe("selected words");
    expect(sendCopy).toHaveBeenCalledTimes(1);
    expect(state).toEqual({ text: "old", html: "<b>old</b>" });
  });

  it("reads a ⌘C that copied nothing as no selection", async () => {
    const { state, clipboard } = fakeClipboard();
    const text = await copySelection({
      clipboard,
      sendCopy: () => true,
      marker: "@@",
      sleep: noSleep,
    });
    expect(text).toBeNull();
    expect(state).toEqual({ text: "old", html: "<b>old</b>" });
  });

  it("doesn't put the old clipboard back over a copy the user made meanwhile", async () => {
    const { state, clipboard } = fakeClipboard();
    let reads = 0;
    const racing: typeof clipboard = {
      ...clipboard,
      readText: () => {
        reads += 1;
        const text = state.text;
        // The user copies something right after ⌘C answered.
        if (reads === 1) state.text = "user copied this";
        return text;
      },
    };
    const text = await copySelection({
      clipboard: racing,
      sendCopy: () => {
        state.text = "selected words";
        return true;
      },
      marker: "@@",
      sleep: noSleep,
    });
    expect(text).toBe("selected words");
    expect(state.text).toBe("user copied this");
  });

  it("restores the clipboard when the keystroke can't be sent", async () => {
    const { state, clipboard } = fakeClipboard();
    expect(
      await copySelection({ clipboard, sendCopy: () => false, marker: "@@", sleep: noSleep })
    ).toBeNull();
    expect(state.text).toBe("old");
  });
});

describe("pasteOverSelection", () => {
  it("pastes, then puts the old clipboard back", async () => {
    const { state, clipboard } = fakeClipboard();
    let restore: (() => void) | undefined;
    const sendPaste = mock(() => {
      expect(state.text).toBe("new text");
      return true;
    });
    const result = await pasteOverSelection("new text", {
      clipboard,
      isAccessibilityTrusted: () => true,
      sendPaste,
      sleep: noSleep,
      setTimer: (callback) => {
        restore = callback;
      },
    });
    expect(result).toBe("pasted");
    restore?.();
    expect(state).toEqual({ text: "old", html: "<b>old</b>" });
  });

  it("leaves the rewrite on the clipboard without Accessibility", async () => {
    const { state, clipboard } = fakeClipboard();
    const sendPaste = mock(() => true);
    const result = await pasteOverSelection("new text", {
      clipboard,
      isAccessibilityTrusted: () => false,
      sendPaste,
      sleep: noSleep,
    });
    expect(result).toBe("copied");
    expect(sendPaste).not.toHaveBeenCalled();
    expect(state.text).toBe("new text");
  });

  it("doesn't restore over something the user copied meanwhile", async () => {
    const { state, clipboard } = fakeClipboard();
    let restore: (() => void) | undefined;
    await pasteOverSelection("new text", {
      clipboard,
      isAccessibilityTrusted: () => true,
      sendPaste: () => true,
      sleep: noSleep,
      setTimer: (callback) => {
        restore = callback;
      },
    });
    state.text = "copied by user";
    restore?.();
    expect(state.text).toBe("copied by user");
  });
});

describe("canPasteBack", () => {
  const before = { pid: 10, selected: "hello" };
  it("pastes into the same element with the same selection", () => {
    expect(canPasteBack(before, { pid: 10, selected: "hello" }, true)).toBe(true);
    expect(canPasteBack({ pid: 10, selected: null }, { pid: 10, selected: null }, true)).toBe(
      true
    );
  });
  it("doesn't paste after a switch to another app or field", () => {
    expect(canPasteBack(before, { pid: 11, selected: "hello" }, true)).toBe(false);
    expect(canPasteBack(before, { pid: 10, selected: "hello" }, false)).toBe(false);
    expect(canPasteBack(before, null, true)).toBe(false);
  });
  it("doesn't paste once the Accessibility selection changed", () => {
    expect(canPasteBack(before, { pid: 10, selected: "" }, true)).toBe(false);
  });
  it("checks the selection state for a ⌘C read too", () => {
    expect(canPasteBack({ pid: 10, selected: null }, { pid: 10, selected: "" }, true)).toBe(
      false
    );
  });
});

describe("runSelectionTransform", () => {
  type Target = SelectionTargetLike & { id: string };

  function deps(input: {
    targets: (Target | null)[];
    copied?: string | null;
    result?: DictationTransformResult;
  }) {
    const targets = [...input.targets];
    return {
      readTarget: mock(() => Promise.resolve(targets.shift() ?? null)),
      sameElement: (a: Target, b: Target) => a.id === b.id,
      release: mock((_target: Target) => {}),
      copySelection: mock(() => Promise.resolve(input.copied ?? null)),
      transform: mock((_text: string, _signal: AbortSignal) =>
        Promise.resolve(input.result ?? { status: "ok" as const, text: "Rewritten." })
      ),
      paste: mock((_text: string) => Promise.resolve("pasted" as const)),
    };
  }

  it("rewrites an Accessibility selection and pastes it back", async () => {
    const target = { pid: 1, id: "a", selected: "rough text" };
    const flow = deps({ targets: [target, { ...target }] });
    const outcome = await runSelectionTransform(flow, new AbortController().signal);
    expect(outcome).toEqual({ kind: "pasted", text: "Rewritten.", inputChars: 10 });
    expect(flow.copySelection).not.toHaveBeenCalled();
    expect(flow.transform.mock.calls[0][0]).toBe("rough text");
    expect(flow.paste).toHaveBeenCalledWith("Rewritten.");
    expect(flow.release).toHaveBeenCalledTimes(2);
  });

  it("falls back to ⌘C when Accessibility has no selection", async () => {
    const target = { pid: 1, id: "a", selected: null };
    const flow = deps({ targets: [target, { ...target }], copied: "from copy" });
    const outcome = await runSelectionTransform(flow, new AbortController().signal);
    expect(outcome.kind).toBe("pasted");
    expect(flow.transform.mock.calls[0][0]).toBe("from copy");
  });

  it("sends nothing when nothing is selected", async () => {
    const flow = deps({ targets: [{ pid: 1, id: "a", selected: null }], copied: null });
    expect(await runSelectionTransform(flow, new AbortController().signal)).toEqual({
      kind: "empty",
    });
    expect(flow.transform).not.toHaveBeenCalled();
  });

  it("trusts an empty Accessibility selection and skips ⌘C", async () => {
    const flow = deps({ targets: [{ pid: 1, id: "a", selected: "" }], copied: "whole line" });
    expect(await runSelectionTransform(flow, new AbortController().signal)).toEqual({
      kind: "empty",
    });
    expect(flow.copySelection).not.toHaveBeenCalled();
    expect(flow.transform).not.toHaveBeenCalled();
  });

  it("doesn't paste a ⌘C read once the selection state changed", async () => {
    const flow = deps({
      targets: [
        { pid: 1, id: "a", selected: null },
        { pid: 1, id: "a", selected: "other" },
      ],
      copied: "from copy",
    });
    const outcome = await runSelectionTransform(flow, new AbortController().signal);
    expect(outcome.kind).toBe("kept");
    expect(flow.paste).not.toHaveBeenCalled();
  });

  it("times out a rewrite that never answers", async () => {
    const flow = deps({ targets: [{ pid: 1, id: "a", selected: "text" }] });
    flow.transform.mockImplementation(() => new Promise(() => {}));
    const outcome = await runSelectionTransform(
      flow,
      withDeadline(new AbortController().signal, 20)
    );
    expect(outcome).toEqual({ kind: "failed", result: { status: "timeout" }, inputChars: 4 });
    expect(flow.paste).not.toHaveBeenCalled();
    expect(flow.release).toHaveBeenCalledTimes(1);
  });

  it("reads a cancel during ⌘C as cancelled, not empty", async () => {
    const controller = new AbortController();
    const flow = deps({ targets: [{ pid: 1, id: "a", selected: null }] });
    flow.copySelection.mockImplementation(() => {
      controller.abort();
      return Promise.resolve(null);
    });
    expect(await runSelectionTransform(flow, controller.signal)).toEqual({
      kind: "cancelled",
      inputChars: 0,
    });
  });

  it("keeps the rewrite when focus moved while waiting", async () => {
    const flow = deps({
      targets: [
        { pid: 1, id: "a", selected: "text" },
        { pid: 1, id: "b", selected: "" },
      ],
    });
    const outcome = await runSelectionTransform(flow, new AbortController().signal);
    expect(outcome).toEqual({ kind: "kept", text: "Rewritten.", inputChars: 4 });
    expect(flow.paste).not.toHaveBeenCalled();
  });

  it("reports failures without pasting", async () => {
    const flow = deps({
      targets: [{ pid: 1, id: "a", selected: "text" }],
      result: { status: "rate_limited", retryAfterSeconds: 120 },
    });
    const outcome = await runSelectionTransform(flow, new AbortController().signal);
    expect(outcome).toEqual({
      kind: "failed",
      result: { status: "rate_limited", retryAfterSeconds: 120 },
      inputChars: 4,
    });
    expect(flow.paste).not.toHaveBeenCalled();
  });

  it("doesn't paste after a cancel", async () => {
    const controller = new AbortController();
    const target = { pid: 1, id: "a", selected: "text" };
    const flow = deps({ targets: [target, { ...target }] });
    flow.transform.mockImplementation(() => {
      controller.abort();
      return Promise.resolve({ status: "ok" as const, text: "Rewritten." });
    });
    const outcome = await runSelectionTransform(flow, controller.signal);
    expect(outcome.kind).toBe("cancelled");
    expect(flow.paste).not.toHaveBeenCalled();
  });
});
