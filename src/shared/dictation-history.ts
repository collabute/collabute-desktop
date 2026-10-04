export const DICTATION_HISTORY_LIMIT = 10;
const DICTATION_HISTORY_CHARS = 20_000;

export interface DictationHistoryEntry {
  id: string;
  text: string;
  createdAt: string;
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
  return entries;
}

export function rememberDictation(
  history: readonly DictationHistoryEntry[],
  raw: string,
  createdAt: string,
  id: string
): DictationHistoryEntry[] {
  const text = raw.trim().slice(0, DICTATION_HISTORY_CHARS);
  if (!text) return history.slice();
  return [{ id, text, createdAt }, ...history].slice(0, DICTATION_HISTORY_LIMIT);
}
