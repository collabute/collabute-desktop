import type {
  DictationShortcut,
  ShortcutKeyPlatform,
} from "./dictation-shortcut";

/**
 * Talk to Flow on Windows. The Mac uses a ⌘ double-tap, but tapping the
 * Windows key opens Start, so Windows uses this chord instead (an Electron
 * accelerator). Moving Flow to another chord is a change to this line only.
 *
 * Not Ctrl+Space: a global shortcut takes its keys from every app while
 * Collabute runs, and Ctrl+Space is VS Code's suggestions, an Excel and
 * Office selection key, and the Chinese IME's on/off switch.
 */
export const WINDOWS_FLOW_ACCELERATOR = "Control+Alt+Space";

export type FlowShortcut =
  | { kind: "double-tap"; modifier: "command" }
  | { kind: "chord"; accelerator: string };

/** How Flow starts: a ⌘ double-tap on the Mac, a chord on Windows. */
export function flowShortcut(platform: ShortcutKeyPlatform): FlowShortcut {
  return platform === "windows"
    ? { kind: "chord", accelerator: WINDOWS_FLOW_ACCELERATOR }
    : { kind: "double-tap", modifier: "command" };
}

/** Flow's keys as drawn on keycaps: ⌘ ⌘ on the Mac, Ctrl Alt Space on Windows. */
export function flowShortcutKeys(platform: ShortcutKeyPlatform): string[] {
  const shortcut = flowShortcut(platform);
  if (shortcut.kind === "double-tap") return ["⌘", "⌘"];
  return shortcut.accelerator.split("+").map(windowsKeyName);
}

/** Flow's keys for a sentence: "⌘" (said with "double-tap") or "Ctrl+Alt+Space". */
export function flowShortcutLabel(platform: ShortcutKeyPlatform): string {
  const shortcut = flowShortcut(platform);
  if (shortcut.kind === "double-tap") return "⌘";
  return shortcut.accelerator.split("+").map(windowsKeyName).join("+");
}

/**
 * Flow is off when dictation took its gesture: the ⌘ double-tap on the Mac,
 * the same chord on Windows.
 */
export function flowBlockedByDictation(
  dictation: DictationShortcut,
  platform: ShortcutKeyPlatform
): boolean {
  const flow = flowShortcut(platform);
  if (flow.kind === "double-tap") {
    return (
      dictation.kind === "modifier" && dictation.modifier === flow.modifier
    );
  }
  return (
    dictation.kind === "combo" &&
    dictation.accelerator.toLowerCase() === flow.accelerator.toLowerCase()
  );
}

function windowsKeyName(part: string): string {
  if (part === "Control") return "Ctrl";
  if (part === "Command" || part === "Super" || part === "Meta") return "Win";
  return part;
}
