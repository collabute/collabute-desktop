import type {
  LiveCue,
  LiveCueKind,
  LiveCueViewState,
  LiveHealthCode,
  LiveMoment,
  LiveMomentKind,
  LiveMomentsLine,
  MeetingMode,
  RecordingPillBounds,
  RecordingPillEdge,
  TranscriptSegment,
} from "../types";

/**
 * The pill under a recording surfaces what matters in the meeting: asks,
 * promises, decisions, dates, figures, open questions and concerns. The
 * gateway's /api/ai/live-moments finds them in the recent transcript; this
 * file holds the pure rules around it (when to ask, what to send, how cues
 * queue) plus the few recording problems worth interrupting for.
 */

/** Lower shows first. A recap was asked for, so it beats everything. */
export const LIVE_CUE_PRIORITY: Record<LiveCueKind, number> = {
  recap: 0,
  health: 1,
  moment: 2,
};

export const LIVE_CUE_QUEUE_CAP = 6;

/** How long a cue stays up before it folds away (hover holds it). */
export const LIVE_CUE_SHOW_MS = {
  moment: 14_000,
  /** Something the user has to do or answer gets longer. */
  momentForYou: 22_000,
  health: 12_000,
  recap: 30_000,
} as const;

/** A moment that waited this long in the queue is no longer news. */
export const LIVE_CUE_STALE_MS = 3 * 60_000;

/** Ask for moments once this many new words arrived... */
export const LIVE_MOMENTS_MIN_WORDS = 25;
/** ...or once a few words were followed by a pause this long. */
export const LIVE_MOMENTS_PAUSE_MS = 12_000;
export const LIVE_MOMENTS_PAUSE_MIN_WORDS = 6;
/** Never ask more often than this. */
export const LIVE_MOMENTS_MIN_INTERVAL_MS = 40_000;
/** Context sent with the new lines. */
export const LIVE_MOMENTS_WINDOW_LINES = 40;
export const LIVE_MOMENTS_WINDOW_CHARS = 6_000;
export const LIVE_MOMENTS_SHOWN_CAP = 40;

/** The catch-up recap covers this much of the meeting. */
export const LIVE_RECAP_WINDOW_MS = 5 * 60_000;
export const LIVE_RECAP_WINDOW_CHARS = 9_000;
/** The catch-up button shows once the meeting has run this long. */
export const LIVE_RECAP_MIN_ELAPSED_S = 60;

/**
 * A channel that has carried no speech at all this long, while the other
 * one has, is a capture problem. Turn-taking never trips it: one person
 * talking for a minute is a normal call.
 */
export const LIVE_HEALTH_SILENT_CHANNEL_MS = 3 * 60_000;
export const LIVE_CUE_CALENDAR_WARN_MS = 2 * 60_000;

export const LIVE_HEALTH_COPY: Record<LiveHealthCode, string> = {
  no_system_audio: "Not hearing the other side",
  no_mic: "Not hearing your mic",
  calendar_ending: "Calendar ends in 2 min",
};

/** Second line under a health cue: what to do about it. */
export const LIVE_HEALTH_HINT: Record<LiveHealthCode, string | null> = {
  no_system_audio: "If they're talking, check system audio access",
  no_mic: "If you're talking, check the input device",
  calendar_ending: null,
};

export const LIVE_MOMENT_LABEL: Record<LiveMomentKind, string> = {
  your_action: "For you",
  their_action: "They'll do",
  decision: "Decision",
  date: "Date",
  number: "Number",
  question: "Asked of you",
  concern: "Concern",
  key_point: "Key point",
};

export const LIVE_RECAP_TITLE = "Last few minutes";
export const LIVE_RECAP_EMPTY = "Nothing important in the last few minutes";
export const LIVE_RECAP_FAILED = "Couldn't catch up right now";

/** Floor only; the renderer reports the real capsule size after mount. */
export const RECORDING_PILL_COLLAPSED: RecordingPillBounds = {
  width: 20,
  height: 20,
};

/** Hard ceiling for renderer-reported bounds so a layout bug cannot cover the screen. */
export const RECORDING_PILL_MAX: RecordingPillBounds = {
  width: 400,
  height: 320,
};

/** Inset from the work-area edge — close enough to feel docked, clear of the Dock. */
export const RECORDING_PILL_EDGE_GAP = 10;

export const RECORDING_PILL_EDGES: readonly RecordingPillEdge[] = [
  "bottom",
  "top",
  "left",
  "right",
];

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function isVerticalRecordingPillEdge(edge: RecordingPillEdge): boolean {
  return edge === "left" || edge === "right";
}

export function parseRecordingPillEdge(value: unknown): RecordingPillEdge {
  if (value === "top" || value === "left" || value === "right") return value;
  return "bottom";
}


export function healthCueFromCode(code: LiveHealthCode): LiveCue {
  return {
    id: `health:${code}`,
    kind: "health",
    title: LIVE_HEALTH_COPY[code],
    footnote: LIVE_HEALTH_HINT[code],
    healthCode: code,
  };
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
  const longEnough =
    input.recordingStartedAt !== null &&
    input.now - input.recordingStartedAt >= LIVE_HEALTH_SILENT_CHANNEL_MS;

  // In a meeting room everyone is on the mic and system audio is silent.
  if (
    longEnough &&
    input.mode !== "MEETING_ROOM" &&
    input.lastSystemSpeechAt === null &&
    input.lastMicSpeechAt !== null
  ) {
    codes.push("no_system_audio");
  }
  if (
    longEnough &&
    input.lastMicSpeechAt === null &&
    input.lastSystemSpeechAt !== null
  ) {
    codes.push("no_mic");
  }

  if (input.scheduledEnd) {
    const remaining = new Date(input.scheduledEnd).getTime() - input.now;
    if (remaining > 0 && remaining <= LIVE_CUE_CALENDAR_WARN_MS) {
      codes.push("calendar_ending");
    }
  }

  return codes;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Lowercase, no punctuation, single spaces: for matching titles. */
export function normalizeMomentText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function momentCueId(moment: Pick<LiveMoment, "title">): string {
  return `moment:${normalizeMomentText(moment.title)}`;
}

export function isMomentForUser(kind: LiveMomentKind | undefined): boolean {
  return kind === "your_action" || kind === "question";
}

export function momentCueFromMoment(moment: LiveMoment): LiveCue {
  const speaker = moment.speaker?.trim();
  return {
    id: momentCueId(moment),
    kind: "moment",
    title: moment.title.trim(),
    footnote: speaker && speaker !== "You" ? speaker : null,
    momentKind: moment.kind,
  };
}

export function liveCueShowMs(cue: LiveCue): number {
  if (cue.kind === "recap") return LIVE_CUE_SHOW_MS.recap;
  if (cue.kind === "health") return LIVE_CUE_SHOW_MS.health;
  return isMomentForUser(cue.momentKind)
    ? LIVE_CUE_SHOW_MS.momentForYou
    : LIVE_CUE_SHOW_MS.moment;
}

/** "Speaker 2" for them-1; the live names map wins over a line's own name. */
export function liveSpeakerLabel(
  segment: Pick<
    TranscriptSegment,
    "speaker" | "speakerDisplayName" | "speakerNameOverride" | "source"
  >,
  speakerNames?: Record<string, string>
): { speaker: string; isUser: boolean } {
  if (segment.speaker === "me") return { speaker: "You", isUser: true };
  const bound = segment.speakerNameOverride
    ? undefined
    : speakerNames?.[segment.speaker]?.trim();
  const name = bound || segment.speakerDisplayName?.trim();
  if (name) return { speaker: name.slice(0, 80), isUser: false };
  if (segment.speaker.startsWith("them-")) {
    const index = Number.parseInt(segment.speaker.slice(5), 10);
    return {
      speaker: Number.isNaN(index) ? "Speaker" : `Speaker ${index + 1}`,
      isUser: false,
    };
  }
  if (segment.speaker === "room") return { speaker: "Room", isUser: false };
  return { speaker: "Speaker", isUser: false };
}

export function toLiveMomentsLine(
  segment: TranscriptSegment,
  speakerNames?: Record<string, string>
): LiveMomentsLine {
  return {
    ...liveSpeakerLabel(segment, speakerNames),
    text: segment.text.trim().slice(0, 1_500),
  };
}

/**
 * The lines to send for a moments review: the newest lines that fit the
 * window, with `newFrom` pointing at the first one not reviewed yet.
 * Unreviewed lines that don't fit are left out (and count as reviewed).
 */
export function buildMomentsWindow<T>(input: {
  items: T[];
  textOf: (item: T) => string;
  isReviewed: (item: T) => boolean;
  maxLines?: number;
  maxChars?: number;
}): { window: T[]; newFrom: number } {
  const maxLines = input.maxLines ?? LIVE_MOMENTS_WINDOW_LINES;
  const maxChars = input.maxChars ?? LIVE_MOMENTS_WINDOW_CHARS;
  const window: T[] = [];
  let chars = 0;
  for (let index = input.items.length - 1; index >= 0; index -= 1) {
    const item = input.items[index];
    const length = Math.min(input.textOf(item).length, 1_500);
    if (window.length >= maxLines) break;
    if (window.length > 0 && chars + length > maxChars) break;
    window.unshift(item);
    chars += length;
  }
  const firstNew = window.findIndex((item) => !input.isReviewed(item));
  return { window, newFrom: firstNew === -1 ? window.length : firstNew };
}

/** True when enough new talk arrived to be worth a review. */
export function shouldReviewMoments(input: {
  now: number;
  newWords: number;
  lastRequestAt: number | null;
  lastSpeechAt: number | null;
}): boolean {
  if (input.newWords <= 0) return false;
  if (
    input.lastRequestAt !== null &&
    input.now - input.lastRequestAt < LIVE_MOMENTS_MIN_INTERVAL_MS
  ) {
    return false;
  }
  if (input.newWords >= LIVE_MOMENTS_MIN_WORDS) return true;
  return (
    input.newWords >= LIVE_MOMENTS_PAUSE_MIN_WORDS &&
    input.lastSpeechAt !== null &&
    input.now - input.lastSpeechAt >= LIVE_MOMENTS_PAUSE_MS
  );
}

/** Drops moments already shown (same or overlapping title) and repeats. */
export function freshMoments(
  moments: LiveMoment[],
  shownTitles: string[]
): LiveMoment[] {
  const seen = shownTitles.map(normalizeMomentText).filter(Boolean);
  const fresh: LiveMoment[] = [];
  for (const moment of moments) {
    const title = normalizeMomentText(moment.title ?? "");
    if (!title) continue;
    const repeat = seen.some(
      (shown) => shown === title || shown.includes(title) || title.includes(shown)
    );
    if (repeat) continue;
    seen.push(title);
    fresh.push(moment);
  }
  return fresh;
}

/** The note lines a cue's Save button writes. `label` is already translated. */
export function liveCueNoteLines(cue: LiveCue, label?: string | null): string[] {
  if (cue.kind === "moment") {
    const prefix = label?.trim() ? `${label.trim()}: ` : "";
    const speaker = cue.footnote?.trim() ? ` (${cue.footnote.trim()})` : "";
    return [`${prefix}${cue.title.trim()}${speaker}`];
  }
  if (cue.kind === "recap" && !cue.pending) {
    return (cue.lines ?? []).map((line) => line.trim()).filter(Boolean);
  }
  return [];
}

/** Appends bullets to plain-text notes; a bullet list keeps going. */
export function appendNoteBullets(content: string, lines: string[]): string {
  const bullets = lines
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => `- ${line}`);
  if (bullets.length === 0) return content;
  const base = content.replace(/\s+$/, "");
  if (!base) return bullets.join("\n");
  const lastLine = base.slice(base.lastIndexOf("\n") + 1);
  const separator = lastLine.startsWith("- ") ? "\n" : "\n\n";
  return `${base}${separator}${bullets.join("\n")}`;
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

  // Stable: equal priorities keep arrival order.
  const next = [...queue, incoming].sort(
    (left, right) => LIVE_CUE_PRIORITY[left.kind] - LIVE_CUE_PRIORITY[right.kind]
  );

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
  return LIVE_CUE_PRIORITY[incoming.kind] < LIVE_CUE_PRIORITY[current.kind];
}

export function liveCueViewKey(state: LiveCueViewState): string {
  const cue = state.cue;
  return [
    cue?.id ?? "",
    cue?.kind ?? "",
    cue?.title ?? "",
    (cue?.lines ?? []).join("|"),
    cue?.footnote ?? "",
    cue?.momentKind ?? "",
    cue?.pending ? "1" : "0",
    state.canRequestCatchUp ? "1" : "0",
    state.edge,
  ].join("::");
}

export function clampRecordingPillBounds(
  next: RecordingPillBounds
): RecordingPillBounds {
  return {
    width: Math.min(
      RECORDING_PILL_MAX.width,
      Math.max(RECORDING_PILL_COLLAPSED.width, Math.ceil(next.width))
    ),
    height: Math.min(
      RECORDING_PILL_MAX.height,
      Math.max(RECORDING_PILL_COLLAPSED.height, Math.ceil(next.height))
    ),
  };
}

export function nearestRecordingPillEdge(
  point: { x: number; y: number },
  workArea: ScreenRect
): RecordingPillEdge {
  const left = workArea.x;
  const top = workArea.y;
  const right = workArea.x + workArea.width;
  const bottom = workArea.y + workArea.height;
  const distances: Record<RecordingPillEdge, number> = {
    left: Math.abs(point.x - left),
    right: Math.abs(point.x - right),
    top: Math.abs(point.y - top),
    bottom: Math.abs(point.y - bottom),
  };
  return RECORDING_PILL_EDGES.reduce((closest, edge) =>
    distances[edge] < distances[closest] ? edge : closest
  );
}

/** Pins the window to the midpoint of an edge and grows inward. */
export function boundsOnRecordingPillEdge(
  edge: RecordingPillEdge,
  size: RecordingPillBounds,
  workArea: ScreenRect
): ScreenRect {
  const midX = Math.round(workArea.x + (workArea.width - size.width) / 2);
  const midY = Math.round(workArea.y + (workArea.height - size.height) / 2);
  const left = workArea.x + RECORDING_PILL_EDGE_GAP;
  const top = workArea.y + RECORDING_PILL_EDGE_GAP;
  const right = workArea.x + workArea.width - size.width - RECORDING_PILL_EDGE_GAP;
  const bottom =
    workArea.y + workArea.height - size.height - RECORDING_PILL_EDGE_GAP;

  switch (edge) {
    case "top":
      return { x: midX, y: top, width: size.width, height: size.height };
    case "left":
      return { x: left, y: midY, width: size.width, height: size.height };
    case "right":
      return { x: right, y: midY, width: size.width, height: size.height };
    default:
      return { x: midX, y: bottom, width: size.width, height: size.height };
  }
}

export function shouldProtectRecordingPill(expanded: boolean): boolean {
  return expanded;
}
