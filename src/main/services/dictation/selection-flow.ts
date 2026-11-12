import type { DictationTransformResult } from "./dictation-transform-client";
import { PASTE_SETTLE_MS } from "./paste-flow";

/** How long ⌘C gets to put the selection on the clipboard. */
export const COPY_WAIT_MS = 400;
/** A rewrite from the shortcut gives up after this, so Esc and the notch are always let go. */
export const REWRITE_DEADLINE_MS = 30_000;
const COPY_POLL_MS = 25;

/** The clipboard, with a full snapshot (every format) to put back after. */
export interface SnapshotClipboard<S = unknown> {
  readText: () => string;
  writeText: (text: string) => void;
  snapshot: () => S;
  restore: (snapshot: S) => void;
}

export interface SelectionTargetLike {
  pid: number;
  selected: string | null;
}

type Sleep = (ms: number) => Promise<void>;

/**
 * Copies the selection with ⌘C for apps that don't expose it through
 * Accessibility. A marker goes on the clipboard first, so a ⌘C that copied
 * nothing is told apart from one that copied; the user's clipboard comes
 * back unless they copied something else meanwhile. Null when nothing (or
 * no text) was copied.
 */
export async function copySelection<S>(deps: {
  clipboard: SnapshotClipboard<S>;
  sendCopy: () => boolean | Promise<boolean>;
  marker: string;
  sleep?: Sleep;
  waitMs?: number;
}): Promise<string | null> {
  const sleep = deps.sleep ?? delay;
  const saved = deps.clipboard.snapshot();
  // What's on the clipboard because of us: the marker, then what ⌘C copied.
  let ours = deps.marker;
  try {
    deps.clipboard.writeText(deps.marker);
    if (!(await deps.sendCopy())) return null;
    for (let waited = 0; waited < (deps.waitMs ?? COPY_WAIT_MS); waited += COPY_POLL_MS) {
      await sleep(COPY_POLL_MS);
      const text = deps.clipboard.readText();
      if (text !== deps.marker) {
        ours = text;
        return text.trim() ? text : null;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    try {
      if (deps.clipboard.readText() === ours) deps.clipboard.restore(saved);
    } catch {
      // The clipboard is busy; leave it.
    }
  }
}

/**
 * Pastes the rewrite over the selection with ⌘V, then puts the user's whole
 * clipboard back. "copied" leaves the rewrite on the clipboard to paste by
 * hand (no Accessibility, or the keystroke couldn't be sent).
 */
export async function pasteOverSelection<S>(
  text: string,
  deps: {
    clipboard: SnapshotClipboard<S>;
    isAccessibilityTrusted: () => boolean;
    sendPaste: () => boolean | Promise<boolean>;
    sleep?: Sleep;
    setTimer?: (callback: () => void, ms: number) => unknown;
  }
): Promise<"pasted" | "copied"> {
  const saved = deps.clipboard.snapshot();
  deps.clipboard.writeText(text);
  if (!deps.isAccessibilityTrusted()) return "copied";
  await (deps.sleep ?? delay)(40);
  try {
    if (!(await deps.sendPaste())) return "copied";
  } catch {
    return "copied";
  }
  (deps.setTimer ?? setTimeout)(() => {
    if (deps.clipboard.readText() === text) deps.clipboard.restore(saved);
  }, PASTE_SETTLE_MS);
  return "pasted";
}

/**
 * The rewrite goes back only into the same app and element, with the same
 * Accessibility selection as before (however the text was read), so a click
 * elsewhere in the field doesn't paste in the wrong place.
 */
export function canPasteBack(
  before: SelectionTargetLike,
  after: SelectionTargetLike | null,
  sameElement: boolean
): boolean {
  if (!after || after.pid !== before.pid || !sameElement) return false;
  return after.selected === before.selected;
}

/**
 * The cancel signal, plus a deadline. A timer, not AbortSignal.timeout: on
 * Windows Bun never aborts that signal when the only wait is a plain
 * promise, so a rewrite that never answers hangs until the process is killed.
 */
export function withDeadline(signal: AbortSignal, ms = REWRITE_DEADLINE_MS): AbortSignal {
  const controller = new AbortController();
  if (signal.aborted) {
    controller.abort(signal.reason);
    return controller.signal;
  }
  const timer = setTimeout(() => {
    controller.abort(
      new DOMException("The operation was aborted due to timeout", "TimeoutError")
    );
  }, ms);
  const onParentAbort = () => {
    clearTimeout(timer);
    if (!controller.signal.aborted) controller.abort(signal.reason);
  };
  signal.addEventListener("abort", onParentAbort, { once: true });
  controller.signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onParentAbort);
    },
    { once: true }
  );
  return controller.signal;
}

function timedOut(signal: AbortSignal): boolean {
  return (signal.reason as { name?: unknown } | undefined)?.name === "TimeoutError";
}

/** Settles when the signal aborts, even if `promise` never does. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal, aborted: T): Promise<T> {
  if (signal.aborted) return Promise.resolve(aborted);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => resolve(aborted);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export type SelectionTransformOutcome =
  | { kind: "empty" }
  | { kind: "cancelled"; inputChars: number }
  | {
      kind: "failed";
      result: Exclude<DictationTransformResult, { status: "ok" }>;
      inputChars: number;
    }
  /** "kept": focus moved while waiting, so nothing was pasted. */
  | { kind: "pasted" | "copied" | "kept"; text: string; inputChars: number };

export interface SelectionTransformDeps<T extends SelectionTargetLike> {
  readTarget: () => Promise<T | null>;
  sameElement: (a: T, b: T) => boolean;
  release: (target: T) => void;
  copySelection: () => Promise<string | null>;
  transform: (text: string, signal: AbortSignal) => Promise<DictationTransformResult>;
  paste: (text: string) => Promise<"pasted" | "copied">;
  /** The selection was read; the request is about to go out. */
  onRewriting?: () => void;
}

/**
 * Rewrite selection, start to finish: read the selection (Accessibility,
 * else ⌘C when Accessibility can't answer), rewrite it, and paste it back
 * only if focus stayed put. An abort from the deadline reads as a timeout.
 */
export async function runSelectionTransform<T extends SelectionTargetLike>(
  deps: SelectionTransformDeps<T>,
  signal: AbortSignal
): Promise<SelectionTransformOutcome> {
  const stopped = (inputChars: number): SelectionTransformOutcome =>
    timedOut(signal)
      ? { kind: "failed", result: { status: "timeout" }, inputChars }
      : { kind: "cancelled", inputChars };
  const before = await deps.readTarget();
  if (!before) return { kind: "empty" };
  try {
    // "" is an answer (nothing selected); only null means Accessibility couldn't tell.
    if (before.selected !== null && !before.selected.trim()) return { kind: "empty" };
    const text = before.selected ?? (await deps.copySelection());
    if (signal.aborted) return stopped(0);
    if (!text?.trim()) return { kind: "empty" };
    const inputChars = text.length;
    deps.onRewriting?.();
    const result = await untilAborted(deps.transform(text, signal), signal, {
      status: "cancelled",
    });
    if (signal.aborted || result.status === "cancelled") return stopped(inputChars);
    if (result.status !== "ok") return { kind: "failed", result, inputChars };
    const after = await deps.readTarget();
    try {
      if (signal.aborted) return stopped(inputChars);
      const same = after !== null && deps.sameElement(before, after);
      if (!canPasteBack(before, after, same)) {
        return { kind: "kept", text: result.text, inputChars };
      }
    } finally {
      if (after) deps.release(after);
    }
    return { kind: await deps.paste(result.text), text: result.text, inputChars };
  } finally {
    deps.release(before);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
