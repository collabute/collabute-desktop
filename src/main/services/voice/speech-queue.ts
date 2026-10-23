/**
 * Plays what the voice agent says, one line at a time: a quick "On it" when
 * a request lands, a progress line or two while it works, then the answer.
 *
 * Lines never overlap. Speech for a waiting line is fetched as soon as it is
 * queued, so the answer starts the moment the line before it ends. Lines
 * that haven't started can be dropped: once the answer is in, a queued
 * "Checking your calendar" would only delay it.
 */
export type SpeechKind = "ack" | "progress" | "reply";

export type SpeechSource =
  | { text: string }
  /** Ready audio, e.g. a cached acknowledgement (s16le, mono, 24 kHz). */
  | { pcm: Uint8Array };

/** Where audio goes: the voice window plays it and reports when it has. */
export interface SpeechSink {
  /** False when nothing can play right now; the line is skipped. */
  start(): boolean;
  chunk(data: Uint8Array): void;
  end(): void;
  stop(): void;
}

export interface SpeechQueueOptions {
  sink: SpeechSink;
  synthesize: (
    text: string,
    onChunk: (chunk: Uint8Array) => void,
    signal: AbortSignal
  ) => Promise<void>;
  /** If the window never reports playback done, move on after the audio's length plus this. */
  playbackGraceMs?: number;
  onError?: (error: unknown) => void;
}

interface Line {
  kind: SpeechKind;
  chunks: Uint8Array[];
  bytes: number;
  fetched: boolean;
  abort: AbortController;
  onDone?: () => void;
  onStart?: () => void;
  /** Set while this line is the one playing. */
  forward?: (chunk: Uint8Array) => void;
  whenFetched?: () => void;
}

/** s16le mono at 24 kHz. */
const BYTES_PER_MS = 48;

export class SpeechQueue {
  private readonly lines: Line[] = [];
  private current: Line | null = null;
  private watchdog: NodeJS.Timeout | null = null;

  constructor(private readonly options: SpeechQueueOptions) {}

  /** Something is playing or waiting to. */
  get busy(): boolean {
    return this.current !== null || this.lines.length > 0;
  }

  has(kind: SpeechKind): boolean {
    return (
      this.current?.kind === kind ||
      this.lines.some((line) => line.kind === kind)
    );
  }

  /**
   * Queues a line. onStart runs when it begins playing; onDone once it has
   * been heard in full.
   */
  say(
    kind: SpeechKind,
    source: SpeechSource,
    onDone?: () => void,
    onStart?: () => void
  ): void {
    const line: Line = {
      kind,
      chunks: [],
      bytes: 0,
      fetched: false,
      abort: new AbortController(),
      onDone,
      onStart,
    };
    const take = (chunk: Uint8Array) => {
      line.bytes += chunk.byteLength;
      if (line.forward) line.forward(chunk);
      else line.chunks.push(chunk);
    };
    const finish = () => {
      line.fetched = true;
      line.whenFetched?.();
    };
    if ("pcm" in source) {
      take(source.pcm);
      finish();
    } else {
      void this.options
        .synthesize(source.text, take, line.abort.signal)
        .catch((error: unknown) => {
          if (!line.abort.signal.aborted) this.options.onError?.(error);
        })
        .finally(finish);
    }
    this.lines.push(line);
    this.next();
  }

  /** Drops lines of these kinds that haven't started playing. */
  dropPending(kinds: SpeechKind[]): void {
    for (let i = this.lines.length - 1; i >= 0; i -= 1) {
      const line = this.lines[i];
      if (!kinds.includes(line.kind)) continue;
      line.abort.abort();
      this.lines.splice(i, 1);
    }
  }

  /** The voice window finished playing the current line. */
  played(): void {
    const line = this.current;
    if (!line) return;
    this.clearWatchdog();
    this.current = null;
    line.onDone?.();
    this.next();
  }

  /** Silence now: barge-in, a new request, or shutdown. No onDone runs. */
  stop(): void {
    this.clearWatchdog();
    for (const line of this.lines) line.abort.abort();
    this.lines.length = 0;
    const line = this.current;
    this.current = null;
    if (line) {
      line.abort.abort();
      this.options.sink.stop();
    }
  }

  private next(): void {
    if (this.current) return;
    const line = this.lines.shift();
    if (!line) return;
    if (!this.options.sink.start()) {
      // Nothing can play it; carry on as if it had been heard.
      line.abort.abort();
      line.onDone?.();
      this.next();
      return;
    }
    this.current = line;
    line.onStart?.();
    for (const chunk of line.chunks) this.options.sink.chunk(chunk);
    line.chunks = [];
    line.forward = (chunk) => {
      if (this.current === line) this.options.sink.chunk(chunk);
    };
    const end = () => {
      if (this.current !== line) return;
      this.options.sink.end();
      this.armWatchdog(line);
    };
    if (line.fetched) end();
    else line.whenFetched = end;
  }

  private armWatchdog(line: Line): void {
    this.clearWatchdog();
    const ms =
      line.bytes / BYTES_PER_MS + (this.options.playbackGraceMs ?? 3_000);
    this.watchdog = setTimeout(() => {
      this.watchdog = null;
      if (this.current === line) this.played();
    }, ms);
    this.watchdog.unref?.();
  }

  private clearWatchdog(): void {
    if (!this.watchdog) return;
    clearTimeout(this.watchdog);
    this.watchdog = null;
  }
}
