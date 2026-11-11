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
  /**
   * Turn "number one … number two …" and "bullet point … bullet point …"
   * into list lines. Off for text the gateway already cleaned.
   */
  spokenLists?: boolean;
  /** The text before ends with this list item ("3." or a bullet), so a spoken marker can carry it on. */
  afterItem?: ListItem;
}

/** A list line's number, or "-" for a bullet. */
export type ListItem = number | "-";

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
/** "1. item", "2) item", "- item" at the start of a line. */
const LIST_ITEM = /^(?:(\d{1,2})[.)]|[-•*])[ \t]/u;
const SPOKEN_NUMBERS = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];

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

/** "1.", "2)" or "-" opening a list line. */
function isMarker(token: Token | undefined): boolean {
  return (
    !!token &&
    !token.lead &&
    /^(?:\d{1,2}[.)]|[-•*])$/u.test(token.core + token.trail)
  );
}

function capitalise(tokens: Token[], sentenceStart: boolean): void {
  // A list item's text starts a sentence of its own.
  let atStart = sentenceStart || isMarker(tokens[0]);
  for (const [index, token] of tokens.entries()) {
    if (index === 0 && isMarker(token)) continue;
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

/** The number a spoken "number three" (or "number 3") starting at `index` says, else 0. */
function spokenNumber(tokens: readonly Token[], index: number): number {
  const [word, next] = [tokens[index], tokens[index + 1]];
  if (!next || word.lead || word.trail || next.lead) return 0;
  if (keyOf(word.core) !== "number") return 0;
  const key = keyOf(next.core);
  return (
    SPOKEN_NUMBERS.indexOf(key) + 1 ||
    (/^\d{1,2}$/u.test(key) ? Number(key) : 0)
  );
}

function isBulletPoint(tokens: readonly Token[], index: number): boolean {
  const [word, next] = [tokens[index], tokens[index + 1]];
  return (
    !!next &&
    !word.lead &&
    !word.trail &&
    !next.lead &&
    keyOf(word.core) === "bullet" &&
    keyOf(next.core) === "point"
  );
}

/**
 * "Number one milk number two eggs" and "bullet point milk bullet point eggs"
 * become list lines. Only two or more items in order from one, or one that
 * opens the text and carries on the list before it. The first marker opens
 * the text or a clause, so numbers in ordinary sentences stay prose.
 */
function spokenList(tokens: Token[], afterItem?: ListItem): Token[][] {
  for (const bullet of [false, true]) {
    const carries = bullet ? afterItem === "-" : typeof afterItem === "number";
    const first = !bullet && typeof afterItem === "number" ? afterItem + 1 : 1;
    const starts: number[] = [];
    for (let index = 0; index < tokens.length - 1; index += 1) {
      const found = bullet
        ? isBulletPoint(tokens, index)
        : spokenNumber(tokens, index) === first + starts.length;
      if (!found) continue;
      if (!starts.length && index > 0) {
        if (!CLAUSE_END.test(tokens[index - 1].trail)) continue;
      }
      starts.push(index);
      index += 1;
    }
    if (starts.length < (carries && starts[0] === 0 ? 1 : 2)) continue;
    const items = starts.map((start, at) => {
      const item = tokens
        .slice(start + 2, starts[at + 1] ?? tokens.length)
        .map((token) => ({ ...token }));
      while (item.length && !item[0].core && !item[0].lead) item.shift();
      const last = item[item.length - 1];
      if (last) last.trail = last.trail.replace(/[,،;؛]+$/u, "");
      return item;
    });
    if (items.some((item) => !item.some((token) => token.core))) continue;
    const lead = tokens.slice(0, starts[0]).map((token) => ({ ...token }));
    const end = lead[lead.length - 1];
    // A lead-in that ends a sentence keeps its mark; otherwise it gets a colon.
    if (end && !SENTENCE_END.test(end.trail)) {
      end.trail = `${end.trail.replace(/[,.;:،؛]+$/u, "")}:`;
    }
    return [
      ...(lead.length ? [lead] : []),
      ...items.map((item, at) => [
        { lead: "", core: bullet ? "-" : `${first + at}.`, trail: "" },
        ...item,
      ]),
    ];
  }
  return [tokens];
}

function cleanLine(line: string, style: DictationStyle): Token[] {
  const spaced = fixSpacing(line, style);
  if (!spaced) return [];
  let tokens = tokenize(spaced);
  tokens = dropFillers(tokens);
  tokens = applyScratchThat(tokens);
  tokens = applyCorrections(tokens);
  tokens = collapseStutters(tokens);
  // A filler or correction at the very start leaves a stray comma.
  while (tokens.length && !tokens[0].core && !tokens[0].lead) tokens.shift();
  return tokens;
}

/**
 * Cleans line by line, so the gateway's list lines (and a leading line break,
 * which puts the text on a new line) come through as they are.
 */
export function localCleanDictation(
  text: string,
  options: LocalCleanOptions = {}
): string {
  const style = options.style ?? "default";
  const lists = style !== "code" && (options.spokenLists ?? true);
  let sentenceStart = (options.sentenceStart ?? true) || /^\s*\n/u.test(text);
  const lines: string[] = [];
  for (const line of text.trim().split(/\r\n?|\n/u)) {
    // A blank line only comes from the model.
    if (!line.trim()) {
      lines.push("");
      continue;
    }
    const tokens = cleanLine(line, style);
    const parts =
      lists && tokens.length
        ? spokenList(tokens, lines.length ? undefined : options.afterItem)
        : [tokens];
    for (const part of parts) {
      if (style !== "code") capitalise(part, sentenceStart);
      const rendered = fixSpacing(render(part), style).replace(
        /^[,،;؛:]\s*/u,
        ""
      );
      if (rendered) lines.push(rendered);
    }
    sentenceStart = true;
  }
  const out = lines.join("\n").trim();
  return out && /^\s*\n/u.test(text) ? `\n${out}` : out;
}

/** The last line's list item, so the next text can carry the list on. */
export function lastListItem(text: string): ListItem | undefined {
  const match = (text.split("\n").pop() ?? "").match(LIST_ITEM);
  if (!match) return undefined;
  return match[1] ? Number(match[1]) : "-";
}

export function startsListItem(text: string): boolean {
  return LIST_ITEM.test(text);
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
  // Only the last line: the lines before keep their breaks.
  const head = trimmed.slice(0, trimmed.lastIndexOf("\n") + 1);
  const tokens = tokenize(trimmed.slice(head.length));
  if (tokens.length === 0) return head.trimEnd();
  // Skip the sentence end of the last word itself.
  const start = clauseStart(tokens, tokens.length, CLAUSE_END);
  const kept = tokens.slice(0, start);
  // A list item whose text went goes too.
  if (kept.length === 1 && isMarker(kept[0])) kept.pop();
  const last = kept[kept.length - 1];
  if (last) last.trail = last.trail.replace(/[,،;؛:]+$/u, "");
  return (head + render(kept)).trimEnd();
}

/** Whether text ends a sentence, so what follows starts one. */
export function endsSentence(text: string): boolean {
  // A new line, or a list item with no text yet, starts one too.
  if (/(?:^|\n)[ \t]*(?:\d{1,2}[.)]|[-•*])?[ \t]*$/u.test(text)) return true;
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
