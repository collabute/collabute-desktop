import fs from "node:fs";
import path from "node:path";
import {
  entryAudioFileName,
  isDictationAudioId,
  MIN_SPEECH_MS,
  pcmDurationMs,
  planDictationAudioPrune,
  recoverableTakes,
  savedAudioIds,
  speechMsInPcm16,
  takeFileName,
  wavHeader,
  type DictationAudioFile,
} from "../../../shared/dictation-audio";

/** A take recovered from a file left behind by a quit or crash. */
export interface RecoveredTake {
  entryId: string;
  audioMs: number;
  createdAt: string;
}

/**
 * Flow dictation audio on this Mac. Each take is appended to
 * `take-<id>.pcm` while it's spoken, so a quit or crash leaves it behind;
 * a kept take becomes `<entryId>.wav`.
 */
export class DictationAudioStore {
  private readonly open = new Map<string, fs.WriteStream>();
  /** Finished or dropped: late chunks for these are ignored. */
  private readonly closed = new Set<string>();

  constructor(
    private readonly dir: string,
    private readonly newId: () => string
  ) {}

  append(takeId: unknown, chunk: unknown): void {
    if (!isDictationAudioId(takeId) || this.closed.has(takeId)) return;
    if (!(chunk instanceof Uint8Array) || chunk.length === 0) return;
    let stream = this.open.get(takeId);
    if (!stream) {
      try {
        fs.mkdirSync(this.dir, { recursive: true });
      } catch {
        this.closed.add(takeId);
        return;
      }
      const opened = fs.createWriteStream(path.join(this.dir, takeFileName(takeId)), {
        flags: "a",
        mode: 0o600,
      });
      // A failed write ends this take's file; the dictation itself carries on.
      opened.on("error", () => {
        this.closed.add(takeId);
        this.open.delete(takeId);
        opened.destroy();
      });
      this.open.set(takeId, opened);
      stream = opened;
    }
    stream.write(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.length));
  }

  private async close(takeId: string): Promise<string> {
    this.closed.add(takeId);
    const stream = this.open.get(takeId);
    this.open.delete(takeId);
    if (stream) {
      await new Promise<void>((resolve) => {
        stream.once("error", () => resolve());
        stream.end(() => resolve());
      });
    }
    return path.join(this.dir, takeFileName(takeId));
  }

  /** Saves the take as the entry's audio; its length, or null with nothing recorded. */
  async keepTake(takeId: unknown, entryId: string): Promise<number | null> {
    if (!isDictationAudioId(takeId)) return null;
    const file = await this.close(takeId);
    try {
      return await this.toWav(file, entryId);
    } catch {
      return null;
    }
  }

  async dropTake(takeId: unknown): Promise<void> {
    if (!isDictationAudioId(takeId)) return;
    await fs.promises.rm(await this.close(takeId), { force: true });
  }

  /** Discarded or failed without a save: every take being written goes. */
  async dropOpenTakes(): Promise<void> {
    await Promise.all([...this.open.keys()].map((takeId) => this.dropTake(takeId)));
  }

  private async toWav(file: string, entryId: string): Promise<number | null> {
    const pcm = await fs.promises.readFile(file);
    const usable = pcm.length - (pcm.length % 2);
    if (usable === 0) {
      await fs.promises.rm(file, { force: true });
      return null;
    }
    const wav = path.join(this.dir, entryAudioFileName(entryId));
    const tmp = `${wav}.tmp`;
    try {
      const handle = await fs.promises.open(tmp, "w", 0o600);
      try {
        await handle.writeFile(Buffer.concat([wavHeader(usable), pcm.subarray(0, usable)]));
        await handle.sync();
      } finally {
        await handle.close();
      }
      await fs.promises.rename(tmp, wav);
    } catch (error) {
      await fs.promises.rm(tmp, { force: true }).catch(() => {});
      throw error;
    }
    await fs.promises.rm(file, { force: true });
    return pcmDurationMs(usable);
  }

  async read(entryId: unknown): Promise<Uint8Array | null> {
    if (!isDictationAudioId(entryId)) return null;
    try {
      return new Uint8Array(
        await fs.promises.readFile(path.join(this.dir, entryAudioFileName(entryId)))
      );
    } catch {
      return null;
    }
  }

  async delete(entryId: unknown): Promise<void> {
    if (!isDictationAudioId(entryId)) return;
    await fs.promises.rm(path.join(this.dir, entryAudioFileName(entryId)), {
      force: true,
    });
  }

  private async list(): Promise<DictationAudioFile[]> {
    const names = await fs.promises.readdir(this.dir).catch(() => [] as string[]);
    const files: DictationAudioFile[] = [];
    for (const name of names) {
      const stat = await fs.promises.stat(path.join(this.dir, name)).catch(() => null);
      if (stat?.isFile()) files.push({ name, size: stat.size, mtimeMs: stat.mtimeMs });
    }
    return files;
  }

  /**
   * Takes left behind by a quit or crash, as saved audio for new entries.
   * Ones without speech are deleted. Call before any take starts.
   */
  async recover(): Promise<RecoveredTake[]> {
    const recovered: RecoveredTake[] = [];
    const files = await this.list();
    // A WAV write cut off by a quit or crash; its PCM is still there.
    await Promise.all(
      files
        .filter((file) => file.name.endsWith(".wav.tmp"))
        .map((file) => fs.promises.rm(path.join(this.dir, file.name), { force: true }))
    );
    for (const take of recoverableTakes(files)) {
      if (this.open.has(take.takeId)) continue;
      const file = path.join(this.dir, take.name);
      try {
        const pcm = await fs.promises.readFile(file);
        if (speechMsInPcm16(pcm) < MIN_SPEECH_MS) {
          await fs.promises.rm(file, { force: true });
          continue;
        }
        const entryId = this.newId();
        const audioMs = await this.toWav(file, entryId);
        if (audioMs) {
          recovered.push({
            entryId,
            audioMs,
            createdAt: new Date(take.mtimeMs - audioMs).toISOString(),
          });
        }
      } catch {
        // Unreadable: left for the next launch.
      }
    }
    return recovered;
  }

  /** Applies retention (14 days, 200 MB, only entries in `keepIds`); returns the ids that still have audio. */
  async prune(keepIds: ReadonlySet<string>, now = Date.now()): Promise<Set<string>> {
    const files = await this.list();
    const doomed = new Set(planDictationAudioPrune(files, keepIds, now));
    await Promise.all(
      [...doomed].map((name) => fs.promises.rm(path.join(this.dir, name), { force: true }))
    );
    return savedAudioIds(files.filter((file) => !doomed.has(file.name)));
  }
}
