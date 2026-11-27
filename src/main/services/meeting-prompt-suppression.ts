import {
  extractMeetingCode,
  normalizeMeetingUrl,
} from "./meeting-end-detection";
import { stripMeetingTitleDecorations } from "./meeting-join-detection";

/**
 * Decides whether the "take notes" meeting prompt may show.
 *
 * One call can reach the prompt under many ids: the detector fingerprints
 * change whenever a browser title flips ("Meet – abc-defg-hij" vs "… - Camera
 * and microphone recording") or the URL gains query params, and the calendar
 * reminder keys by event id. So a meeting is a set of identities and two
 * prompts are the same meeting when ANY identity matches.
 */

export interface MeetingPromptIdentityInput {
  eventId?: string | null;
  meetingUrl?: string | null;
  title?: string | null;
  sourceApp?: string | null;
  detectionId?: string | null;
}

export type MeetingPromptDecision =
  | { allowed: true }
  | { allowed: false; reason: "dismissed" | "rate-limited" };

export interface MeetingPromptSuppressionOptions {
  now?: () => number;
  /** Minimum gap between two prompts for the same meeting. */
  rateLimitMs?: number;
  /** How long a dismissal outlives the meeting's reported end. */
  endGraceMs?: number;
  /** Hard cap on a dismissal, for meetings whose end is never reported. */
  dismissTtlMs?: number;
}

export const MEETING_PROMPT_RATE_LIMIT_MS = 10 * 60 * 1000;
export const MEETING_PROMPT_END_GRACE_MS = 2 * 60 * 1000;
export const MEETING_PROMPT_DISMISS_TTL_MS = 3 * 60 * 60 * 1000;

const BROWSER_OR_PRODUCT_SUFFIX =
  /\s*[-|–—:]\s*(google chrome|chrome|chromium|helium|arc|dia|brave|brave browser|microsoft edge|edge|safari|firefox|mozilla firefox|vivaldi|opera|zen browser|zen|google meet|meet|zoom|zoom workplace|microsoft teams|teams|webex|cisco webex)\s*$/i;

const MEET_PREFIX = /^(google\s+)?meet\s*[-|–—:]\s*/i;

const PLACEHOLDER_TITLES = new Set(["", "meeting", "current meeting"]);

/** Title without unread counts, recording/status suffixes, browser or product names. */
export function normalizeMeetingPromptTitle(
  title: string | null | undefined
): string | null {
  if (!title) return null;
  let cleaned = stripMeetingTitleDecorations(title);
  let previous = "";
  while (previous !== cleaned) {
    previous = cleaned;
    cleaned = stripMeetingTitleDecorations(
      cleaned.replace(BROWSER_OR_PRODUCT_SUFFIX, "").replace(MEET_PREFIX, "")
    );
  }
  const value = cleaned.toLowerCase().replace(/\s+/g, " ").trim();
  return PLACEHOLDER_TITLES.has(value) ? null : value;
}

/** Stable per-meeting ids from a URL: Meet code, Zoom meeting id, Teams thread. */
function meetingUrlIdentities(url: string): string[] {
  const ids: string[] = [];
  const normalized = normalizeMeetingUrl(url);
  if (normalized) ids.push(`url:${normalized}`);

  let parsed: URL | null = null;
  try {
    parsed = new URL(url.trim());
  } catch {
    parsed = null;
  }
  if (!parsed) return ids;

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host === "meet.google.com") {
    const code = extractMeetingCode(path.replace(/\//g, " "));
    if (code) ids.push(`code:${code}`);
  } else if (host === "zoom.us" || host.endsWith(".zoom.us")) {
    const zoomId = path.match(/\/(?:j|w|wc|s)\/(\d{9,12})(?:\/|$)/i)?.[1];
    if (zoomId) ids.push(`zoom:${zoomId}`);
  } else if (host === "teams.microsoft.com" || host === "teams.live.com") {
    const thread = path.match(/\/meetup-join\/([^/]+)/i)?.[1];
    if (thread) {
      let decoded = thread;
      try {
        decoded = decodeURIComponent(thread);
      } catch {
        decoded = thread;
      }
      ids.push(`teams:${decoded.toLowerCase()}`);
    }
  }
  return ids;
}

/** Every identity a prompt for this meeting can be recognised by. */
export function meetingPromptIdentities(
  input: MeetingPromptIdentityInput
): string[] {
  const ids = new Set<string>();

  const eventId = input.eventId?.trim();
  if (eventId) {
    if (eventId.startsWith("detected:")) {
      ids.add(`detection:${eventId.slice("detected:".length)}`);
    } else {
      ids.add(`event:${eventId}`);
    }
  }

  const detectionId = input.detectionId?.trim();
  if (detectionId) ids.add(`detection:${detectionId}`);

  const url = input.meetingUrl?.trim();
  if (url) {
    for (const id of meetingUrlIdentities(url)) ids.add(id);
  }

  const rawTitle = input.title?.trim();
  if (rawTitle) {
    const code = extractMeetingCode(rawTitle);
    if (code) ids.add(`code:${code}`);
  }

  const sourceApp = input.sourceApp?.trim().toLowerCase();
  const title = normalizeMeetingPromptTitle(rawTitle);
  if (sourceApp && title) {
    ids.add(`title:${sourceApp}::${title}`);
  }

  return [...ids];
}

/** Reads the renderer's dismiss payload; undefined unless it names a meeting. */
export function parseMeetingPromptDismissInput(
  value: unknown
): MeetingPromptIdentityInput | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const text = (key: string): string | undefined => {
    const field = record[key];
    return typeof field === "string" && field.trim()
      ? field.trim().slice(0, 2048)
      : undefined;
  };
  const input: MeetingPromptIdentityInput = {
    eventId: text("eventId"),
    title: text("title"),
    meetingUrl: text("meetingUrl"),
    sourceApp: text("sourceApp"),
    detectionId: text("detectionId"),
  };
  return meetingPromptIdentities(input).length > 0 ? input : undefined;
}

/** True when two prompt inputs share any identity (same meeting). */
export function isSameMeetingPrompt(
  a: MeetingPromptIdentityInput,
  b: MeetingPromptIdentityInput
): boolean {
  const ids = new Set(meetingPromptIdentities(a));
  return meetingPromptIdentities(b).some((id) => ids.has(id));
}

interface Dismissal {
  ids: Set<string>;
  dismissedAt: number;
  endedAt: number | null;
}

export class MeetingPromptSuppression {
  private readonly now: () => number;
  private readonly rateLimitMs: number;
  private readonly endGraceMs: number;
  private readonly dismissTtlMs: number;
  private dismissals: Dismissal[] = [];
  private readonly lastShownAt = new Map<string, number>();

  constructor(options: MeetingPromptSuppressionOptions = {}) {
    this.now = options.now ?? Date.now;
    this.rateLimitMs = options.rateLimitMs ?? MEETING_PROMPT_RATE_LIMIT_MS;
    this.endGraceMs = options.endGraceMs ?? MEETING_PROMPT_END_GRACE_MS;
    this.dismissTtlMs = options.dismissTtlMs ?? MEETING_PROMPT_DISMISS_TTL_MS;
  }

  /**
   * Whether a prompt for this meeting may show now. A sighting of a dismissed
   * meeting also counts as "still in it": its ids join the dismissal and an
   * end reported moments ago (flapping) is forgotten.
   */
  evaluate(input: MeetingPromptIdentityInput): MeetingPromptDecision {
    this.prune();
    const ids = meetingPromptIdentities(input);
    if (ids.length === 0) {
      return { allowed: true };
    }

    const dismissal = this.findDismissal(ids);
    if (dismissal) {
      for (const id of ids) dismissal.ids.add(id);
      dismissal.endedAt = null;
      return { allowed: false, reason: "dismissed" };
    }

    const now = this.now();
    for (const id of ids) {
      const shownAt = this.lastShownAt.get(id);
      if (shownAt !== undefined && now - shownAt < this.rateLimitMs) {
        return { allowed: false, reason: "rate-limited" };
      }
    }
    return { allowed: true };
  }

  /**
   * Records a prompt for this meeting as shown now. Returns an undo for a
   * prompt that was reserved but never shown (e.g. the detection went stale).
   */
  markShown(input: MeetingPromptIdentityInput): () => void {
    const ids = meetingPromptIdentities(input);
    const now = this.now();
    const previous = new Map<string, number | undefined>();
    for (const id of ids) {
      previous.set(id, this.lastShownAt.get(id));
      this.lastShownAt.set(id, now);
    }
    return () => {
      for (const [id, shownAt] of previous) {
        if (this.lastShownAt.get(id) !== now) continue;
        if (shownAt === undefined) this.lastShownAt.delete(id);
        else this.lastShownAt.set(id, shownAt);
      }
    };
  }

  /** "Not now": no prompt for this meeting for the rest of its session. */
  dismiss(input: MeetingPromptIdentityInput): void {
    this.prune();
    const ids = meetingPromptIdentities(input);
    if (ids.length === 0) return;

    const now = this.now();
    const existing = this.findDismissal(ids);
    if (existing) {
      for (const id of ids) existing.ids.add(id);
      existing.dismissedAt = now;
      existing.endedAt = null;
      return;
    }
    this.dismissals.push({
      ids: new Set(ids),
      dismissedAt: now,
      endedAt: null,
    });
  }

  /** The detector says the meeting ended; its dismissal lapses after the grace. */
  meetingEnded(input: MeetingPromptIdentityInput): void {
    const ids = meetingPromptIdentities(input);
    if (ids.length === 0) return;
    const now = this.now();
    for (const dismissal of this.dismissals) {
      if (
        ids.some((id) => dismissal.ids.has(id)) &&
        dismissal.endedAt === null
      ) {
        dismissal.endedAt = now;
      }
    }
  }

  isDismissed(input: MeetingPromptIdentityInput): boolean {
    this.prune();
    return this.findDismissal(meetingPromptIdentities(input)) !== null;
  }

  private findDismissal(ids: string[]): Dismissal | null {
    return (
      this.dismissals.find((dismissal) =>
        ids.some((id) => dismissal.ids.has(id))
      ) ?? null
    );
  }

  private prune(): void {
    const now = this.now();
    this.dismissals = this.dismissals.filter(
      (dismissal) =>
        now - dismissal.dismissedAt < this.dismissTtlMs &&
        (dismissal.endedAt === null ||
          now - dismissal.endedAt < this.endGraceMs)
    );
    for (const [id, shownAt] of this.lastShownAt) {
      if (now - shownAt >= this.rateLimitMs) this.lastShownAt.delete(id);
    }
  }
}
