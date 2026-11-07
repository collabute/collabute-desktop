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

  it("shares one in-flight check between overlapping callers", async () => {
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
    await Promise.all([monitor.checkNow(), monitor.checkNow()]);
    expect(calls).toBe(1);
  });
});
