import { describe, expect, it } from "bun:test";
import {
  decideNotification,
  shouldBatch,
  spokenDigest,
  type FinishedJob,
  type UserState,
} from "./notify-policy";

const idle: UserState = {
  inMeeting: false,
  idleMs: 30_000,
  screenLocked: false,
  focusOn: false,
  usingVoice: false,
};

describe("notification policy", () => {
  it("speaks to someone idle at the Mac", () => {
    expect(decideNotification(idle, "done")).toEqual({ channel: "speak" });
    expect(decideNotification(idle, "needs_you")).toEqual({ channel: "speak" });
  });

  it("stays quiet in a meeting and speaks the result after it", () => {
    const state = { ...idle, inMeeting: true };
    expect(decideNotification(state, "done")).toEqual({
      channel: "chip",
      speakLater: "meeting_end",
    });
    expect(decideNotification(state, "needs_you")).toEqual({ channel: "chip" });
  });

  it("waits for a pause while the user types or talks", () => {
    const typing = { ...idle, idleMs: 1_000 };
    expect(decideNotification(typing, "done")).toEqual({
      channel: "chip",
      speakLater: "idle",
    });
    expect(decideNotification(typing, "needs_you")).toEqual({
      channel: "chime",
    });
    expect(decideNotification({ ...idle, usingVoice: true }, "failed")).toEqual(
      {
        channel: "chip",
        speakLater: "idle",
      }
    );
  });

  it("pushes to someone away and catches them up on return", () => {
    for (const state of [
      { ...idle, idleMs: 6 * 60_000 },
      { ...idle, screenLocked: true },
    ]) {
      expect(decideNotification(state, "done")).toEqual({
        channel: "push",
        speakLater: "return",
      });
      expect(decideNotification(state, "needs_you").channel).toBe("push");
    }
  });

  it("only shows a chip under Focus, whatever else is true", () => {
    expect(
      decideNotification(
        { ...idle, focusOn: true, inMeeting: true },
        "needs_you"
      )
    ).toEqual({
      channel: "chip",
    });
    expect(
      decideNotification({ ...idle, focusOn: true, screenLocked: true }, "done")
    ).toEqual({
      channel: "chip",
    });
  });
});

const job = (over: Partial<FinishedJob>): FinishedJob => ({
  id: "j",
  title: "Drafted replies to Ali",
  status: "done",
  finishedAt: 0,
  ...over,
});

describe("spoken digest", () => {
  it("uses a job's own summary when there is one", () => {
    expect(
      spokenDigest([
        job({ spokenSummary: "Three drafts are waiting in Gmail." }),
      ])
    ).toBe("Three drafts are waiting in Gmail.");
    expect(spokenDigest([job({})])).toBe("Drafted replies to Ali is done.");
  });

  it("folds several into one line", () => {
    expect(
      spokenDigest([
        job({ title: "Drafted replies to Ali" }),
        job({ title: "Booked the room" }),
        job({ title: "Linear sync", status: "failed" }),
      ])
    ).toBe(
      "Two things are done: Drafted replies to Ali and Booked the room. Linear sync didn't work out. It's in the app."
    );
  });

  it("batches completions within a minute of the first", () => {
    expect(shouldBatch([], job({}))).toBe(false);
    expect(
      shouldBatch([job({ finishedAt: 0 })], job({ finishedAt: 59_000 }))
    ).toBe(true);
    expect(
      shouldBatch([job({ finishedAt: 0 })], job({ finishedAt: 61_000 }))
    ).toBe(false);
  });
});
