import type { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { TranscriptSegment } from "@shared/types";

export function upsertLiveTranscriptSegment(
  segments: TranscriptSegment[],
  segment: TranscriptSegment
): TranscriptSegment[] {
  const existingIndex = segments.findIndex((item) => item.id === segment.id);
  if (existingIndex === -1) {
    return [...segments, segment];
  }

  const next = [...segments];
  next[existingIndex] = segment;
  return next;
}

export function cacheLiveTranscriptSegment(
  queryClient: QueryClient,
  segment: TranscriptSegment
): void {
  queryClient.setQueryData<TranscriptSegment[]>(
    meetingKeys.liveTranscript(segment.meetingId),
    (current = []) => upsertLiveTranscriptSegment(current, segment)
  );
}
