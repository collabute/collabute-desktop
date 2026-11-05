import { clipboard, Notification, systemPreferences } from "electron";
import { type DictationPasteResult, runDictationPaste } from "./paste-flow";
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
    clipboard,
    isAccessibilityTrusted: () =>
      systemPreferences.isTrustedAccessibilityClient(false),
    sendPasteKeystroke,
    notifyCopied: () => notify("copied"),
    notifyFailed: () => notify("failed"),
  });
}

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
