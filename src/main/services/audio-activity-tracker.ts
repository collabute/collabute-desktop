import type { AudioSource } from "./audio/types";

/**
 * Scaled RMS level (raw RMS x 3) a chunk must reach to count as speech:
 * raw RMS 0.02, about -34 dBFS. Room tone and fan hum on a laptop mic sit
 * around raw 0.001-0.015 and speech around 0.05-0.25, so the old 0.02
 * (raw 0.0067) let background noise hold a finished meeting open.
 */
export const SPEECH_LEVEL_THRESHOLD = 0.06;

/**
 * Tracks recent call audio (mic + system) so meeting-end can require both
 * channels to be quiet before showing the stop popup.
 */
export class AudioActivityTracker {
  private lastSpeechAt: number | null = null;
  private lastMicSpeechAt: number | null = null;
  private lastSystemSpeechAt: number | null = null;
  private heardSpeech = false;

  constructor(
    private readonly speechThreshold: number = SPEECH_LEVEL_THRESHOLD
  ) {}

  ingest(
    rms: number,
    now: number = Date.now(),
    source?: AudioSource
  ): void {
    if (rms < this.speechThreshold) {
      return;
    }
    this.noteSpeech(now, source);
  }

  /**
   * Records speech the transcriber heard (a final line with words), which
   * catches quiet voices the level threshold misses.
   */
  noteSpeech(now: number = Date.now(), source?: AudioSource): void {
    this.lastSpeechAt = now;
    this.heardSpeech = true;
    if (source === "microphone") {
      this.lastMicSpeechAt = now;
    } else if (source === "system") {
      this.lastSystemSpeechAt = now;
    }
  }

  /** True when speech was observed within the veto window. */
  hadSpeechWithin(windowMs: number, now: number = Date.now()): boolean {
    if (this.lastSpeechAt === null) {
      return false;
    }
    return now - this.lastSpeechAt <= windowMs;
  }

  hasHeardSpeech(): boolean {
    return this.heardSpeech;
  }

  getLastSpeechAt(): number | null {
    return this.lastSpeechAt;
  }

  getLastMicSpeechAt(): number | null {
    return this.lastMicSpeechAt;
  }

  getLastSystemSpeechAt(): number | null {
    return this.lastSystemSpeechAt;
  }

  reset(): void {
    this.lastSpeechAt = null;
    this.lastMicSpeechAt = null;
    this.lastSystemSpeechAt = null;
    this.heardSpeech = false;
  }
}
