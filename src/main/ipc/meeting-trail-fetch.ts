import type { MeetingTrailResponse } from "../../shared/types";

/**
 * Reads the gateway's meeting trail. The trail is an extra on the meeting
 * page, so every failure (a gateway without the endpoint, no access, a bad
 * payload) becomes null and the panel stays hidden.
 */
export async function fetchMeetingTrail(input: {
  serverUrl: string;
  accessToken: string;
  meetingId: string;
  fetchImpl?: typeof fetch;
}): Promise<MeetingTrailResponse | null> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(
      `${input.serverUrl}/api/meetings/${encodeURIComponent(input.meetingId)}/trail`,
      { headers: { Authorization: `Bearer ${input.accessToken}` } }
    );
    if (!response.ok) {
      if (response.status !== 404) {
        console.warn(`[MeetingTrail] fetch failed: ${response.status}`);
      }
      return null;
    }
    const body = (await response.json()) as unknown;
    return isMeetingTrailResponse(body) ? body : null;
  } catch (error) {
    console.warn("[MeetingTrail] fetch failed:", error);
    return null;
  }
}

/** Notes a share on the trail. Best effort: never throws. */
export async function recordMeetingShare(input: {
  serverUrl: string;
  accessToken: string;
  meetingId: string;
  share: { channel: "email"; target: string };
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(
      `${input.serverUrl}/api/meetings/${encodeURIComponent(input.meetingId)}/share-events`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input.share),
      }
    );
    return response.ok;
  } catch (error) {
    console.warn("[MeetingTrail] record share failed:", error);
    return false;
  }
}

function isMeetingTrailResponse(value: unknown): value is MeetingTrailResponse {
  if (!value || typeof value !== "object") return false;
  const body = value as Partial<MeetingTrailResponse>;
  return (
    typeof body.meetingId === "string" &&
    Array.isArray(body.threads) &&
    Array.isArray(body.meetingSteps)
  );
}
