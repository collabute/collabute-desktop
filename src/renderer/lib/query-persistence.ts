import type { Query } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";

const [MEETINGS_ROOT] = meetingKeys.all;
const [, LIVE_TRANSCRIPT_SEGMENT] = meetingKeys.liveTranscripts();

/**
 * Live transcripts are re-streamed while a meeting is recording and change on
 * every segment, so they aren't worth stringifying into localStorage on every
 * update. Saved meeting transcripts and meeting chat stay persisted.
 */
export function isNonPersistedQueryKey(queryKey: readonly unknown[]): boolean {
  return (
    queryKey[0] === MEETINGS_ROOT && queryKey[1] === LIVE_TRANSCRIPT_SEGMENT
  );
}

/**
 * Which queries go into the persisted (localStorage) cache: successful ones
 * with a positive gcTime, except live transcripts.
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
