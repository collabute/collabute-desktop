import type { AudioSource } from "./audio/types";

export type MeetingMode = "STANDARD" | "MEETING_ROOM";

export interface DetectionResult {
  mode: MeetingMode | "UNKNOWN";
  confidence: number;
  locked: boolean;
}

export interface MeetingRoomDetectorConfig {
  /** Rolling-window length evaluated for the rule. */
  windowMs: number;
  /** No evaluation returns a lock before this elapses. */
  warmupMs: number;
  /** RMS threshold that counts a sample as "speech". */
  speechThreshold: number;
  /** Max allowed fraction of system samples above threshold. */
  systemSpeechFractionMax: number;
  /** Min required fraction of mic samples above threshold. */
  micSpeechFractionMin: number;
  /** Confidence (0..1) required to lock the mode. */
  lockConfidence: number;
}

export const DEFAULT_DETECTOR_CONFIG: MeetingRoomDetectorConfig = {
  windowMs: 60_000,
  warmupMs: 20_000,
  speechThreshold: 0.02,
  systemSpeechFractionMax: 0.02,
  micSpeechFractionMin: 0.15,
  lockConfidence: 0.85,
};

interface Sample {
  rms: number;
  timestamp: number;
}

export class MeetingRoomDetector {
  private readonly config: MeetingRoomDetectorConfig;
  private readonly systemSamples: Sample[] = [];
  private readonly micSamples: Sample[] = [];
  private readonly startedAt: number;
  private lockedMode: MeetingMode | null = null;
  private lockedConfidence = 0;
  private screenPermissionGranted = true;

  constructor(
    config: Partial<MeetingRoomDetectorConfig> = {},
    now: number = Date.now()
  ) {
    this.config = { ...DEFAULT_DETECTOR_CONFIG, ...config };
    this.startedAt = now;
  }

  /** If the capture started without screen-capture permission, we can't
   *  distinguish "silent system" from "no system stream". Treat as UNKNOWN. */
  setScreenPermissionGranted(granted: boolean): void {
    this.screenPermissionGranted = granted;
  }

  ingest(source: AudioSource, rms: number, timestamp: number): void {
    if (this.lockedMode) return;
    const bucket = source === "system" ? this.systemSamples : this.micSamples;
    bucket.push({ rms, timestamp });
    this.prune(this.systemSamples, timestamp);
    this.prune(this.micSamples, timestamp);
  }

  evaluate(now: number): DetectionResult {
    if (this.lockedMode) {
      return {
        mode: this.lockedMode,
        confidence: this.lockedConfidence,
        locked: true,
      };
    }

    if (!this.screenPermissionGranted) {
      return { mode: "UNKNOWN", confidence: 0, locked: false };
    }

    const elapsed = now - this.startedAt;
    if (elapsed < this.config.warmupMs) {
      return { mode: "UNKNOWN", confidence: 0, locked: false };
    }

    const coverage = Math.min(1, elapsed / this.config.windowMs);
    const systemFraction = this.speechFraction(this.systemSamples);
    const micFraction = this.speechFraction(this.micSamples);

    if (
      systemFraction < this.config.systemSpeechFractionMax &&
      micFraction > this.config.micSpeechFractionMin
    ) {
      const micScore = Math.min(
        1,
        micFraction / (this.config.micSpeechFractionMin * 2)
      );
      const confidence = micScore * coverage;

      if (confidence >= this.config.lockConfidence) {
        this.lockedMode = "MEETING_ROOM";
        this.lockedConfidence = confidence;
        return { mode: "MEETING_ROOM", confidence, locked: true };
      }

      return { mode: "MEETING_ROOM", confidence, locked: false };
    }

    return { mode: "UNKNOWN", confidence: 0, locked: false };
  }

  isLocked(): boolean {
    return this.lockedMode !== null;
  }

  private prune(samples: Sample[], now: number): void {
    const cutoff = now - this.config.windowMs;
    while (samples.length > 0 && samples[0].timestamp < cutoff) {
      samples.shift();
    }
  }

  private speechFraction(samples: Sample[]): number {
    if (samples.length === 0) return 0;
    let above = 0;
    for (const sample of samples) {
      if (sample.rms >= this.config.speechThreshold) above++;
    }
    return above / samples.length;
  }
}
