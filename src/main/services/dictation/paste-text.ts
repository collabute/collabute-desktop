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
    notifyFailed,
  });
}

/** ⌘V through CoreGraphics on macOS, Ctrl+V through SendInput on Windows. */
async function sendPasteKeystroke(): Promise<boolean> {
  if (process.platform === "win32") return postControlV();
  return postCommandV();
}

function notifyCopied(): void {
  // Windows has no Accessibility grant to ask for, and pastes with Ctrl+V.
  showNotification(
    tMain("Dictation copied"),
    process.platform === "win32"
      ? tMain("Press Ctrl+V to paste it.")
      : tMain(
          "Press ⌘V to paste it. Accessibility access lets Collabute paste for you."
        )
  );
}

/** The clipboard never took the text, so nothing was pasted or copied. */
function notifyFailed(): void {
  showNotification(
    tMain("Couldn't paste"),
    tMain("Your dictation is in history.")
  );
}

function showNotification(title: string, body: string): void {
  try {
    new Notification({ title, body }).show();
  } catch (error) {
    console.warn("[Dictation] could not show paste notification", error);
  }
}
