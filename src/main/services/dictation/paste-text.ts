import { clipboard, Notification, systemPreferences } from "electron";
import { normalizeDictationText } from "./dictation-text";
import { postCommandV } from "./post-command-v";
import { postControlV } from "./post-control-v";
import { tMain } from "../../i18n";

const PASTE_SETTLE_MS = 180;

export type DictationPasteResult = "pasted" | "copied" | "empty";

/**
 * Writes the transcript to the clipboard and sends Command-V to the focused app.
 * The dictation window stays unfocused, so the paste lands in Chrome, WhatsApp,
 * or whichever field the user was typing in.
 */
export async function pasteDictationText(
  raw: string
): Promise<DictationPasteResult> {
  const text = normalizeDictationText(raw);
  if (!text) return "empty";

  const previous = clipboard.readText();
  clipboard.writeText(text);

  // CGEventPost drops events silently without Accessibility, so check first.
  // The check is macOS-only; Windows needs no grant for SendInput.
  if (
    process.platform === "darwin" &&
    !systemPreferences.isTrustedAccessibilityClient(false)
  ) {
    console.warn("[Dictation] paste skipped: Accessibility is not granted");
    notifyCopied();
    return "copied";
  }

  await delay(40);

  try {
    if (!(await sendPasteKeystroke())) {
      throw new Error("The paste keystroke is unavailable");
    }
  } catch (error) {
    console.warn("[Dictation] paste keystroke failed", error);
    notifyCopied();
    return "copied";
  }

  setTimeout(() => {
    if (clipboard.readText() === text) {
      clipboard.writeText(previous);
    }
  }, PASTE_SETTLE_MS);

  return "pasted";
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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
