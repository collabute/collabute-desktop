import { describe, expect, it, mock } from "bun:test";
import {
  createJsonStatusFetcher,
  pollIntegrationStatus,
} from "./poll-integration-status";

describe("pollIntegrationStatus", () => {
  const noopSleep = async () => {};

  it("returns the first status for which isConnected is true", async () => {
    let calls = 0;
    const fetchStatus = mock(async () => {
      calls++;
      return calls < 3 ? { connected: false } : { connected: true };
    });

    const result = await pollIntegrationStatus({
      fetchStatus,
      isConnected: (s) => s.connected,
      maxAttempts: 10,
      sleep: noopSleep,
    });

    expect(result).toEqual({ connected: true });
    expect(fetchStatus).toHaveBeenCalledTimes(3);
  });

  it("stops after maxAttempts and returns null (attempt-count budget)", async () => {
    const fetchStatus = mock(async () => ({ connected: false }));

    const result = await pollIntegrationStatus({
      fetchStatus,
      isConnected: (s) => s.connected,
      maxAttempts: 5,
      sleep: noopSleep,
    });

    expect(result).toBeNull();
    expect(fetchStatus).toHaveBeenCalledTimes(5);
  });

  it("stops once maxDurationMs has elapsed (wall-clock budget)", async () => {
    let now = 0;
    const originalDateNow = Date.now;
    Date.now = () => now;

    const fetchStatus = mock(async () => {
      now += 1000; // simulate a poll attempt "taking" 1s
      return { connected: false };
    });

    try {
      const result = await pollIntegrationStatus({
        fetchStatus,
        isConnected: (s) => s.connected,
        maxDurationMs: 3500,
        sleep: noopSleep,
      });

      expect(result).toBeNull();
      // Deadline is 3500ms out; each attempt advances the clock by 1000ms,
      // so exactly 4 attempts fit before Date.now() clears the deadline.
      expect(fetchStatus).toHaveBeenCalledTimes(4);
    } finally {
      Date.now = originalDateNow;
    }
  });

  it("treats a thrown error from fetchStatus as 'not yet connected' and keeps polling", async () => {
    let calls = 0;
    const fetchStatus = mock(async () => {
      calls++;
      if (calls === 1) throw new Error("network blip");
      return { connected: true };
    });

    const result = await pollIntegrationStatus({
      fetchStatus,
      isConnected: (s) => s.connected,
      maxAttempts: 10,
      sleep: noopSleep,
    });

    expect(result).toEqual({ connected: true });
    expect(fetchStatus).toHaveBeenCalledTimes(2);
  });

  it("treats a null status (e.g. non-OK response) as 'not yet connected'", async () => {
    let calls = 0;
    const fetchStatus = mock(async () => {
      calls++;
      return calls < 2 ? null : { connected: true };
    });

    const result = await pollIntegrationStatus({
      fetchStatus,
      isConnected: (s) => s.connected,
      maxAttempts: 10,
      sleep: noopSleep,
    });

    expect(result).toEqual({ connected: true });
    expect(fetchStatus).toHaveBeenCalledTimes(2);
  });

  it("calls onProgress after each unsuccessful attempt", async () => {
    const onProgress = mock(() => {});
    const fetchStatus = mock(async () => ({ connected: false }));

    await pollIntegrationStatus({
      fetchStatus,
      isConnected: (s) => s.connected,
      maxAttempts: 3,
      sleep: noopSleep,
      onProgress,
    });

    expect(onProgress).toHaveBeenCalledTimes(3);
    expect(onProgress).toHaveBeenNthCalledWith(1, 1);
    expect(onProgress).toHaveBeenNthCalledWith(3, 3);
  });
});

describe("createJsonStatusFetcher", () => {
  const originalFetch = globalThis.fetch;

  it("returns parsed JSON on an OK response, with the bearer token attached", async () => {
    const fetchMock = mock(
      async () => new Response(JSON.stringify({ connected: true }), { status: 200 })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const fetchStatus = createJsonStatusFetcher<{ connected: boolean }>(
        "https://api.test/api/notion/status",
        "token-1"
      );
      const controller = new AbortController();
      const result = await fetchStatus(controller.signal);

      expect(result).toEqual({ connected: true });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://api.test/api/notion/status");
      expect(new Headers(init.headers).get("Authorization")).toBe(
        "Bearer token-1"
      );
      expect(init.signal).toBe(controller.signal);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns null on a non-OK response", async () => {
    const fetchMock = mock(async () => new Response(null, { status: 500 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const fetchStatus = createJsonStatusFetcher("https://api.test/x", "t");
      const result = await fetchStatus(new AbortController().signal);
      expect(result).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
