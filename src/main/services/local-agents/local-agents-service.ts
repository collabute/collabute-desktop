import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { ClaudeAgent } from "./claude-agent";
import { CodexAgent } from "./codex-agent";
import { GrokAgent } from "./grok-agent";
import type {
  ApprovalRequest,
  LocalAgent,
  LocalAgentId,
  LocalAgentStatus,
  RunEvent,
  RunOptions,
  RunResult,
} from "./types";

/** Matches the background-job limit (two concurrent jobs per user). */
export const MAX_CONCURRENT_RUNS = 2;
/** Events kept per run for late subscribers (the notch, Settings, a job). */
const HISTORY_LIMIT = 500;
/** Run logs kept on disk. */
const LOG_FILES_KEPT = 50;
const STATUS_TTL_MS = 60_000;

/** Optional hook so the app can keep the Mac awake while agents work. */
export type KeepAwake = { start(): number; stop(id: number): void };

export type RunState =
  | "running"
  | "needs_you"
  | "completed"
  | "interrupted"
  | "failed";

/** What the notch, Settings and the job row show for a run. */
export type RunSnapshot = {
  runId: string;
  agent: LocalAgentId;
  jobId?: string;
  task: string;
  cwd: string;
  state: RunState;
  startedAt: number;
  endedAt?: number;
  sessionId?: string;
  model?: string;
  /** Title of the latest step: "Ran `bun test`". */
  lastStep?: string;
  steps: number;
  lastMessage?: string;
  pendingApproval?: ApprovalRequest;
  summary?: string;
  error?: string;
  warnings: string[];
  usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number };
};

export interface ManagedRun {
  readonly runId: string;
  readonly agent: LocalAgentId;
  readonly done: Promise<RunResult>;
  snapshot(): RunSnapshot;
  /** Every event so far, then live ones, ending after `done`. */
  stream(): AsyncIterable<RunEvent>;
  steer(text: string): Promise<void>;
  interrupt(): Promise<void>;
}

export type StartOptions = RunOptions & { jobId?: string };

type ServiceOptions = {
  keepAwake?: KeepAwake;
  /** Folder for per-run JSONL logs (`<logsDir>/local-agents/`); a function when it's only known later. */
  logsDir?: string | (() => string);
  agents?: Partial<Record<LocalAgentId, LocalAgent>>;
};

class RunRecord implements ManagedRun {
  readonly done: Promise<RunResult>;
  private readonly history: RunEvent[] = [];
  private readonly listeners = new Set<(event: RunEvent | null) => void>();
  private state: RunSnapshot;
  private ended = false;

  constructor(
    readonly runId: string,
    readonly agent: LocalAgentId,
    options: StartOptions,
    private readonly controls: Pick<ManagedRun, "steer" | "interrupt">,
    done: Promise<RunResult>,
    private readonly onChange: (snapshot: RunSnapshot) => void
  ) {
    this.done = done;
    this.state = {
      runId: this.runId,
      agent,
      ...(options.jobId ? { jobId: options.jobId } : {}),
      task: options.task,
      cwd: options.cwd,
      state: "running",
      startedAt: Date.now(),
      steps: 0,
      warnings: [],
    };
  }

  snapshot(): RunSnapshot {
    return { ...this.state, warnings: [...this.state.warnings] };
  }

  steer(text: string): Promise<void> {
    return this.controls.steer(text);
  }

  interrupt(): Promise<void> {
    return this.controls.interrupt();
  }

  /** Apply one adapter event: snapshot, history, subscribers. */
  apply(event: RunEvent): void {
    if (this.ended) return;
    const s = this.state;
    switch (event.type) {
      case "started":
        s.sessionId = event.sessionId;
        s.model = event.model;
        break;
      case "message":
        s.lastMessage = event.text;
        break;
      case "step":
        if (event.status === "started") {
          s.steps += 1;
          if (event.title) s.lastStep = event.title;
        }
        break;
      case "approval":
        s.pendingApproval = event.request;
        s.state = "needs_you";
        break;
      case "approval_resolved":
        if (s.pendingApproval?.id === event.id) {
          delete s.pendingApproval;
          s.state = "running";
        }
        break;
      case "usage":
        s.usage = { ...s.usage, ...dropUndefined(event) };
        break;
      case "warning":
        s.warnings.push(event.text);
        break;
      case "done":
        s.state = event.result.status;
        s.endedAt = Date.now();
        delete s.pendingApproval;
        if (event.result.summary) s.summary = event.result.summary;
        if (event.result.error) s.error = event.result.error;
        if (event.result.sessionId) s.sessionId = event.result.sessionId;
        this.ended = true;
        break;
    }
    this.history.push(event);
    if (this.history.length > HISTORY_LIMIT)
      this.history.splice(0, this.history.length - HISTORY_LIMIT);
    for (const listener of this.listeners) listener(event);
    if (this.ended) for (const listener of this.listeners) listener(null);
    this.onChange(this.snapshot());
  }

  stream(): AsyncIterable<RunEvent> {
    const queue: RunEvent[] = [...this.history];
    let closed = this.ended;
    let wake: (() => void) | null = null;
    const listener = (event: RunEvent | null) => {
      if (event) queue.push(event);
      else closed = true;
      wake?.();
    };
    if (!closed) this.listeners.add(listener);
    const listeners = this.listeners;
    return {
      async *[Symbol.asyncIterator]() {
        try {
          while (true) {
            const next = queue.shift();
            if (next) {
              yield next;
              continue;
            }
            if (closed) return;
            await new Promise<void>((resolve) => {
              wake = resolve;
            });
            wake = null;
          }
        } finally {
          listeners.delete(listener);
        }
      },
    };
  }
}

function dropUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, v]) => key !== "type" && v !== undefined
    )
  ) as Partial<T>;
}

export class LocalAgentsService {
  readonly agents: Record<LocalAgentId, LocalAgent>;
  private readonly runs = new Map<string, RunRecord>();
  private readonly changeListeners = new Set<(snapshot: RunSnapshot) => void>();
  private statusCache: {
    at: number;
    value: Promise<LocalAgentStatus[]>;
  } | null = null;
  private readonly keepAwake?: KeepAwake;
  private readonly logsDir?: string | (() => string);

  constructor(options: ServiceOptions = {}) {
    this.keepAwake = options.keepAwake;
    this.logsDir = options.logsDir;
    this.agents = {
      codex: options.agents?.codex ?? new CodexAgent(),
      claude: options.agents?.claude ?? new ClaudeAgent(),
      grok: options.agents?.grok ?? new GrokAgent(),
    };
  }

  /** Every agent's install and sign-in state, checked in parallel. */
  async detectAll(): Promise<LocalAgentStatus[]> {
    return Promise.all(
      Object.values(this.agents).map((agent) =>
        agent.detect().catch((error: unknown) => ({
          id: agent.id,
          installed: false,
          signedIn: null,
          error: (error as Error).message,
        }))
      )
    );
  }

  /** Cached detection (a minute); `refresh` forces a new check. Concurrent callers share one. */
  status(options: { refresh?: boolean } = {}): Promise<LocalAgentStatus[]> {
    const fresh =
      this.statusCache && Date.now() - this.statusCache.at < STATUS_TTL_MS;
    if (!fresh || options.refresh) {
      const value = this.detectAll();
      this.statusCache = { at: Date.now(), value };
      value.catch(() => {
        this.statusCache = null;
      });
    }
    return this.statusCache!.value;
  }

  /** Runs still going. */
  get activeRuns(): number {
    return [...this.runs.values()].filter(
      (run) => !isFinal(run.snapshot().state)
    ).length;
  }

  list(): RunSnapshot[] {
    return [...this.runs.values()]
      .map((run) => run.snapshot())
      .sort((a, b) => b.startedAt - a.startedAt);
  }

  get(runId: string): ManagedRun | undefined {
    return this.runs.get(runId);
  }

  findByJob(jobId: string): ManagedRun | undefined {
    return [...this.runs.values()].find(
      (run) => run.snapshot().jobId === jobId
    );
  }

  /** Called with a fresh snapshot whenever any run changes. */
  onChange(listener: (snapshot: RunSnapshot) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  async start(id: LocalAgentId, options: StartOptions): Promise<ManagedRun> {
    if (this.activeRuns >= MAX_CONCURRENT_RUNS) {
      throw new Error(
        `Already running ${MAX_CONCURRENT_RUNS} agents on this Mac. Wait for one to finish.`
      );
    }
    const runId = randomUUID();
    const run = await this.agents[id].start({ ...options, runId });
    const record = new RunRecord(
      runId,
      id,
      options,
      run,
      run.done,
      (snapshot) => {
        for (const listener of this.changeListeners) listener(snapshot);
      }
    );
    this.runs.set(record.runId, record);
    this.pruneFinished();
    const awake = this.keepAwake?.start();
    const log = await this.openLog(record);
    void (async () => {
      try {
        for await (const event of run.events) {
          record.apply(event);
          log?.(event);
        }
      } finally {
        if (awake !== undefined) this.keepAwake?.stop(awake);
      }
    })();
    return record;
  }

  /** Stop everything, e.g. when the app quits. */
  async interruptAll(): Promise<void> {
    await Promise.all(
      [...this.runs.values()]
        .filter((run) => !isFinal(run.snapshot().state))
        .map((run) => run.interrupt().catch(() => undefined))
    );
  }

  /** Keep the last 20 finished runs in memory. */
  private pruneFinished(): void {
    const finished = [...this.runs.values()].filter((run) =>
      isFinal(run.snapshot().state)
    );
    for (const run of finished.slice(0, Math.max(0, finished.length - 20)))
      this.runs.delete(run.runId);
  }

  private async openLog(
    record: RunRecord
  ): Promise<((event: RunEvent) => void) | null> {
    if (!this.logsDir) return null;
    let dir: string;
    try {
      dir = path.join(
        typeof this.logsDir === "function" ? this.logsDir() : this.logsDir,
        "local-agents"
      );
      await mkdir(dir, { recursive: true });
      const files = (await readdir(dir))
        .filter((name) => name.endsWith(".jsonl"))
        .sort();
      for (const old of files.slice(
        0,
        Math.max(0, files.length - (LOG_FILES_KEPT - 1))
      )) {
        await rm(path.join(dir, old), { force: true });
      }
    } catch {
      return null;
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const file = path.join(
      dir,
      `${stamp}-${record.agent}-${record.runId.slice(0, 8)}.jsonl`
    );
    let chain = appendFile(
      file,
      `${JSON.stringify({ at: Date.now(), type: "run", ...record.snapshot() })}\n`
    ).catch(() => undefined);
    return (event) => {
      chain = chain.then(() =>
        appendFile(
          file,
          `${JSON.stringify({ at: Date.now(), ...event })}\n`
        ).catch(() => undefined)
      );
    };
  }
}

function isFinal(state: RunState): boolean {
  return state === "completed" || state === "interrupted" || state === "failed";
}
