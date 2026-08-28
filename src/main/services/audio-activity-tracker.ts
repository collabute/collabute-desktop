import type { AudioSource } from "./audio/types";

/**
 * Tracks recent call audio (mic + system) so meeting-end can require both
 * channels to be quiet before showing the stop popup.
 */
export class AudioActivityTracker {
  private lastSpeechAt: number | null = null;
  private lastMicSpeechAt: number | null = null;
  private lastSystemSpeechAt: number | null = null;
  private heardSpeech = false;

  constructor(private readonly speechThreshold: number = 0.02) {}

  ingest(
    rms: number,
    now: number = Date.now(),
    source?: AudioSource
  ): void {
    if (rms < this.speechThreshold) {
      return;
    }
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
