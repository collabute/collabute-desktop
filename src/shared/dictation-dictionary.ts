/**
 * Dictionary: words the user wants written a certain way. Each entry turns a
 * spoken form ("collab ute") into a written one ("Collabute") in the final
 * transcript, before it's pasted.
 */
export interface DictationReplacement {
  id: string;
  /** What the transcript says; matched whole-word, ignoring case. */
  from: string;
  /** What gets pasted instead, exactly as typed. */
  to: string;
  /** Added on its own, from a fix the user made to a pasted word. */
  learned?: boolean;
}

export const DICTATION_DICTIONARY_LIMIT = 200;
export const DICTATION_REPLACEMENT_FROM_CHARS = 100;
export const DICTATION_REPLACEMENT_TO_CHARS = 200;
/** Written forms sent as spelling hints with each clean-up request (gateway limits). */
export const DICTATION_VOCABULARY_LIMIT = 100;
export const DICTATION_VOCABULARY_CHARS = 100;

/** Collapses inner whitespace so "collab   ute" and "collab ute" are one form. */
function cleanForm(value: string, limit: number): string {
  return value.replace(/\s+/gu, " ").trim().slice(0, limit).trim();
}

export function parseDictationDictionary(
  value: unknown
): DictationReplacement[] {
  if (!Array.isArray(value)) return [];
  const entries: DictationReplacement[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as {
      id?: unknown;
      from?: unknown;
      to?: unknown;
      learned?: unknown;
    };
    if (
      typeof record.id !== "string" ||
      !record.id ||
      typeof record.from !== "string" ||
      typeof record.to !== "string"
    ) {
      continue;
    }
    const from = cleanForm(record.from, DICTATION_REPLACEMENT_FROM_CHARS);
    const to = record.to.trim().slice(0, DICTATION_REPLACEMENT_TO_CHARS).trim();
    if (!from || !to) continue;
    // One spoken form maps to one written form; the first one wins.
    const key = from.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      id: record.id,
      from,
      to,
      ...(record.learned === true ? { learned: true } : {}),
    });
    if (entries.length === DICTATION_DICTIONARY_LIMIT) break;
  }
  return entries;
}

/**
 * The written forms, newest first and each once, for the clean-up model to
 * spell the way the user wants. Long phrases aren't names; they're left out.
 */
export function dictationVocabulary(
  entries: readonly DictationReplacement[]
): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const term = entry.to.replace(/\s+/gu, " ").trim();
    const key = term.toLocaleLowerCase();
    if (!term || term.length > DICTATION_VOCABULARY_CHARS || seen.has(key)) {
      continue;
    }
    seen.add(key);
    terms.push(term);
    if (terms.length === DICTATION_VOCABULARY_LIMIT) break;
  }
  return terms;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Letters, marks (Arabic and Persian vowel signs), digits and `_` join words. */
const WORD_CHAR = "[\\p{L}\\p{M}\\p{N}_]";

/**
 * Applies every replacement in one pass, so a written form is never matched
 * again by another entry. Longer spoken forms win over shorter ones that
 * start the same way ("collab ute" before "collab").
 */
export function applyDictationDictionary(
  text: string,
  entries: readonly DictationReplacement[]
): string {
  if (!text || entries.length === 0) return text;
  const usable = entries
    .map((entry) => ({
      from: cleanForm(entry.from, DICTATION_REPLACEMENT_FROM_CHARS),
      to: entry.to,
    }))
    .filter((entry) => entry.from && entry.to)
    .sort((a, b) => b.from.length - a.from.length);
  if (usable.length === 0) return text;

  const alternatives = usable.map(
    (entry) =>
      `(${entry.from.split(" ").map(escapeRegExp).join("[\\s\\-]+")})`
  );
  const pattern = new RegExp(
    `(?<!${WORD_CHAR})(?:${alternatives.join("|")})(?!${WORD_CHAR})`,
    "giu"
  );
  return text.replace(pattern, (match, ...groups: unknown[]) => {
    for (let index = 0; index < usable.length; index += 1) {
      if (groups[index] !== undefined) return usable[index].to;
    }
    return match;
  });
}
