import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { chooseApiFetch, createFetchWithAuthRetry } from "./fetch-with-auth-retry";
import type { AuthService } from "../services/auth";

const originalFetch = globalThis.fetch;

afterAll(() => {
  globalThis.fetch = originalFetch;
});

describe("createFetchWithAuthRetry", () => {
  let getFreshAccessToken: ReturnType<typeof mock>;
  let fetchMock: ReturnType<typeof mock>;
  let fetchWithAuthRetry: ReturnType<typeof createFetchWithAuthRetry>;

  const makeResponse = (status: number) => new Response(null, { status });

  beforeEach(() => {
    getFreshAccessToken = mock(async () => "token-1");
    fetchMock = mock(async () => makeResponse(200));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    fetchWithAuthRetry = createFetchWithAuthRetry({
      getFreshAccessToken,
    } as unknown as AuthService);
  });

  it("sets the Authorization header from the fresh token", async () => {
    const response = await fetchWithAuthRetry("https://api.test/api/meetings");

    expect(response.status).toBe(200);
    expect(getFreshAccessToken).toHaveBeenCalledTimes(1);
    expect(getFreshAccessToken).toHaveBeenCalledWith({});

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer token-1"
    );
  });

  it("preserves caller-supplied headers", async () => {
    await fetchWithAuthRetry("https://api.test/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Authorization")).toBe("Bearer token-1");
  });

  it("force-refreshes and retries once on 401", async () => {
    getFreshAccessToken = mock(
      async (options?: { forceRefresh?: boolean }) =>
        options?.forceRefresh ? "token-2" : "token-1"
    );
    fetchMock = mock(async (_url: string, init: RequestInit) => {
      const auth = new Headers(init.headers).get("Authorization");
      return auth === "Bearer token-2" ? makeResponse(200) : makeResponse(401);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchWithAuthRetry = createFetchWithAuthRetry({
      getFreshAccessToken,
    } as unknown as AuthService);

    const response = await fetchWithAuthRetry("https://api.test/api/meetings");

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getFreshAccessToken).toHaveBeenCalledWith({ forceRefresh: true });
  });

  it("returns the second 401 without further retries", async () => {
    fetchMock = mock(async () => makeResponse(401));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchWithAuthRetry = createFetchWithAuthRetry({
      getFreshAccessToken,
    } as unknown as AuthService);

    const response = await fetchWithAuthRetry("https://api.test/api/meetings");

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-401 responses", async () => {
    fetchMock = mock(async () => makeResponse(500));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchWithAuthRetry = createFetchWithAuthRetry({
      getFreshAccessToken,
    } as unknown as AuthService);

    const response = await fetchWithAuthRetry("https://api.test/api/meetings");

    expect(response.status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws when no token can be produced", async () => {
    getFreshAccessToken = mock(async () => null);
    fetchWithAuthRetry = createFetchWithAuthRetry({
      getFreshAccessToken,
    } as unknown as AuthService);

    expect(fetchWithAuthRetry("https://api.test/api/meetings")).rejects.toThrow(
      "Not authenticated"
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("chooseApiFetch", () => {
  const pooled = mock(async () => new Response("pooled"));

  it("uses the pooled fetch for calls without a body or with a string body", () => {
    expect(chooseApiFetch(pooled, undefined)).toBe(pooled);
    expect(chooseApiFetch(pooled, { method: "POST", body: "{}" })).toBe(pooled);
  });

  it("keeps Node's fetch for streams and forms, or when nothing is pooled", () => {
    expect(chooseApiFetch(pooled, { method: "POST", body: new FormData() })).not.toBe(pooled);
    expect(chooseApiFetch(null, undefined)).not.toBe(pooled);
  });
});
