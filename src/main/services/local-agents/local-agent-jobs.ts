import { randomUUID } from "node:crypto";
import type { LocalAgentsService, ManagedRun } from "./local-agents-service";
import type { LocalProjects } from "./projects";
import { autoDecision, friendlyRunError, type Autonomy } from "./run-policy";
import {
  LOCAL_AGENT_LABELS,
  type ApprovalDecision,
  type ApprovalRequest,
  type FlowBrowser,
  type FlowMacApps,
  type LocalAgentId,
  type RunEvent,
} from "./types";

/**
 * Flow's jobs that run on this Mac. The meeting-service creates the job
 * (agent_jobs, executor `mac_app`) when the user asks Flow for coding work,
 * then sends `local-agent:start` over the notification socket. This runs it
 * with the chosen agent in the project's folder and reports progress back
 * (POST /api/agent-jobs/:id/events), which every screen sees as
 * `agent-job:updated`: the notch row, Flow's spoken questions and the line it
 * says at the end.
 */

/** What the desktop tells the server about its agents (`local-agents:presence`). */
export type MacAgentsPresence = {
  agents: Array<{
    id: LocalAgentId;
    version: string | null;
    signedIn: boolean;
  }>;
  projects: Array<{ name: string; repo: string | null }>;
  preferred: LocalAgentId | null;
  /** Jobs running here; the server fails any other active Mac job. */
  activeJobs: string[];
};

export type MacAgentStart = {
  jobId: string;
  agent: LocalAgentId;
  title: string;
  task: string;
  /** A project name from presence; optional in computer mode. */
  project?: string;
  /** "computer": the run also gets the user's Chrome and Mac apps through Flow. */
  mode?: "code" | "computer";
};

/** One report, as POST /api/agent-jobs/:id/events takes it. */
export type MacAgentReport =
  | { type: "started"; agent: LocalAgentId }
  | {
      type: "step";
      label: string;
      status: "started" | "complete" | "error";
      key?: string;
    }
  | { type: "needs_you"; approvalId: string; kind: string; question: string }
  | { type: "resumed"; approved: boolean }
  | {
      type: "usage";
      inputTokens?: number;
      outputTokens?: number;
      costUsd?: number;
    }
  | {
      type: "done";
      status: "completed" | "failed" | "interrupted";
      summary?: string;
      error?: string;
    };

export type LocalAgentJobsDeps = {
  service: Pick<LocalAgentsService, "start" | "status">;
  projects: Pick<LocalProjects, "list" | "resolve">;
  /** Sends reports for a job; throws when the server didn't take them. */
  report(jobId: string, events: MacAgentReport[]): Promise<void>;
  preferred?(): LocalAgentId | null;
  /** Agents the user turned off in Settings aren't offered to Flow. */
  isEnabled?(id: LocalAgentId): boolean;
  /** A job started or ended here: presence should be sent again. */
  onJobsChanged?(): void;
  /** How much runs may do without asking; "commands" when unset. */
  autonomy?(): Autonomy;
  /** The user's Chrome, for runs in computer mode. */
  browser?: FlowBrowser;
  /** The user's Mac apps (Accessibility), for runs in computer mode. */
  mac?: FlowMacApps;
  /** Where computer-mode runs without a project work (notes, downloads). */
  scratchDir?(): string;
  /** Steps are batched this long; questions and the end go at once. */
  flushMs?: number;
  log?(line: string): void;
};

/** What the agent is told about working for Flow, on top of Flow's tool rules. */
export function jobInstructions(
  title: string,
  mode: "code" | "computer" = "code"
): string {
  if (mode === "computer") {
    return [
      `The user asked for this through Flow: "${title}". It's a task in their apps and websites, not coding.`,
      "Do it with the `flow` mac_* tools (their Mac apps) and browser_* tools (their Chrome), not shell scripts.",
      "Don't send, buy, book, post or delete anything the task didn't ask for.",
    ].join(" ");
  }
  return [
    `The user asked for this through Flow: "${title}".`,
    "If you change code, work on a new git branch, never directly on main, master or develop.",
    "Don't push, open a pull request, deploy or delete anything unless the task asks for it.",
    "Read and search files with your file tools, not shell commands like cat or grep: the user is asked out loud before each shell command.",
  ].join(" ");
}

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** "Claude wants to run "bun test". Allow it?" — what Flow says and the notch shows. */
export function approvalQuestion(
  agent: LocalAgentId,
  request: ApprovalRequest
): string {
  const label = LOCAL_AGENT_LABELS[agent];
  const action = clip(request.title.replace(/`([^`]*)`/g, '"$1"').trim(), 160);
  const verb = action.charAt(0).toLowerCase() + action.slice(1);
  return `${label} wants to ${verb}. Allow it?`;
}

type Pending = {
  request: ApprovalRequest;
  resolve: (decision: ApprovalDecision) => void;
};

type JobState = {
  start: MacAgentStart;
  /** The project folder; edits inside it may go ahead without asking. */
  cwd: string;
  run: ManagedRun | null;
  pending: Pending[];
  /** An open ask_user question; the user's next words answer it. */
  question: { id: string; resolve: (answer: string) => void } | null;
  queue: MacAgentReport[];
  timer: NodeJS.Timeout | null;
  /** Reports go out one batch at a time, in order. */
  sending: Promise<void>;
  lastUsage: Extract<MacAgentReport, { type: "usage" }> | null;
  stopped: boolean;
};

export class LocalAgentJobs {
  private readonly jobs = new Map<string, JobState>();

  constructor(private readonly deps: LocalAgentJobsDeps) {}

  private log(line: string): void {
    this.deps.log?.(line);
  }

  /** What to report as `local-agents:presence`. */
  async presence(
    options: { refresh?: boolean } = {}
  ): Promise<MacAgentsPresence> {
    const [statuses, projects] = await Promise.all([
      this.deps.service.status(options),
      this.deps.projects.list(options),
    ]);
    return {
      agents: statuses
        .filter(
          (status) =>
            status.installed && (this.deps.isEnabled?.(status.id) ?? true)
        )
        .map((status) => ({
          id: status.id,
          version: status.version ?? null,
          signedIn: status.signedIn === true,
        })),
      projects: projects.slice(0, 50).map((project) => ({
        name: project.name,
        repo: project.repo,
      })),
      preferred: this.deps.preferred?.() ?? null,
      activeJobs: [...this.jobs.keys()],
    };
  }

  has(jobId: string): boolean {
    return this.jobs.has(jobId);
  }

  /** Runs a job the server sent. Problems end the job with a reason. */
  async start(start: MacAgentStart): Promise<void> {
    if (this.jobs.has(start.jobId)) return;
    const state: JobState = {
      start,
      cwd: "",
      run: null,
      pending: [],
      question: null,
      queue: [],
      timer: null,
      sending: Promise.resolve(),
      lastUsage: null,
      stopped: false,
    };
    this.jobs.set(start.jobId, state);
    this.deps.onJobsChanged?.();
    const label = LOCAL_AGENT_LABELS[start.agent];

    const computer = start.mode === "computer";
    const project = start.project
      ? await this.deps.projects.resolve(start.project).catch(() => null)
      : null;
    const scratch =
      computer && !start.project ? this.deps.scratchDir?.() : undefined;
    const cwd = project?.path ?? scratch;
    if (!cwd) {
      this.end(state, {
        type: "done",
        status: "failed",
        error: start.project
          ? `The project "${start.project}" isn't on this Mac any more.`
          : "Say which project this is for.",
      });
      return;
    }

    state.cwd = cwd;
    // Before the run starts: its first question must not land before this.
    this.queue(state, { type: "started", agent: start.agent }, true);
    try {
      state.run = await this.deps.service.start(start.agent, {
        jobId: start.jobId,
        task: start.task,
        cwd,
        instructions: jobInstructions(
          start.title,
          computer ? "computer" : "code"
        ),
        tools: {
          notify: (text) =>
            this.queue(state, {
              type: "step",
              label: clip(text, 200),
              status: "complete",
              key: "note",
            }),
          askUser: (question, options) => this.ask(state, question, options),
          ...(computer && this.deps.browser
            ? { browser: this.deps.browser }
            : {}),
          ...(computer && this.deps.mac ? { mac: this.deps.mac } : {}),
        },
        approve: (request, signal) => this.approve(state, request, signal),
      });
    } catch (error) {
      this.end(state, {
        type: "done",
        status: "failed",
        error: friendlyRunError(
          start.agent,
          `${label} couldn't start: ${(error as Error).message}`
        ),
      });
      return;
    }
    this.log(
      `job ${start.jobId}: ${label} started in ${project?.name ?? "computer mode"}`
    );
    void this.follow(state, state.run);
  }

  /** The user answered on the notch, by voice, or on another screen. */
  decide(jobId: string, approved: boolean, approvalId?: string): boolean {
    const state = this.jobs.get(jobId);
    if (!state) return false;
    if (state.question && (!approvalId || approvalId === state.question.id)) {
      this.answer(state, approved ? "yes" : "no");
      return true;
    }
    const head = state.pending[0];
    if (!head || (approvalId && head.request.id !== approvalId)) return false;
    state.pending.shift();
    head.resolve(approved ? "allow" : "deny");
    this.queue(state, { type: "resumed", approved }, true);
    this.surfaceNext(state);
    return true;
  }

  /** The user's words for the running agent; they answer an open question first. */
  async steer(jobId: string, message: string): Promise<boolean> {
    const state = this.jobs.get(jobId);
    if (!state?.run) return false;
    if (state.question) {
      this.answer(state, message);
      return true;
    }
    await state.run.steer(message);
    return true;
  }

  async stop(jobId: string): Promise<void> {
    const state = this.jobs.get(jobId);
    if (!state) return;
    state.stopped = true;
    for (const pending of state.pending.splice(0)) pending.resolve("deny");
    if (state.question) this.answer(state, "");
    await state.run?.interrupt();
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.jobs.keys()].map((jobId) => this.stop(jobId)));
  }

  private approve(
    state: JobState,
    request: ApprovalRequest,
    signal: AbortSignal
  ): Promise<ApprovalDecision> {
    if (state.stopped) return Promise.resolve("deny");
    // Plain reads, and edits inside the project unless the user wants to OK
    // those too, don't need to interrupt them.
    if (
      autoDecision(request, state.cwd, this.deps.autonomy?.() ?? "commands")
    ) {
      return Promise.resolve("allow");
    }
    return new Promise((resolve) => {
      const pending: Pending = { request, resolve };
      state.pending.push(pending);
      signal.addEventListener(
        "abort",
        () => {
          const index = state.pending.indexOf(pending);
          if (index < 0) return;
          state.pending.splice(index, 1);
          resolve("deny");
          if (index === 0) this.surfaceNext(state);
        },
        { once: true }
      );
      if (state.pending.length === 1 && !state.question)
        this.surface(state, request);
    });
  }

  private surface(state: JobState, request: ApprovalRequest): void {
    this.queue(
      state,
      {
        type: "needs_you",
        approvalId: request.id,
        kind: request.kind,
        question: approvalQuestion(state.start.agent, request),
      },
      true
    );
  }

  private surfaceNext(state: JobState): void {
    const next = state.pending[0];
    if (next && !state.question) this.surface(state, next.request);
  }

  private ask(
    state: JobState,
    question: string,
    options: string[]
  ): Promise<string> {
    if (state.stopped) return Promise.resolve("");
    return new Promise((resolve) => {
      const id = `ask-${randomUUID()}`;
      state.question = { id, resolve };
      const choices = options.length
        ? ` (${options.slice(0, 4).join(", ")})`
        : "";
      this.queue(
        state,
        {
          type: "needs_you",
          approvalId: id,
          kind: "question",
          question: clip(
            `${LOCAL_AGENT_LABELS[state.start.agent]} asks: ${question}${choices}`,
            400
          ),
        },
        true
      );
    });
  }

  private answer(state: JobState, answer: string): void {
    const question = state.question;
    if (!question) return;
    state.question = null;
    question.resolve(answer);
    this.queue(state, { type: "resumed", approved: answer !== "no" }, true);
    this.surfaceNext(state);
  }

  private async follow(state: JobState, run: ManagedRun): Promise<void> {
    for await (const event of run.stream()) this.translate(state, event);
    const result = await run.done;
    this.end(state, {
      type: "done",
      status: result.status,
      ...(result.summary ? { summary: clip(result.summary, 20_000) } : {}),
      ...(result.error
        ? {
            error: clip(
              friendlyRunError(state.start.agent, result.error),
              2_000
            ),
          }
        : {}),
    });
  }

  private translate(state: JobState, event: RunEvent): void {
    if (event.type === "step") {
      // Started steps move the notch line; failures are worth a line too.
      if (event.status === "completed") return;
      // Flow's own notify and ask_user already reported themselves.
      if (/^Used? flow (notify|ask_user)\b/.test(event.title)) return;
      this.queue(state, {
        type: "step",
        label: clip(event.title, 200),
        status: event.status === "failed" ? "error" : "started",
        key: event.kind,
      });
    } else if (event.type === "usage") {
      state.lastUsage = {
        type: "usage",
        ...(event.inputTokens === undefined
          ? {}
          : { inputTokens: event.inputTokens }),
        ...(event.outputTokens === undefined
          ? {}
          : { outputTokens: event.outputTokens }),
        ...(event.costUsd === undefined ? {} : { costUsd: event.costUsd }),
      };
    } else if (event.type === "warning") {
      this.queue(state, {
        type: "step",
        label: clip(event.text, 200),
        status: "error",
        key: "warning",
      });
    }
  }

  private end(
    state: JobState,
    done: Extract<MacAgentReport, { type: "done" }>
  ): void {
    if (state.lastUsage) this.queue(state, state.lastUsage);
    this.queue(state, done, true);
    void state.sending.finally(() => {
      this.jobs.delete(state.start.jobId);
      this.deps.onJobsChanged?.();
    });
  }

  private queue(state: JobState, report: MacAgentReport, now = false): void {
    state.queue.push(report);
    if (now) {
      this.flush(state);
    } else if (!state.timer) {
      state.timer = setTimeout(
        () => this.flush(state),
        this.deps.flushMs ?? 1_500
      );
      state.timer.unref?.();
    }
  }

  private flush(state: JobState): void {
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    const events = state.queue.splice(0);
    if (events.length === 0) return;
    const jobId = state.start.jobId;
    state.sending = state.sending.then(async () => {
      for (let i = 0; i < events.length; i += 50) {
        const batch = events.slice(i, i + 50);
        try {
          await this.deps.report(jobId, batch);
        } catch (error) {
          // One retry; a job that can't report still runs and ends locally.
          await new Promise((resolve) => setTimeout(resolve, 2_000));
          await this.deps
            .report(jobId, batch)
            .catch(() =>
              this.log(
                `job ${jobId}: report failed: ${(error as Error).message}`
              )
            );
        }
      }
    });
  }
}
