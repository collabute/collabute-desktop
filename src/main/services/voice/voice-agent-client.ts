import { net } from "electron";
import { deviceTimeZone, TIME_ZONE_HEADER } from "../../../shared/lib/device-time-zone";
import {
  confirmOutcome,
  parseSseEvents,
  type ConfirmOutcome,
  type VoiceTurnContext,
  type VoiceTurnEvent,
} from "../../../shared/voice-agent";
import {
  GatewayRequestError,
  readGatewayErrorInfo,
  readGatewayErrorMessage,
} from "../../../shared/lib/gateway-error";

export interface VoiceAgentAuth {
  getApiUrl: () => string;
  getAccessToken: () => Promise<string | null>;
}

async function authorizedFetch(
  auth: VoiceAgentAuth,
  path: string,
  body: unknown,
  signal?: AbortSignal,
  accept = "application/json"
): Promise<Response> {
  const token = await auth.getAccessToken();
  if (!token) throw new Error("Not signed in");
  // Chromium's stack keeps the connection open between calls (HTTP/2, long
  // idle timeout). Node's fetch dropped it after ~4s, and a fresh TLS
  // connection to the API costs ~0.5s from a laptop.
  return net.fetch(`${apiBase(auth)}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: accept,
      ...timeZoneHeader(),
    },
    // The Mac's time zone, so "9 pm" means 9 pm where the user is.
    body: JSON.stringify(withTimeZone(body)),
    signal,
  });
}

function timeZoneHeader(): Record<string, string> {
  const zone = deviceTimeZone();
  return zone ? { [TIME_ZONE_HEADER]: zone } : {};
}

function withTimeZone(body: unknown): unknown {
  const zone = deviceTimeZone();
  if (!zone || !body || typeof body !== "object" || Array.isArray(body)) return body;
  return { timezone: zone, ...(body as Record<string, unknown>) };
}

function apiBase(auth: VoiceAgentAuth): string {
  return auth.getApiUrl().replace(/\/$/, "");
}

/**
 * Opens the connection to the API while the user is still talking, so the
 * turn and its spoken reply don't wait on a TCP and TLS handshake.
 */
export function warmVoiceConnection(auth: VoiceAgentAuth): void {
  void net
    .fetch(`${apiBase(auth)}/healthz`, { method: "GET", cache: "no-store" })
    .then((response) => response.body?.cancel())
    .catch(() => {
      // Only a warm-up; the real request reports any problem.
    });
}

/**
 * The error a failed voice turn throws. Billing gates (402
 * OBVEE_MINUTES_EXHAUSTED, 403 PLAN_REQUIRED_PRO) keep the gateway's code.
 */
async function voiceTurnFailure(response: Response): Promise<Error> {
  const fallback = `Voice turn failed (${response.status})`;
  if (response.status !== 402 && response.status !== 403) {
    return new Error(fallback);
  }
  const body: unknown = await response.json().catch(() => null);
  const info = readGatewayErrorInfo(body, response.status);
  if (!info) return new Error(fallback);
  return new GatewayRequestError(
    readGatewayErrorMessage(body) ?? fallback,
    info
  );
}

/** One spoken turn with the agent: POST /api/chat/voice-turn, read as SSE. */
export async function* runVoiceTurn(
  auth: VoiceAgentAuth,
  input: {
    transcript: string;
    conversationId?: string;
    context?: VoiceTurnContext;
    /**
     * Length of the user's spoken audio for this turn; Obvee minutes are
     * metered from it. 0 for turns with no new audio (retries, Flow Live).
     */
    audioDurationMs: number;
    /** This app can draw surfaces; without it the server sends none. */
    surfaces?: boolean;
  },
  signal?: AbortSignal
): AsyncGenerator<VoiceTurnEvent> {
  const response = await authorizedFetch(
    auth,
    "/api/chat/voice-turn",
    {
      ...input,
      audioDurationMs: Math.max(0, Math.round(input.audioDurationMs)),
    },
    signal,
    "text/event-stream"
  );
  if (!response.ok || !response.body) {
    throw await voiceTurnFailure(response);
  }

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parsed = parseSseEvents<VoiceTurnEvent>(buffer);
    buffer = parsed.rest;
    for (const event of parsed.events) yield event;
  }
  const tail = parseSseEvents<VoiceTurnEvent>(`${buffer}\n\n`);
  for (const event of tail.events) yield event;
}

/**
 * Speaks text in Sarah's voice: POST /api/ai/tts streams raw PCM
 * (s16le, mono, 24 kHz), handed to onChunk as it arrives.
 */
export async function streamSpeech(
  auth: VoiceAgentAuth,
  text: string,
  onChunk: (chunk: Uint8Array) => void,
  signal?: AbortSignal
): Promise<void> {
  const response = await authorizedFetch(
    auth,
    "/api/ai/tts",
    { text: text.slice(0, 600) },
    signal,
    "application/octet-stream"
  );
  if (!response.ok || !response.body) {
    throw new Error(`Speech failed (${response.status})`);
  }
  const reader = response.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value?.byteLength) onChunk(value);
  }
}

/**
 * Reads a natural spoken answer to a yes/no Flow asked ("yeah, cancel them
 * all, they're old"). null when it's something else, or the check failed.
 */
export async function classifyVoiceDecision(
  auth: VoiceAgentAuth,
  question: string,
  transcript: string
): Promise<"yes" | "no" | null> {
  try {
    const response = await authorizedFetch(
      auth,
      "/api/chat/voice-decision",
      {
        question: question.slice(0, 600),
        transcript: transcript.slice(0, 1_000),
      },
      AbortSignal.timeout(4_000)
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { answer?: unknown };
    return body.answer === "yes" || body.answer === "no" ? body.answer : null;
  } catch {
    return null;
  }
}

/** Answers a prepared action (send, book, create) the agent asked about. */
export async function confirmPendingAction(
  auth: VoiceAgentAuth,
  pendingId: string,
  confirmed: boolean
): Promise<ConfirmOutcome> {
  const response = await authorizedFetch(auth, "/api/chat/confirm-action", {
    pendingId,
    confirmed,
  });
  if (!response.ok) {
    throw new Error(`Confirmation failed (${response.status})`);
  }
  return confirmOutcome(await response.json().catch(() => null), confirmed);
}
