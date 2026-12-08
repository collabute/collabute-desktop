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
  /** A surface to draw. Checked on arrival; a bad one falls back to the reply. */
  | { type: "ui"; surface: unknown }
  /**
   * The agent's written answer, as soon as it's in, when nothing waits on the
   * user. Comes before `reply` (newer servers only); live sessions speak it.
   */
  | { type: "answer"; conversationId: string; text: string }
  | {
      type: "reply";
      conversationId: string;
      spoken: string;
      title: string;
      detail: string;
      text: string;
      /**
       * Something waits on a yes. A Mac action (`mac_action`) brings what it
       * does (`title`) and what it would type, run or paste (`preview`).
       */
      confirmation: {
        pendingId: string;
        kind: string;
        title?: string;
        preview?: string;
      } | null;
      /** Older servers don't send it. */
      connect?: VoiceConnectPrompt | null;
    }
  | { type: "error"; error: string };

/**
 * How a confirmed action really ended. A 2xx only means the server answered:
 * the action itself can have failed, or be unknown, which is different. After
 * "uncertain" the user must check rather than retry, or it could happen twice.
 */
export type ConfirmOutcome = "done" | "failed" | "uncertain" | "leftToUser";

/**
 * Reads the body of POST /api/chat/confirm-action. After a yes, only a clear
 * success is "done": another request still running, or an answer that can't
 * be read, is "uncertain", and a cancelled action "failed". After a no, those
 * all mean nothing happened, as asked.
 */
export function confirmOutcome(
  body: unknown,
  confirmed = true
): ConfirmOutcome {
  if (!body || typeof body !== "object") {
    return confirmed ? "uncertain" : "done";
  }
  const result = body as Record<string, unknown>;
  const continuation =
    result.continuation && typeof result.continuation === "object"
      ? (result.continuation as Record<string, unknown>)
      : {};
  if (
    result.outcomeUncertain === true ||
    continuation.outcomeUncertain === true
  ) {
    return "uncertain";
  }
  const inProgress =
    continuation.state === "in_progress" ||
    result.type === "confirmation_in_progress";
  if (inProgress) return confirmed ? "uncertain" : "done";
  // Flow won't press Gmail's Send for an email it couldn't show: the user
  // presses it. Saying yes again won't change that.
  if (confirmed && result.sendLeftToUser === true) return "leftToUser";
  if (continuation.state === "cancelled") return confirmed ? "failed" : "done";
  const failed =
    continuation.state === "failed" ||
    result.success === false ||
    result.disabled === true ||
    (typeof result.error === "string" && result.error.length > 0);
  if (failed) return "failed";
  if (!confirmed) return "done";
  // After a yes, only a stated success counts. The server always sends a
  // state; anything else can't be called done.
  return continuation.state === "succeeded" || result.success === true
    ? "done"
    : "uncertain";
}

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

/**
 * "Cloud" when the user means the Claude app. Only applied while an app
 * called Claude is open, and never to iCloud, Google Cloud, "the cloud" or
 * cloud storage and the like.
 */
const CLAUDE_FIXES: Array<[RegExp, string]> = [
  [/\bcloud(?=\s+(?:app|desktop|code)\b)/gi, "Claude"],
  [
    /(?<!\b(?:google|amazon|aws|microsoft|oracle|ibm|private|public|hybrid|the|a|to|in|on|from|my|our|your|their|sound|point|icloud)\s+)\bcloud(?!\s+(?:storage|drive|run|functions?|console|computing|provider|services?|server|platform|flare|front|formation|kit|watch|sync|backups?|account|credits|bill|billing|costs?|native|based|apps)\b)\b/gi,
    "Claude",
  ],
];

export interface SpokenNameContext {
  /** Names of the apps open on the computer right now. */
  runningApps?: readonly string[];
}

export function fixSpokenNames(
  transcript: string,
  context: SpokenNameContext = {}
): string {
  const fixed = NAME_FIXES.reduce(
    (text, [pattern, name]) => text.replace(pattern, name),
    transcript
  );
  const claudeOpen = (context.runningApps ?? []).some(
    (name) => name.trim().toLowerCase() === "claude"
  );
  if (!claudeOpen) return fixed;
  return CLAUDE_FIXES.reduce(
    (text, [pattern, name]) => text.replace(pattern, name),
    fixed
  );
}

/** Billing gates a voice turn can hit (personal_v2), and dictation's PAST_DUE. */
export type VoicePaywallReason =
  | "PAST_DUE"
  | "OBVEE_MINUTES_EXHAUSTED"
  | "PLAN_REQUIRED_PRO";

/**
 * The billing gate a failed voice turn hit, from the gateway's error code:
 * 402 OBVEE_MINUTES_EXHAUSTED, 402 PAST_DUE or 403 PLAN_REQUIRED_PRO.
 */
export function getVoiceTurnGate(
  code: string | undefined
): VoicePaywallReason | null {
  return code === "OBVEE_MINUTES_EXHAUSTED" ||
    code === "PLAN_REQUIRED_PRO" ||
    code === "PAST_DUE"
    ? code
    : null;
}

/**
 * Length of the user's spoken audio for a turn, in whole milliseconds:
 * first to last sound that read as speech, else the whole listen. Clamped
 * to [0, maxMs].
 */
export function spokenAudioDurationMs(input: {
  listenStartedAt: number;
  firstSpeechAt: number;
  lastSpeechAt: number;
  endedAt: number;
  maxMs: number;
}): number {
  const { listenStartedAt, firstSpeechAt, lastSpeechAt, endedAt, maxMs } =
    input;
  const span =
    firstSpeechAt > 0 && lastSpeechAt >= firstSpeechAt
      ? lastSpeechAt - firstSpeechAt
      : listenStartedAt > 0
        ? endedAt - listenStartedAt
        : 0;
  return Math.min(Math.max(0, Math.round(span)), Math.max(0, maxMs));
}
