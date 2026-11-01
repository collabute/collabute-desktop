import type { DictationHistoryEntry } from "@shared/dictation-history";
import { dictationDayKey } from "@shared/dictation-stats";

export interface DictationDayGroup {
  /** Local `YYYY-MM-DD`, or "" for entries without a usable date. */
  day: string;
  entries: DictationHistoryEntry[];
}

/** Lower-cased, whitespace-collapsed, so a search ignores case and spacing. */
function fold(value: string): string {
  return value.toLocaleLowerCase().replace(/\s+/gu, " ").trim();
}

/** Entries containing `query`, newest first, grouped by local day. */
export function groupDictationHistory(
  entries: readonly DictationHistoryEntry[],
  query: string
): DictationDayGroup[] {
  const needle = fold(query);
  const groups: DictationDayGroup[] = [];
  for (const entry of entries) {
    if (needle && !fold(entry.text).includes(needle)) continue;
    const date = new Date(entry.createdAt);
    const day = Number.isNaN(date.getTime()) ? "" : dictationDayKey(date);
    const last = groups.at(-1);
    if (last && last.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
}

/** `YYYY-MM-DD` → that day at local midnight. */
export function dayFromKey(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}
