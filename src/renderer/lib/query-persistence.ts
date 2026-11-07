import type { Query } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";

const [MEETINGS_ROOT] = meetingKeys.all;
const [, LIVE_TRANSCRIPT_SEGMENT] = meetingKeys.liveTranscripts();
const [, TRANSCRIPT_SEGMENT] = meetingKeys.transcripts();
const [, MESSAGES_SEGMENT] = meetingKeys.messages("");

/**
 * Large or fast-changing meeting data that is refetched (or re-streamed) when
 * opened, so it isn't worth stringifying into localStorage on every update.
 */
const NON_PERSISTED_MEETING_SEGMENTS = new Set<unknown>([
  LIVE_TRANSCRIPT_SEGMENT,
  TRANSCRIPT_SEGMENT,
  MESSAGES_SEGMENT,
]);

export function isNonPersistedQueryKey(queryKey: readonly unknown[]): boolean {
  return (
    queryKey[0] === MEETINGS_ROOT &&
    NON_PERSISTED_MEETING_SEGMENTS.has(queryKey[1])
  );
}

/**
 * Which queries go into the persisted (localStorage) cache: successful ones
 * with a positive gcTime, except live transcripts, meeting transcripts, and
 * meeting chat messages.
 */
export function shouldPersistQuery(
  query: Pick<Query, "queryKey" | "gcTime" | "state">
): boolean {
  return (
    query.state.status === "success" &&
    query.gcTime > 0 &&
    !isNonPersistedQueryKey(query.queryKey)
  );
}
