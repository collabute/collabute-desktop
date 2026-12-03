/**
 * Flow dictation audio kept on this Mac: 16-bit mono PCM at 16 kHz, saved as
 * WAV per history entry. It leaves the Mac only when the user retries a take.
 */
export const DICTATION_AUDIO_SAMPLE_RATE = 16_000;
export const DICTATION_AUDIO_KEEP_MS = 14 * 24 * 60 * 60_000;
export const DICTATION_AUDIO_MAX_BYTES = 200 * 1024 * 1024;
/** A take with at least this much speech is worth keeping when transcription failed. */
export const MIN_SPEECH_MS = 600;
export const WAV_HEADER_BYTES = 44;
const SPEECH_FRAME_MS = 50;
/** Frame RMS (0–1) above about -30 dBFS reads as someone talking. */
const SPEECH_RMS = 0.03;
const TAKE_FILE = /^take-([A-Za-z0-9-]{8,64})\.pcm$/;
const ENTRY_FILE = /^([A-Za-z0-9-]{8,64})\.wav$/;
const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

export function isDictationAudioId(id: unknown): id is string {
  return typeof id === "string" && SAFE_ID.test(id);
}

export function takeFileName(takeId: string): string {
  return `take-${takeId}.pcm`;
}

export function entryAudioFileName(entryId: string): string {
  return `${entryId}.wav`;
}

export function pcmDurationMs(
  bytes: number,
  sampleRate = DICTATION_AUDIO_SAMPLE_RATE
): number {
  return Math.round((Math.floor(bytes / 2) / sampleRate) * 1000);
}

/** "0:42", "12:05". */
export function formatTakeLength(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Milliseconds of 16-bit PCM loud enough to be speech. */
export function speechMsInPcm16(
  bytes: Uint8Array,
  sampleRate = DICTATION_AUDIO_SAMPLE_RATE
): number {
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.length - (bytes.length % 2)
  );
  const samples = view.byteLength / 2;
  const frame = Math.max(1, Math.round((sampleRate * SPEECH_FRAME_MS) / 1000));
  let speech = 0;
  for (let start = 0; start + frame <= samples; start += frame) {
    let sum = 0;
    for (let i = start; i < start + frame; i += 1) {
      const sample = view.getInt16(i * 2, true) / 32768;
      sum += sample * sample;
    }
    if (Math.sqrt(sum / frame) >= SPEECH_RMS) speech += SPEECH_FRAME_MS;
  }
  return speech;
}

export type DictationTakeOutcome = "commit" | "failed" | "discard";

/**
 * What to do with a finished take. A take whose transcription broke, or came
 * back empty while the mic heard speech, is kept as a failed entry with its
 * audio rather than lost. Silence is discarded as before.
 */
export function dictationTakeOutcome(take: {
  text: string;
  failed: boolean;
  speechMs: number;
}): DictationTakeOutcome {
  const speech = take.speechMs >= MIN_SPEECH_MS;
  if (take.failed && speech) return "failed";
  if (take.text.trim()) return "commit";
  return speech ? "failed" : "discard";
}

/**
 * Streaming s16le resampler down to a lower rate (box average, as the capture
 * worklet does). Keeps the odd byte and the fractional position between chunks.
 */
export function createPcmDownsampler(fromRate: number, toRate: number) {
  const ratio = fromRate / toRate;
  let pending = new Int16Array(0);
  let position = 0;
  let oddByte: number | null = null;
  return (chunk: Uint8Array): Uint8Array => {
    let bytes = chunk;
    if (oddByte !== null) {
      bytes = new Uint8Array(chunk.length + 1);
      bytes[0] = oddByte;
      bytes.set(chunk, 1);
    }
    const usable = bytes.length - (bytes.length % 2);
    oddByte = usable < bytes.length ? bytes[bytes.length - 1] : null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, usable);
    const merged = new Int16Array(pending.length + usable / 2);
    merged.set(pending);
    for (let i = 0; i < usable / 2; i += 1)
      merged[pending.length + i] = view.getInt16(i * 2, true);
    const out: number[] = [];
    while (position + ratio <= merged.length) {
      const start = Math.floor(position);
      const end = Math.max(start + 1, Math.floor(position + ratio));
      let sum = 0;
      for (let i = start; i < end; i += 1) sum += merged[i];
      out.push(Math.round(sum / (end - start)));
      position += ratio;
    }
    const consumed = Math.floor(position);
    position -= consumed;
    pending = merged.slice(consumed);
    const result = new Uint8Array(out.length * 2);
    const outView = new DataView(result.buffer);
    out.forEach((sample, i) => outView.setInt16(i * 2, sample, true));
    return result;
  };
}

/** Whole-buffer s16le resample up (linear), for feeding saved audio back to the 24 kHz stream. */
export function upsamplePcm16(
  bytes: Uint8Array,
  fromRate: number,
  toRate: number
): Uint8Array {
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.length - (bytes.length % 2)
  );
  const count = view.byteLength / 2;
  if (count === 0 || fromRate === toRate)
    return bytes.slice(0, view.byteLength);
  const outCount = Math.floor((count * toRate) / fromRate);
  const result = new Uint8Array(outCount * 2);
  const outView = new DataView(result.buffer);
  for (let i = 0; i < outCount; i += 1) {
    const at = (i * fromRate) / toRate;
    const index = Math.floor(at);
    const next = Math.min(count - 1, index + 1);
    const a = view.getInt16(index * 2, true);
    const b = view.getInt16(next * 2, true);
    outView.setInt16(i * 2, Math.round(a + (b - a) * (at - index)), true);
  }
  return result;
}

export function wavHeader(
  dataBytes: number,
  sampleRate = DICTATION_AUDIO_SAMPLE_RATE
): Uint8Array {
  const header = new Uint8Array(WAV_HEADER_BYTES);
  const view = new DataView(header.buffer);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i += 1)
      header[at + i] = value.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  return header;
}

/** A WAV of 16-bit little-endian mono PCM, the form Flow sends to be transcribed. */
export function pcm16ToWav(
  pcm: Uint8Array,
  sampleRate = DICTATION_AUDIO_SAMPLE_RATE
): Uint8Array {
  const dataBytes = pcm.length - (pcm.length % 2);
  const header = wavHeader(dataBytes, sampleRate);
  const wav = new Uint8Array(header.length + dataBytes);
  wav.set(header, 0);
  wav.set(pcm.subarray(0, dataBytes), header.length);
  return wav;
}

/** The PCM samples of a WAV this app wrote. */
export function wavPcm(bytes: Uint8Array): Uint8Array {
  return bytes.subarray(Math.min(WAV_HEADER_BYTES, bytes.length));
}

export interface DictationAudioFile {
  name: string;
  size: number;
  mtimeMs: number;
}

/**
 * Saved audio to delete: files of entries no longer in history, anything
 * older than 14 days, then the oldest until the rest fits in 200 MB.
 * In-progress take files are left for recovery.
 */
export function planDictationAudioPrune(
  files: readonly DictationAudioFile[],
  keepIds: ReadonlySet<string>,
  now: number,
  limits = {
    maxAgeMs: DICTATION_AUDIO_KEEP_MS,
    maxBytes: DICTATION_AUDIO_MAX_BYTES,
  }
): string[] {
  const doomed: string[] = [];
  const kept: DictationAudioFile[] = [];
  for (const file of files) {
    const id = ENTRY_FILE.exec(file.name)?.[1];
    if (!id) continue;
    if (!keepIds.has(id) || now - file.mtimeMs > limits.maxAgeMs)
      doomed.push(file.name);
    else kept.push(file);
  }
  kept.sort((a, b) => a.mtimeMs - b.mtimeMs);
  let total = kept.reduce((sum, file) => sum + file.size, 0);
  for (const file of kept) {
    if (total <= limits.maxBytes) break;
    doomed.push(file.name);
    total -= file.size;
  }
  return doomed;
}

/** Entry ids that have a saved audio file. */
export function savedAudioIds(
  files: readonly DictationAudioFile[]
): Set<string> {
  const ids = new Set<string>();
  for (const file of files) {
    const id = ENTRY_FILE.exec(file.name)?.[1];
    if (id && file.size > WAV_HEADER_BYTES) ids.add(id);
  }
  return ids;
}

/** Takes still being written when the app quit or crashed, oldest first. */
export function recoverableTakes(
  files: readonly DictationAudioFile[]
): Array<DictationAudioFile & { takeId: string }> {
  const takes: Array<DictationAudioFile & { takeId: string }> = [];
  for (const file of files) {
    const takeId = TAKE_FILE.exec(file.name)?.[1];
    if (takeId) takes.push({ ...file, takeId });
  }
  return takes.sort((a, b) => a.mtimeMs - b.mtimeMs);
}
