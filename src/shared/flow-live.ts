import { readGatewayErrorInfo } from "./lib/gateway-error";
import { getVoiceTurnGate, type VoicePaywallReason } from "./voice-agent";

/**
 * Flow Live: a speech-to-speech model holds Obvee's conversation (listening,
 * talking, being interrupted) and hands real work to Flow's own agent through
 * one tool. The model only speaks; Flow still does the work.
 *
 * The session token comes from the gateway (POST /api/ai/realtime-voice-token),
 * which picks the model and voice and only hands out Zero Data Retention
 * providers. Usage is metered back to it while the session is open.
 */

/**
 * Dev-only fallback model, for the local AI Gateway key path. Production
 * uses whatever model the gateway's token names. Our gateway team requires
 * Zero Data Retention: Grok Voice qualifies, while Gemini 3.8 Live (no ZDR
 * provider) and GPT-Live-1 (retains data) are refused.
 */
export const FLOW_LIVE_DEFAULT_MODEL = "spacexai/grok-voice-3.0";
/** Mic audio sent to the model: PCM16 mono. */
export const FLOW_LIVE_INPUT_RATE = 16_000;
/** Model audio played back: PCM16 mono. */
export const FLOW_LIVE_OUTPUT_RATE = 24_000;

/** An open realtime session is metered every this often. */
export const FLOW_LIVE_METER_INTERVAL_MS = 30_000;
/** The most seconds one usage report may carry. */
export const FLOW_LIVE_METER_MAX_SECONDS = 60;

export interface FlowLiveToken {
  token: string;
  /** The realtime WebSocket to open with the token. */
  url: string;
  model: string;
  /** The voice to speak in; "" for the model's own default. */
  voice: string;
  /** Names this session in usage reports. */
  sessionId: string;
  expiresAt?: string;
}

export type FlowLiveTokenSource = "gateway" | "local-key";

export interface FlowLiveConfig {
  enabled: boolean;
  tokenSource: FlowLiveTokenSource;
}

const OFF_VALUES = new Set(["0", "false", "off", "no"]);

/**
 * Whether double-tap ⌘ talks through Flow Live, and where its token comes
 * from. On by default in packaged builds; dev builds opt in with
 * COLLABUTE_FLOW_LIVE=1 (`bun run dev:prod` sets it). COLLABUTE_FLOW_LIVE=0
 * turns it off anywhere. A dev build may mint tokens with a local AI Gateway
 * key (COLLABUTE_FLOW_LIVE_TOKEN=local plus AI_GATEWAY_API_KEY); a packaged
 * build only ever asks the gateway.
 */
export function flowLiveConfig(input: {
  isPackaged: boolean;
  env: Record<string, string | undefined>;
}): FlowLiveConfig {
  const flag = input.env.COLLABUTE_FLOW_LIVE?.trim().toLowerCase();
  const off = flag !== undefined && OFF_VALUES.has(flag);
  if (input.isPackaged) {
    return { enabled: !off, tokenSource: "gateway" };
  }
  const localKey =
    input.env.COLLABUTE_FLOW_LIVE_TOKEN === "local" &&
    Boolean(input.env.AI_GATEWAY_API_KEY);
  return {
    enabled: flag === "1" || flag === "true" || flag === "on",
    tokenSource: localKey ? "local-key" : "gateway",
  };
}

export type FlowLiveTokenResult =
  | { ok: true; token: FlowLiveToken }
  | {
      ok: false;
      /** A billing gate: the paywall opens and Obvee says why. */
      gate: VoicePaywallReason | null;
      reason: string;
    };

/** Realtime hosts the app's CSP lets the voice window open a socket to. */
const REALTIME_HOSTS = [
  /^ai-gateway\.vercel\.sh$/,
  /(^|\.)collabute\.ai$/,
  /(^|\.)collabute\.com$/,
];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** A realtime URL the voice window may connect to (wss, or ws on localhost). */
export function isAllowedRealtimeUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (LOCAL_HOSTS.has(url.hostname)) {
    return url.protocol === "wss:" || url.protocol === "ws:";
  }
  return (
    url.protocol === "wss:" &&
    REALTIME_HOSTS.some((host) => host.test(url.hostname))
  );
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Reads POST /api/ai/realtime-voice-token: `{ token, url, model, voice,
 * expiresAt, sessionId? }`, or an error whose code may be a billing gate
 * (402 OBVEE_MINUTES_EXHAUSTED / PAST_DUE, 403 PLAN_REQUIRED_PRO).
 */
export function readRealtimeVoiceToken(input: {
  ok: boolean;
  status: number;
  body: unknown;
  /** Used when the gateway doesn't name the session. */
  fallbackSessionId: string;
}): FlowLiveTokenResult {
  if (!input.ok) {
    const info = readGatewayErrorInfo(input.body, input.status);
    return {
      ok: false,
      gate: getVoiceTurnGate(info?.code),
      reason: `Realtime voice token failed (${input.status}${info ? ` ${info.code}` : ""})`,
    };
  }
  const body = asRecord(input.body);
  const token = readString(body.token);
  const url = readString(body.url);
  if (!token || !url) {
    return { ok: false, gate: null, reason: "Realtime voice token missing" };
  }
  if (!isAllowedRealtimeUrl(url)) {
    return { ok: false, gate: null, reason: "Realtime voice URL not allowed" };
  }
  const expiresAt = readString(body.expiresAt);
  return {
    ok: true,
    token: {
      token,
      url,
      model: readString(body.model),
      voice: readString(body.voice),
      sessionId: readString(body.sessionId) || input.fallbackSessionId,
      ...(expiresAt ? { expiresAt } : {}),
    },
  };
}

/**
 * What a double-tap does with the token answer: talk live, or fall back to
 * the text-reply path. A billing gate falls back to the paywall plus Obvee's
 * spoken line; any other failure (network, 5xx, a gateway without the
 * endpoint) to the text-reply conversation. Never silent.
 */
export type FlowLiveStart =
  | { kind: "live"; token: FlowLiveToken }
  | { kind: "paywall"; gate: VoicePaywallReason }
  | { kind: "text-replies"; reason: string };

export function flowLiveStart(result: FlowLiveTokenResult): FlowLiveStart {
  if (result.ok) return { kind: "live", token: result.token };
  if (result.gate) return { kind: "paywall", gate: result.gate };
  return { kind: "text-replies", reason: result.reason };
}

export type RealtimeVoiceUsageResult =
  /** Counted; `exhausted` when no Obvee seconds are left. */
  | {
      ok: true;
      exhausted: boolean;
      gate: VoicePaywallReason | null;
      remainingSeconds?: number;
    }
  /** Not counted (network or server error); try again next time. */
  | { ok: false };

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

/**
 * Reads POST /api/ai/realtime-voice-usage. No seconds left is any of:
 * `remainingSeconds <= 0`, `exhausted: true`, `allowed: false`, an `obvee`
 * balance at zero, or a billing-gate error (402/403).
 */
export function readRealtimeVoiceUsage(input: {
  ok: boolean;
  status: number;
  body: unknown;
}): RealtimeVoiceUsageResult {
  if (!input.ok) {
    const gate = getVoiceTurnGate(
      readGatewayErrorInfo(input.body, input.status)?.code
    );
    return gate ? { ok: true, exhausted: true, gate } : { ok: false };
  }
  const body = asRecord(input.body);
  const obvee = asRecord(body.obvee);
  const obveeLeft =
    readNumber(obvee.includedLeftSeconds) !== undefined ||
    readNumber(obvee.creditSeconds) !== undefined
      ? (readNumber(obvee.includedLeftSeconds) ?? 0) +
        (readNumber(obvee.creditSeconds) ?? 0)
      : undefined;
  const remainingSeconds =
    readNumber(body.remainingSeconds) ??
    readNumber(body.secondsRemaining) ??
    obveeLeft;
  const exhausted =
    body.exhausted === true ||
    body.allowed === false ||
    (remainingSeconds !== undefined && remainingSeconds <= 0);
  const gate = getVoiceTurnGate(readString(body.code) || undefined);
  return {
    ok: true,
    exhausted,
    gate: exhausted ? (gate ?? "OBVEE_MINUTES_EXHAUSTED") : null,
    ...(remainingSeconds !== undefined
      ? { remainingSeconds: Math.max(0, remainingSeconds) }
      : {}),
  };
}

/** What a live session reports back to main, for the notch. */
export type FlowLiveEvent =
  /** The realtime socket is open: the session is live (and metered). */
  | { type: "connected" }
  /** The user is talking (or it's their turn); what's been heard so far. */
  | {
      type: "listening";
      transcript: string;
      /** The line just heard, alone (transcript is everything since Flow last spoke). */
      line?: string;
      /** When that line started (ms): an approval counts only lines that start after the question ends. */
      startedAt?: number;
    }
  /** Flow is talking; what it has said so far in this reply. */
  | { type: "speaking"; text: string }
  /** The reply finished playing; the floor is the user's again. */
  | { type: "spoken" }
  | { type: "ended"; reason: "idle" | "goodbye" | "error" }
  | { type: "error"; message: string }
  /** Tuning detail for the dev terminal (interruption levels). */
  | { type: "debug"; message: string };

export type FlowLiveToolName =
  | "ask_flow"
  | "answer_flow"
  | "cancel_request"
  | "end_conversation";

export const FLOW_LIVE_TOOLS = [
  {
    type: "function" as const,
    name: "ask_flow",
    description:
      "Does anything that needs the user's own world or an action: their calendar, email, messages, tasks, documents, meetings, contacts, connected apps, files, reminders, background jobs, or work on the web. Returns `say` (the line to say) or `answer` (the full answer to tell briefly), or `error`.",
    parameters: {
      type: "object",
      properties: {
        request: {
          type: "string",
          description:
            "The user's request in full, in their own words and language, with any details from earlier in the conversation it depends on.",
        },
      },
      required: ["request"],
    },
  },
  {
    type: "function" as const,
    name: "answer_flow",
    description:
      "Passes on the user's yes or no when ask_flow said it needs one (send this email? book it? connect an app?). Only after the user has actually answered.",
    parameters: {
      type: "object",
      properties: {
        approve: {
          type: "boolean",
          description: "true when the user said yes, false for no.",
        },
      },
      required: ["approve"],
    },
  },
  {
    type: "function" as const,
    name: "cancel_request",
    description:
      "Stops the request ask_flow is still working on. Use when, while you wait on it, the user says never mind, stop, cancel that, or asks for something else instead.",
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function" as const,
    name: "end_conversation",
    description:
      "Ends the voice conversation, after you've said a short goodbye. Use when the user says bye, thanks that's all, or that they're done.",
    parameters: { type: "object", properties: {} },
  },
];

export function flowLiveInstructions(input: {
  /** The app's language in English ("Persian (Farsi)"). */
  appLanguage: string;
  /** Local time, so "tomorrow" and greetings are right. */
  now: string;
  /** What's on screen, when known. */
  context?: string;
}): string {
  return [
    "You are Obvee, the voice of Collabute: a warm, quick personal assistant for work. You talk with the user out loud. If they ask your name, you're Obvee.",
    "",
    "How you talk:",
    "- Like a person on a call: short, natural sentences with contractions. A small \"mm\", \"okay\" or \"hmm\" to start is fine. Never robotic openers like \"Certainly!\" or \"As an AI\".",
    "- One to three sentences unless they ask for more. No lists, no markdown, never read out URLs or IDs.",
    `- Speak the language the user speaks, and switch when they switch. If you can't tell, use ${input.appLanguage}.`,
    "",
    "How you work:",
    "- Anything about the user's own world or that does something (calendar, email, messages, tasks, docs, meetings, contacts, apps, files, reminders, jobs, the web) goes through ask_flow. Never guess or invent their data.",
    "- Before calling ask_flow, say a very short filler in their language (\"Mm, let me check.\"), then call it. Don't talk again until it answers, unless the user speaks to you.",
    "- If they say never mind, stop or cancel while ask_flow works, call cancel_request first, then any new request they made, then say it's stopped.",
    "- When ask_flow gives `say`, say that line almost word for word (translated if they're speaking another language). When it gives `answer`, tell the result in one to three short sentences. Either way keep names, numbers, dates and times exactly as given, and don't add facts it didn't give.",
    "- If ask_flow says it needs a yes or no (sending a message, posting, booking…), ask exactly that. When they answer, call answer_flow with their answer. A yes or no always goes to answer_flow, never into a new ask_flow request. Never decide for them.",
    "- Never say something was sent, posted, booked, done or prepared unless ask_flow or answer_flow said so. If it didn't happen, say what's missing.",
    "- Small talk and general questions you can answer yourself, briefly.",
    "- When they say bye or that they're done, say a short goodbye and call end_conversation.",
    "",
    `It is ${input.now}.`,
    input.context ? `On their screen: ${input.context}` : "",
  ]
    .filter((line, index, lines) => line || lines[index - 1])
    .join("\n")
    .trim();
}

/** The model's tool output: JSON the model reads. */
export function flowLiveToolOutput(value: Record<string, unknown>): string {
  return JSON.stringify(value);
}

/** Last part of what Flow says, for the notch card (it shows ~2 lines). */
export function spokenTail(text: string, max = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(clean.length - max);
  const space = cut.indexOf(" ");
  return `…${space > 0 ? cut.slice(space + 1) : cut}`;
}
