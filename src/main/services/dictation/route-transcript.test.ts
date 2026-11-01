import { afterEach, describe, expect, mock, test } from "bun:test";
import { routeBody, routeFinishedDictation } from "./route-transcript";

describe("routeFinishedDictation", () => {
  const originalFetch = globalThis.fetch;

  test("pastes finished speech without asking Jev", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(
        new Response(JSON.stringify({ action: "memory" }), { status: 200 })
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const action = await routeFinishedDictation({
      apiUrl: "https://gateway.example/",
      accessToken: "token",
      transcript: " Remember that I prefer morning meetings. ",
    });

    expect(action).toBe("paste");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("pastes when the decision cannot be made", async () => {
    globalThis.fetch = mock(() =>
      Promise.resolve(new Response("no", { status: 503 }))
    ) as unknown as typeof fetch;

    await expect(
      routeFinishedDictation({
        apiUrl: "https://gateway.example",
        accessToken: "token",
        transcript: "Ship the notes.",
      })
    ).resolves.toBe("paste");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("sends the cleaned text alongside the transcript when it differs", () => {
    expect(routeBody("um ship it", "Ship it")).toEqual({
      transcript: "um ship it",
      cleaned: "Ship it",
    });
    expect(routeBody("Ship it", "Ship it")).toEqual({ transcript: "Ship it" });
    expect(routeBody("Ship it", undefined)).toEqual({ transcript: "Ship it" });
  });
});
