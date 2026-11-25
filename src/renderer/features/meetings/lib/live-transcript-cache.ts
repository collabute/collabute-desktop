import type { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { SpeakerNamesEvent, TranscriptSegment } from "@shared/types";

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
  // A final with no text settles a line whose interim words turned out to be
  // nothing (noise, or a socket that closed mid-word): drop the line.
  if (segment.isFinal && !segment.text.trim()) {
    if (existingIndex === -1) return segments;
    return segments.filter((_, index) => index !== existingIndex);
  }
  if (existingIndex === -1) {
    return [...segments, segment];
  }
  // A late interim must never replace the final that settled its line.
  if (!segment.isFinal && segments[existingIndex].isFinal) return segments;

  const next = [...segments];
  next[existingIndex] = segment;
  return next;
}

/**
 * Names meeting-service bound live to each voice, by meeting and speaker
 * label. Kept here so lines that arrive after a name still get it.
 */
const liveSpeakerNames = new Map<string, Record<string, string>>();

/**
 * Shows the voice's latest live name on a line, replacing whatever name it
 * had, so a later binding fixes earlier lines. A line named on its own
 * (speakerNameOverride) keeps its name.
 */
export function nameLiveSegment(
  segment: TranscriptSegment,
  names: Record<string, string> | undefined
): TranscriptSegment {
  if (!names || segment.speakerNameOverride) return segment;
  const name = names[segment.speaker]?.trim();
  if (!name || name === segment.speakerDisplayName) return segment;
  return { ...segment, speakerDisplayName: name };
}

export function cacheLiveTranscriptSegment(
  queryClient: QueryClient,
  segment: TranscriptSegment
): void {
  const named = nameLiveSegment(
    segment,
    liveSpeakerNames.get(segment.meetingId)
  );
  queryClient.setQueryData<TranscriptSegment[]>(
    meetingKeys.liveTranscript(segment.meetingId),
    (current = []) => upsertLiveTranscriptSegment(current, named)
  );
}

/** Applies a new map of live names to the lines already on screen and to later ones. */
export function applyLiveSpeakerNames(
  queryClient: QueryClient,
  event: SpeakerNamesEvent
): void {
  liveSpeakerNames.set(event.meetingId, { ...event.names });
  queryClient.setQueryData<TranscriptSegment[]>(
    meetingKeys.liveTranscript(event.meetingId),
    (current) => {
      if (!current) return current;
      let changed = false;
      const next = current.map((segment) => {
        const named = nameLiveSegment(segment, event.names);
        if (named !== segment) changed = true;
        return named;
      });
      return changed ? next : current;
    }
  );
}
