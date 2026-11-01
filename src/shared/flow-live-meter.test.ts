import { describe, expect, it } from "bun:test";
import type { RealtimeVoiceUsageResult } from "./flow-live";
import { FlowLiveMeter } from "./flow-live-meter";
import type { VoicePaywallReason } from "./voice-agent";

/** A meter on a fake clock: advance() fires the 30 s interval by hand. */
function setup(answers: Array<RealtimeVoiceUsageResult | Error> = []): {
  meter: FlowLiveMeter;
  reports: number[];
  exhausted: VoicePaywallReason[];
  advance: (ms: number) => Promise<void>;
  timerCleared: () => boolean;
} {
  let now = 1_000_000;
  let handler: (() => void) | null = null;
  let cleared = false;
  const reports: number[] = [];
  const exhausted: VoicePaywallReason[] = [];
  const meter = new FlowLiveMeter({
    report: async (seconds) => {
      reports.push(seconds);
      const answer = answers.shift() ?? {
        ok: true,
        exhausted: false,
        gate: null,
      };
      if (answer instanceof Error) throw answer;
      return answer;
    },
    onExhausted: (gate) => exhausted.push(gate),
    now: () => now,
    setInterval: (fn, ms) => {
      expect(ms).toBe(30_000);
      handler = fn;
      return 1;
    },
    clearInterval: () => {
      cleared = true;
      handler = null;
    },
  });
  const advance = async (ms: number) => {
    // The interval fires every 30 s of the time passed.
    let left = ms;
    while (left >= 30_000) {
      now += 30_000;
      left -= 30_000;
      handler?.();
      await flush();
    }
    now += left;
  };
  return { meter, reports, exhausted, advance, timerCleared: () => cleared };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("FlowLiveMeter", () => {
  it("reports 30 s per interval and the remainder at the end", async () => {
    const { meter, reports, advance, timerCleared } = setup();
    meter.start();
    await advance(95_000);
    expect(reports).toEqual([30, 30, 30]);
    await meter.stop();
    expect(reports).toEqual([30, 30, 30, 5]);
    expect(timerCleared()).toBe(true);
    expect(meter.isRunning).toBe(false);
  });

  it("reports once at the end of a short session", async () => {
    const { meter, reports, advance } = setup();
    meter.start();
    await advance(12_400);
    await meter.stop();
    expect(reports).toEqual([12]);
  });

  it("still reports 0 when the session ends right after a report", async () => {
    const { meter, reports, advance } = setup();
    meter.start();
    await advance(30_000);
    await meter.stop();
    expect(reports).toEqual([30, 0]);
  });

  it("stops the session when no seconds remain", async () => {
    const { meter, reports, exhausted, advance, timerCleared } = setup([
      { ok: true, exhausted: false, gate: null, remainingSeconds: 20 },
      { ok: true, exhausted: true, gate: "OBVEE_MINUTES_EXHAUSTED" },
    ]);
    meter.start();
    await advance(60_000);
    expect(exhausted).toEqual(["OBVEE_MINUTES_EXHAUSTED"]);
    expect(timerCleared()).toBe(true);
    expect(meter.isRunning).toBe(false);
    // Nothing more is metered, and stopping later reports nothing again.
    await advance(60_000);
    await meter.stop();
    expect(reports).toEqual([30, 30]);
    expect(exhausted).toHaveLength(1);
  });

  it("passes on the billing gate the gateway named", async () => {
    const { meter, exhausted, advance } = setup([
      { ok: true, exhausted: true, gate: "PAST_DUE" },
    ]);
    meter.start();
    await advance(30_000);
    expect(exhausted).toEqual(["PAST_DUE"]);
  });

  it("doesn't open the paywall for the report after the session ended", async () => {
    const { meter, exhausted, advance } = setup([
      { ok: true, exhausted: true, gate: "OBVEE_MINUTES_EXHAUSTED" },
    ]);
    meter.start();
    await advance(10_000);
    await meter.stop();
    expect(exhausted).toEqual([]);
  });

  it("carries seconds a report couldn't deliver, at most 60 per report", async () => {
    const { meter, reports, advance } = setup([
      { ok: false },
      new Error("offline"),
      { ok: true, exhausted: false, gate: null },
    ]);
    meter.start();
    await advance(90_000);
    // 30 failed, 60 failed (capped), then 90 → 60 sent, 30 kept.
    expect(reports).toEqual([30, 60, 60]);
    await advance(30_000);
    expect(reports).toEqual([30, 60, 60, 60]);
    await meter.stop();
    expect(reports).toEqual([30, 60, 60, 60, 0]);
  });

  it("doesn't send a second report while one is still out", async () => {
    let release: (() => void) | null = null;
    let now = 0;
    let handler: (() => void) | null = null;
    const reports: number[] = [];
    const meter = new FlowLiveMeter({
      report: (seconds) => {
        reports.push(seconds);
        return new Promise((resolve) => {
          release = () => resolve({ ok: true, exhausted: false, gate: null });
        });
      },
      onExhausted: () => {},
      now: () => now,
      setInterval: (fn) => {
        handler = fn;
        return 1;
      },
      clearInterval: () => {},
    });
    meter.start();
    now = 30_000;
    handler!();
    now = 60_000;
    handler!();
    expect(reports).toEqual([30]);
    release!();
    await flush();
    now = 70_000;
    const stopping = meter.stop();
    await flush();
    release!();
    await stopping;
    expect(reports).toEqual([30, 40]);
  });

  it("ignores start after stop and stop twice", async () => {
    const { meter, reports, advance } = setup();
    meter.start();
    meter.start();
    await advance(5_000);
    await meter.stop();
    await meter.stop();
    expect(reports).toEqual([5]);
  });
});
