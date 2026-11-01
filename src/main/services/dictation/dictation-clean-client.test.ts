import { describe, expect, it, mock } from "bun:test";
import { cleanDictationSegments } from "./dictation-clean-client";

function respond(status: number, body?: unknown) {
  return mock((_url: string, _init: RequestInit) =>
    Promise.resolve(
      new Response(body === undefined ? "" : JSON.stringify(body), { status })
    )
  );
}

const auth = { apiUrl: "https://gateway.example/", accessToken: "token" };

describe("cleanDictationSegments", () => {
  it("posts segments with context and returns cleaned text by id", async () => {
    const fetch = respond(200, {
      segments: [
        { id: "s1", text: "Hello there.", changed: true },
        { id: "other", text: "not ours", changed: true },
      ],
      model: "m",
    });
    const result = await cleanDictationSegments(
      { ...auth, fetch },
      {
        segments: [{ id: "s1", text: "um hello there" }],
        context: { app: "Slack", style: "casual", previous: "x".repeat(900) },
        language: "en",
      }
    );
    expect(result).toEqual({
      status: "ok",
      segments: new Map([["s1", "Hello there."]]),
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://gateway.example/api/ai/dictation-clean");
    const body = JSON.parse(String(init.body));
    expect(body.segments).toEqual([{ id: "s1", text: "um hello there" }]);
    expect(body.context.style).toBe("casual");
    expect(body.context.previous).toHaveLength(600);
    expect(body.language).toBe("en");
  });

  it("reports a missing endpoint", async () => {
    const result = await cleanDictationSegments(
      { ...auth, fetch: respond(404) },
      { segments: [{ id: "s1", text: "hello" }] }
    );
    expect(result.status).toBe("unavailable");
  });

  it("reports rate limiting", async () => {
    const result = await cleanDictationSegments(
      { ...auth, fetch: respond(429) },
      { segments: [{ id: "s1", text: "hello" }] }
    );
    expect(result.status).toBe("rate_limited");
  });

  it("fails on errors and bad bodies", async () => {
    for (const fetch of [
      respond(500),
      respond(200, { nope: true }),
      mock(() => Promise.reject(new Error("offline"))),
    ]) {
      const result = await cleanDictationSegments(
        { ...auth, fetch },
        { segments: [{ id: "s1", text: "hello" }] }
      );
      expect(result.status).toBe("failed");
    }
  });

  it("ignores implausible or empty answers", async () => {
    const result = await cleanDictationSegments(
      {
        ...auth,
        fetch: respond(200, {
          segments: [
            { id: "s1", text: "" },
            { id: "s2", text: "y".repeat(500) },
          ],
        }),
      },
      {
        segments: [
          { id: "s1", text: "hello" },
          { id: "s2", text: "short" },
        ],
      }
    );
    expect(result).toEqual({ status: "ok", segments: new Map() });
  });

  it("sends nothing without a token or text", async () => {
    const fetch = respond(200, { segments: [] });
    expect(
      (
        await cleanDictationSegments(
          { ...auth, accessToken: " ", fetch },
          { segments: [{ id: "s1", text: "hello" }] }
        )
      ).status
    ).toBe("failed");
    expect(
      (
        await cleanDictationSegments(
          { ...auth, fetch },
          { segments: [{ id: "s1", text: "  " }] }
        )
      ).status
    ).toBe("failed");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("caps a request at eight segments", async () => {
    const fetch = respond(200, { segments: [] });
    await cleanDictationSegments(
      { ...auth, fetch },
      {
        segments: Array.from({ length: 12 }, (_, i) => ({
          id: `s${i}`,
          text: `segment ${i}`,
        })),
      }
    );
    const body = JSON.parse(String(fetch.mock.calls[0][1].body));
    expect(body.segments).toHaveLength(8);
  });
});
