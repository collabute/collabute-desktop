import { clipboard, Notification, systemPreferences } from "electron";
import { type DictationPasteResult, runDictationPaste } from "./paste-flow";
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
    notifyCopied,
  });
}

/** ⌘V through CoreGraphics on macOS, Ctrl+V through SendInput on Windows. */
async function sendPasteKeystroke(): Promise<boolean> {
  if (process.platform === "win32") return postControlV();
  return postCommandV();
}

function notifyCopied(): void {
  try {
    new Notification({
      title: tMain("Dictation copied"),
      body: tMain(
        "Press ⌘V to paste it. Accessibility access lets Collabute paste for you."
      ),
    }).show();
  } catch (error) {
    console.warn("[Dictation] could not show paste notification", error);
  }
}
