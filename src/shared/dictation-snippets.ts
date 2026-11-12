/**
 * Snippets: text the user pastes often. Saying a short cue ("my calendar
 * link") pastes the full text in its place, after clean-up, so the text goes
 * in exactly as typed.
 */
export interface DictationSnippet {
  id: string;
  /** What the user says; matched as a whole phrase, ignoring case and punctuation. */
  cue: string;
  /** What gets pasted instead, exactly as typed (line breaks included). */
  text: string;
}

export const DICTATION_SNIPPETS_LIMIT = 100;
export const DICTATION_SNIPPET_CUE_CHARS = 60;
export const DICTATION_SNIPPET_TEXT_CHARS = 4000;

function cleanCue(value: string): string {
  return value.replace(/\s+/gu, " ").trim().slice(0, DICTATION_SNIPPET_CUE_CHARS).trim();
}

/** Letters, marks (Arabic and Persian vowel signs), digits and `_` join words. */
const WORD = "\\p{L}\\p{M}\\p{N}_";
const ENDERS = ".!?؟…۔";
/**
 * Clean-up may add commas, hyphens or half-spaces between a cue's words, but
 * never a sentence break, a line break or `_`.
 */
const GAP = `(?:(?![\\p{Pc}${ENDERS}\\n\\r\\u2028\\u2029])[\\s\\p{P}\\u200c])+`;
/** A word, or a dot inside a URL or file name ("my.site", "notes.txt"). */
const BEFORE = `(?<![${WORD}\\u200c])(?<![${WORD}]\\.)`;
const AFTER = `(?![${WORD}\\u200c])(?!\\.[\\p{L}\\p{N}])`;
const SENTENCE_END = new RegExp(`[${ENDERS}]$`, "u");

/** The cue's words; punctuation and Persian half-spaces only separate them. */
export function cueWords(cue: string): string[] {
  return cue.split(new RegExp(`[^${WORD}]+`, "u")).filter(Boolean);
}

export function parseDictationSnippets(value: unknown): DictationSnippet[] {
  if (!Array.isArray(value)) return [];
  const snippets: DictationSnippet[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { id?: unknown; cue?: unknown; text?: unknown };
    if (
      typeof record.id !== "string" ||
      !record.id ||
      typeof record.cue !== "string" ||
      typeof record.text !== "string"
    ) {
      continue;
    }
    const cue = cleanCue(record.cue);
    const text = record.text.trim().slice(0, DICTATION_SNIPPET_TEXT_CHARS).trim();
    const key = cueWords(cue).join(" ").toLowerCase();
    if (!key || !text) continue;
    // One cue pastes one text; the first one wins.
    if (seen.has(key)) continue;
    seen.add(key);
    snippets.push({ id: record.id, cue, text });
    if (snippets.length === DICTATION_SNIPPETS_LIMIT) break;
  }
  return snippets;
}

/**
 * Replaces every cue in one pass, so snippet text is never matched again.
 * Longer cues win over shorter ones that start the same way. Sentence
 * punctuation right after a cue is dropped when the snippet ends with its own.
 */
export function applyDictationSnippets(
  text: string,
  snippets: readonly DictationSnippet[]
): string {
  if (!text || snippets.length === 0) return text;
  const usable = snippets
    .map((snippet) => ({ words: cueWords(cleanCue(snippet.cue)), text: snippet.text }))
    .filter((snippet) => snippet.words.length > 0 && snippet.text)
    .sort((a, b) => b.words.join(" ").length - a.words.join(" ").length);
  if (usable.length === 0) return text;

  const alternatives = usable.map((snippet) => `(${snippet.words.join(GAP)})`);
  const pattern = new RegExp(
    `${BEFORE}(?:${alternatives.join("|")})${AFTER}([${ENDERS}]+)?`,
    "giu"
  );
  return text.replace(pattern, (match, ...groups: unknown[]) => {
    const index = groups.findIndex((group, at) => at < usable.length && group !== undefined);
    if (index === -1) return match;
    const snippet = usable[index].text;
    const after = groups[usable.length];
    if (typeof after !== "string" || SENTENCE_END.test(snippet.trimEnd())) return snippet;
    return snippet + after;
  });
}
