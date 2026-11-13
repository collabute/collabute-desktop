import { describe, expect, it } from "bun:test";
import { QuitHold } from "./quit-hold";

const never = new Promise<void>(() => {});

function timed(promise: Promise<void>): Promise<number> {
  const startedAt = Date.now();
  return promise.then(() => Date.now() - startedAt);
}

describe("QuitHold", () => {
  it("releases as soon as the work settles", async () => {
    const hold = new QuitHold();
    const released = timed(hold.hold(Promise.resolve(), 10_000));
    expect(hold.isHolding()).toBe(true);
    expect(await released).toBeLessThan(1_000);
    expect(hold.isHolding()).toBe(false);
  });

  it("releases when the work fails", async () => {
    const hold = new QuitHold();
    expect(
      await timed(hold.hold(Promise.reject(new Error("stop failed")), 10_000))
    ).toBeLessThan(1_000);
  });

  it("releases at the budget when the work hangs", async () => {
    const hold = new QuitHold();
    const elapsed = await timed(hold.hold(never, 30));
    expect(elapsed).toBeGreaterThanOrEqual(25);
    expect(elapsed).toBeLessThan(1_000);
  });

  it("pulls a long hold in to a shorter budget", async () => {
    const hold = new QuitHold();
    const released = timed(hold.hold(never, 60_000));
    hold.limit(30);
    expect(await released).toBeLessThan(1_000);
    expect(hold.isHolding()).toBe(false);
  });

  it("never extends a hold", async () => {
    const hold = new QuitHold();
    const released = timed(hold.hold(never, 30));
    hold.limit(60_000);
    expect(await released).toBeLessThan(1_000);
  });

  it("ignores a limit with no hold running", async () => {
    const hold = new QuitHold();
    hold.limit(10);
    expect(hold.isHolding()).toBe(false);
    expect(await timed(hold.hold(Promise.resolve(), 10_000))).toBeLessThan(
      1_000
    );
  });
});
