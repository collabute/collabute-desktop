import {
  FLOW_LIVE_METER_INTERVAL_MS,
  FLOW_LIVE_METER_MAX_SECONDS,
  type RealtimeVoiceUsageResult,
} from "./flow-live";
import type { VoicePaywallReason } from "./voice-agent";

export interface FlowLiveMeterOptions {
  /** Reports seconds used since the last report (0..60). */
  report: (seconds: number) => Promise<RealtimeVoiceUsageResult>;
  /** No Obvee seconds are left while the session is open. */
  onExhausted: (gate: VoicePaywallReason) => void;
  intervalMs?: number;
  now?: () => number;
  setInterval?: (handler: () => void, ms: number) => unknown;
  clearInterval?: (handle: unknown) => void;
}

/**
 * Meters an open Flow Live session: every 30 s it reports the seconds of that
 * interval, and once more when the session ends. Seconds a report couldn't
 * deliver ride along with the next one (each report carries at most 60). When
 * the gateway says nothing is left, metering stops and onExhausted fires once.
 */
export class FlowLiveMeter {
  private readonly intervalMs: number;
  private readonly now: () => number;
  private readonly setTimer: (handler: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private timer: unknown = null;
  private running = false;
  private exhausted = false;
  private lastAt = 0;
  /** Milliseconds used and not yet reported. */
  private unreportedMs = 0;
  private inFlight: Promise<void> | null = null;

  constructor(private readonly options: FlowLiveMeterOptions) {
    this.intervalMs = options.intervalMs ?? FLOW_LIVE_METER_INTERVAL_MS;
    this.now = options.now ?? Date.now;
    this.setTimer =
      options.setInterval ?? ((handler, ms) => setInterval(handler, ms));
    this.clearTimer =
      options.clearInterval ??
      ((handle) => clearInterval(handle as ReturnType<typeof setInterval>));
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running || this.exhausted) return;
    this.running = true;
    this.lastAt = this.now();
    this.timer = this.setTimer(() => void this.tick(), this.intervalMs);
  }

  /** The session ended: reports what's left. Safe to call more than once. */
  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    this.clearInterval();
    this.collect();
    await this.inFlight;
    if (this.exhausted) return;
    await this.send(false);
  }

  private clearInterval(): void {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }

  private collect(): void {
    const now = this.now();
    this.unreportedMs += Math.max(0, now - this.lastAt);
    this.lastAt = now;
  }

  private async tick(): Promise<void> {
    if (!this.running) return;
    this.collect();
    // A slow report still out: its seconds and these go together next time.
    if (this.inFlight) return;
    const sending = this.send(true);
    this.inFlight = sending;
    try {
      await sending;
    } finally {
      if (this.inFlight === sending) this.inFlight = null;
    }
  }

  private async send(live: boolean): Promise<void> {
    const seconds = Math.min(
      FLOW_LIVE_METER_MAX_SECONDS,
      Math.max(0, Math.round(this.unreportedMs / 1000))
    );
    let result: RealtimeVoiceUsageResult;
    try {
      result = await this.options.report(seconds);
    } catch {
      result = { ok: false };
    }
    if (!result.ok) return;
    this.unreportedMs = Math.max(0, this.unreportedMs - seconds * 1000);
    if (!result.exhausted || this.exhausted) return;
    this.exhausted = true;
    if (!live || !this.running) return;
    this.running = false;
    this.clearInterval();
    this.options.onExhausted(result.gate ?? "OBVEE_MINUTES_EXHAUSTED");
  }
}
