import { decodePcm16, rms, SPEECH_SAMPLE_RATE } from "./pcm";

type Samples = ReturnType<typeof decodePcm16>["samples"];

const LEVEL_WINDOW = Math.round(SPEECH_SAMPLE_RATE * 0.04);
/**
 * Audio held back before a line starts. Chunks arrive at network pace; with
 * no cushion, the first one that came late cut the opening words.
 */
const PREBUFFER_SECONDS = 0.25;
/** Lead time when (re)starting the schedule. */
const START_LEAD_SECONDS = 0.05;
/** Volume while the user may be talking over her. */
export const DUCKED_VOLUME = 0.25;

/**
 * Plays a spoken reply as its PCM chunks arrive, gap-free. It plays in the
 * same renderer that owns the microphone, so Chromium's echo cancellation
 * hears it. Reports loudness for the notch while it plays.
 *
 * One audio context lives for the whole window: making a new one per line
 * meant every line started on a cold audio device.
 */
export class SpeechPlayer {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextTime = 0;
  private leftover: Uint8Array | null = null;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private readonly timers = new Set<number>();
  /** Decoded audio waiting for the prebuffer to fill. */
  private held: Samples[] = [];
  private heldSeconds = 0;
  private started = false;
  private playing = false;
  private ended = false;

  constructor(
    private readonly handlers: {
      onLevel: (level: number) => void;
      onDone: () => void;
    }
  ) {}

  /** A line is about to stream in. */
  start(): void {
    this.stop();
    const context = this.ensureContext();
    void context.resume();
    this.gain?.gain.setValueAtTime(1, context.currentTime);
    this.leftover = null;
    this.held = [];
    this.heldSeconds = 0;
    this.started = false;
    this.playing = true;
    this.ended = false;
  }

  push(chunk: Uint8Array): void {
    if (!this.playing) return;
    const decoded = decodePcm16(chunk, this.leftover);
    this.leftover = decoded.leftover;
    if (decoded.samples.length === 0) return;
    if (this.started) {
      this.schedule(decoded.samples);
      return;
    }
    this.held.push(decoded.samples);
    this.heldSeconds += decoded.samples.length / SPEECH_SAMPLE_RATE;
    if (this.heldSeconds >= PREBUFFER_SECONDS) this.release();
  }

  /** No more chunks are coming; onDone fires when the last one has played. */
  end(): void {
    if (!this.playing) return;
    this.ended = true;
    // A line shorter than the prebuffer plays as soon as it's complete.
    if (!this.started) this.release();
    this.finishIfDone();
  }

  /** Lowers or restores her volume, e.g. while the user may be cutting in. */
  setVolume(volume: number): void {
    const context = this.context;
    const gain = this.gain;
    if (!context || !gain) return;
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setTargetAtTime(volume, context.currentTime, 0.04);
  }

  get isPlaying(): boolean {
    return this.playing;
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
    this.held = [];
    this.heldSeconds = 0;
    this.started = false;
    this.playing = false;
    this.ended = false;
  }

  private ensureContext(): AudioContext {
    if (!this.context || this.context.state === "closed") {
      this.context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
      this.gain = this.context.createGain();
      this.gain.connect(this.context.destination);
    }
    return this.context;
  }

  /** The prebuffer is full (or the line ended): start playing it in order. */
  private release(): void {
    const context = this.context;
    if (!context) return;
    this.started = true;
    this.nextTime = context.currentTime + START_LEAD_SECONDS;
    const held = this.held;
    this.held = [];
    this.heldSeconds = 0;
    for (const samples of held) this.schedule(samples);
  }

  private schedule(samples: Samples): void {
    const context = this.context;
    const gain = this.gain;
    if (!context || !gain) return;
    const buffer = context.createBuffer(1, samples.length, SPEECH_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    // Fell behind (a chunk came late): restart just ahead of now rather than
    // in the past, which would clip the start of the chunk.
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

  private finishIfDone(): void {
    if (!this.ended || !this.started || this.sources.size > 0) return;
    this.ended = false;
    this.started = false;
    this.playing = false;
    this.handlers.onDone();
  }
}
