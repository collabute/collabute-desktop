import { describe, expect, it } from "bun:test";
import {
  FLOW_LIVE_TOOLS,
  flowLiveConfig,
  flowLiveInstructions,
  flowLiveStart,
  isAllowedRealtimeUrl,
  readRealtimeVoiceToken,
  readRealtimeVoiceUsage,
  spokenTail,
} from "./flow-live";

describe("flowLiveInstructions", () => {
  it("names the fallback language and the time", () => {
    const text = flowLiveInstructions({ appLanguage: "Persian (Farsi)", now: "Friday 3pm" });
    expect(text).toContain("use Persian (Farsi)");
    expect(text).toContain("It is Friday 3pm.");
    expect(text).not.toContain("\n\n\n");
  });
});

describe("FLOW_LIVE_TOOLS", () => {
  it("offers ask_flow, answer_flow, cancel_request and end_conversation", () => {
    expect(FLOW_LIVE_TOOLS.map((tool) => tool.name)).toEqual([
      "ask_flow",
      "answer_flow",
      "cancel_request",
      "end_conversation",
    ]);
  });
});

describe("spokenTail", () => {
  it("keeps short text whole", () => {
    expect(spokenTail("You have three meetings.")).toBe("You have three meetings.");
  });

  it("keeps the end of long text from a word boundary", () => {
    const tail = spokenTail("one two three four five six seven", 15);
    expect(tail.startsWith("…")).toBe(true);
    expect(tail.endsWith("seven")).toBe(true);
    expect(tail).not.toMatch(/…\S*ou /);
  });
});

describe("flowLiveConfig", () => {
  const config = (isPackaged: boolean, env: Record<string, string> = {}) =>
    flowLiveConfig({ isPackaged, env });

  it("is on by default in a packaged build, with a gateway token", () => {
    expect(config(true)).toEqual({ enabled: true, tokenSource: "gateway" });
  });

  it("is off in a packaged build with COLLABUTE_FLOW_LIVE=0", () => {
    expect(config(true, { COLLABUTE_FLOW_LIVE: "0" }).enabled).toBe(false);
    expect(config(true, { COLLABUTE_FLOW_LIVE: "false" }).enabled).toBe(false);
    expect(config(true, { COLLABUTE_FLOW_LIVE: "1" }).enabled).toBe(true);
  });

  it("never uses a local key in a packaged build", () => {
    expect(
      config(true, {
        COLLABUTE_FLOW_LIVE_TOKEN: "local",
        AI_GATEWAY_API_KEY: "key",
      }).tokenSource
    ).toBe("gateway");
  });

  it("is off in a dev build unless COLLABUTE_FLOW_LIVE=1", () => {
    expect(config(false).enabled).toBe(false);
    expect(config(false, { COLLABUTE_FLOW_LIVE: "0" }).enabled).toBe(false);
    expect(config(false, { COLLABUTE_FLOW_LIVE: "1" })).toEqual({
      enabled: true,
      tokenSource: "gateway",
    });
  });

  it("lets a dev build mint with a local key only when asked and keyed", () => {
    expect(
      config(false, {
        COLLABUTE_FLOW_LIVE: "1",
        COLLABUTE_FLOW_LIVE_TOKEN: "local",
        AI_GATEWAY_API_KEY: "key",
      }).tokenSource
    ).toBe("local-key");
    expect(
      config(false, { COLLABUTE_FLOW_LIVE: "1", AI_GATEWAY_API_KEY: "key" })
        .tokenSource
    ).toBe("gateway");
    expect(
      config(false, {
        COLLABUTE_FLOW_LIVE: "1",
        COLLABUTE_FLOW_LIVE_TOKEN: "local",
      }).tokenSource
    ).toBe("gateway");
  });
});

describe("readRealtimeVoiceToken", () => {
  const ok = (body: unknown) =>
    readRealtimeVoiceToken({
      ok: true,
      status: 200,
      body,
      fallbackSessionId: "local-session",
    });
  const failed = (status: number, body: unknown) =>
    readRealtimeVoiceToken({
      ok: false,
      status,
      body,
      fallbackSessionId: "local-session",
    });

  it("takes the model and voice from the gateway", () => {
    expect(
      ok({
        token: "secret",
        url: "wss://ai-gateway.vercel.sh/v4/ai/realtime-model?ai-model-id=x",
        model: "spacexai/grok-voice-3.1",
        voice: "eve",
        expiresAt: "2026-11-01T10:02:00.000Z",
        sessionId: "rv_1",
      })
    ).toEqual({
      ok: true,
      token: {
        token: "secret",
        url: "wss://ai-gateway.vercel.sh/v4/ai/realtime-model?ai-model-id=x",
        model: "spacexai/grok-voice-3.1",
        voice: "eve",
        expiresAt: "2026-11-01T10:02:00.000Z",
        sessionId: "rv_1",
      },
    });
  });

  it("names the session itself when the gateway doesn't", () => {
    const result = ok({ token: "t", url: "wss://ai-gateway.vercel.sh/x" });
    expect(result.ok && result.token.sessionId).toBe("local-session");
    expect(result.ok && result.token.voice).toBe("");
  });

  it("refuses a token without a URL, or a URL the app can't open", () => {
    expect(ok({ token: "t" }).ok).toBe(false);
    expect(ok({ url: "wss://ai-gateway.vercel.sh/x" }).ok).toBe(false);
    expect(ok({ token: "t", url: "wss://evil.example.com/x" }).ok).toBe(false);
    expect(ok({ token: "t", url: "ws://ai-gateway.vercel.sh/x" }).ok).toBe(false);
  });

  it.each([
    [402, "OBVEE_MINUTES_EXHAUSTED"],
    [402, "PAST_DUE"],
    [403, "PLAN_REQUIRED_PRO"],
  ] as const)("keeps the billing gate of a %i %s", (status, code) => {
    const result = failed(status, { code, message: "Nope" });
    expect(result).toMatchObject({ ok: false, gate: code });
    expect(flowLiveStart(result)).toEqual({ kind: "paywall", gate: code });
  });

  it("reads the nested error shape too", () => {
    expect(
      failed(402, { error: { code: "OBVEE_MINUTES_EXHAUSTED" } })
    ).toMatchObject({ ok: false, gate: "OBVEE_MINUTES_EXHAUSTED" });
  });

  it.each([
    [404, null],
    [500, { message: "boom" }],
    [503, "not json"],
    [403, { code: "FORBIDDEN" }],
  ])("falls back to text replies on a %i", (status, body) => {
    const result = failed(status, body);
    expect(result).toMatchObject({ ok: false, gate: null });
    expect(flowLiveStart(result).kind).toBe("text-replies");
  });
});

describe("flowLiveStart", () => {
  it("talks live with a token", () => {
    const token = {
      token: "t",
      url: "wss://ai-gateway.vercel.sh/x",
      model: "m",
      voice: "",
      sessionId: "s",
    };
    expect(flowLiveStart({ ok: true, token })).toEqual({ kind: "live", token });
  });

  it("falls back to text replies when the request never got an answer", () => {
    expect(
      flowLiveStart({ ok: false, gate: null, reason: "timed out" })
    ).toEqual({ kind: "text-replies", reason: "timed out" });
  });
});

describe("isAllowedRealtimeUrl", () => {
  it("allows the hosts the CSP allows", () => {
    expect(isAllowedRealtimeUrl("wss://ai-gateway.vercel.sh/v4/ai")).toBe(true);
    expect(isAllowedRealtimeUrl("wss://api.collabute.ai/realtime")).toBe(true);
    expect(isAllowedRealtimeUrl("wss://api-dev.collabute.ai/realtime")).toBe(true);
    expect(isAllowedRealtimeUrl("ws://localhost:8080/realtime")).toBe(true);
  });

  it("refuses anything else", () => {
    expect(isAllowedRealtimeUrl("https://ai-gateway.vercel.sh/v4/ai")).toBe(false);
    expect(isAllowedRealtimeUrl("wss://collabute.ai.evil.com/x")).toBe(false);
    expect(isAllowedRealtimeUrl("not a url")).toBe(false);
  });
});

describe("readRealtimeVoiceUsage", () => {
  const read = (ok: boolean, status: number, body: unknown) =>
    readRealtimeVoiceUsage({ ok, status, body });

  it("carries on while seconds remain", () => {
    expect(read(true, 200, { remainingSeconds: 120 })).toEqual({
      ok: true,
      exhausted: false,
      gate: null,
      remainingSeconds: 120,
    });
    expect(read(true, 200, {})).toEqual({ ok: true, exhausted: false, gate: null });
  });

  it("is exhausted at zero seconds, however the gateway says it", () => {
    for (const body of [
      { remainingSeconds: 0 },
      { secondsRemaining: -3 },
      { exhausted: true },
      { allowed: false },
      { obvee: { includedLeftSeconds: 0, creditSeconds: 0 } },
    ]) {
      expect(read(true, 200, body)).toMatchObject({
        ok: true,
        exhausted: true,
        gate: "OBVEE_MINUTES_EXHAUSTED",
      });
    }
    expect(
      read(true, 200, { obvee: { includedLeftSeconds: 0, creditSeconds: 30 } })
    ).toMatchObject({ exhausted: false, remainingSeconds: 30 });
  });

  it("treats a billing-gate error as no seconds left", () => {
    expect(read(false, 402, { code: "OBVEE_MINUTES_EXHAUSTED" })).toEqual({
      ok: true,
      exhausted: true,
      gate: "OBVEE_MINUTES_EXHAUSTED",
    });
    expect(read(false, 402, { code: "PAST_DUE" })).toMatchObject({
      exhausted: true,
      gate: "PAST_DUE",
    });
    expect(read(false, 403, { code: "PLAN_REQUIRED_PRO" })).toMatchObject({
      exhausted: true,
      gate: "PLAN_REQUIRED_PRO",
    });
  });

  it("reports a server error as not counted", () => {
    expect(read(false, 500, { message: "boom" })).toEqual({ ok: false });
  });
});
