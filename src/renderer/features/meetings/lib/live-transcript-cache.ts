import type { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { TranscriptSegment } from "@shared/types";

export function upsertLiveTranscriptSegment(
  segments: TranscriptSegment[],
  segment: TranscriptSegment
): TranscriptSegment[] {
  // Updates almost always hit the newest segment(s), so search from the end.
  // Segment ids are unique, so this finds the same index as a forward scan.
  let existingIndex = -1;
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    if (segments[index].id === segment.id) {
      existingIndex = index;
      break;
    }
  }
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
