import type { ShortcutKeySample } from "./command-double-tap";

/** Shorter holds are ordinary fn presses (fn+arrow, a stray tap). */
export const HOLD_TO_TALK_START_MS = 150;

export type HoldToTalkAction = "arm" | "disarm" | "stop";

/**
 * Hold the shortcut key to talk, release to finish.
 * `push` reports key changes. The caller starts a timer on "arm" and calls
 * `fire` when it ends; listening only starts if the key is still held alone.
 */
export function createHoldToTalkDetector(): {
  push: (sample: ShortcutKeySample) => HoldToTalkAction | null;
  fire: (at: number) => boolean;
  reset: () => void;
} {
  let held = false;
  let chord = false;
  let started = false;
  let pressedAt = 0;

  return {
    push(sample) {
      if (sample.otherKey) {
        // Another key while talking is fine; before that it is a chord.
        if (!held || started) return null;
        chord = true;
        return "disarm";
      }

      if (sample.commandDown === held) return null;

      if (sample.commandDown) {
        held = true;
        chord = false;
        started = false;
        pressedAt = sample.at;
        return "arm";
      }

      held = false;
      if (started) {
        started = false;
        return "stop";
      }
      return "disarm";
    },

    fire(at) {
      if (!held || chord || started) return false;
      if (at - pressedAt < HOLD_TO_TALK_START_MS) return false;
      started = true;
      return true;
    },

    reset() {
      held = false;
      chord = false;
      started = false;
    },
  };
}
