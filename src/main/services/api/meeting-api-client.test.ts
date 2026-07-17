import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { MeetingApiClient } from "./meeting-api-client";

describe("MeetingApiClient quickStart idempotency", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = mock(
      async () =>
        new Response(JSON.stringify({ id: "meeting_1" }), {
          headers: { "Content-Type": "application/json" },
        })
    ) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("forwards the transport idempotency key to the production quick-start header", async () => {
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await client.quickStart({ title: "Weekly sync" }, "desktop:auto:event_1");

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/meetings/quick-start",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer access-token",
          "idempotency-key": "desktop:auto:event_1",
        }),
      })
    );
  });
});
