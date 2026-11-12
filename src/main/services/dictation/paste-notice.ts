import type { DictationPasteResult } from "./paste-flow";

export type Translate = (source: string) => string;

/**
 * The notification for a dictation that didn't paste. macOS keeps its ⌘V and
 * Accessibility line; Windows has neither, so it says Ctrl+V and why.
 * Null for results that need no notice.
 */
export function pasteNotice(
  result: DictationPasteResult,
  platform: string,
  t: Translate
): { title: string; body: string } | null {
  if (result === "copied") {
    return platform === "win32"
      ? {
          title: t("Dictation copied"),
          body: t(
            "Collabute couldn't paste into that window, so your words are on the clipboard. Press Ctrl+V to paste them."
          ),
        }
      : {
          title: t("Dictation copied"),
          body: t(
            "Press ⌘V to paste it. Accessibility access lets Collabute paste for you."
          ),
        };
  }
  if (result === "failed") {
    return {
      title: t("Dictation not pasted"),
      body: t(
        "Another app was using the clipboard. Your words are saved in Collabute under Dictation, ready to copy."
      ),
    };
  }
  return null;
}
