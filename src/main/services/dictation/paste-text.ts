import { clipboard, Notification, systemPreferences } from "electron";
import {
  type DictationClipboard,
  type DictationPasteResult,
  runDictationPaste,
} from "./paste-flow";
import { snapshotClipboard } from "./clipboard-snapshot";
import { pasteNotice } from "./paste-notice";
import { postCommandV } from "./post-command-v";
import { postControlV } from "./post-control-v";
import { tMain } from "../../i18n";

export type { DictationPasteResult } from "./paste-flow";

/**
 * Writes the transcript to the clipboard and sends Command-V to the focused app.
 * The dictation window stays unfocused, so the paste lands in Chrome, WhatsApp,
 * or whichever field the user was typing in. The steps live in paste-flow.ts;
 * this file only wires in Electron and the native keystroke senders.
 */
export function pasteDictationText(raw: string): Promise<DictationPasteResult> {
  return runDictationPaste(raw, {
    platform: process.platform,
    clipboard: process.platform === "win32" ? windowsClipboard : clipboard,
    isAccessibilityTrusted: () =>
      systemPreferences.isTrustedAccessibilityClient(false),
    sendPasteKeystroke,
    notifyCopied: () => notify("copied"),
    notifyFailed: () => notify("failed"),
  });
}

/**
 * Windows: the clipboard plus save/restore, so a copied image (or rich text)
 * comes back after a dictation, not just plain text. Copied files can't be
 * written back through Electron and are lost. macOS keeps the text-only
 * restore it always had.
 */
const windowsClipboard: DictationClipboard = {
  readText: () => clipboard.readText(),
  writeText: (text) => clipboard.writeText(text),
  save: (): Electron.Data => snapshotClipboard(clipboard),
  restore: (saved) => clipboard.write(saved as Electron.Data),
};

/** ⌘V through CoreGraphics on macOS, Ctrl+V through SendInput on Windows. */
async function sendPasteKeystroke(): Promise<boolean> {
  if (process.platform === "win32") return postControlV();
  return postCommandV();
}

function notify(result: "copied" | "failed"): void {
  const notice = pasteNotice(result, process.platform, (source) =>
    tMain(source)
  );
  if (!notice) return;
  try {
    new Notification(notice).show();
  } catch (error) {
    console.warn("[Dictation] could not show paste notification", error);
  }
}
