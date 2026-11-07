import { describe, expect, it } from "bun:test";
import { PermissionMonitor } from "./permission-monitor";

type State = { microphone: string };

function createMonitor(states: State[]) {
  const changes: State[] = [];
  let index = 0;
  const monitor = new PermissionMonitor<State>({
    check: async () => states[Math.min(index++, states.length - 1)],
    hasChanged: (previous, current) =>
      previous.microphone !== current.microphone,
    onChange: (state) => changes.push(state),
    intervalMs: 2000,
  });
  return { monitor, changes };
}

describe("PermissionMonitor", () => {
  it("keeps polling until every start has a matching stop", () => {
    const { monitor } = createMonitor([{ microphone: "granted" }]);
    expect(monitor.isPolling()).toBe(false);

    monitor.start(); // e.g. Profile settings
    monitor.start(); // e.g. onboarding step
    expect(monitor.isPolling()).toBe(true);

    // Profile settings unmounts: the other screen still gets updates.
    monitor.stop();
    expect(monitor.isPolling()).toBe(true);

    monitor.stop();
    expect(monitor.isPolling()).toBe(false);
  });

  it("ignores unmatched stops and can restart", () => {
    const { monitor } = createMonitor([{ microphone: "granted" }]);
    monitor.stop();
    expect(monitor.isPolling()).toBe(false);

    monitor.start();
    monitor.stop();
    monitor.stop(); // must not underflow
    monitor.start();
    expect(monitor.isPolling()).toBe(true);
    monitor.stop();
    expect(monitor.isPolling()).toBe(false);
  });

  it("reports changes after the baseline check, once per change", async () => {
    const { monitor, changes } = createMonitor([
      { microphone: "denied" },
      { microphone: "denied" },
      { microphone: "granted" },
      { microphone: "granted" },
    ]);

    await monitor.checkNow(); // baseline
    await monitor.checkNow();
    expect(changes).toEqual([]);

    await monitor.checkNow();
    expect(changes).toEqual([{ microphone: "granted" }]);

    await monitor.checkNow();
    expect(changes).toEqual([{ microphone: "granted" }]);
  });

  it("queues one follow-up check for callers that overlap an in-flight check", async () => {
    let calls = 0;
    const monitor = new PermissionMonitor<State>({
      check: async () => {
        calls += 1;
        return { microphone: "granted" };
      },
      hasChanged: () => false,
      onChange: () => undefined,
      intervalMs: 2000,
    });
    await Promise.all([
      monitor.checkNow(),
      monitor.checkNow(),
      monitor.checkNow(),
    ]);
    // The in-flight check may have read state before the later calls, so one
    // follow-up check runs for both of them.
    expect(calls).toBe(2);
  });

  it("does not miss a change made while a check is in flight", async () => {
    let microphone = "denied";
    let releaseFirst: () => void = () => undefined;
    let markEntered: () => void = () => undefined;
    const entered = new Promise<void>((resolve) => {
      markEntered = resolve;
    });
    let calls = 0;
    const changes: State[] = [];
    const monitor = new PermissionMonitor<State>({
      check: async () => {
        calls += 1;
        const snapshot = { microphone };
        if (calls === 2) {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
            markEntered();
          });
        }
        return snapshot;
      },
      hasChanged: (previous, current) =>
        previous.microphone !== current.microphone,
      onChange: (state) => changes.push(state),
      intervalMs: 2000,
    });
    await monitor.checkNow(); // baseline: denied

    const focusCheck = monitor.checkNow(); // reads "denied", then stalls
    await entered;
    microphone = "granted";
    const afterGrant = monitor.checkNow();
    releaseFirst();
    await Promise.all([focusCheck, afterGrant]);

    expect(changes).toEqual([{ microphone: "granted" }]);
  });

  it("takes the baseline eagerly so a change before the first checkNow is broadcast", async () => {
    let microphone = "denied";
    const changes: State[] = [];
    let markReady: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => {
      markReady = resolve;
    });
    const monitor = new PermissionMonitor<State>({
      check: async () => ({ microphone }),
      hasChanged: (previous, current) =>
        previous.microphone !== current.microphone,
      onChange: (state) => changes.push(state),
      intervalMs: 2000,
      baselineWhen: ready,
    });

    // App ready: baseline is recorded without any window focus or poll.
    markReady();
    await ready;
    await monitor.checkNow(); // waits for the baseline check
    expect(changes).toEqual([]);

    // e.g. mic granted from dictation before the main window is focused.
    microphone = "granted";
    await monitor.checkNow(); // first main-window focus
    expect(changes).toEqual([{ microphone: "granted" }]);
  });

  it("checkAfter broadcasts the result of a request right away", async () => {
    let microphone = "not-determined";
    const changes: State[] = [];
    const monitor = new PermissionMonitor<State>({
      check: async () => ({ microphone }),
      hasChanged: (previous, current) =>
        previous.microphone !== current.microphone,
      onChange: (state) => changes.push(state),
      intervalMs: 2000,
    });
    await monitor.checkNow(); // baseline

    const result = await monitor.checkAfter(async () => {
      microphone = "granted"; // user clicks Allow in the system prompt
      return "granted";
    });

    expect(result).toBe("granted");
    expect(changes).toEqual([{ microphone: "granted" }]);
  });

  it("checkAfter still checks when the request throws", async () => {
    let checks = 0;
    const monitor = new PermissionMonitor<State>({
      check: async () => {
        checks += 1;
        return { microphone: "denied" };
      },
      hasChanged: () => false,
      onChange: () => undefined,
      intervalMs: 2000,
    });
    await expect(
      monitor.checkAfter(async () => {
        throw new Error("prompt failed");
      })
    ).rejects.toThrow("prompt failed");
    expect(checks).toBe(1);
  });
});
