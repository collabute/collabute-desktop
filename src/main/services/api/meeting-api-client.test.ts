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

  it("uses the create-policy version when enabling automation from the system default", async () => {
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await client.updateMeetingCapturePolicy(
      {
        id: null,
        mode: "DISABLED",
        botDisplayName: "Collabute Notetaker",
        captureVideo: false,
        retentionHours: 24,
        joinLeadSeconds: 30,
        consentVersion: null,
        version: 0,
      },
      "ALL_ELIGIBLE"
    );

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/meeting-capture/policy",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          expectedVersion: 1,
          mode: "ALL_ELIGIBLE",
          botDisplayName: "Collabute Notetaker",
          captureVideo: false,
          retentionHours: 24,
          joinLeadSeconds: 30,
        }),
      })
    );
  });

  it("binds a manual notetaker reservation to its synced calendar event", async () => {
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await client.reserveMeetingBot(
      "https://meet.google.com/abc-defg-hij",
      "desktop:bot:event-1",
      "calendar-event-1"
    );

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/meeting-capture/manual",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          meetingUrl: "https://meet.google.com/abc-defg-hij",
          calendarEventId: "calendar-event-1",
        }),
      })
    );
  });

  it("loads durable capture state for upcoming calendar events", async () => {
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await client.listUpcomingMeetingBotCaptures();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/meeting-capture/upcoming?limit=50",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer access-token",
        }),
      })
    );
  });

  it("uses an explicit retry endpoint instead of creating another capture", async () => {
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await client.retryMeetingBot("capture-1", "desktop:retry:capture-1");

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/meeting-capture/capture-1/retry",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "idempotency-key": "desktop:retry:capture-1",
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

  it("renews a session-bound receipt only for the already accepted automatic policy", async () => {
    globalThis.fetch = mock(async (url: string) => {
      if (url.endsWith("/readiness")) {
        return new Response(
          JSON.stringify({
            consentRequired: true,
            disclosure: {
              version: "v1",
              documentUrl: "https://example.test/disclosure",
              expiresAt: null,
            },
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/policy")) {
        return new Response(
          JSON.stringify({
            effective: {
              id: "policy-1",
              mode: "ALL_ELIGIBLE",
              botDisplayName: "Collabute Notetaker",
              captureVideo: false,
              retentionHours: 24,
              joinLeadSeconds: 30,
              consentVersion: "v1",
              version: 1,
            },
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await expect(
      client.renewAutomaticCaptureConsent("desktop:consent:session-1")
    ).resolves.toBe(true);
    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      "https://api.example.test/api/meeting-capture/consent/accept",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "idempotency-key": "desktop:consent:session-1",
        }),
      })
    );
  });

  it("posts live-coach judgments to the gateway AI route", async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({ offer: true, noul: 0.81, source: "typesafe" }),
          { headers: { "Content-Type": "application/json" } }
        )
    ) as typeof fetch;
    const client = new MeetingApiClient({
      baseUrl: "https://api.example.test",
      token: "access-token",
    });

    await expect(
      client.judgeLiveCoach({
        meetingId: "m1",
        utterance: "Can you take pricing?",
      })
    ).resolves.toEqual({ offer: true, noul: 0.81, source: "typesafe" });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example.test/api/ai/live-coach/judge",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          meetingId: "m1",
          utterance: "Can you take pricing?",
        }),
      })
    );
  });
});
