import type { WatchedPresence } from "./meeting-end-detection";
import {
  ABSENT_SILENCE_MS,
  CALENDAR_END_OVERRUN_MS,
  CALENDAR_END_SILENCE_MS,
  DUAL_SILENCE_MS,
  LEFT_SIGNAL_SILENCE_MS,
  NO_CALL_APP_SILENCE_MS,
  ROOM_CALENDAR_END_SILENCE_MS,
  WATCH_END_GRACE_MS,
  type MeetingEndedReason,
} from "./meeting-end-detection";

export type GranolaPowerState = "awake" | "sleeping";

export type GranolaEndDecision =
  | { action: "continue"; deferReason?: string }
  | { action: "end"; reason: MeetingEndedReason };

export interface GranolaEndInput {
  presence: WatchedPresence;
  now: number;
  watchStartedAt: number;
  lastSpeechAt: number | null;
  lastMicSpeechAt?: number | null;
  lastSystemSpeechAt?: number | null;
  powerState: GranolaPowerState;
  /** The leave screen held for LEAVE_SIGNAL_CONFIRMATIONS polls. */
  leaveConfirmed?: boolean;
  /** The call app/tab was missing for ABSENCE_MISS_THRESHOLD polls. */
  absenceConfirmed?: boolean;
  /**
   * Calendar end of the recorded meeting (epoch ms), when known. Only used
   * for recordings with no call app, and only when it falls after the watch
   * began (a matched event that had already ended says nothing).
   */
  scheduledEndAt?: number | null;
  /** The recording is tied to a call app whose window/tab is probed. */
  hasCallApp?: boolean;
  /** A paused recording drops audio, so it only looks quiet. */
  paused?: boolean;
  /** Recorded as a meeting room (read each poll: the mode can change). */
  meetingRoom?: boolean;
  /** Speech was heard at some point in this recording. */
  hasHeardSpeech?: boolean;
  graceMs?: number;
  dualSilenceMs?: number;
}

/**
 * Auto-end only after the first 5 minutes, and only when both desktop
 * (system) audio and user (mic) audio have been quiet.
 *
 * Window/title absence alone must not stop a live call — that path was firing
 * mid-Meet whenever Chrome tab probing flickered. A confirmed leave screen,
 * a confirmed missing call app, or a calendar event well past its end only
 * shorten how long both channels must be quiet.
 *
 * Without a call app, plain quiet never ends a meeting room, and ends any
 * other recording only after speech was heard and NO_CALL_APP_SILENCE_MS
 * passed.
 */
export function evaluateGranolaEnd(input: GranolaEndInput): GranolaEndDecision {
  const graceMs = input.graceMs ?? WATCH_END_GRACE_MS;
  const dualSilenceMs = input.dualSilenceMs ?? DUAL_SILENCE_MS;

  if (input.powerState === "sleeping") {
    return { action: "end", reason: "sleep" };
  }

  if (input.paused) {
    return { action: "continue", deferReason: "paused" };
  }

  if (
    input.watchStartedAt > 0 &&
    input.now - input.watchStartedAt < graceMs
  ) {
    return { action: "continue", deferReason: "grace" };
  }

  if (input.leaveConfirmed && !hasRecentChannelAudio(input, LEFT_SIGNAL_SILENCE_MS)) {
    return { action: "end", reason: "left_signal" };
  }
  if (input.absenceConfirmed && !hasRecentChannelAudio(input, ABSENT_SILENCE_MS)) {
    return { action: "end", reason: "absent" };
  }
  if (
    !input.hasCallApp &&
    typeof input.scheduledEndAt === "number" &&
    Number.isFinite(input.scheduledEndAt) &&
    input.scheduledEndAt > input.watchStartedAt &&
    input.now - input.scheduledEndAt >= CALENDAR_END_OVERRUN_MS &&
    !hasRecentChannelAudio(
      input,
      input.meetingRoom ? ROOM_CALENDAR_END_SILENCE_MS : CALENDAR_END_SILENCE_MS
    )
  ) {
    return { action: "end", reason: "calendar_end" };
  }

  const silenceMs = input.hasCallApp ? dualSilenceMs : NO_CALL_APP_SILENCE_MS;
  if (hasRecentChannelAudio(input, silenceMs)) {
    return { action: "continue", deferReason: "recent_audio" };
  }
  if (!input.hasCallApp && input.meetingRoom) {
    return { action: "continue", deferReason: "meeting_room" };
  }
  if (!input.hasCallApp && !input.hasHeardSpeech) {
    return { action: "continue", deferReason: "no_speech" };
  }

  return { action: "end", reason: "silence" };
}

export function silenceDurationMs(
  lastSpeechAt: number | null,
  now: number
): number | null {
  if (lastSpeechAt === null) {
    return null;
  }
  return Math.max(0, now - lastSpeechAt);
}

function hasRecentChannelAudio(
  input: GranolaEndInput,
  silenceMs: number
): boolean {
  const hasPerSource =
    input.lastMicSpeechAt !== undefined ||
    input.lastSystemSpeechAt !== undefined;

  if (hasPerSource) {
    return (
      !isChannelSilent(input.lastMicSpeechAt ?? null, input.now, silenceMs) ||
      !isChannelSilent(input.lastSystemSpeechAt ?? null, input.now, silenceMs)
    );
  }

  return !isChannelSilent(input.lastSpeechAt, input.now, silenceMs);
}

function isChannelSilent(
  lastAt: number | null,
  now: number,
  silenceMs: number
): boolean {
  if (lastAt === null) {
    return true;
  }
  return now - lastAt >= silenceMs;
}
