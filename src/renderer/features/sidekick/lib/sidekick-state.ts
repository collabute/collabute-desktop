import { t } from "@renderer/lib/i18n";
import type {
  ImessageAgentSetupResult,
  ImessageAgentStatus,
  ImessageAgentTone,
} from "@shared/types";

/**
 * The single state machine behind the Sidekick pane. Every view decision
 * derives from one of these four phases.
 */
export type SidekickPhase =
  | "not_set_up"
  | "waiting_for_text"
  | "active"
  | "needs_attention";

export function deriveSidekickPhase(
  status: ImessageAgentStatus
): SidekickPhase {
  if (status.status === "error") return "needs_attention";
  if (status.connected || status.status === "active") return "active";
  if (status.enabled || status.status === "pending_setup") {
    return "waiting_for_text";
  }
  return "not_set_up";
}

/**
 * A setup code the user still needs to text, normalized to an absolute
 * expiry so it survives being persisted and reloaded.
 */
export interface StoredSidekickSetup {
  code: string;
  setupPhoneNumber: string | null;
  setupUrl: string | null;
  expiresAt: string | null;
  savedAt: string;
}

export function toStoredSetup(
  result: ImessageAgentSetupResult,
  now: Date
): StoredSidekickSetup | null {
  if (!result.code) return null;

  let expiresAt: string | null = null;
  if (result.expiresAt && !Number.isNaN(new Date(result.expiresAt).getTime())) {
    expiresAt = result.expiresAt;
  } else if (result.expiresInSeconds && result.expiresInSeconds > 0) {
    expiresAt = new Date(
      now.getTime() + result.expiresInSeconds * 1000
    ).toISOString();
  }

  return {
    code: result.code,
    setupPhoneNumber: result.setupPhoneNumber ?? null,
    setupUrl: result.setupUrl ?? null,
    expiresAt,
    savedAt: now.toISOString(),
  };
}

export function isSetupExpired(setup: StoredSidekickSetup, now: Date): boolean {
  if (!setup.expiresAt) return false;
  const expiry = new Date(setup.expiresAt).getTime();
  if (Number.isNaN(expiry)) return false;
  return expiry <= now.getTime();
}

export function setupSecondsRemaining(
  setup: StoredSidekickSetup,
  now: Date
): number | null {
  if (!setup.expiresAt) return null;
  const expiry = new Date(setup.expiresAt).getTime();
  if (Number.isNaN(expiry)) return null;
  return Math.max(0, Math.floor((expiry - now.getTime()) / 1000));
}

/** Parse a persisted setup, dropping anything malformed or already expired. */
export function parseStoredSetup(
  raw: string | null,
  now: Date
): StoredSidekickSetup | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as { code?: unknown }).code !== "string" ||
      (parsed as { code: string }).code.length === 0
    ) {
      return null;
    }
    const candidate = parsed as StoredSidekickSetup;
    const setup: StoredSidekickSetup = {
      code: candidate.code,
      setupPhoneNumber:
        typeof candidate.setupPhoneNumber === "string"
          ? candidate.setupPhoneNumber
          : null,
      setupUrl:
        typeof candidate.setupUrl === "string" ? candidate.setupUrl : null,
      expiresAt:
        typeof candidate.expiresAt === "string" ? candidate.expiresAt : null,
      savedAt:
        typeof candidate.savedAt === "string"
          ? candidate.savedAt
          : now.toISOString(),
    };
    if (isSetupExpired(setup, now)) return null;
    return setup;
  } catch {
    return null;
  }
}

/** Backend-provided pending setup wins over anything cached locally. */
export function setupFromStatus(
  status: ImessageAgentStatus,
  now: Date
): StoredSidekickSetup | null {
  const pending = status.pendingSetup;
  if (!pending?.code) return null;
  const setup: StoredSidekickSetup = {
    code: pending.code,
    setupPhoneNumber: pending.setupPhoneNumber,
    setupUrl: pending.setupUrl,
    expiresAt: pending.expiresAt,
    savedAt: now.toISOString(),
  };
  if (isSetupExpired(setup, now)) return null;
  return setup;
}

export function formatCountdown(secondsRemaining: number): string {
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// ── Voice ────────────────────────────────────────────────────────────

export const SIDEKICK_TONE_LABELS: Record<ImessageAgentTone, string> = {
  funny: "Funny",
  balanced: "Balanced",
  concise: "Concise",
};

/**
 * One sample text per tone so picking a voice is a real choice,
 * not a guess. Shown as an iMessage bubble in the Voice section.
 */
export const SIDEKICK_TONE_SAMPLES: Record<ImessageAgentTone, string> = {
  funny:
    "Standup in 15 🫡 Sarah's demoing the new dashboard — maybe skim her Figma before she asks for “quick thoughts.”",
  balanced:
    "Heads up — standup starts in 15 minutes. Sarah is demoing the new dashboard; her Figma link is in the invite.",
  concise: "Standup · 15 min · Agenda: dashboard demo (Sarah).",
};

/** The pitch conversation shown before setup — what the sidekick actually sends. */
export const SIDEKICK_PITCH_MESSAGES: Array<{
  moment: string;
  text: string;
}> = [
  {
    moment: t("Before your 10:00"),
    text: t(
      "Design review in 20. Sarah reworked the onboarding flow since last time — her Figma is in the invite if you want a quick skim."
    ),
  },
  {
    moment: t("When something stalls"),
    text: t(
      "The pricing copy is still waiting on Alex. Want me to nudge him, or move the deadline?"
    ),
  },
  {
    moment: t("After the meeting"),
    text: t(
      "Recap from your 2:00 — 3 decisions, 2 action items, one of them yours. Full notes are in Collabute."
    ),
  },
];

// ── Quiet hours ──────────────────────────────────────────────────────

/** "18:00" → "6:00 PM". Falls back to the raw value if unparseable. */
export function formatTimeLabel(time: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  const minutes = match[2];
  if (hours < 0 || hours > 23) return time;
  const period = hours < 12 ? "AM" : "PM";
  const displayHours = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHours}:${minutes} ${period}`;
}

/** Half-hour increments across the day, as {value, label} select options. */
export const QUIET_HOURS_TIME_OPTIONS: Array<{
  value: string;
  label: string;
}> = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2);
  const minutes = index % 2 === 0 ? "00" : "30";
  const value = `${String(hours).padStart(2, "0")}:${minutes}`;
  return { value, label: formatTimeLabel(value) };
});

export function formatQuietHoursSummary(
  start: string,
  end: string,
  timezone: string | null
): string {
  const range = `No texts from ${formatTimeLabel(start)} to ${formatTimeLabel(end)}`;
  return timezone ? `${range} · ${timezone}` : range;
}

export function getSystemTimezone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}
