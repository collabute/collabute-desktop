/**
 * Tracks recent call audio (mic + system) so meeting-end can veto while the
 * call is still producing sound — same idea as Granola's silence-based end.
 */
export class AudioActivityTracker {
  private lastSpeechAt: number | null = null;
  private heardSpeech = false;

  constructor(private readonly speechThreshold: number = 0.02) {}

  ingest(rms: number, now: number = Date.now()): void {
    if (rms < this.speechThreshold) {
      return;
    }
    this.lastSpeechAt = now;
    this.heardSpeech = true;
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

  reset(): void {
    this.lastSpeechAt = null;
    this.heardSpeech = false;
  }
}
