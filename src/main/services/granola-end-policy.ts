import type { WatchedPresence } from "./meeting-end-detection";
import {
  ABSENCE_MISS_THRESHOLD,
  AUDIO_END_VETO_MS,
  LEAVE_SIGNAL_CONFIRMATIONS,
  WATCH_END_GRACE_MS,
  type MeetingEndedReason,
} from "./meeting-end-detection";

/** Granola: ~15 minutes with no new audio to transcribe. */
export const SILENCE_END_MS = 15 * 60_000;
/** How long after calendar endTime before calendar can contribute to auto-end. */
export const CALENDAR_END_SLACK_MS = 2 * 60_000;
/** Quiet window required (with call software gone) after calendar end. */
export const CALENDAR_QUIET_MS = 2 * 60_000;

export type GranolaPowerState = "awake" | "sleeping";

export type GranolaEndDecision =
  | { action: "continue"; deferReason?: string }
  | { action: "end"; reason: MeetingEndedReason };

export interface GranolaEndInput {
  presence: WatchedPresence;
  now: number;
  watchStartedAt: number;
  leaveConfirmations: number;
  absenceMisses: number;
  lastSpeechAt: number | null;
  hasHeardSpeech: boolean;
  scheduledEndIso: string | null;
  powerState: GranolaPowerState;
  graceMs?: number;
  leaveConfirmationsRequired?: number;
  absenceMissesRequired?: number;
  recentAudioVetoMs?: number;
  silenceEndMs?: number;
  calendarEndSlackMs?: number;
  calendarQuietMs?: number;
}

/**
 * Granola-like auto-end policy.
 *
 * Ends when any of:
 * - system is sleeping
 * - call software confirmed gone (leave/absent) and call audio is quiet
 * - ~15 minutes with no speech (even if the tab is still open)
 * - calendar scheduled end passed + call software gone + short quiet window
 *
 * Never ends during start grace, or on a single flaky leave title.
 */
export function evaluateGranolaEnd(input: GranolaEndInput): GranolaEndDecision {
  const graceMs = input.graceMs ?? WATCH_END_GRACE_MS;
  const leaveRequired =
    input.leaveConfirmationsRequired ?? LEAVE_SIGNAL_CONFIRMATIONS;
  const absenceRequired =
    input.absenceMissesRequired ?? ABSENCE_MISS_THRESHOLD;
  const recentAudioVetoMs = input.recentAudioVetoMs ?? AUDIO_END_VETO_MS;
  const silenceEndMs = input.silenceEndMs ?? SILENCE_END_MS;
  const calendarEndSlackMs = input.calendarEndSlackMs ?? CALENDAR_END_SLACK_MS;
  const calendarQuietMs = input.calendarQuietMs ?? CALENDAR_QUIET_MS;

  if (input.powerState === "sleeping") {
    return { action: "end", reason: "sleep" };
  }

  if (
    input.watchStartedAt > 0 &&
    input.now - input.watchStartedAt < graceMs
  ) {
    return { action: "continue", deferReason: "grace" };
  }

  const silenceMs = silenceDurationMs(input.lastSpeechAt, input.now);
  const recentlyHeard = silenceMs !== null && silenceMs <= recentAudioVetoMs;
  const longSilence =
    input.hasHeardSpeech &&
    silenceMs !== null &&
    silenceMs >= silenceEndMs;

  // Granola: long audio inactivity ends transcription.
  if (longSilence) {
    return { action: "end", reason: "silence" };
  }

  if (input.presence.kind === "present") {
    return { action: "continue", deferReason: "present" };
  }

  // Still hearing the call — do not trust metadata alone.
  if (recentlyHeard) {
    return { action: "continue", deferReason: "recent_audio" };
  }

  const scheduledEndMs = parseIsoMs(input.scheduledEndIso);
  const pastCalendarEnd =
    scheduledEndMs !== null &&
    input.now >= scheduledEndMs + calendarEndSlackMs;
  const calendarQuiet =
    silenceMs === null || silenceMs >= calendarQuietMs;

  if (
    pastCalendarEnd &&
    calendarQuiet &&
    (input.presence.kind === "absent" || input.presence.kind === "left_signal")
  ) {
    // Calendar boost: past end + call software not live + quiet.
    if (
      input.presence.kind === "left_signal" &&
      input.leaveConfirmations >= leaveRequired
    ) {
      return { action: "end", reason: "calendar_end" };
    }
    if (
      input.presence.kind === "absent" &&
      input.absenceMisses >= absenceRequired
    ) {
      return { action: "end", reason: "calendar_end" };
    }
    // Past end with weaker confirmation but already quiet + gone metadata:
    // still require the same confirmations as normal call-gone paths below.
  }

  if (
    input.presence.kind === "left_signal" &&
    input.leaveConfirmations >= leaveRequired
  ) {
    return { action: "end", reason: "left_signal" };
  }

  if (
    input.presence.kind === "absent" &&
    input.absenceMisses >= absenceRequired
  ) {
    return { action: "end", reason: "absent" };
  }

  return { action: "continue" };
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

function parseIsoMs(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}
