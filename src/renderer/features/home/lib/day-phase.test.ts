import { describe, expect, it } from "bun:test";
import { getDayPhase, getGreeting, msUntilNextDayPhase } from "./day-phase";

const at = (hour: number, minute = 0) =>
  new Date(2026, 9, 7, hour, minute, 0, 0);

describe("getDayPhase", () => {
  it("maps each hour to the landscape shown on Home", () => {
    expect(getDayPhase(at(0))).toBe("night");
    expect(getDayPhase(at(4, 59))).toBe("night");
    expect(getDayPhase(at(5))).toBe("dawn");
    expect(getDayPhase(at(7, 59))).toBe("dawn");
    expect(getDayPhase(at(8))).toBe("morning");
    expect(getDayPhase(at(12))).toBe("afternoon");
    expect(getDayPhase(at(17))).toBe("evening");
    expect(getDayPhase(at(19, 59))).toBe("evening");
    expect(getDayPhase(at(20))).toBe("night");
    expect(getDayPhase(at(23, 59))).toBe("night");
  });
});

describe("msUntilNextDayPhase", () => {
  it("counts down to the next phase boundary", () => {
    expect(msUntilNextDayPhase(at(7, 30))).toBe(30 * 60 * 1000);
    expect(msUntilNextDayPhase(at(12))).toBe(5 * 60 * 60 * 1000);
  });

  it("wraps from night to the next dawn", () => {
    expect(msUntilNextDayPhase(at(22))).toBe(7 * 60 * 60 * 1000);
    expect(msUntilNextDayPhase(at(3))).toBe(2 * 60 * 60 * 1000);
  });
});

describe("getGreeting", () => {
  it("greets by time of day", () => {
    expect(getGreeting(at(2))).toBe("Working late");
    expect(getGreeting(at(6))).toBe("Good morning");
    expect(getGreeting(at(13))).toBe("Good afternoon");
    expect(getGreeting(at(21))).toBe("Good evening");
  });
});
