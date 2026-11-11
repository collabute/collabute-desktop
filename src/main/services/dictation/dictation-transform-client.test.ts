import { describe, expect, it, mock } from "bun:test";
import {
  buildTransformBody,
  transformDictationText,
  transformFailureMessage,
  transformWithin,
} from "./dictation-transform-client";

function respond(status: number, body?: unknown, headers?: Record<string, string>) {
  return mock((_url: string, _init: RequestInit) =>
    Promise.resolve(
      new Response(body === undefined ? "" : JSON.stringify(body), { status, headers })
    )
  );
}

const auth = { apiUrl: "https://gateway.example/", accessToken: "token" };

describe("buildTransformBody", () => {
  it("sends the text, transform, app and a letters-only language", () => {
    expect(
      buildTransformBody({
        text: "hi there",
        transform: { instruction: "Make it formal", name: "Formal" },
        app: " Slack ",
        language: "en",
      })
    ).toEqual({
      text: "hi there",
      transform: { instruction: "Make it formal", name: "Formal" },
      app: "Slack",
      language: "en",
    });
  });

  it("drops a language the gateway would reject and caps the app name", () => {
    const body = buildTransformBody({
      text: "x",
      transform: "polish",
      app: "a".repeat(300),
      language: "en; drop",
    }) as Record<string, unknown>;
    expect(body.language).toBeUndefined();
    expect(String(body.app)).toHaveLength(200);
  });

  it("counts the limit in code points", () => {
    expect(buildTransformBody({ text: "😀".repeat(8_000), transform: "polish" })).not.toHaveProperty(
      "error"
    );
    expect(buildTransformBody({ text: "a".repeat(8_001), transform: "polish" })).toEqual({
      error: "too_long",
    });
    expect(buildTransformBody({ text: "   ", transform: "polish" })).toEqual({ error: "empty" });
  });
});

describe("transformDictationText", () => {
  it("posts to dictation-transform with the bearer token", async () => {
    const fetch = respond(200, { text: " Polished. " });
    const result = await transformDictationText(
      { ...auth, fetch },
      { text: "polish me", transform: "polish" }
    );
    expect(result).toEqual({ status: "ok", text: "Polished." });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://gateway.example/api/ai/dictation-transform");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token");
    expect(JSON.parse(String(init.body))).toEqual({ text: "polish me", transform: "polish" });
  });

  it("maps gateway errors", async () => {
    const run = (status: number, headers?: Record<string, string>) =>
      transformDictationText(
        { ...auth, fetch: respond(status, { code: "X" }, headers) },
        { text: "t", transform: "prompt" }
      );
    expect(await run(429, { "Retry-After": "125" })).toEqual({
      status: "rate_limited",
      retryAfterSeconds: 125,
    });
    expect(await run(429)).toEqual({ status: "rate_limited" });
    expect((await run(400)).status).toBe("invalid");
    expect((await run(502)).status).toBe("failed");
    expect((await run(503)).status).toBe("unavailable");
    expect((await run(504)).status).toBe("timeout");
    expect((await run(401)).status).toBe("signed_out");
  });

  it("fails on an empty body and never sends without a token or past the limit", async () => {
    expect(
      (await transformDictationText({ ...auth, fetch: respond(200, { text: "" }) }, {
        text: "t",
        transform: "polish",
      })).status
    ).toBe("failed");
    const fetch = respond(200, { text: "x" });
    expect(
      (await transformDictationText({ ...auth, accessToken: "", fetch }, {
        text: "t",
        transform: "polish",
      })).status
    ).toBe("signed_out");
    expect(
      (await transformDictationText({ ...auth, fetch }, {
        text: "a".repeat(8_001),
        transform: "polish",
      })).status
    ).toBe("too_long");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports a cancel as cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = mock(() => Promise.reject(new Error("aborted")));
    const result = await transformDictationText(
      { ...auth, fetch },
      { text: "t", transform: "polish", signal: controller.signal }
    );
    expect(result.status).toBe("cancelled");
  });
});

describe("transformFailureMessage", () => {
  it("says when to retry after the hourly limit", () => {
    expect(transformFailureMessage({ status: "rate_limited", retryAfterSeconds: 61 })).toBe(
      "You've rewritten a lot this hour. Try again in 2 min."
    );
    expect(transformFailureMessage({ status: "too_long" })).toBe(
      "That's too long to rewrite. Select up to 8,000 characters."
    );
    expect(transformFailureMessage({ status: "failed" })).toBe(
      "Couldn't rewrite that. Try again."
    );
  });
});

describe("transformWithin", () => {
  it("passes a quick answer through", async () => {
    expect(
      await transformWithin(1_000, () => Promise.resolve({ status: "ok", text: "Done." }))
    ).toEqual({ status: "ok", text: "Done." });
  });

  it("gives up and aborts a slow one", async () => {
    let signal: AbortSignal | undefined;
    const result = await transformWithin(10, (given) => {
      signal = given;
      return new Promise(() => {});
    });
    expect(result).toEqual({ status: "timeout" });
    expect(signal?.aborted).toBe(true);
  });

  it("reads a throw as failed", async () => {
    expect(await transformWithin(1_000, () => Promise.reject(new Error("x")))).toEqual({
      status: "failed",
    });
  });
});
