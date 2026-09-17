import type {
  DetectedAction,
  DetectedActionKind,
  LiveCue,
  LiveCueKind,
  LiveCueViewState,
  LiveHealthCode,
  MeetingMode,
  RecordingPillBounds,
  TranscriptSegment,
} from "../types";

export const LIVE_CUE_PRIORITY: Record<LiveCueKind, number> = {
  health: 0,
  capture: 1,
  coach: 2,
  late_join: 3,
};

export const LIVE_CUE_QUEUE_CAP = 8;
export const LIVE_CUE_AUTO_COLLAPSE_MS = 8_000;
export const LIVE_CUE_ACTION_POLL_MS = 8_000;
export const LIVE_CUE_MIC_QUIET_MS = 8_000;
export const LIVE_CUE_HEALTH_WARMUP_MS = 20_000;
export const LIVE_CUE_CHANNEL_STALE_MS = 20_000;
export const LIVE_CUE_CALENDAR_WARN_MS = 2 * 60_000;
export const LIVE_CUE_LATE_JOIN_MS = 5 * 60_000;

export const RECORDING_PILL_COLLAPSED: RecordingPillBounds = {
  width: 188,
  height: 30,
};

export const RECORDING_PILL_EXPANDED: RecordingPillBounds = {
  width: 336,
  height: 164,
};

export const RECORDING_PILL_EXPANDED_HEALTH: RecordingPillBounds = {
  width: 336,
  height: 112,
};

export const RECORDING_PILL_EXPANDED_CATCH_UP: RecordingPillBounds = {
  width: 336,
  height: 176,
};

export const LIVE_CUE_SUCCESS_LABEL: Record<
  Exclude<DetectedActionKind, "ASK_AI">,
  string
> = {
  CREATE_TASK: "Created",
  LOG_DECISION: "Logged",
  SAVE_NOTE: "Saved",
  SEND_MESSAGE: "Sent",
  CREATE_CALENDAR_EVENT: "Scheduled",
  CREATE_SCHEDULE: "Started",
};

export const LIVE_CUE_ACTION_VERBS: Record<DetectedActionKind, string | null> = {
  CREATE_TASK: "Create",
  LOG_DECISION: "Log",
  SAVE_NOTE: "Save",
  SEND_MESSAGE: "Send",
  CREATE_CALENDAR_EVENT: "Schedule",
  CREATE_SCHEDULE: "Start",
  ASK_AI: null,
};

export const LIVE_HEALTH_COPY: Record<LiveHealthCode, string> = {
  mic_only: "We only hear you",
  system_only: "We only hear them",
  meeting_room: "Meeting room — no speaker labels",
  calendar_ending: "Calendar ends in 2 min",
};

const QUESTION_PREFIX =
  /^(who|what|when|where|why|how|can|could|would|will|did|do|are|is|have)\b/i;

export function isPillCaptureAction(action: DetectedAction): boolean {
  return (
    action.status === "PENDING" &&
    action.routing === "DIRECT" &&
    action.proposal.kind !== "ASK_AI"
  );
}

export function selectLiveCaptureActions(
  actions: DetectedAction[]
): DetectedAction[] {
  const pending = actions.filter(isPillCaptureAction);
  const live = pending.filter((action) => action.fromLivePass);
  return live.length > 0 ? live : pending;
}

export function captureCueFromAction(
  action: DetectedAction,
  footnote: string | null = null
): LiveCue {
  return {
    id: `capture:${action.id}`,
    kind: "capture",
    title: action.proposal.title,
    quote: action.span.quote || null,
    footnote,
    verb: LIVE_CUE_ACTION_VERBS[action.proposal.kind],
    action,
    holdsUntilAction: true,
  };
}

export function healthCueFromCode(code: LiveHealthCode): LiveCue {
  return {
    id: `health:${code}`,
    kind: "health",
    title: LIVE_HEALTH_COPY[code],
    healthCode: code,
    holdsUntilAction: false,
  };
}

export function isQuestionText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return trimmed.includes("?") || QUESTION_PREFIX.test(trimmed);
}

export function passesCoachEligibility(input: {
  segment: TranscriptSegment;
  now: number;
  lastMicSpeechAt: number | null;
  isOneOnOne: boolean;
  mode: MeetingMode | null;
}): boolean {
  if (!input.isOneOnOne) return false;
  if (input.mode === "MEETING_ROOM") return false;
  if (input.segment.source !== "system" || !input.segment.isFinal) return false;
  if (input.lastMicSpeechAt === null) return true;
  return input.now - input.lastMicSpeechAt >= LIVE_CUE_MIC_QUIET_MS;
}

export function shouldOfferCoach(input: {
  segment: TranscriptSegment;
  now: number;
  lastMicSpeechAt: number | null;
  isOneOnOne: boolean;
  mode: MeetingMode | null;
}): boolean {
  return passesCoachEligibility(input) && isQuestionText(input.segment.text);
}

export function findAttachedCoachAction(
  segment: TranscriptSegment,
  actions: DetectedAction[]
): DetectedAction | null {
  const eligible = selectLiveCaptureActions(actions);
  const bySegment = eligible.find(
    (action) => action.span.segmentId === segment.id
  );
  if (bySegment) return bySegment;
  const snippet = segment.text.trim();
  if (snippet.length < 8) return null;
  return (
    eligible.find((action) => action.span.quote.includes(snippet)) ?? null
  );
}

export function deriveLiveHealthCodes(input: {
  now: number;
  recordingStartedAt: number | null;
  lastMicSpeechAt: number | null;
  lastSystemSpeechAt: number | null;
  mode: MeetingMode | null;
  scheduledEnd: string | null;
}): LiveHealthCode[] {
  const codes: LiveHealthCode[] = [];
  if (input.mode === "MEETING_ROOM") {
    codes.push("meeting_room");
  }

  const warmedUp =
    input.recordingStartedAt !== null &&
    input.now - input.recordingStartedAt >= LIVE_CUE_HEALTH_WARMUP_MS;
  const micRecent = isRecent(input.lastMicSpeechAt, input.now);
  const systemRecent = isRecent(input.lastSystemSpeechAt, input.now);

  if (warmedUp && micRecent && !systemRecent) {
    codes.push("mic_only");
  } else if (warmedUp && systemRecent && !micRecent) {
    codes.push("system_only");
  }

  if (input.scheduledEnd) {
    const remaining = new Date(input.scheduledEnd).getTime() - input.now;
    if (remaining > 0 && remaining <= LIVE_CUE_CALENDAR_WARN_MS) {
      codes.push("calendar_ending");
    }
  }

  return codes;
}

function isRecent(timestamp: number | null, now: number): boolean {
  if (timestamp === null) return false;
  return now - timestamp <= LIVE_CUE_CHANNEL_STALE_MS;
}

export function shouldAutoLateJoin(input: {
  now: number;
  recordingStartedAt: number | null;
  scheduledStart: string | null;
  elapsedSeconds: number;
  hasHeardSpeech: boolean;
  alreadyAuto: boolean;
}): boolean {
  if (input.alreadyAuto) return false;
  if (input.scheduledStart) {
    const startedAt = new Date(input.scheduledStart).getTime();
    if (
      Number.isFinite(startedAt) &&
      input.now - startedAt >= LIVE_CUE_LATE_JOIN_MS
    ) {
      return true;
    }
  }
  return (
    input.elapsedSeconds * 1000 >= LIVE_CUE_LATE_JOIN_MS &&
    input.hasHeardSpeech
  );
}

export function canRequestLateJoin(elapsedSeconds: number): boolean {
  return elapsedSeconds * 1000 >= LIVE_CUE_LATE_JOIN_MS;
}

export function buildLateJoinLines(input: {
  segments: TranscriptSegment[];
  actions: DetectedAction[];
}): string[] {
  const speakers = uniqueSpeakers(input.segments);
  const lastCall = [...input.actions]
    .reverse()
    .find(
      (action) =>
        action.intent === "COMMITMENT" || action.intent === "DECISION"
    );
  const openQuestion = input.actions.find(
    (action) =>
      action.intent === "OPEN_QUESTION" && action.status === "PENDING"
  );

  const lines: string[] = [];
  if (speakers.length > 0) {
    lines.push(`Heard ${speakers.join(", ")}`);
  }
  if (lastCall) {
    lines.push(lastCall.proposal.title);
  }
  if (openQuestion) {
    lines.push(openQuestion.proposal.title);
  }
  return lines.length > 0 ? lines.slice(0, 3) : ["Listening — nothing to recap yet"];
}

function uniqueSpeakers(segments: TranscriptSegment[]): string[] {
  const names: string[] = [];
  for (const segment of segments) {
    if (!segment.isFinal || !segment.text.trim()) continue;
    const name =
      segment.speakerDisplayName?.trim() ||
      (segment.speaker === "me"
        ? "you"
        : segment.speaker === "room"
          ? "the room"
          : "them");
    if (!names.includes(name)) names.push(name);
    if (names.length >= 3) break;
  }
  return names;
}

export function enrichLiveCueFootnote(input: {
  title: string;
  quote?: string | null;
  attendees: Array<{ email: string; displayName?: string | null }>;
}): string | null {
  const haystack = `${input.title} ${input.quote ?? ""}`.toLowerCase();
  if (!haystack.trim()) return null;

  for (const attendee of input.attendees) {
    const displayName = attendee.displayName?.trim();
    const local = attendee.email.split("@")[0]?.replace(/[._-]+/g, " ");
    const tokens = [displayName, local]
      .filter((value): value is string => Boolean(value))
      .flatMap((value) => value.split(/\s+/))
      .map((token) => token.trim())
      .filter((token) => token.length >= 3);

    for (const token of tokens) {
      if (haystack.includes(token.toLowerCase())) {
        const label = displayName?.split(/\s+/)[0] ?? token;
        return `${label} — on this call`;
      }
    }
  }

  return null;
}

export function enqueueLiveCue(
  queue: LiveCue[],
  current: LiveCue | null,
  incoming: LiveCue,
  seenIds: Set<string>
): { queue: LiveCue[]; accepted: boolean } {
  if (seenIds.has(incoming.id)) {
    return { queue, accepted: false };
  }
  if (current?.id === incoming.id) {
    return { queue, accepted: false };
  }
  if (queue.some((cue) => cue.id === incoming.id)) {
    return { queue, accepted: false };
  }

  const next = [...queue, incoming].sort((left, right) => {
    const delta = LIVE_CUE_PRIORITY[left.kind] - LIVE_CUE_PRIORITY[right.kind];
    return delta !== 0 ? delta : 0;
  });

  if (next.length <= LIVE_CUE_QUEUE_CAP) {
    return { queue: next, accepted: true };
  }

  const dropped = next[next.length - 1];
  if (dropped.id === incoming.id) {
    return { queue, accepted: false };
  }
  return { queue: next.slice(0, LIVE_CUE_QUEUE_CAP), accepted: true };
}

export function shouldPreempt(current: LiveCue, incoming: LiveCue): boolean {
  if (current.holdsUntilAction) return false;
  return LIVE_CUE_PRIORITY[incoming.kind] < LIVE_CUE_PRIORITY[current.kind];
}

export function recordingPillBoundsForCue(
  cue: LiveCue | null
): RecordingPillBounds {
  if (!cue) return RECORDING_PILL_COLLAPSED;
  if (cue.kind === "late_join") return RECORDING_PILL_EXPANDED_CATCH_UP;
  if (cue.kind === "health") return RECORDING_PILL_EXPANDED_HEALTH;
  return RECORDING_PILL_EXPANDED;
}

export function liveCueViewKey(state: LiveCueViewState): string {
  const cue = state.cue;
  return [
    cue?.id ?? "",
    cue?.kind ?? "",
    cue?.title ?? "",
    cue?.quote ?? "",
    (cue?.lines ?? []).join("|"),
    cue?.footnote ?? "",
    cue?.verb ?? "",
    state.canRequestCatchUp ? "1" : "0",
    state.feedback?.tone ?? "",
    state.feedback?.message ?? "",
  ].join("::");
}

export function growDownLeft(
  current: { x: number; y: number; width: number; height: number },
  next: RecordingPillBounds
): { x: number; y: number; width: number; height: number } {
  return {
    x: current.x + current.width - next.width,
    y: current.y,
    width: next.width,
    height: next.height,
  };
}

export function collapsedOriginFromBounds(input: {
  x: number;
  y: number;
  width: number;
}): { x: number; y: number } {
  return {
    x: input.x + input.width - RECORDING_PILL_COLLAPSED.width,
    y: input.y,
  };
}

export function shouldProtectRecordingPill(expanded: boolean): boolean {
  return expanded;
}

export function visibleCueQuote(cue: LiveCue): string | null {
  const quote = cue.quote?.trim();
  if (!quote) return null;
  return quote === cue.title.trim() ? null : quote;
}

export function liveCueSuccessLabel(kind: DetectedActionKind): string {
  if (kind === "ASK_AI") return "Done";
  return LIVE_CUE_SUCCESS_LABEL[kind];
}
