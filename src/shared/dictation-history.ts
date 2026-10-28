export const DICTATION_HISTORY_LIMIT = 500;
const DICTATION_HISTORY_CHARS = 20_000;
/**
 * History lives in the secure-storage file next to the auth tokens and is
 * written on every dictation, so the whole list stays under this many
 * characters; the oldest entries go first.
 */
const DICTATION_HISTORY_TOTAL_CHARS = 1_000_000;

export interface DictationHistoryEntry {
  id: string;
  text: string;
  createdAt: string;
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

export function parseDictationHistory(value: unknown): DictationHistoryEntry[] {
  if (!Array.isArray(value)) return [];

  const entries: DictationHistoryEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { id?: unknown; text?: unknown; createdAt?: unknown };
    if (typeof record.id !== "string" || typeof record.text !== "string") continue;
    const text = record.text.trim().slice(0, DICTATION_HISTORY_CHARS);
    if (!text) continue;
    entries.push({
      id: record.id,
      text,
      createdAt: typeof record.createdAt === "string" ? record.createdAt : "",
    });
    if (entries.length === DICTATION_HISTORY_LIMIT) break;
  }
  return capHistory(entries);
}

export function rememberDictation(
  history: readonly DictationHistoryEntry[],
  raw: string,
  createdAt: string,
  id: string
): DictationHistoryEntry[] {
  const text = raw.trim().slice(0, DICTATION_HISTORY_CHARS);
  if (!text) return history.slice();
  return capHistory([{ id, text, createdAt }, ...history]);
}
