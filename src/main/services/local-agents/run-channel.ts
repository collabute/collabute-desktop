import type {
  ApprovalDecision,
  ApprovalRequest,
  LocalAgentId,
  LocalRun,
  RunEvent,
  RunResult,
} from "./types";

/**
 * Buffers a run's events for one reader and settles `done` once. Adapters
 * push events as their CLI streams them; `finish` closes the stream.
 */
export class RunChannel {
  private readonly buffer: RunEvent[] = [];
  private waiting: ((result: IteratorResult<RunEvent>) => void) | null = null;
  private closed = false;
  private settle!: (result: RunResult) => void;
  readonly done: Promise<RunResult>;

  constructor() {
    this.done = new Promise((resolve) => {
      this.settle = resolve;
    });
  }

  get finished(): boolean {
    return this.closed;
  }

  push(event: RunEvent): void {
    if (this.closed) return;
    if (this.waiting) {
      const resolve = this.waiting;
      this.waiting = null;
      resolve({ value: event, done: false });
    } else {
      this.buffer.push(event);
    }
  }

  /**
   * Ask the user through `approve`, with the approval and its outcome on the
   * event stream (the notch shows it). Errors and aborts count as deny.
   */
  async ask(
    request: ApprovalRequest,
    approve: (
      request: ApprovalRequest,
      signal: AbortSignal
    ) => Promise<ApprovalDecision>,
    signal: AbortSignal
  ): Promise<ApprovalDecision> {
    this.push({ type: "approval", request });
    let decision: ApprovalDecision = "deny";
    try {
      decision = await approve(request, signal);
    } catch {
      decision = "deny";
    } finally {
      this.push({ type: "approval_resolved", id: request.id, decision });
    }
    return decision;
  }

  /** Emit the final event and settle `done`. Later calls are ignored. */
  finish(result: RunResult): void {
    if (this.closed) return;
    this.push({ type: "done", result });
    this.closed = true;
    this.settle(result);
    if (this.waiting) {
      const resolve = this.waiting;
      this.waiting = null;
      resolve({ value: undefined, done: true });
    }
  }

  readonly events: AsyncIterable<RunEvent> = {
    [Symbol.asyncIterator]: () => ({
      next: () => {
        const event = this.buffer.shift();
        if (event) return Promise.resolve({ value: event, done: false });
        if (this.closed)
          return Promise.resolve({ value: undefined, done: true });
        return new Promise((resolve) => {
          this.waiting = resolve;
        });
      },
    }),
  };
}

export function toLocalRun(
  agent: LocalAgentId,
  channel: RunChannel,
  controls: Pick<LocalRun, "steer" | "interrupt">
): LocalRun {
  return { agent, events: channel.events, done: channel.done, ...controls };
}
