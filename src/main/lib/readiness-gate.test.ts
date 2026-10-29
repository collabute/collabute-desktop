import { describe, expect, it } from "bun:test";
import { createReadinessGate } from "./readiness-gate";

describe("createReadinessGate", () => {
  it("holds work until every condition is ready, then runs it in order", () => {
    const gate = createReadinessGate(["app", "auth", "window"] as const);
    const ran: string[] = [];

    gate.run(() => ran.push("first claim"));
    gate.run(() => ran.push("second claim"));
    gate.markReady("app");
    gate.markReady("window");
    expect(ran).toEqual([]);
    expect(gate.isOpen()).toBe(false);

    gate.markReady("auth");
    expect(ran).toEqual(["first claim", "second claim"]);
    expect(gate.isOpen()).toBe(true);
  });

  it("runs work right away once open, and only once per task", () => {
    const gate = createReadinessGate(["app", "auth"] as const);
    const ran: string[] = [];
    gate.run(() => ran.push("queued"));
    gate.markReady("auth");
    gate.markReady("app");
    gate.markReady("app");
    gate.markReady("auth");
    gate.run(() => ran.push("late"));

    expect(ran).toEqual(["queued", "late"]);
  });

  it("keeps draining the queue when one task throws", () => {
    const gate = createReadinessGate(["auth"] as const);
    const ran: string[] = [];
    const error = console.error;
    console.error = () => {};
    try {
      gate.run(() => {
        throw new Error("boom");
      });
      gate.run(() => ran.push("after"));
      gate.markReady("auth");
    } finally {
      console.error = error;
    }

    expect(ran).toEqual(["after"]);
  });
});
