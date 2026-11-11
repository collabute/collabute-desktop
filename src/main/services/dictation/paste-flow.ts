import { normalizeDictationText } from "./dictation-text";

/**
 * How long the transcript stays on the clipboard after the paste keystroke
 * before the user's old clipboard comes back. A busy Windows app can take a
 * while to handle a queued Ctrl+V, and a restore that comes first makes it
 * paste the old clipboard, so Windows waits longer. macOS keeps its 180 ms.
 */
export const PASTE_SETTLE_MS = 180;
export const WIN_PASTE_SETTLE_MS = 500;

/** Windows: how often to write the clipboard and read it back before giving up. */
export const WIN_CLIPBOARD_ATTEMPTS = 4;
export const WIN_CLIPBOARD_RETRY_MS = 30;

/**
 * - "pasted": the paste keystroke was sent.
 * - "copied": the text is on the clipboard and the user was told to paste it.
 * - "empty": nothing to paste.
 * - "failed": Windows only. The clipboard never took the text (another app,
 *   such as a clipboard manager or remote-desktop client, held it), so no
 *   keystroke was sent, nothing claims the text was copied, and the user is
 *   told the paste failed (the transcript is still in dictation history).
 */
export type DictationPasteResult = "pasted" | "copied" | "empty" | "failed";

export interface DictationClipboard {
  readText: () => string;
  writeText: (text: string) => void;
  /**
   * Windows: takes what's on the clipboard that can be put back (text,
   * HTML, RTF and an image), so a copied picture survives a dictation.
   * Copied files can't be put back. Without these, only text comes back.
   */
  save?: () => unknown;
  restore?: (saved: unknown) => void;
}

/** Everything the paste touches, so it can run without Electron in tests. */
export interface DictationPasteDeps {
  platform: NodeJS.Platform;
  clipboard: DictationClipboard;
  /** macOS Accessibility; only asked on darwin. */
  isAccessibilityTrusted: () => boolean;
  /** ⌘V on macOS, Ctrl+V on Windows. False when it couldn't be sent. */
  sendPasteKeystroke: () => boolean | Promise<boolean>;
  /** Tells the user the text is on the clipboard to paste by hand. */
  notifyCopied: () => void;
  /** Tells the user nothing was pasted; the text is only in history. */
  notifyFailed: () => void;
  sleep?: (ms: number) => Promise<void>;
  setTimer?: (callback: () => void, ms: number) => unknown;
}

export function pasteSettleMs(platform: NodeJS.Platform): number {
  return platform === "win32" ? WIN_PASTE_SETTLE_MS : PASTE_SETTLE_MS;
}

/**
 * Writes the transcript to the clipboard and sends the paste keystroke to the
 * focused app. The dictation window stays unfocused, so the paste lands in
 * Chrome, WhatsApp, or whichever field the user was typing in.
 */
export async function runDictationPaste(
  raw: string,
  deps: DictationPasteDeps
): Promise<DictationPasteResult> {
  const text = normalizeDictationText(raw);
  if (!text) return "empty";

  const sleep = deps.sleep ?? delay;
  const setTimer = deps.setTimer ?? setTimeout;

  const previous = deps.clipboard.readText();
  const saved =
    deps.platform === "win32" ? saveClipboard(deps.clipboard) : null;
  if (deps.platform === "win32") {
    // Another app holding the clipboard makes the write fail silently, and
    // Ctrl+V would then paste the old contents while we report "pasted".
    if (!(await writeClipboardVerified(deps.clipboard, text, sleep))) {
      console.warn(
        "[Dictation] paste skipped: the clipboard did not take the text"
      );
      deps.notifyFailed();
      return "failed";
    }
  } else {
    deps.clipboard.writeText(text);
  }

  // CGEventPost drops events silently without Accessibility, so check first.
  // The check is macOS-only; Windows needs no grant for SendInput.
  if (deps.platform === "darwin" && !deps.isAccessibilityTrusted()) {
    console.warn("[Dictation] paste skipped: Accessibility is not granted");
    deps.notifyCopied();
    return "copied";
  }

  await sleep(40);

  try {
    if (!(await deps.sendPasteKeystroke())) {
      throw new Error("The paste keystroke is unavailable");
    }
  } catch (error) {
    console.warn("[Dictation] paste keystroke failed", error);
    deps.notifyCopied();
    return "copied";
  }

  setTimer(() => {
    if (deps.clipboard.readText() !== text) return;
    if (saved !== null && deps.clipboard.restore) {
      try {
        deps.clipboard.restore(saved);
        return;
      } catch (error) {
        console.warn("[Dictation] clipboard restore failed", error);
      }
    }
    deps.clipboard.writeText(previous);
  }, pasteSettleMs(deps.platform));

  return "pasted";
}

/** The clipboard's restorable contents, or null to put back its text only. */
function saveClipboard(clipboard: DictationClipboard): unknown {
  if (!clipboard.save) return null;
  try {
    return clipboard.save() ?? null;
  } catch (error) {
    console.warn("[Dictation] clipboard save failed", error);
    return null;
  }
}

/** Writes the text and reads it back, a few times, until the clipboard has it. */
async function writeClipboardVerified(
  clipboard: DictationClipboard,
  text: string,
  sleep: (ms: number) => Promise<void>
): Promise<boolean> {
  for (let attempt = 1; attempt <= WIN_CLIPBOARD_ATTEMPTS; attempt += 1) {
    try {
      clipboard.writeText(text);
      if (clipboard.readText() === text) return true;
    } catch (error) {
      console.warn("[Dictation] clipboard write failed", error);
    }
    if (attempt < WIN_CLIPBOARD_ATTEMPTS) await sleep(WIN_CLIPBOARD_RETRY_MS);
  }
  return false;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
