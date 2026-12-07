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

  it("resolves and binds the browser speaker occurrence for a local meeting", async () => {
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await client.resolveBrowserSpeakerSession(
      "https://meet.google.com/abc-defg-hij"
    );
    await client.bindBrowserSpeakerSession(
      "748c9a9e-b6c7-4e0c-b50d-a1565420f601",
      "meeting-1"
    );

    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      1,
      "https://api.example.test/api/meeting-capture/browser/speaker-sessions/resolve",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        }),
      })
    );
    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      2,
      "https://api.example.test/api/meeting-capture/browser/speaker-sessions/748c9a9e-b6c7-4e0c-b50d-a1565420f601/bind",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ meetingId: "meeting-1" }),
      })
    );
  });

  it("posts live-moment reviews to the gateway AI route", async () => {
    const payload = {
      moments: [
        {
          kind: "decision",
          title: "Going with the annual plan",
          speaker: "Sara",
          quote: "let's go with annual",
        },
      ],
      recap: [],
    };
    globalThis.fetch = mock(
      async () =>
        new Response(JSON.stringify(payload), {
          headers: { "Content-Type": "application/json" },
        })
    ) as typeof fetch;
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });
    const request = {
      meetingId: "m1",
      mode: "moments" as const,
      lines: [{ speaker: "Sara", isUser: false, text: "let's go with annual" }],
      newFrom: 0,
      alreadyShown: [],
    };

    await expect(client.liveMoments(request)).resolves.toEqual(payload);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/ai/live-moments",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(request),
      })
    );
  });
});
