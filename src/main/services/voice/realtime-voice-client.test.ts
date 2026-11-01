import { beforeEach, describe, expect, it } from "bun:test";
import { flowLiveConfig } from "../../../shared/flow-live";
import {
  fetchFlowLiveToken,
  reportRealtimeVoiceUsage,
  type RealtimeFetch,
} from "./realtime-voice-client";

type FetchCall = { url: string; init: RequestInit };
const calls: FetchCall[] = [];
let respond: (call: FetchCall) => Promise<Response>;
const fetch: RealtimeFetch = async (url, init) => {
  const call = { url, init };
  calls.push(call);
  return respond(call);
};

const auth = {
  getApiUrl: () => "https://api.collabute.ai/",
  getAccessToken: async (): Promise<string | null> => "user-token",
};

/** Token for a build: packaged or dev, with the given env. */
function token(
  isPackaged: boolean,
  env: Record<string, string> = {},
  user = auth
) {
  return fetchFlowLiveToken({
    config: flowLiveConfig({ isPackaged, env }),
    auth: user,
    fetch,
    env,
    sessionId: "local-session",
  });
}

beforeEach(() => {
  calls.length = 0;
  respond = async () => Response.json({});
});

describe("fetchFlowLiveToken", () => {
  it("asks the gateway for the session, signed in as the user", async () => {
    respond = async () =>
      Response.json({
        token: "secret",
        url: "wss://ai-gateway.vercel.sh/v4/ai/realtime-model?ai-model-id=m",
        model: "spacexai/grok-voice-3.0",
        voice: "eve",
        expiresAt: "2026-11-01T10:02:00.000Z",
        sessionId: "rv_1",
      });
    const result = await token(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      "https://api.collabute.ai/api/ai/realtime-voice-token"
    );
    expect(calls[0].init.method).toBe("POST");
    expect(
      (calls[0].init.headers as Record<string, string>).Authorization
    ).toBe("Bearer user-token");
    expect(result).toEqual({
      ok: true,
      token: {
        token: "secret",
        url: "wss://ai-gateway.vercel.sh/v4/ai/realtime-model?ai-model-id=m",
        model: "spacexai/grok-voice-3.0",
        voice: "eve",
        expiresAt: "2026-11-01T10:02:00.000Z",
        sessionId: "rv_1",
      },
    });
  });

  it("never uses the local key in a packaged build", async () => {
    await token(true, {
      COLLABUTE_FLOW_LIVE_TOKEN: "local",
      AI_GATEWAY_API_KEY: "local-key",
    });
    expect(calls[0].url).toBe(
      "https://api.collabute.ai/api/ai/realtime-voice-token"
    );
  });

  it("asks the gateway in a dev build by default", async () => {
    await token(false, {
      COLLABUTE_FLOW_LIVE: "1",
      AI_GATEWAY_API_KEY: "local-key",
    });
    expect(calls[0].url).toContain("/api/ai/realtime-voice-token");
  });

  it("mints with the local key only in a dev build that asks for it", async () => {
    respond = async () => Response.json({ token: "dev-secret" });
    const result = await token(false, {
      COLLABUTE_FLOW_LIVE: "1",
      COLLABUTE_FLOW_LIVE_TOKEN: "local",
      AI_GATEWAY_API_KEY: "local-key",
    });
    expect(calls[0].url).toBe(
      "https://ai-gateway.vercel.sh/v1/realtime/client-secrets"
    );
    expect(
      (calls[0].init.headers as Record<string, string>).Authorization
    ).toBe("Bearer local-key");
    expect(result).toMatchObject({
      ok: true,
      token: {
        token: "dev-secret",
        model: "spacexai/grok-voice-3.0",
        url: "wss://ai-gateway.vercel.sh/v4/ai/realtime-model?ai-model-id=spacexai%2Fgrok-voice-3.0",
        sessionId: "local-session",
      },
    });
  });

  it.each([
    [402, "OBVEE_MINUTES_EXHAUSTED"],
    [402, "PAST_DUE"],
    [403, "PLAN_REQUIRED_PRO"],
  ] as const)("keeps the gate of a %i %s", async (status, code) => {
    respond = async () => Response.json({ code, message: "No" }, { status });
    expect(await token(true)).toMatchObject({ ok: false, gate: code });
  });

  it("fails without a gate when the gateway is down or unreachable", async () => {
    respond = async () => new Response("Bad gateway", { status: 502 });
    expect(await token(true)).toMatchObject({ ok: false, gate: null });
    respond = async () => new Response("Not found", { status: 404 });
    expect(await token(true)).toMatchObject({ ok: false, gate: null });
    respond = async () => {
      throw new Error("net::ERR_INTERNET_DISCONNECTED");
    };
    expect(await token(true)).toEqual({
      ok: false,
      gate: null,
      reason: "net::ERR_INTERNET_DISCONNECTED",
    });
  });

  it("fails without a gate, and without a request, when signed out", async () => {
    const result = await token(
      true,
      {},
      {
        ...auth,
        getAccessToken: async () => null,
      }
    );
    expect(result).toMatchObject({ ok: false, gate: null });
    expect(calls).toHaveLength(0);
  });
});

describe("reportRealtimeVoiceUsage", () => {
  const report = (seconds: number) =>
    reportRealtimeVoiceUsage({ auth, fetch, sessionId: "rv_1", seq: 0, seconds });

  it("posts the session and its seconds, clamped to 0..60", async () => {
    respond = async () => Response.json({ remainingSeconds: 300 });
    expect(await report(30)).toMatchObject({ ok: true, exhausted: false });
    await report(95.4);
    await report(-2);
    expect(new Set(calls.map((call) => call.url))).toEqual(
      new Set(["https://api.collabute.ai/api/ai/realtime-voice-usage"])
    );
    expect(calls.map((call) => JSON.parse(String(call.init.body)))).toEqual([
      { sessionId: "rv_1", seq: 0, seconds: 30 },
      { sessionId: "rv_1", seq: 0, seconds: 60 },
      { sessionId: "rv_1", seq: 0, seconds: 0 },
    ]);
  });

  it("says when no seconds remain", async () => {
    respond = async () => Response.json({ remainingSeconds: 0 });
    expect(await report(30)).toEqual({
      ok: true,
      exhausted: true,
      gate: "OBVEE_MINUTES_EXHAUSTED",
      remainingSeconds: 0,
    });
    respond = async () =>
      Response.json({ code: "OBVEE_MINUTES_EXHAUSTED" }, { status: 402 });
    expect(await report(30)).toMatchObject({ exhausted: true });
  });

  it("never throws on a network error", async () => {
    respond = async () => {
      throw new Error("offline");
    };
    expect(await report(30)).toEqual({ ok: false });
  });
});
