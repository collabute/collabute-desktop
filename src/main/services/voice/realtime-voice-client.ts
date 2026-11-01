import {
  FLOW_LIVE_DEFAULT_MODEL,
  readRealtimeVoiceToken,
  readRealtimeVoiceUsage,
  type FlowLiveConfig,
  type FlowLiveTokenResult,
  type RealtimeVoiceUsageResult,
} from "../../../shared/flow-live";
import type { VoiceAgentAuth } from "./voice-agent-client";

/**
 * Flow Live's HTTP calls. Free of Electron so they can be tested: the caller
 * passes Electron's net.fetch (see ./flow-live).
 */
export type RealtimeFetch = (
  url: string,
  init: RequestInit
) => Promise<Response>;

const AI_GATEWAY = "https://ai-gateway.vercel.sh";

async function postAsUser(
  auth: VoiceAgentAuth,
  fetch: RealtimeFetch,
  path: string,
  body: unknown,
  timeoutMs: number
): Promise<Response> {
  const token = await auth.getAccessToken();
  if (!token) throw new Error("Not signed in");
  return fetch(`${auth.getApiUrl().replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function failure(error: unknown): FlowLiveTokenResult {
  return {
    ok: false,
    gate: null,
    reason: error instanceof Error ? error.message : String(error),
  };
}

/**
 * The token for one realtime session, from wherever this build gets it: the
 * gateway (always, when packaged) or, in a dev build that asked, a local AI
 * Gateway key. Never throws.
 */
export function fetchFlowLiveToken(input: {
  config: FlowLiveConfig;
  auth: VoiceAgentAuth;
  fetch: RealtimeFetch;
  env: Record<string, string | undefined>;
  sessionId: string;
}): Promise<FlowLiveTokenResult> {
  if (input.config.tokenSource === "local-key") {
    return mintLocalFlowLiveToken(input);
  }
  return requestRealtimeVoiceToken(input);
}

/**
 * POST /api/ai/realtime-voice-token: the gateway checks the plan and Obvee
 * minutes, picks the model and voice, and returns a short-lived token. A
 * billing gate (402/403) keeps its code.
 */
export async function requestRealtimeVoiceToken(input: {
  auth: VoiceAgentAuth;
  fetch: RealtimeFetch;
  sessionId: string;
}): Promise<FlowLiveTokenResult> {
  try {
    const response = await postAsUser(
      input.auth,
      input.fetch,
      "/api/ai/realtime-voice-token",
      {},
      6_000
    );
    return readRealtimeVoiceToken({
      ok: response.ok,
      status: response.status,
      body: await response.json().catch(() => null),
      fallbackSessionId: input.sessionId,
    });
  } catch (error) {
    return failure(error);
  }
}

/** POST /api/ai/realtime-voice-usage: seconds of an open session (0..60). */
export async function reportRealtimeVoiceUsage(input: {
  auth: VoiceAgentAuth;
  fetch: RealtimeFetch;
  sessionId: string;
  /** Report number in this session; the gateway bills each (sessionId, seq) once. */
  seq: number;
  seconds: number;
}): Promise<RealtimeVoiceUsageResult> {
  try {
    const response = await postAsUser(
      input.auth,
      input.fetch,
      "/api/ai/realtime-voice-usage",
      {
        sessionId: input.sessionId,
        seq: Math.max(0, Math.floor(input.seq)),
        seconds: Math.min(60, Math.max(0, Math.round(input.seconds))),
      },
      8_000
    );
    return readRealtimeVoiceUsage({
      ok: response.ok,
      status: response.status,
      body: await response.json().catch(() => null),
    });
  } catch {
    return { ok: false };
  }
}

/** Dev only: a client secret minted with AI_GATEWAY_API_KEY from the env. */
async function mintLocalFlowLiveToken(input: {
  fetch: RealtimeFetch;
  env: Record<string, string | undefined>;
  sessionId: string;
}): Promise<FlowLiveTokenResult> {
  const apiKey = input.env.AI_GATEWAY_API_KEY;
  if (!apiKey) {
    return { ok: false, gate: null, reason: "No local AI Gateway key" };
  }
  const model = input.env.COLLABUTE_FLOW_LIVE_MODEL || FLOW_LIVE_DEFAULT_MODEL;
  try {
    const response = await input.fetch(
      `${AI_GATEWAY}/v1/realtime/client-secrets`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "ai-gateway-protocol-version": "0.0.1",
          "ai-gateway-auth-method": "api-key",
        },
        body: JSON.stringify({ model, expiresIn: 120 }),
        signal: AbortSignal.timeout(6_000),
      }
    );
    if (!response.ok) {
      return failure(`Flow Live token failed (${response.status})`);
    }
    const body = (await response.json()) as { token?: unknown };
    if (typeof body.token !== "string")
      return failure("Flow Live token missing");
    const url = new URL(
      `${AI_GATEWAY.replace("https:", "wss:")}/v4/ai/realtime-model`
    );
    url.searchParams.set("ai-model-id", model);
    return {
      ok: true,
      token: {
        token: body.token,
        url: url.toString(),
        model,
        voice: input.env.COLLABUTE_FLOW_LIVE_VOICE ?? "",
        sessionId: input.sessionId,
      },
    };
  } catch (error) {
    return failure(error);
  }
}
