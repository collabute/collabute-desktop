import { describe, expect, it, mock } from "bun:test";
import { fetchMeetingTrail, recordMeetingShare } from "./meeting-trail-fetch";

const trail = {
  meetingId: "meeting_1",
  threads: [],
  meetingSteps: [],
  decisionsAvailable: true,
  generatedAt: "2026-10-07T12:00:00.000Z",
};

function respond(status: number, body: unknown) {
  return mock(async () => new Response(JSON.stringify(body), { status }));
}

describe("fetchMeetingTrail", () => {
  const base = { serverUrl: "https://api.test", accessToken: "token", meetingId: "meeting 1" };

  it("returns the trail and sends the token", async () => {
    const fetchImpl = respond(200, trail);
    await expect(fetchMeetingTrail({ ...base, fetchImpl })).resolves.toEqual(trail);
    expect(fetchImpl).toHaveBeenCalledWith("https://api.test/api/meetings/meeting%201/trail", {
      headers: { Authorization: "Bearer token" },
    });
  });

  it("hides the trail when the gateway has no endpoint yet", async () => {
    await expect(fetchMeetingTrail({ ...base, fetchImpl: respond(404, {}) })).resolves.toBeNull();
  });

  it("hides the trail for an unexpected payload or a network error", async () => {
    await expect(
      fetchMeetingTrail({ ...base, fetchImpl: respond(200, { threads: "nope" }) })
    ).resolves.toBeNull();
    const failing = mock(async () => {
      throw new Error("offline");
    });
    await expect(fetchMeetingTrail({ ...base, fetchImpl: failing })).resolves.toBeNull();
  });
});

describe("recordMeetingShare", () => {
  const base = { serverUrl: "https://api.test", accessToken: "token", meetingId: "m1" };
  const share = { channel: "email" as const, target: "dana@acme.com" };

  it("posts the share and reports success", async () => {
    const fetchImpl = mock(async () => new Response(null, { status: 204 }));
    await expect(recordMeetingShare({ ...base, share, fetchImpl })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith("https://api.test/api/meetings/m1/share-events", {
      method: "POST",
      headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
      body: JSON.stringify(share),
    });
  });

  it("never throws", async () => {
    const failing = mock(async () => {
      throw new Error("offline");
    });
    await expect(recordMeetingShare({ ...base, share, fetchImpl: failing })).resolves.toBe(false);
  });
});
