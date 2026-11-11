import type { DictationTransformResult } from "./dictation-transform-client";
import { PASTE_SETTLE_MS } from "./paste-flow";

/** How long ⌘C gets to put the selection on the clipboard. */
export const COPY_WAIT_MS = 400;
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
 * back either way. Null when nothing (or no text) was copied.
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
  try {
    deps.clipboard.writeText(deps.marker);
    if (!(await deps.sendCopy())) return null;
    for (let waited = 0; waited < (deps.waitMs ?? COPY_WAIT_MS); waited += COPY_POLL_MS) {
      await sleep(COPY_POLL_MS);
      const text = deps.clipboard.readText();
      if (text !== deps.marker) return text.trim() ? text : null;
    }
    return null;
  } catch {
    return null;
  } finally {
    deps.clipboard.restore(saved);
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
 * The rewrite goes back only into the same app and element. When the
 * selection was read through Accessibility it must also still be the same
 * text, so a click elsewhere in the field doesn't paste in the wrong place.
 */
export function canPasteBack(
  before: SelectionTargetLike,
  after: SelectionTargetLike | null,
  sameElement: boolean,
  source: "ax" | "copy"
): boolean {
  if (!after || after.pid !== before.pid || !sameElement) return false;
  return source === "copy" || after.selected === before.selected;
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
 * else ⌘C), rewrite it, and paste it back only if focus stayed put.
 */
export async function runSelectionTransform<T extends SelectionTargetLike>(
  deps: SelectionTransformDeps<T>,
  signal: AbortSignal
): Promise<SelectionTransformOutcome> {
  const before = await deps.readTarget();
  if (!before) return { kind: "empty" };
  try {
    let text = before.selected?.trim() ? before.selected : null;
    const source = text ? "ax" : "copy";
    if (!text) text = await deps.copySelection();
    if (!text?.trim() || signal.aborted) return { kind: "empty" };
    const inputChars = text.length;
    deps.onRewriting?.();
    const result = await deps.transform(text, signal);
    if (signal.aborted || result.status === "cancelled") {
      return { kind: "cancelled", inputChars };
    }
    if (result.status !== "ok") return { kind: "failed", result, inputChars };
    const after = await deps.readTarget();
    try {
      if (signal.aborted) return { kind: "cancelled", inputChars };
      const same = after !== null && deps.sameElement(before, after);
      if (!canPasteBack(before, after, same, source)) {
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
