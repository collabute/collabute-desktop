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
 * "release"/"discard": the hold ended; paste, or drop an accidental one, or
 * one whose let-go was missed and only read back later (`resync`): when it
 * really ended isn't known, and the focused app may have changed since.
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
  /** Forget the key's state (sleep, lock screen). True if a hold was talking. */
  reset: () => boolean;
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
        // When it really went down isn't known: neither a tap nor a hold.
        chord = sample.resync === true;
        armed = !chord && !listening && hold();
        return armed ? "arm" : null;
      }

      held = false;
      const wasArmed = armed;
      armed = false;
      if (holding) {
        holding = false;
        lastTapAt = 0;
        return sample.resync || sample.at - holdAt < HOLD_MIN_TALK_MS
          ? "discard"
          : "release";
      }

      const duration = sample.at - pressedAt;
      const longest = wasArmed ? HOLD_START_MS : TAP_MS;
      if (chord || sample.resync || duration > longest || duration < 0) {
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

    reset() {
      const talking = holding;
      held = false;
      chord = false;
      armed = false;
      holding = false;
      lastTapAt = 0;
      return talking;
    },
  };
}
