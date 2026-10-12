import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { clipboard, Notification } from "electron";
import { backgroundOsascriptArgs } from "../../lib/background-osascript-args";
import { normalizeDictationText } from "./dictation-text";
import { tMain } from "../../i18n";

const execFileAsync = promisify(execFile);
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
  await delay(40);

  try {
    await execFileAsync(
      "/usr/bin/osascript",
      backgroundOsascriptArgs(
        'tell application "System Events" to keystroke "v" using command down'
      )
    );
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
