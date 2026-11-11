import {
  DEFAULT_AGENT_SHORTCUT,
  type DictationShortcut,
} from "./dictation-shortcut";

/**
 * The modifier macOS's own Dictation starts on when double-pressed
 * (System Settings → Keyboard → Dictation → Shortcut). "other" is any other
 * shortcut, "off" a disabled one, "unknown" when the setting can't be read.
 */
export type SystemDictationKey =
  | "control"
  | "command"
  | "other"
  | "off"
  | "unknown";

const CONTROL_MASK = 0x40000;
const COMMAND_MASK = 0x100000;
/** No character and no key code: a bare modifier pressed twice. */
const NO_KEY = 65535;

/**
 * Reads hotkey 164 (Dictation) from com.apple.symbolichotkeys, as printed by
 * `plutil -extract AppleSymbolicHotKeys.164 json`. The third parameter holds
 * the modifier mask; left/right ⌘ add a side bit, so test the mask.
 */
export function parseSystemDictationHotkey(json: string): SystemDictationKey {
  let entry: unknown;
  try {
    entry = JSON.parse(json);
  } catch {
    return "unknown";
  }
  const record = entry as {
    enabled?: unknown;
    value?: { type?: unknown; parameters?: unknown };
  };
  if (record?.enabled !== true && record?.enabled !== 1) return "off";
  const parameters = record.value?.parameters;
  if (!Array.isArray(parameters) || parameters.length < 3) return "unknown";
  const [, keyCode, rawMask] = parameters.map(Number);
  const bareModifier = record.value?.type === "modifier" || keyCode === NO_KEY;
  if (!bareModifier || !Number.isFinite(rawMask)) return "other";
  const mask = Math.abs(rawMask);
  if (mask & COMMAND_MASK) return "command";
  if (mask & CONTROL_MASK) return "control";
  return "other";
}

/**
 * Which of our double-taps macOS Dictation would also start on: dictation's
 * own, or Obvee's (unless dictation has the same shortcut, which turns Obvee
 * off).
 */
export function systemDictationClash(
  key: SystemDictationKey,
  shortcut: DictationShortcut,
  agent: DictationShortcut = DEFAULT_AGENT_SHORTCUT
): "dictation" | "agent" | null {
  if (shortcut.kind === "modifier" && shortcut.modifier === key) {
    return "dictation";
  }
  return agent.kind === "modifier" && agent.modifier === key ? "agent" : null;
}
