const TAP_MS = 280;
const DOUBLE_MS = 450;

export interface CommandKeySample {
  at: number;
  commandDown: boolean;
  otherKey: boolean;
}

/**
 * Turns Command key edges into a double-tap.
 * A tap is a press shorter than TAP_MS with no other key held.
 * Two taps inside DOUBLE_MS toggle dictation.
 */
export function createCommandDoubleTapDetector(): {
  push: (sample: CommandKeySample) => "toggle" | null;
} {
  let commandDown = false;
  let pressedAt = 0;
  let chord = false;
  let lastTapAt = 0;

  return {
    push(sample) {
      if (sample.otherKey) {
        if (commandDown) chord = true;
        return null;
      }

      if (sample.commandDown === commandDown) return null;

      if (sample.commandDown) {
        commandDown = true;
        pressedAt = sample.at;
        chord = false;
        return null;
      }

      const held = sample.at - pressedAt;
      commandDown = false;
      if (chord || held > TAP_MS || held < 0) {
        lastTapAt = 0;
        return null;
      }

      if (lastTapAt > 0 && sample.at - lastTapAt <= DOUBLE_MS) {
        lastTapAt = 0;
        return "toggle";
      }

      lastTapAt = sample.at;
      return null;
    },
  };
}
