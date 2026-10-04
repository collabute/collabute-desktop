import { afterEach, describe, expect, mock, test } from "bun:test";
import { routeFinishedDictation } from "./route-transcript";

describe("routeFinishedDictation", () => {
  const originalFetch = globalThis.fetch;

  test("asks the gateway only after the transcript is finished", async () => {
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

    expect(action).toBe("memory");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://gateway.example/api/ai/dictation-route");
    expect(JSON.parse(String(init.body))).toEqual({
      transcript: "Remember that I prefer morning meetings.",
    });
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
});
