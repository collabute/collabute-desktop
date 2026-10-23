import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Short acknowledgements ("On it.") in Sarah's voice, kept on disk so one
 * plays the instant a request lands, with no round trip to the speech API.
 */
export interface AckVoiceOptions {
  directory: string;
  /** The lines, in the app language. */
  phrases: () => string[];
  /** Full audio for one line (s16le, mono, 24 kHz). */
  synthesize: (text: string) => Promise<Uint8Array>;
  random?: () => number;
}

/** Bump when the voice or model changes, so old audio isn't reused. */
const VOICE_KEY = "sarah:eleven_v4_turbo:pcm_24000";

export class AckVoice {
  private readonly audio = new Map<string, Uint8Array>();
  private preparing: Promise<void> | null = null;
  private last: string | null = null;

  constructor(private readonly options: AckVoiceOptions) {}

  /** Loads cached lines and makes any that are missing. Safe to call often. */
  prepare(): Promise<void> {
    this.preparing ??= this.load().finally(() => {
      this.preparing = null;
    });
    return this.preparing;
  }

  /**
   * A ready line from `candidates` (any line if none are given or none is
   * cached yet), not the same as last time; null until one is cached.
   */
  pick(candidates?: string[]): Uint8Array | null {
    const pool = candidates?.length ? candidates : this.options.phrases();
    const ready = pool.filter((phrase) => this.audio.has(phrase));
    if (ready.length === 0) return candidates?.length ? this.pick() : null;
    const choices =
      ready.length > 1 ? ready.filter((phrase) => phrase !== this.last) : ready;
    const random = this.options.random ?? Math.random;
    const phrase = choices[Math.floor(random() * choices.length)];
    this.last = phrase;
    return this.audio.get(phrase) ?? null;
  }

  private async load(): Promise<void> {
    await mkdir(this.options.directory, { recursive: true });
    for (const phrase of this.options.phrases()) {
      if (this.audio.has(phrase)) continue;
      const file = path.join(this.options.directory, `${fileKey(phrase)}.pcm`);
      try {
        this.audio.set(phrase, new Uint8Array(await readFile(file)));
        continue;
      } catch {
        // Not cached yet.
      }
      try {
        const pcm = await this.options.synthesize(phrase);
        if (pcm.byteLength === 0) continue;
        this.audio.set(phrase, pcm);
        await writeFile(file, pcm);
      } catch (error) {
        console.warn(
          "[VoiceAgent] could not prepare an acknowledgement",
          error
        );
        // Signed out or offline: try again next time.
        return;
      }
    }
  }
}

function fileKey(phrase: string): string {
  return createHash("sha256")
    .update(`${VOICE_KEY}\n${phrase}`)
    .digest("hex")
    .slice(0, 24);
}
