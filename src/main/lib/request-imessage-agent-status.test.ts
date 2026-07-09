import { describe, expect, it, mock } from "bun:test";
import type { FetchWithAuthRetry } from "./fetch-with-auth-retry";
import { requestImessageAgentStatus } from "./request-imessage-agent-status";

describe("requestImessageAgentStatus", () => {
  const requestStatus = (
    fetchImpl: FetchWithAuthRetry,
    parseError = mock(async () => "Status request failed")
  ) =>
    requestImessageAgentStatus({
      serverUrl: "https://api.test",
      fetchImpl,
      normalizeStatus: (value) =>
        value as {
          connected: boolean;
          enabled: boolean;
          status: string;
        },
      parseError,
    });

  it("returns a truly disabled backend status", async () => {
    const disabled = {
      connected: false,
      enabled: false,
      status: "disabled",
    };
    const fetchImpl = mock(async () =>
      Response.json(disabled, { status: 200 })
    ) as unknown as FetchWithAuthRetry;

    await expect(requestStatus(fetchImpl)).resolves.toEqual(disabled);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.test/api/imessage/status"
    );
  });

  it("throws parsed API errors instead of returning disabled", async () => {
    const response = Response.json(
      { error: { message: "Gateway unavailable" } },
      { status: 503 }
    );
    const fetchImpl = mock(
      async () => response
    ) as unknown as FetchWithAuthRetry;
    const parseError = mock(async () => "Gateway unavailable");

    await expect(requestStatus(fetchImpl, parseError)).rejects.toThrow(
      "Gateway unavailable"
    );
    expect(parseError).toHaveBeenCalledWith(response);
  });

  it.each(["Not authenticated", "Network failure"])(
    "propagates %s errors",
    async (message) => {
      const fetchImpl = mock(async () => {
        throw new Error(message);
      }) as unknown as FetchWithAuthRetry;

      await expect(requestStatus(fetchImpl)).rejects.toThrow(message);
    }
  );
});
