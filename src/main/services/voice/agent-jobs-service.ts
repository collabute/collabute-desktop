import {
  approvalParts,
  isActiveJob,
  parseAgentJob,
  type AgentJob,
  type AgentJobAction,
  type AgentJobLookup,
} from "../../../shared/agent-jobs";
import {
  decideNotification,
  spokenDigest,
  type FinishedJob,
  type JobEventKind,
  type SpeakLater,
  type UserState,
} from "./notify-policy";

/** One row of the notch tray (Protocol.swift JobItem). */
export interface NotchJobItem {
  id: string;
  title: string;
  status: AgentJob["status"];
  detail?: string;
  progress?: number;
  /** Running in a cloud browser: the row offers Watch. */
  watchable?: boolean;
}

export interface NotchJobsMessage {
  running: number;
  progress: number;
  items: NotchJobItem[];
}

export type JobAction = AgentJobAction;

export interface AgentJobsHooks {
  /** Authenticated API call; resolves the parsed JSON body or throws. */
  request: (method: "GET" | "POST", path: string) => Promise<unknown>;
  userState: () => UserState;
  /**
   * Says a line through the voice agent with its notch card. False when the
   * agent is busy talking or listening; the line waits and is tried again.
   */
  announce: (input: {
    text: string;
    title: string;
    detail?: string;
    /** What a job's approval acts on (a script, text, command): shown, never said. */
    preview?: string;
    /** A job waiting on a yes: show Approve / Deny and listen for one. */
    decisionJobId?: string;
    /** A finished job: an Open button for its result. */
    openJobId?: string;
  }) => boolean;
  /**
   * Hands a finished job's line to an open Flow Live call, which says it.
   * False when no call can take it right now.
   */
  tellLive?: (text: string) => boolean;
  /**
   * A Flow Live call is open (busy or not). While it is, finished jobs are
   * said on the call only: no push or card that would tell them twice.
   */
  inLiveCall?: () => boolean;
  /** A quiet card on the notch, no sound. */
  showChip: (input: {
    title: string;
    detail?: string;
    preview?: string;
    decisionJobId?: string;
  }) => void;
  chime: () => void;
  push: (input: {
    title: string;
    body: string;
    conversationId: string;
  }) => void;
  openConversation: (conversationId: string) => void;
  /** Shows a job's cloud browser live. */
  watch?: (jobId: string, title: string) => Promise<boolean>;
  setNotchJobs: (message: NotchJobsMessage) => void;
  /** The job list changed: the main window's Activity and Flow home. */
  onJobsChanged?: (jobs: AgentJob[]) => void;
  now?: () => number;
}

interface WaitingLine {
  job: FinishedJob;
  /** "live": for the open Flow Live call; plain "free" once the call ends. */
  until: SpeakLater | "free" | "live";
  queuedAt: number;
}

/** Jobs whose result was said remembered this many, so none is said twice. */
const SAID_MEMORY = 500;

/** A lookup by id that takes longer counts as an error; the card retries. */
export const LOOKUP_TIMEOUT_MS = 10_000;
/** Finished jobs stay in the tray this long. */
const RECENT_MS = 30 * 60_000;
const TRAY_ROWS = 6;
/** How often deferred lines check whether they can be spoken yet. */
const WAIT_TICK_MS = 2_000;
/** After this long without input the user counts as back once input resumes. */
const BACK_IDLE_MS = 60_000;
/** Speaking waits this long after the last keystroke. */
const QUIET_FOR_MS = 4_000;
/** Give simultaneous completions a moment to arrive, then say them together. */
const BURST_MS = 1_500;
/**
 * A result older than this isn't said out loud any more; it stays in the
 * tray and Activity. Without it a line held for a meeting, typing or time
 * away could play hours later.
 */
const SPEAK_WITHIN_MS = 10 * 60_000;
/**
 * The detail meeting-service sets when a Mac job lost its run because the
 * app quit or the Mac slept (MacAgentJobsService.reconcile). The user caused
 * it, and it lands right after launch or wake: a quiet card, never speech.
 */
const LOST_RUN_DETAILS = new Set([
  "The app closed mid-run",
  "Your Mac went offline",
]);

/**
 * Background jobs on the desktop: keeps the list from the API and live
 * pushes, tells the user about finished jobs and questions in the way the
 * notification policy picks, and drives the notch tray.
 */
export class AgentJobsService {
  private readonly jobs = new Map<string, AgentJob>();
  private waiting: WaitingLine[] = [];
  /** Jobs whose result was already said, live or out loud. */
  private readonly said = new Set<string>();
  private waitTimer: NodeJS.Timeout | null = null;
  private burstTimer: NodeJS.Timeout | null = null;
  private disposed = false;
  /** The first list has loaded; until then every job is old news. */
  private loaded = false;
  /** Goes up on sign-out and account switch; answers from before are dropped. */
  private generation = 0;
  /**
   * Jobs only a chat card's lookup brought in. They may be stale, so the
   * notch leaves them out until a push or a list confirms them.
   */
  private readonly lookedUp = new Set<string>();

  constructor(private readonly hooks: AgentJobsHooks) {}

  private now(): number {
    return (this.hooks.now ?? Date.now)();
  }

  /**
   * Loads the list again (start-up, reconnect). Only a job this app already
   * knew can be news, and only once the first list has loaded: everything in
   * that first list, and jobs first seen in a later one, are shown, not said.
   */
  async refresh(): Promise<void> {
    const asked = this.generation;
    try {
      const body = (await this.hooks.request("GET", "/api/agent-jobs")) as {
        jobs?: unknown[];
      };
      if (asked !== this.generation) return;
      const announce = this.loaded;
      for (const raw of body.jobs ?? []) {
        const job = parseAgentJob(raw);
        if (job) {
          this.lookedUp.delete(job.id);
          this.apply(job, { announce: announce && this.jobs.has(job.id) });
        }
      }
      this.loaded = true;
      this.publish();
    } catch (error) {
      console.warn("[AgentJobs] could not load jobs", error);
    }
  }

  /** A live `agent-job:updated` push. */
  update(job: AgentJob): void {
    this.lookedUp.delete(job.id);
    this.apply(job, { announce: true });
    this.publish();
  }

  list(): AgentJob[] {
    return [...this.jobs.values()].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }

  /**
   * One job by id, for a chat card whose job isn't in the list (the list is
   * only the newest jobs, and may not have loaded yet). A job found on the
   * server joins the list, so later pushes keep it current.
   */
  async lookup(jobId: string): Promise<AgentJobLookup> {
    const known = this.jobs.get(jobId);
    if (known) return { status: "found", job: known };
    const asked = this.generation;
    try {
      const raw = await withTimeout(
        this.hooks.request(
          "GET",
          `/api/agent-jobs/${encodeURIComponent(jobId)}`
        ),
        LOOKUP_TIMEOUT_MS
      );
      // Signed out or switched account meanwhile: not this account's job.
      if (asked !== this.generation) return { status: "error" };
      const job = parseAgentJob(raw);
      if (!job) return { status: "error" };
      // A push may have landed while this was in flight; it is newer.
      if (!this.jobs.has(job.id)) {
        this.lookedUp.add(job.id);
        this.apply(job, { announce: false });
        this.publish();
      }
      return { status: "found", job: this.jobs.get(job.id) ?? job };
    } catch (error) {
      return asked === this.generation && httpStatusOf(error) === 404
        ? { status: "not_found" }
        : { status: "error" };
    }
  }

  /**
   * Sign-out or account switch: drop the last account's jobs, waiting lines
   * and lookups, and clear the notch and every window's list.
   */
  reset(): void {
    this.generation += 1;
    this.jobs.clear();
    this.lookedUp.clear();
    this.waiting = [];
    this.said.clear();
    if (this.waitTimer) clearInterval(this.waitTimer);
    if (this.burstTimer) clearTimeout(this.burstTimer);
    this.waitTimer = null;
    this.burstTimer = null;
    this.loaded = false;
    this.publish();
  }

  async act(action: JobAction, jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (action === "open") {
      if (job) this.hooks.openConversation(job.conversationId);
      return;
    }
    if (action === "watch") {
      if (job) void this.hooks.watch?.(job.id, job.title);
      return;
    }
    const asked = this.generation;
    try {
      const raw = await this.hooks.request(
        "POST",
        `/api/agent-jobs/${encodeURIComponent(jobId)}/${action}`
      );
      // Signed out or switched account meanwhile: not this account's job.
      if (asked !== this.generation) return;
      const updated = parseAgentJob(raw);
      if (updated) this.update(updated);
    } catch (error) {
      console.warn(`[AgentJobs] ${action} failed`, error);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.waitTimer) clearInterval(this.waitTimer);
    if (this.burstTimer) clearTimeout(this.burstTimer);
  }

  private apply(job: AgentJob, options: { announce: boolean }): void {
    const previous = this.jobs.get(job.id);
    this.jobs.set(job.id, job);
    if (!options.announce || previous?.status === job.status) return;
    if (job.status === "needs_you" && job.approval) {
      this.tell("needs_you", job);
    } else if (
      (job.status === "done" || job.status === "failed") &&
      (!previous || isActiveJob(previous))
    ) {
      this.tell(job.status, job);
    }
  }

  private tell(kind: JobEventKind, job: AgentJob): void {
    const decision = decideNotification(this.hooks.userState(), kind);

    if (kind === "needs_you") {
      // What the approval acts on is shown on the card, not read out.
      const { ask: question, preview } = approvalParts(
        job.approval?.question ?? job.detail ?? job.title
      );
      const card = {
        title: job.title,
        detail: question,
        ...(preview ? { preview } : {}),
        decisionJobId: job.id,
      };
      if (
        decision.channel === "speak" &&
        this.hooks.announce({ text: question, ...card })
      )
        return;
      if (decision.channel === "push") {
        this.hooks.push({
          title: job.title,
          body: preview
            ? `${question} “${preview.length > 200 ? `${preview.slice(0, 199)}…` : preview}”`
            : question,
          conversationId: job.conversationId,
        });
        return;
      }
      if (decision.channel === "chime") this.hooks.chime();
      this.hooks.showChip(card);
      return;
    }

    const finished = this.toFinished(job);
    if (this.said.has(job.id) || this.waiting.some((line) => line.job.id === job.id))
      return;
    if (
      (job.detail !== null && LOST_RUN_DETAILS.has(job.detail)) ||
      this.now() - finished.finishedAt > SPEAK_WITHIN_MS
    ) {
      this.hooks.showChip({
        title: job.title,
        detail: job.detail ?? undefined,
      });
      return;
    }
    // The user is still on a Flow Live call: it tells them now, in its voice.
    const line = spokenDigest([finished]);
    if (line && this.hooks.tellLive?.(line)) {
      this.markSaid([finished]);
      return;
    }
    // The call is busy: the line waits for it, with no card or push meanwhile.
    if (this.hooks.inLiveCall?.()) {
      this.waiting.push({ job: finished, until: "live", queuedAt: this.now() });
      this.armWaitTimer();
      return;
    }
    if (decision.channel === "push") {
      this.hooks.push({
        title: job.title,
        body: finished.spokenSummary ?? job.detail ?? "Done",
        conversationId: job.conversationId,
      });
    } else if (decision.channel === "chip") {
      this.hooks.showChip({
        title: job.title,
        detail: job.detail ?? undefined,
      });
    }
    this.waiting.push({
      job: finished,
      until: decision.speakLater ?? "free",
      queuedAt: this.now(),
    });
    if (decision.channel === "speak") this.scheduleBurst();
    else this.armWaitTimer();
  }

  /** Lets a few completions land together, then speaks them as one line. */
  private scheduleBurst(): void {
    if (this.burstTimer) return;
    this.burstTimer = setTimeout(() => {
      this.burstTimer = null;
      this.flush();
    }, BURST_MS);
    this.burstTimer.unref?.();
  }

  private armWaitTimer(): void {
    if (this.waitTimer || this.disposed) return;
    this.waitTimer = setInterval(() => this.flush(), WAIT_TICK_MS);
    this.waitTimer.unref?.();
  }

  /** Speaks every waiting line whose moment has come, as one digest. */
  private flush(): void {
    const state = this.hooks.userState();
    const quiet = !state.usingVoice && state.idleMs >= QUIET_FOR_MS;
    const present = !state.screenLocked && state.idleMs < BACK_IDLE_MS;
    const now = this.now();
    this.waiting = this.waiting.filter(
      ({ queuedAt }) => now - queuedAt <= SPEAK_WITHIN_MS
    );
    // A line held while a Flow Live call was busy goes to that call once it's free.
    if (this.waiting.length > 0 && this.hooks.tellLive) {
      const text = spokenDigest(this.waiting.map(({ job }) => job));
      if (text && this.hooks.tellLive(text)) {
        this.markSaid(this.waiting.map(({ job }) => job));
        this.waiting = [];
      }
    }
    // The call ended before it could say them: they wait like any other line.
    if (!this.hooks.inLiveCall?.()) {
      for (const line of this.waiting) {
        if (line.until === "live") line.until = "free";
      }
    }

    const ready = this.waiting.filter(({ until }) => {
      if (until === "live") return false;
      if (until === "free") return true;
      if (until === "meeting_end") return !state.inMeeting;
      if (until === "idle") return quiet;
      return present;
    });
    if (ready.length > 0 && !state.inMeeting && !state.focusOn) {
      const text = spokenDigest(ready.map(({ job }) => job));
      const single = ready.length === 1 ? ready[0].job : null;
      const spoken =
        text &&
        this.hooks.announce({
          text,
          title: single ? single.title : `${ready.length} jobs finished`,
          detail: single
            ? (this.jobs.get(single.id)?.detail ?? undefined)
            : undefined,
          openJobId: single?.id,
        });
      if (spoken) {
        this.markSaid(ready.map(({ job }) => job));
        this.waiting = this.waiting.filter((line) => !ready.includes(line));
      }
    }

    if (this.waiting.length === 0 && this.waitTimer) {
      clearInterval(this.waitTimer);
      this.waitTimer = null;
    } else if (this.waiting.length > 0) {
      this.armWaitTimer();
    }
  }

  private markSaid(jobs: FinishedJob[]): void {
    if (this.said.size > SAID_MEMORY) this.said.clear();
    for (const job of jobs) this.said.add(job.id);
  }

  private toFinished(job: AgentJob): FinishedJob {
    return {
      id: job.id,
      title: job.title,
      status: job.status === "failed" ? "failed" : "done",
      spokenSummary: job.spokenSummary,
      finishedAt: job.finishedAt ? Date.parse(job.finishedAt) : this.now(),
    };
  }

  /** The tray: questions first, then running jobs, then recent results. */
  private publish(): void {
    const now = this.now();
    const all = this.list();
    const tray = all.filter((job) => !this.lookedUp.has(job.id));
    const rank = (job: AgentJob) =>
      job.status === "needs_you" ? 0 : isActiveJob(job) ? 1 : 2;
    const visible = tray
      .filter(
        (job) =>
          isActiveJob(job) ||
          (job.finishedAt !== null &&
            now - Date.parse(job.finishedAt) < RECENT_MS)
      )
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, TRAY_ROWS);
    const active = tray.filter(isActiveJob);
    const progress =
      active.length === 0
        ? 0
        : active.reduce((sum, job) => sum + (job.progress ?? 0.1), 0) /
          active.length;
    this.hooks.setNotchJobs({
      running: active.length,
      progress,
      items: visible.map((job) => ({
        id: job.id,
        title: job.title,
        status: job.status,
        ...(job.detail ? { detail: job.detail } : {}),
        ...(job.progress !== null ? { progress: job.progress } : {}),
        ...(job.watchable && isActiveJob(job) ? { watchable: true } : {}),
      })),
    });
    this.hooks.onJobsChanged?.(all);
  }
}

/** A notch button id like "approve:<jobId>"; null for anything else. */
export function parseJobAction(
  id: string
): { action: JobAction; jobId: string } | null {
  const match = /^(approve|deny|cancel|open|watch):(.+)$/.exec(id);
  return match ? { action: match[1] as JobAction, jobId: match[2] } : null;
}

/**
 * The HTTP status of a failed API call: `status` on the error, or the
 * "(404)" the main process's request helper puts at the end of its message.
 */
export function httpStatusOf(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const status = (error as { status?: unknown }).status;
  if (typeof status === "number") return status;
  const message = (error as { message?: unknown }).message;
  const match =
    typeof message === "string" ? /\((\d{3})\)\s*$/.exec(message) : null;
  return match ? Number(match[1]) : null;
}

/** Rejects with a timeout error when `promise` takes longer than `ms`. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
