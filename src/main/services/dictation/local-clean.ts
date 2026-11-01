/**
 * The local clean-up pass for Flow dictation. Pure and instant, so it runs on
 * every transcript: on its own when AI clean-up is off, too short or too
 * slow, and as the fallback for any segment the gateway didn't clean in time.
 *
 * It only removes what is clearly noise. When a rule could change what the
 * user meant, it leaves the words alone.
 */

export type DictationStyle = "code" | "casual" | "formal" | "default";

export interface LocalCleanOptions {
  style?: DictationStyle;
  /**
   * The text starts a sentence (nothing before it, or what came before ended
   * with . ! or ?). A segment cut at a pause mid-sentence passes false so its
   * first word isn't capitalised.
   */
  sentenceStart?: boolean;
}

/** Hesitation sounds, never words with meaning of their own. */
const FILLERS = new Set([
  "um",
  "umm",
  "ummm",
  "uh",
  "uhh",
  "uhhh",
  "uhm",
  "er",
  "erm",
  "hmm",
  "hmmm",
  "hm",
  // Persian / Arabic hesitation sounds.
  "اوم",
  "اومم",
  "امم",
  "اممم",
  "أمم",
  "أممم",
  "إمم",
  "همم",
  "هممم",
  "اِم",
  "اِ",
  "آآ",
  "آآآ",
]);

/**
 * Words that are never doubled on purpose, so "the the" is a stutter. Words
 * like "that", "had", "is", "you" or "like" stay: "I know that that works",
 * "what it is is", "I like like him" can all be meant.
 */
const STUTTER_WORDS = new Set([
  "the",
  "a",
  "an",
  "i",
  "and",
  "of",
  "to",
  "my",
  "our",
  "your",
  "but",
  "or",
  "if",
  "with",
  "for",
  "و",
  "که",
  "را",
  "في",
  "على",
]);

/** A correction's replacement starting with one of these is ordinary speech. */
const NOT_A_CORRECTION_START = new Set([
  "i",
  "it",
  "it's",
  "its",
  "you",
  "we",
  "they",
  "he",
  "she",
  "that",
  "that's",
  "this",
  "there",
  "there's",
  "is",
  "was",
  "just",
  "like",
  "so",
  "not",
]);

const ABBREVIATIONS = new Set([
  "e.g.",
  "i.e.",
  "etc.",
  "vs.",
  "mr.",
  "mrs.",
  "ms.",
  "dr.",
  "st.",
  "approx.",
  "no.",
]);

const SENTENCE_END = /[.!?؟…]["'”’)\]]*$/u;
const CLAUSE_END = /[.!?؟…,،;؛:]["'”’)\]]*$/u;

interface Token {
  lead: string;
  core: string;
  trail: string;
}

function tokenize(text: string): Token[] {
  return text
    .split(/\s+/u)
    .filter(Boolean)
    .map((raw) => {
      const match = raw.match(/^([("'“‘[¿¡]*)(.*?)([.,!?;:…،؛؟"'”’)\]]*)$/u);
      if (!match) return { lead: "", core: raw, trail: "" };
      return {
        lead: match[1] ?? "",
        core: match[2] ?? "",
        trail: match[3] ?? "",
      };
    });
}

function render(tokens: readonly Token[]): string {
  return tokens
    .map((token) => token.lead + token.core + token.trail)
    .filter(Boolean)
    .join(" ");
}

function keyOf(core: string): string {
  return core.toLocaleLowerCase();
}

/** Sentence-ending marks in a token's trail (".", "?", "!"), without commas. */
function endMarks(trail: string): string {
  return trail.replace(/[,،;؛:]/gu, "");
}

function dropFillers(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    if (!token.lead && FILLERS.has(keyOf(token.core))) {
      // "I think, um." keeps its full stop; "so, um, we" keeps one comma.
      const marks = endMarks(token.trail);
      const previous = out[out.length - 1];
      if (marks && previous) {
        previous.trail = previous.trail.replace(/[,،;؛:]+$/u, "") + marks;
      }
      continue;
    }
    out.push({ ...token });
  }
  return out;
}

function collapseStutters(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    const previous = out[out.length - 1];
    if (
      previous &&
      !previous.trail &&
      !token.lead &&
      STUTTER_WORDS.has(keyOf(token.core)) &&
      keyOf(previous.core) === keyOf(token.core)
    ) {
      previous.trail = token.trail;
      continue;
    }
    out.push({ ...token });
  }
  return out;
}

/** Index of the first token of the clause that ends just before `end`. */
function clauseStart(
  tokens: readonly Token[],
  end: number,
  boundary: RegExp
): number {
  for (let index = end - 1; index >= 0; index -= 1) {
    if (index < end - 1 && boundary.test(tokens[index].trail)) return index + 1;
  }
  return 0;
}

/**
 * "…at five, scratch that, at six" → "at six": the marker and the clause
 * before it go. Clauses end at . ! ? ; or a comma.
 */
function applyScratchThat(tokens: Token[]): Token[] {
  let current = tokens;
  for (;;) {
    const at = current.findIndex(
      (token, index) =>
        keyOf(token.core) === "scratch" &&
        !token.trail &&
        keyOf(current[index + 1]?.core ?? "") === "that" &&
        !current[index + 1]?.lead
    );
    if (at < 0) return current;
    // The marker starts a clause of its own: right at the start, or after a
    // comma or full stop. "Don't scratch that table" is left alone.
    if (at > 0 && !CLAUSE_END.test(current[at - 1].trail)) {
      return current;
    }
    const start = at > 0 ? clauseStart(current, at, CLAUSE_END) : 0;
    const marker = current[at + 1];
    const kept = current.slice(0, start);
    const rest = current.slice(at + 2);
    // "…at five. Scratch that." keeps the sentence end of the last kept word.
    const marks = endMarks(marker.trail);
    const last = kept[kept.length - 1];
    if (last && rest.length === 0) {
      last.trail = last.trail.replace(/[,،;؛:]+$/u, "");
      if (!SENTENCE_END.test(last.trail)) last.trail += marks;
    }
    current = [...kept, ...rest];
  }
}

/**
 * "Tuesday, no wait, Wednesday" and "John, I mean, Jane": the last few words
 * before the marker are replaced by as many words after it. Only when the
 * marker is set off by commas, the replacement is at most three words
 * running to the end of its clause, and the clause before is longer than
 * the replacement (so a whole thought is never dropped).
 */
function applyCorrections(tokens: Token[]): Token[] {
  let current = tokens;
  for (let guard = 0; guard < 20; guard += 1) {
    const found = findCorrection(current);
    if (!found) return current;
    const { start, length } = found;
    const phrase = current.slice(start + length);
    let phraseEnd = phrase.findIndex((token) => CLAUSE_END.test(token.trail));
    phraseEnd = phraseEnd < 0 ? phrase.length : phraseEnd + 1;
    const replacement = phrase.slice(0, phraseEnd);
    const clauseFrom = clauseStart(current, start, CLAUSE_END);
    const before = start - clauseFrom;
    if (
      replacement.length === 0 ||
      replacement.length > 3 ||
      before <= replacement.length ||
      NOT_A_CORRECTION_START.has(keyOf(replacement[0].core))
    ) {
      return current;
    }
    const replaced = current.slice(start - replacement.length, start);
    // Carry the word's opening punctuation (a quote) across.
    replacement[0] = {
      ...replacement[0],
      lead: replaced[0].lead || replacement[0].lead,
    };
    current = [
      ...current.slice(0, start - replacement.length),
      ...replacement,
      ...phrase.slice(phraseEnd),
    ];
  }
  return current;
}

function findCorrection(
  tokens: readonly Token[]
): { start: number; length: number } | null {
  for (let index = 1; index < tokens.length - 2; index += 1) {
    const previous = tokens[index - 1];
    if (!/[,،]$/u.test(previous.trail)) continue;
    const first = keyOf(tokens[index].core);
    const second = tokens[index + 1];
    const secondKey = keyOf(second.core);
    const isMarker =
      (first === "no" && secondKey === "wait") ||
      (first === "i" && secondKey === "mean");
    // "no wait," and "no, wait,"; "I mean," only with its comma.
    const firstTrail = tokens[index].trail;
    if (!isMarker || second.lead) continue;
    if (firstTrail && !(first === "no" && /^[,،]$/u.test(firstTrail))) continue;
    if (!/^[,،]$/u.test(second.trail)) continue;
    return { start: index, length: 2 };
  }
  return null;
}

function isAllLowerLatin(core: string): boolean {
  return /^[a-z][a-z'’-]*$/u.test(core);
}

function capitalise(tokens: Token[], sentenceStart: boolean): void {
  let atStart = sentenceStart;
  for (const token of tokens) {
    if (atStart && isAllLowerLatin(token.core)) {
      token.core = token.core[0].toUpperCase() + token.core.slice(1);
    } else if (/^i(['’](m|ll|d|ve|re))?$/u.test(token.core)) {
      token.core = "I" + token.core.slice(1);
    }
    if (token.core || token.lead) {
      const word = (token.core + token.trail).toLocaleLowerCase();
      atStart = SENTENCE_END.test(token.trail) && !ABBREVIATIONS.has(word);
    }
  }
}

/** Spaces before , . ! ? ; and the Persian / Arabic marks; doubled marks. */
function fixSpacing(text: string, style: DictationStyle): string {
  let out = text.replace(/\s+/gu, " ").trim();
  const marks = style === "code" ? "[,!?;،؛؟]" : "[,.!?;:،؛؟]";
  out = out.replace(
    new RegExp(`(?<=[\\p{L}\\p{N}"'”’)])\\s+(${marks})(?=\\s|$)`, "gu"),
    "$1"
  );
  out = out.replace(/([,،])(?:\s*[,،])+/gu, "$1");
  out = out.replace(/[,،]\s*([.!?؟])/gu, "$1");
  return out;
}

export function localCleanDictation(
  text: string,
  options: LocalCleanOptions = {}
): string {
  const style = options.style ?? "default";
  const spaced = fixSpacing(text, style);
  if (!spaced) return "";
  let tokens = tokenize(spaced);
  tokens = dropFillers(tokens);
  tokens = applyScratchThat(tokens);
  tokens = applyCorrections(tokens);
  tokens = collapseStutters(tokens);
  // A filler or correction at the very start leaves a stray comma.
  while (tokens.length && !tokens[0].core && !tokens[0].lead) tokens.shift();
  if (style !== "code") capitalise(tokens, options.sentenceStart ?? true);
  return fixSpacing(render(tokens), style).replace(/^[,،;؛:]\s*/u, "");
}

/** "Scratch that" opening a segment, which then drops the clause before it. */
export function splitLeadingScratch(text: string): {
  scratch: boolean;
  rest: string;
} {
  const match = text.match(/^\s*scratch that\b[,.!]?\s*/iu);
  if (!match) return { scratch: false, rest: text };
  return { scratch: true, rest: text.slice(match[0].length) };
}

/** Drops the last clause (or sentence) of already-cleaned text. */
export function dropLastClause(text: string): string {
  const trimmed = text.trim().replace(/[,،;؛:]+$/u, "");
  const tokens = tokenize(trimmed);
  if (tokens.length === 0) return "";
  // Skip the sentence end of the last word itself.
  const start = clauseStart(tokens, tokens.length, CLAUSE_END);
  const kept = tokens.slice(0, start);
  const last = kept[kept.length - 1];
  if (last) last.trail = last.trail.replace(/[,،;؛:]+$/u, "");
  return render(kept);
}

/** Whether text ends a sentence, so what follows starts one. */
export function endsSentence(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  const last = trimmed.split(/\s+/u).pop() ?? "";
  return (
    SENTENCE_END.test(last) && !ABBREVIATIONS.has(last.toLocaleLowerCase())
  );
}

export function countWords(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}
