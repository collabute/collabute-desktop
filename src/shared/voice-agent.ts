/** An integration a request needs that isn't connected yet. */
export interface VoiceConnectPrompt {
  /** e.g. "linear", "google_calendar". */
  provider: string;
  name: string;
  /** "connect" | "reconnect" work from the notch; anything else needs Settings. */
  action: string;
  reason: string;
  options: Array<{ provider: string; name: string }>;
}

/** Events from POST /api/chat/voice-turn (mirrors meeting-service voice-turn.helpers). */
export type VoiceTurnEvent =
  | { type: "conversation"; conversationId: string }
  | { type: "status"; text: string }
  /** A short line to say while the agent works ("Checking your calendar."). */
  | { type: "say"; text: string }
  | {
      type: "reply";
      conversationId: string;
      spoken: string;
      title: string;
      detail: string;
      text: string;
      confirmation: { pendingId: string; kind: string } | null;
      /** Older servers don't send it. */
      connect?: VoiceConnectPrompt | null;
    }
  | { type: "error"; error: string };

/** True when the notch can run the sign-in itself. */
export function canConnectFromNotch(prompt: VoiceConnectPrompt): boolean {
  return prompt.action === "connect" || prompt.action === "reconnect";
}

/** Screen context sent with a turn. Reference data for the agent, never instructions. */
export interface VoiceTurnContext {
  appName?: string;
  windowTitle?: string;
  url?: string;
  selectedText?: string;
}

/**
 * Splits buffered SSE text into complete `data:` events and the unfinished
 * remainder. Comment lines (": keepalive") and malformed JSON are skipped.
 */
export function parseSseEvents<T>(buffer: string): {
  events: T[];
  rest: string;
} {
  const blocks = buffer.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? "";
  const events: T[] = [];
  for (const block of blocks) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) continue;
    try {
      events.push(JSON.parse(data) as T);
    } catch {
      // A malformed event shouldn't end the turn.
    }
  }
  return { events, rest };
}

const YES = new Set([
  "yes",
  "yeah",
  "yep",
  "yup",
  "sure",
  "ok",
  "okay",
  "do it",
  "go ahead",
  "send it",
  "confirm",
  "yes please",
  "please do",
  "go for it",
  "sounds good",
  "yes send it",
  "yeah send it",
  "yes do it",
  "yeah do it",
  "ok do it",
  "okay do it",
  "yes go ahead",
  "yeah go ahead",
]);
const NO = new Set([
  "no",
  "nope",
  "nah",
  "cancel",
  "stop",
  "don't",
  "dont",
  "no thanks",
  "never mind",
  "nevermind",
  "not now",
  "hold on",
  "wait",
]);

/**
 * Reads a short spoken answer to "Should I …?". Only a short, clear phrase
 * counts; anything longer is a new request, never an approval.
 */
export function classifyConfirmation(transcript: string): "yes" | "no" | null {
  const text = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || text.split(" ").length > 4) return null;
  if (YES.has(text)) return "yes";
  if (NO.has(text)) return "no";
  return null;
}

/** Sounds that carry no request on their own. */
const FILLERS = new Set(["uh", "um", "umm", "er", "erm", "hmm", "mm", "mhm", "ah", "oh"]);
/** One-word turns that still mean something without a question pending. */
const ONE_WORD_REQUESTS = new Set(["hi", "hello", "hey", "help", "flow"]);

/**
 * A turn with nothing to act on: a filler, a stray word the mic caught
 * ("are", "Ja"), or a lone "okay" after an answer. Only counts when nothing
 * waits on a yes or no; then a one-word answer matters.
 */
export function isStrayTurn(transcript: string): boolean {
  const words = (transcript.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).filter(
    (word) => !FILLERS.has(word)
  );
  if (words.length === 0) return true;
  return words.length === 1 && !ONE_WORD_REQUESTS.has(words[0]);
}

/** Names the speech model keeps getting wrong ("Flo", "Colibute"). */
const NAME_FIXES: Array<[RegExp, string]> = [
  [/\bflo\b(?!-)/gi, "Flow"],
  [/\bcoll?[aeiou]?[bp]+[aeiou]?(?:ute|uit|yute|ut)\b/gi, "Collabute"],
  [/\bcollab ute\b/gi, "Collabute"],
];

export function fixSpokenNames(transcript: string): string {
  return NAME_FIXES.reduce(
    (text, [pattern, name]) => text.replace(pattern, name),
    transcript
  );
}
