export const MEETING_RESULT_VISIBLE_WITHIN_MS = 5_000;

export type MeetingOverviewPresentation =
  | "brief"
  | "streaming-brief"
  | "transcript-while-brief-pending"
  | "brief-spinner"
  | "brief-retry"
  | "empty";

export function hasImmediateMeetingResult(input: {
  hasPersistedTranscript: boolean;
  liveSegmentCount: number;
}): boolean {
  return input.hasPersistedTranscript || input.liveSegmentCount > 0;
}

export function resolveMeetingOverviewPresentation(input: {
  status: string;
  hasBrief: boolean;
  isOverviewStreaming: boolean;
  isRegenerating: boolean;
  hasImmediateResult: boolean;
  processingStartedAt?: Date | string | null;
  now?: number;
}): MeetingOverviewPresentation {
  if (input.hasBrief && input.isOverviewStreaming) return "streaming-brief";
  if (input.hasBrief) return "brief";
  if (input.isRegenerating) return "brief-spinner";

  const waitingForBrief =
    input.status === "PROCESSING" ||
    input.status === "TRANSCRIPT_READY" ||
    input.isOverviewStreaming;

  if (!waitingForBrief) return "empty";
  if (input.hasImmediateResult) return "transcript-while-brief-pending";

  const startedAt = input.processingStartedAt
    ? new Date(input.processingStartedAt).getTime()
    : Number.NaN;
  const elapsedMs = Number.isFinite(startedAt)
    ? (input.now ?? Date.now()) - startedAt
    : 0;

  if (elapsedMs >= MEETING_RESULT_VISIBLE_WITHIN_MS) return "brief-retry";
  return "brief-spinner";
}

export type MeetingOverviewPresentationInput = Omit<
  Parameters<typeof resolveMeetingOverviewPresentation>[0],
  "now"
>;

/**
 * Whether moving the clock from `previousNow` to `now` changes what the
 * overview shows. Lets the meeting page tick a clock every second while
 * processing but only re-render when the presentation actually flips.
 */
export function overviewPresentationChangesWithClock(
  input: MeetingOverviewPresentationInput,
  previousNow: number,
  now: number
): boolean {
  return (
    resolveMeetingOverviewPresentation({ ...input, now: previousNow }) !==
    resolveMeetingOverviewPresentation({ ...input, now })
  );
}
