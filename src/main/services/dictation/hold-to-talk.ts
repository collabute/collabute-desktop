import type { ShortcutKeySample } from "./command-double-tap";

const TAP_MS = 280;
const DOUBLE_MS = 450;
/** Holding the shortcut alone this long starts talking; a shorter press is a tap. */
export const HOLD_START_MS = 250;
/** A hold let go before this much listening was an accident: nothing is pasted. */
export const HOLD_MIN_TALK_MS = 400;

/**
 * "arm": call `fire` after HOLD_START_MS. "start"/"stop": a double-tap starts
 * hands-free, one tap ends it. "hold": the key is held alone, start talking.
 * "release"/"discard": the hold ended; paste, or drop an accidental one.
 */
export type DictationKeyAction =
  | "arm"
  | "start"
  | "stop"
  | "hold"
  | "release"
  | "discard";

/**
 * The dictation modifier, held or tapped. Timestamps in, actions out: the
 * caller owns the timer and the session. With `hold` off it is double-tap only.
 */
export function createDictationKeyDetector(hold: () => boolean): {
  push: (sample: ShortcutKeySample, listening: boolean) => DictationKeyAction | null;
  fire: (at: number, listening: boolean) => "hold" | null;
} {
  let held = false;
  let pressedAt = 0;
  let chord = false;
  let armed = false;
  let holding = false;
  let holdAt = 0;
  let lastTapAt = 0;

  return {
    push(sample, listening) {
      if (sample.otherKey) {
        // Another key while talking is fine; before that it is a chord.
        if (held && !holding) chord = true;
        return null;
      }

      if (sample.commandDown === held) return null;

      if (sample.commandDown) {
        held = true;
        pressedAt = sample.at;
        chord = false;
        armed = !listening && hold();
        return armed ? "arm" : null;
      }

      held = false;
      if (holding) {
        holding = false;
        lastTapAt = 0;
        return sample.at - holdAt < HOLD_MIN_TALK_MS ? "discard" : "release";
      }

      const duration = sample.at - pressedAt;
      if (chord || duration > (armed ? HOLD_START_MS : TAP_MS) || duration < 0) {
        lastTapAt = 0;
        return null;
      }

      if (listening) {
        lastTapAt = 0;
        return "stop";
      }

      if (lastTapAt > 0 && sample.at - lastTapAt <= DOUBLE_MS) {
        lastTapAt = 0;
        return "start";
      }

      lastTapAt = sample.at;
      return null;
    },

    fire(at, listening) {
      if (!held || !armed || chord || holding || listening) return null;
      if (at - pressedAt < HOLD_START_MS) return null;
      holding = true;
      holdAt = at;
      lastTapAt = 0;
      return "hold";
    },
  };
}
