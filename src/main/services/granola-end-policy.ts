import type { WatchedPresence } from "./meeting-end-detection";
import {
  DUAL_SILENCE_MS,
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
  graceMs?: number;
  dualSilenceMs?: number;
}

/**
 * Auto-end only after the first 5 minutes, and only when both desktop
 * (system) audio and user (mic) audio have been quiet.
 *
 * Window/title absence must not stop a live call — that path was firing
 * mid-Meet whenever Chrome tab probing flickered.
 */
export function evaluateGranolaEnd(input: GranolaEndInput): GranolaEndDecision {
  const graceMs = input.graceMs ?? WATCH_END_GRACE_MS;
  const dualSilenceMs = input.dualSilenceMs ?? DUAL_SILENCE_MS;

  if (input.powerState === "sleeping") {
    return { action: "end", reason: "sleep" };
  }

  if (
    input.watchStartedAt > 0 &&
    input.now - input.watchStartedAt < graceMs
  ) {
    return { action: "continue", deferReason: "grace" };
  }

  if (hasRecentChannelAudio(input, dualSilenceMs)) {
    return { action: "continue", deferReason: "recent_audio" };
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
