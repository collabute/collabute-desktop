import { ClaudeAgent } from "./claude-agent";
import { CodexAgent } from "./codex-agent";
import { GrokAgent } from "./grok-agent";
import type {
  LocalAgent,
  LocalAgentId,
  LocalAgentStatus,
  LocalRun,
  RunOptions,
} from "./types";

/** Matches the background-job limit (two concurrent jobs per user). */
export const MAX_CONCURRENT_RUNS = 2;

/** Optional hook so the app can keep the Mac awake while agents work. */
export type KeepAwake = { start(): number; stop(id: number): void };

export class LocalAgentsService {
  readonly agents: Record<LocalAgentId, LocalAgent>;
  private readonly runs = new Set<LocalRun>();

  constructor(
    private readonly keepAwake?: KeepAwake,
    agents?: Partial<Record<LocalAgentId, LocalAgent>>
  ) {
    this.agents = {
      codex: agents?.codex ?? new CodexAgent(),
      claude: agents?.claude ?? new ClaudeAgent(),
      grok: agents?.grok ?? new GrokAgent(),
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

  get activeRuns(): number {
    return this.runs.size;
  }

  async start(id: LocalAgentId, options: RunOptions): Promise<LocalRun> {
    if (this.runs.size >= MAX_CONCURRENT_RUNS) {
      throw new Error(
        `Already running ${MAX_CONCURRENT_RUNS} agents on this Mac. Wait for one to finish.`
      );
    }
    const run = await this.agents[id].start(options);
    this.runs.add(run);
    const awake = this.keepAwake?.start();
    void run.done.finally(() => {
      this.runs.delete(run);
      if (awake !== undefined) this.keepAwake?.stop(awake);
    });
    return run;
  }

  /** Stop everything, e.g. when the app quits. */
  async interruptAll(): Promise<void> {
    await Promise.all(
      [...this.runs].map((run) => run.interrupt().catch(() => undefined))
    );
  }
}
