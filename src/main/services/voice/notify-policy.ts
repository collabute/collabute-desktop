/**
 * How to tell the user a background job finished or needs them, from what
 * they are doing right now. Pure, so every row of the design table
 * (docs/superpowers/specs/2026-10-22-voice-agent-design.md, "Notification
 * policy") is a unit test.
 */
export interface UserState {
  /** A meeting is recording, or another app holds the mic for a call. */
  inMeeting: boolean;
  /** Milliseconds since the last keyboard or mouse input. */
  idleMs: number;
  screenLocked: boolean;
  /** macOS Focus / Do Not Disturb, when we can tell. */
  focusOn: boolean;
  /** The user is dictating or talking to the agent right now. */
  usingVoice: boolean;
}

export type JobEventKind = "done" | "failed" | "needs_you";

/**
 * speak: Sarah says it now (then listens for a follow-up).
 * chip: a quiet notch card, no sound.
 * chime: a soft sound and the expanded card.
 * push: a system notification, for someone away from the Mac.
 */
export type NotifyChannel = "speak" | "chip" | "chime" | "push";

/** When a deferred spoken line should play. */
export type SpeakLater = "meeting_end" | "idle" | "return";

export interface NotifyDecision {
  channel: NotifyChannel;
  /** Also say it once this happens (in a meeting, typing, away). */
  speakLater?: SpeakLater;
}

/** No input for this long and the user counts as away. */
export const AWAY_AFTER_MS = 5 * 60_000;
/** Typing within this long counts as busy; speech waits until it passes. */
export const TYPING_WINDOW_MS = 4_000;

export function decideNotification(
  state: UserState,
  event: JobEventKind
): NotifyDecision {
  const needsYou = event === "needs_you";

  if (state.focusOn) return { channel: "chip" };

  if (state.screenLocked || state.idleMs >= AWAY_AFTER_MS) {
    return { channel: "push", speakLater: "return" };
  }

  if (state.inMeeting) {
    return needsYou
      ? { channel: "chip" }
      : { channel: "chip", speakLater: "meeting_end" };
  }

  if (state.usingVoice || state.idleMs < TYPING_WINDOW_MS) {
    return needsYou
      ? { channel: "chime" }
      : { channel: "chip", speakLater: "idle" };
  }

  return { channel: "speak" };
}

/** Completions this close together are spoken as one digest. */
export const DIGEST_WINDOW_MS = 60_000;

export interface FinishedJob {
  id: string;
  title: string;
  status: "done" | "failed";
  /** What the agent said about it, short enough to speak. */
  spokenSummary?: string | null;
  finishedAt: number;
}

/**
 * What to say for finished jobs waiting to be spoken. One job gets its own
 * summary; several become one line, so a burst of completions isn't read
 * out one by one.
 */
export function spokenDigest(jobs: FinishedJob[]): string | null {
  if (jobs.length === 0) return null;
  if (jobs.length === 1) {
    const [job] = jobs;
    if (job.spokenSummary?.trim()) return job.spokenSummary.trim();
    return job.status === "done"
      ? `${job.title} is done.`
      : `${job.title} didn't work out. It's in the app.`;
  }
  const done = jobs.filter((job) => job.status === "done");
  const failed = jobs.filter((job) => job.status === "failed");
  const parts: string[] = [];
  if (done.length > 0) {
    parts.push(
      `${countWord(done.length)} ${done.length === 1 ? "thing is" : "things are"} done: ${joinTitles(done)}.`
    );
  }
  if (failed.length > 0) {
    parts.push(
      `${joinTitles(failed)} didn't work out. ${failed.length === 1 ? "It's" : "They're"} in the app.`
    );
  }
  return parts.join(" ");
}

/** Finished jobs that arrived within one window of the first are batched. */
export function shouldBatch(
  waiting: FinishedJob[],
  next: FinishedJob
): boolean {
  const first = waiting[0];
  return (
    first !== undefined &&
    next.finishedAt - first.finishedAt <= DIGEST_WINDOW_MS
  );
}

function joinTitles(jobs: FinishedJob[]): string {
  const titles = jobs.map((job) => job.title);
  if (titles.length <= 1) return titles.join("");
  return `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`;
}

function countWord(n: number): string {
  return ["Zero", "One", "Two", "Three", "Four", "Five"][n] ?? String(n);
}
