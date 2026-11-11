const TAP_MS = 280;
const DOUBLE_MS = 450;

export interface ShortcutKeySample {
  at: number;
  commandDown: boolean;
  otherKey: boolean;
  /** Read from the keyboard's state after the listener missed a change. */
  resync?: boolean;
}

export type DictationTapAction = "start" | "stop";

/**
 * A short press of the shortcut key, with no other key held.
 * Two taps start dictation. One tap stops it while listening.
 */
export function createDictationTapDetector(): {
  push: (sample: ShortcutKeySample, listening: boolean) => DictationTapAction | null;
} {
  let held = false;
  let pressedAt = 0;
  let chord = false;
  let lastTapAt = 0;

  return {
    push(sample, listening) {
      if (sample.otherKey) {
        if (held) chord = true;
        return null;
      }

      if (sample.commandDown === held) return null;

      if (sample.commandDown) {
        held = true;
        pressedAt = sample.at;
        // When it really went down isn't known: not a tap.
        chord = sample.resync === true;
        return null;
      }

      const duration = sample.at - pressedAt;
      held = false;
      if (chord || sample.resync || duration > TAP_MS || duration < 0) {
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
  };
}
