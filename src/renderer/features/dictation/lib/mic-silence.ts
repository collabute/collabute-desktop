import { decodePcm16, rms } from "./pcm";

/** Mic audio checked at the start of a dictation (and after a mic switch). */
export const MIC_SILENCE_WINDOW_MS = 1_500;
/**
 * Below this (on the notch-waveform scale, about 2 bits of 16) a chunk is digital silence: a
 * muted, closed-lid or dead mic. A quiet room still reads well above it, so
 * not having started talking yet never counts.
 */
export const MIC_SILENT_LEVEL = 0.0002;

export type MicSilenceEvent = "silent" | "sound" | null;

/**
 * Watches the first MIC_SILENCE_WINDOW_MS of mic audio. "silent" once when
 * all of it was near-zero; "sound" the first time anything is heard (it
 * clears a warning, if one was shown). Counts audio time, not wall time.
 */
export function createMicSilenceCheck(windowMs = MIC_SILENCE_WINDOW_MS) {
  let heardMs = 0;
  let state: "watching" | "silent" | "done" = "watching";
  return {
    push(level: number, durationMs: number): MicSilenceEvent {
      if (state === "done") return null;
      if (level >= MIC_SILENT_LEVEL) {
        state = "done";
        return "sound";
      }
      if (state === "silent") return null;
      heardMs += durationMs;
      if (heardMs < windowMs) return null;
      state = "silent";
      return "silent";
    },
    reset(): void {
      heardMs = 0;
      state = "watching";
    },
  };
}

/** Level of one chunk of 16-bit PCM from the capture worklet. */
export function pcm16Level(bytes: Uint8Array): number {
  return rms(decodePcm16(bytes, null).samples);
}
