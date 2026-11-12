export const DICTATION_HISTORY_LIMIT = 500;
const DICTATION_HISTORY_CHARS = 20_000;
/**
 * History lives in the secure-storage file next to the auth tokens and is
 * written on every dictation, so the whole list stays under this many
 * characters; the oldest entries go first.
 */
const DICTATION_HISTORY_TOTAL_CHARS = 1_000_000;

/** "failed": transcription broke mid-take; "recovered": the app quit or crashed mid-take. */
export type DictationTakeStatus = "failed" | "recovered";

export interface DictationHistoryEntry {
  id: string;
  /** Empty for a failed or recovered take that hasn't been transcribed yet. */
  text: string;
  createdAt: string;
  status?: DictationTakeStatus;
  /** Length of the audio kept on this Mac, when there is some. */
  audioMs?: number;
}

/** Newest first, within the entry and character caps. */
function capHistory(entries: DictationHistoryEntry[]): DictationHistoryEntry[] {
  const kept: DictationHistoryEntry[] = [];
  let chars = 0;
  for (const entry of entries) {
    if (kept.length === DICTATION_HISTORY_LIMIT) break;
    chars += entry.text.length;
    if (chars > DICTATION_HISTORY_TOTAL_CHARS && kept.length > 0) break;
    kept.push(entry);
  }
  return kept;
}

function takeExtras(record: { status?: unknown; audioMs?: unknown }): {
  status?: DictationTakeStatus;
  audioMs?: number;
} {
  const status =
    record.status === "failed" || record.status === "recovered"
      ? record.status
      : undefined;
  const audioMs =
    typeof record.audioMs === "number" &&
    Number.isFinite(record.audioMs) &&
    record.audioMs > 0
      ? Math.round(record.audioMs)
      : undefined;
  return {
    ...(status ? { status } : {}),
    ...(audioMs ? { audioMs } : {}),
  };
}

export function parseDictationHistory(value: unknown): DictationHistoryEntry[] {
  if (!Array.isArray(value)) return [];

  const entries: DictationHistoryEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as {
      id?: unknown;
      text?: unknown;
      createdAt?: unknown;
      status?: unknown;
      audioMs?: unknown;
    };
    if (typeof record.id !== "string" || typeof record.text !== "string") continue;
    const text = record.text.trim().slice(0, DICTATION_HISTORY_CHARS);
    const extras = takeExtras(record);
    if (!text && !extras.status) continue;
    entries.push({
      id: record.id,
      text,
      createdAt: typeof record.createdAt === "string" ? record.createdAt : "",
      ...extras,
    });
    if (entries.length === DICTATION_HISTORY_LIMIT) break;
  }
  return capHistory(entries);
}

export function rememberDictation(
  history: readonly DictationHistoryEntry[],
  raw: string,
  createdAt: string,
  id: string,
  extras: { status?: DictationTakeStatus; audioMs?: number } = {}
): DictationHistoryEntry[] {
  const text = raw.trim().slice(0, DICTATION_HISTORY_CHARS);
  if (!text && !extras.status) return history.slice();
  return capHistory([{ id, text, createdAt, ...takeExtras(extras) }, ...history]);
}

/** A failed take transcribed on retry: its words, no longer marked failed. */
export function resolveDictationTake(
  history: readonly DictationHistoryEntry[],
  id: string,
  raw: string
): DictationHistoryEntry[] {
  const text = raw.trim().slice(0, DICTATION_HISTORY_CHARS);
  if (!text) return history.slice();
  return history.map((entry) => {
    if (entry.id !== id) return entry;
    const { status: _status, ...rest } = entry;
    return { ...rest, text };
  });
}

/**
 * Matches entries to the audio still on disk: audioMs goes when the file
 * did, and a failed take with neither words nor audio is dropped.
 */
export function syncDictationAudio(
  history: readonly DictationHistoryEntry[],
  withAudio: ReadonlySet<string>
): DictationHistoryEntry[] {
  const next: DictationHistoryEntry[] = [];
  for (const entry of history) {
    if (!entry.audioMs || withAudio.has(entry.id)) {
      next.push(entry);
      continue;
    }
    const { audioMs: _audioMs, ...rest } = entry;
    if (rest.text) next.push(rest);
  }
  return next;
}
