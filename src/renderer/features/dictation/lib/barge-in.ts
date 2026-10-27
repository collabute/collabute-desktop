/**
 * Talking over Sarah. The mic stays open while she speaks; anything the
 * user says that isn't her own voice leaking back in stops her, and the
 * agent listens instead, like a person would.
 *
 * Echo cancellation removes most of her voice from the mic. Whatever still
 * gets transcribed is matched against what she is saying, so it can't
 * interrupt her or end up in the next request.
 */
const WORD = /[\p{L}\p{N}']+/gu;

function words(text: string): string[] {
  return (text.toLowerCase().replace(/[’]/g, "'").match(WORD) ?? []).filter(
    Boolean
  );
}

/** Short words that count as an interruption on their own. */
const STOP_WORDS = new Set([
  "stop",
  "wait",
  "no",
  "hold",
  "cancel",
  "enough",
  "pause",
  "sorry",
]);

/** Words the user said that aren't in what Sarah is saying. */
export function userWordsOver(transcript: string, spoken: string): string[] {
  const echo = new Set(words(spoken));
  return words(transcript).filter((word) => !echo.has(word));
}

/** The user is talking over Sarah: two of their own words, or one stop word. */
export function isBargeIn(transcript: string, spoken: string): boolean {
  const own = userWordsOver(transcript, spoken);
  return own.length >= 2 || own.some((word) => STOP_WORDS.has(word));
}

/**
 * The request without Sarah's leaked words at the start ("…next week. Book
 * it for Monday" → "Book it for Monday").
 */
export function stripEcho(transcript: string, spoken: string): string {
  const echo = new Set(words(spoken));
  const tokens = transcript.trim().split(/\s+/).filter(Boolean);
  let start = 0;
  while (start < tokens.length) {
    const token = words(tokens[start]);
    if (token.length === 0 || !token.every((word) => echo.has(word))) break;
    start += 1;
  }
  return tokens.slice(start).join(" ");
}
