import type { DictationModifier } from "../../../shared/dictation-shortcut";
import { type CommandTapHandlers, startMacCommandTap } from "./mac-command-tap";
import { startWinKeyTap } from "./win-key-tap";

export type StartKeyTap = (
  handlers: CommandTapHandlers,
  modifier: DictationModifier
) => () => void;

/**
 * The listener for a modifier double-tap: a CGEventTap on macOS, a
 * WH_KEYBOARD_LL hook on Windows. Both have the same call shape.
 */
export function keyTapFor(platform: string): StartKeyTap {
  return platform === "win32" ? startWinKeyTap : startMacCommandTap;
}
