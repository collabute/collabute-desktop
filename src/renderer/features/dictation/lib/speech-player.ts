import { decodePcm16, rms, SPEECH_SAMPLE_RATE } from "./pcm";

const LEVEL_WINDOW = Math.round(SPEECH_SAMPLE_RATE * 0.04);

/**
 * Plays a spoken reply as its PCM chunks arrive, gap-free. It plays in the
 * same renderer that owns the microphone, so Chromium's echo cancellation
 * hears it. Reports loudness for the notch while it plays.
 */
export class SpeechPlayer {
  private context: AudioContext | null = null;
  private nextTime = 0;
  private leftover: Uint8Array | null = null;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private readonly timers = new Set<number>();
  private ended = false;

  constructor(
    private readonly handlers: {
      onLevel: (level: number) => void;
      onDone: () => void;
    }
  ) {}

  start(): void {
    this.stop();
    this.context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
    void this.context.resume();
    this.nextTime = this.context.currentTime + 0.06;
    this.leftover = null;
    this.ended = false;
  }

  push(chunk: Uint8Array): void {
    const context = this.context;
    if (!context) return;
    const decoded = decodePcm16(chunk, this.leftover);
    this.leftover = decoded.leftover;
    const samples = decoded.samples;
    if (samples.length === 0) return;

    const buffer = context.createBuffer(1, samples.length, SPEECH_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    const startAt = Math.max(this.nextTime, context.currentTime + 0.01);
    source.start(startAt);
    this.nextTime = startAt + buffer.duration;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      this.finishIfDone();
    };

    // Loudness in 40ms steps, timed to when each step is heard.
    for (let from = 0; from < samples.length; from += LEVEL_WINDOW) {
      const level = rms(
        samples,
        from,
        Math.min(samples.length, from + LEVEL_WINDOW)
      );
      const delayMs =
        (startAt - context.currentTime + from / SPEECH_SAMPLE_RATE) * 1000;
      const timer = window.setTimeout(
        () => {
          this.timers.delete(timer);
          this.handlers.onLevel(level);
        },
        Math.max(0, delayMs)
      );
      this.timers.add(timer);
    }
  }

  /** No more chunks are coming; onDone fires when the last one has played. */
  end(): void {
    this.ended = true;
    this.finishIfDone();
  }

  /** Barge-in or cancel: silence immediately, without onDone. */
  stop(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
    }
    this.sources.clear();
    void this.context?.close();
    this.context = null;
    this.ended = false;
  }

  private finishIfDone(): void {
    if (!this.ended || this.sources.size > 0) return;
    this.ended = false;
    void this.context?.close();
    this.context = null;
    this.handlers.onDone();
  }
}
