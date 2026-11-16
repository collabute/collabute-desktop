import { describe, expect, it } from "bun:test";
import {
  STANDBY_ANSWER_MS,
  STANDBY_KEEP_MS,
  STANDBY_KEEPALIVE_MS,
  STANDBY_RETRY_MS,
  standbyRetryAt,
  tendStandby,
  type StandbyHealth,
} from "./standby-stream";

const T = 10_000_000;
const standby = (over: Partial<StandbyHealth> = {}): StandbyHealth => ({
  openedAt: T,
  fedAt: T,
  heardAt: T + 1_200,
  closed: false,
  ...over,
});

describe("tendStandby", () => {
  it("opens one only while the user is around", () => {
    expect(tendStandby(null, T, T + 1_000)).toBe("open");
    expect(tendStandby(null, T, T + STANDBY_KEEP_MS)).toBe("leave");
    expect(tendStandby(null, 0, T)).toBe("leave");
  });

  it("drops the stream once the user has been away", () => {
    expect(tendStandby(standby(), T, T + STANDBY_KEEP_MS)).toBe("drop");
    expect(tendStandby(standby({ closed: true }), T, T + STANDBY_KEEP_MS)).toBe(
      "drop"
    );
  });

  it("leaves a fresh stream alone and feeds one due its silence", () => {
    expect(tendStandby(standby(), T, T + STANDBY_KEEPALIVE_MS - 1)).toBe("leave");
    expect(tendStandby(standby(), T, T + STANDBY_KEEPALIVE_MS)).toBe("feed");
  });

  it("replaces a stream that closed", () => {
    expect(tendStandby(standby({ closed: true }), T, T + 5_000)).toBe("replace");
  });

  it("gives a stream that is still connecting time to answer", () => {
    expect(tendStandby(standby({ heardAt: 0 }), T, T + 60_000)).toBe("leave");
  });

  it("replaces a stream whose silence went unanswered", () => {
    const fedAt = T + STANDBY_KEEPALIVE_MS;
    const fed = standby({ fedAt });
    expect(tendStandby(fed, fedAt, fedAt + STANDBY_ANSWER_MS)).toBe("leave");
    expect(tendStandby(fed, fedAt, fedAt + STANDBY_ANSWER_MS + 1)).toBe("replace");
    expect(
      tendStandby({ ...fed, heardAt: fedAt + 700 }, fedAt, fedAt + 20_000)
    ).toBe("leave");
  });
});

describe("standbyRetryAt", () => {
  it("waits two minutes after the first failure and doubles after that", () => {
    expect(standbyRetryAt(T, 1)).toBe(T + STANDBY_RETRY_MS);
    expect(standbyRetryAt(T, 2)).toBe(T + 2 * STANDBY_RETRY_MS);
    expect(standbyRetryAt(T, 4)).toBe(T + 8 * STANDBY_RETRY_MS);
  });

  it("never waits longer than a standby is kept", () => {
    expect(standbyRetryAt(T, 12)).toBe(T + STANDBY_KEEP_MS);
  });

  it("lets a stream that outlived its wait be replaced at once", () => {
    const diedAt = T + 11 * 60_000;
    expect(standbyRetryAt(T, 2)).toBeLessThan(diedAt);
  });
});
