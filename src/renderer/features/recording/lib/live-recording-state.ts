import type { RecordingState } from "@shared/types";

/**
 * Fields the main process changes on its own schedule while recording: the 1s
 * timer, the level meter, and the speech-activity / mode-detection signals
 * (updated about every second while anyone speaks). No renderer UI reads the
 * last three; anything that renders these subscribes to the live store below
 * instead of re-rendering the whole App on every tick.
 */
const VOLATILE_FIELDS = new Set<keyof RecordingState>([
  "elapsedSeconds",
  "audioLevel",
  "lastMicSpeechAt",
  "lastSystemSpeechAt",
  "modeConfidence",
]);

/**
 * True when `next` differs from `prev` only in volatile fields (see
 * VOLATILE_FIELDS), so App can keep its current `recording` object and skip a
 * full re-render. The live store still receives every update.
 */
export function isOnlyVolatileRecordingChange(
  prev: RecordingState | null,
  next: RecordingState | null
): boolean {
  if (prev === next) return true;
  if (!prev || !next) return false;
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]) as Set<
    keyof RecordingState
  >;
  for (const key of keys) {
    if (VOLATILE_FIELDS.has(key)) continue;
    if (!Object.is(prev[key], next[key])) return false;
  }
  return true;
}

// Latest recording state as seen by the renderer, updated on every event
// (including volatile-only ticks). App publishes into it; small components read
// the live elapsed time from it.
let liveState: RecordingState | null = null;
const listeners = new Set<() => void>();

export function publishLiveRecordingState(state: RecordingState | null): void {
  const previousElapsed = liveState?.elapsedSeconds;
  liveState = state;
  if (previousElapsed === state?.elapsedSeconds) return;
  for (const listener of listeners) listener();
}

export function getLiveRecordingState(): RecordingState | null {
  return liveState;
}

export function subscribeLiveRecordingElapsed(
  listener: () => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLiveRecordingElapsedSeconds(): number | null {
  return liveState?.elapsedSeconds ?? null;
}
