/**
 * What dictation and Flow do differently on macOS and Windows, as plain
 * functions of the platform, so system-dictation.ts stays one code path and
 * the Windows branches are tested without Electron.
 *
 * macOS: Accessibility gates the key tap and the paste; Flow is a ⌘
 * double-tap. Windows: no such permission exists (the keyboard hook and
 * SendInput need none), and Flow is a chord, because tapping the Windows key
 * opens Start.
 */
import {
  dictationShortcutError,
  dictationShortcutLabel,
  shortcutKeyPlatform,
  type DictationShortcut,
} from "../../../shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcut,
  flowShortcutLabel,
  type FlowShortcut,
} from "../../../shared/flow-shortcut";

export type Translate = (
  source: string,
  values?: Readonly<Record<string, string | number>>
) => string;

/** System-wide dictation and Flow run on macOS and Windows only. */
export function voiceSupported(platform: string): boolean {
  return platform === "darwin" || platform === "win32";
}

/**
 * Only macOS has an Accessibility grant. On Windows the low-level keyboard
 * hook and SendInput need no permission, so nothing waits on one there and
 * systemPreferences.isTrustedAccessibilityClient (macOS-only) is never called.
 */
export function needsAccessibility(platform: string): boolean {
  return platform === "darwin";
}

/** How Flow starts on this platform. */
export function flowShortcutFor(platform: string): FlowShortcut {
  return flowShortcut(shortcutKeyPlatform(platform));
}

/** Flow is off when dictation uses Flow's own gesture. */
export function flowBlockedOn(
  platform: string,
  dictation: DictationShortcut
): boolean {
  return flowBlockedByDictation(dictation, shortcutKeyPlatform(platform));
}

/** Why a shortcut can't be used on this platform, or null. */
export function shortcutErrorOn(
  platform: string,
  shortcut: DictationShortcut
): string | null {
  return dictationShortcutError(shortcut, shortcutKeyPlatform(platform));
}

/** The line under a dictation's transcript. */
export function dictationFinishHintOn(
  platform: string,
  shortcut: DictationShortcut,
  t: Translate
): string {
  const key = dictationShortcutLabel(shortcut, shortcutKeyPlatform(platform));
  return shortcut.kind === "modifier"
    ? t("Tap {key} once to finish", { key })
    : t("Press {key} to finish", { key });
}

/** The line under Flow's transcript. */
export function flowFinishHintOn(platform: string, t: Translate): string {
  if (flowShortcutFor(platform).kind === "double-tap") {
    return t("Tap ⌘ to finish");
  }
  return t("Press {key} to finish", {
    key: flowShortcutLabel(shortcutKeyPlatform(platform)),
  });
}

/** What Flow is in when its chord is pressed (Windows). */
export interface FlowChordState {
  /** A realtime conversation is open. */
  live: boolean;
  /** A follow-up listen is open over Flow's spoken reply. */
  overSpeech: boolean;
  /**
   * Flow is saying something with no listen open: a short acknowledgement
   * ("Let me check"), a progress line, or "Done."
   */
  speaking: boolean;
  /** Dictation or Flow has its mic open. */
  sessionOpen: boolean;
  mode: "dictate" | "agent";
}

/**
 * What one press of Flow's chord does. The Mac's ⌘ gestures, as one key:
 * a single ⌘ tap hangs up a live call, cuts Flow off mid-reply and finishes
 * a listen, and a double-tap starts one. A chord can't double-tap, so each
 * press does the next thing. While dictation is listening it does nothing,
 * like a ⌘ double-tap then. While Flow says a short line outside a listen
 * (an acknowledgement, "Done.") it stops Flow, as Windows' only stop key.
 */
export type FlowChordAction =
  | "hang-up"
  | "cut-off"
  | "finish"
  | "start"
  | "ignore";

export function flowChordAction(state: FlowChordState): FlowChordAction {
  if (state.live) return "hang-up";
  if (state.overSpeech) return "cut-off";
  if (state.sessionOpen) return state.mode === "agent" ? "finish" : "ignore";
  // Pressed to stop Flow talking, not to start a new listen over it.
  if (state.speaking) return "cut-off";
  return "start";
}
