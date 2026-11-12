import { describe, expect, it, mock } from "bun:test";
import type {
  DictationCleanRequest,
  DictationCleanResult,
} from "./dictation-clean-client";
import {
  joinPiece,
  LiveDictationCleaner,
  type LiveCleanOptions,
  type LiveCleanTimers,
} from "./live-dictation-cleaner";

/** Timers that only move when the test says so. */
class FakeClock implements LiveCleanTimers {
  now = 0;
  private timers: { at: number; id: number; run: () => void }[] = [];
  private nextId = 1;

  setTimeout(run: () => void, ms: number): unknown {
    const id = this.nextId++;
    this.timers.push({ at: this.now + ms, id, run });
    return id;
  }

  clearTimeout(handle: unknown): void {
    this.timers = this.timers.filter((timer) => timer.id !== handle);
  }

  async advance(ms: number): Promise<void> {
    const target = this.now + ms;
    for (;;) {
      const due = this.timers
        .filter((timer) => timer.at <= target)
        .sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      this.timers = this.timers.filter((timer) => timer !== due);
      this.now = due.at;
      due.run();
      await settle();
    }
    this.now = target;
    await settle();
  }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

/** The fake gateway: "cleans" by upper-casing, answers after `latency` ms. */
function gateway(
  clock: FakeClock,
  latency: (request: DictationCleanRequest) => number
) {
  const signals: AbortSignal[] = [];
  const clean = mock(
    (request: DictationCleanRequest): Promise<DictationCleanResult> => {
      if (request.signal) signals.push(request.signal);
      return new Promise((resolve) => {
        request.signal?.addEventListener("abort", () =>
          resolve({ status: "failed" })
        );
        clock.setTimeout(
          () =>
            resolve({
              status: "ok",
              segments: new Map(
                request.segments.map((segment) => [
                  segment.id,
                  `AI(${segment.text})`,
                ])
              ),
            }),
          latency(request)
        );
      });
    }
  );
  return { clean, signals };
}

function cleaner(
  clock: FakeClock,
  clean: LiveCleanOptions["clean"],
  options: Partial<LiveCleanOptions> = {}
) {
  return new LiveDictationCleaner({
    aiEnabled: true,
    clean,
    timers: clock,
    ...options,
  });
}

const FIRST = "So we should ship the release today.";

describe("LiveDictationCleaner", () => {
  it("cleans stable segments while talking and pastes them from the cache", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 200);
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    expect(clean).toHaveBeenCalledTimes(1);
    await clock.advance(250);

    let done = false;
    const result = live.finish(FIRST).then((outcome) => {
      done = true;
      return outcome;
    });
    await settle();
    // Nothing left to clean: no budget wait, no new request.
    expect(done).toBe(true);
    expect(clean).toHaveBeenCalledTimes(1);
    expect(await result).toEqual({
      text: `AI(${FIRST})`,
      aiSegments: 1,
      localSegments: 0,
      mode: "live",
    });
  });

  it("still drops fillers when the gateway hands a segment back unchanged", async () => {
    const clock = new FakeClock();
    const raw = "I'm talking to my uh, wife and she's like, um, super busy.";
    const clean = mock(
      (request: DictationCleanRequest): Promise<DictationCleanResult> =>
        Promise.resolve({
          status: "ok",
          segments: new Map(
            request.segments.map((segment) => [segment.id, segment.text])
          ),
        })
    );
    const live = cleaner(clock, clean);
    live.pushSettled(raw);
    await settle();
    const outcome = await live.finish(raw);
    expect(outcome.aiSegments).toBe(1);
    expect(outcome.text).not.toMatch(/\b(uh|um)\b/i);
    expect(outcome.text).toContain("my wife");
  });

  it("uses the local pass for a tail that isn't back within 400 ms", async () => {
    const clock = new FakeClock();
    const { clean, signals } = gateway(clock, (request) =>
      request.segments[0].id.startsWith("tail") ? 600 : 100
    );
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    await clock.advance(150);

    const result = live.finish(`${FIRST} and um tell the team`);
    await settle();
    expect(clean).toHaveBeenCalledTimes(2);
    expect(clean.mock.calls[1][0].segments).toEqual([
      { id: "tail-1", text: "and um tell the team" },
    ]);
    await clock.advance(400);
    expect(await result).toEqual({
      text: `AI(${FIRST}) And tell the team`,
      aiSegments: 1,
      localSegments: 1,
      mode: "live",
    });
    // The late request is dropped.
    expect(signals[1].aborted).toBe(true);
  });

  it("uses a tail that comes back within the budget", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 150);
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    await clock.advance(200);
    const result = live.finish(`${FIRST} Then tell the team`);
    await clock.advance(150);
    expect(await result).toMatchObject({
      text: `AI(${FIRST}) AI(Then tell the team)`,
      aiSegments: 2,
      localSegments: 0,
    });
  });

  it("waits within the budget for a segment already on its way", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 300);
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    await clock.advance(100);
    const result = live.finish(FIRST);
    await clock.advance(200);
    expect(clean).toHaveBeenCalledTimes(1);
    expect((await result).aiSegments).toBe(1);
  });

  it("sends the previous cleaned text and the app's style", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean, { language: "en" });
    live.setContext({
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
      style: "casual",
    });
    live.pushSettled(FIRST);
    await clock.advance(60);
    live.pushSettled(`${FIRST} Tell the team.`);
    const second = clean.mock.calls[1][0];
    expect(second.context).toEqual({
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
      style: "casual",
      previous: `AI(${FIRST})`,
    });
    expect(second.language).toBe("en");
  });

  it("sends the dictionary words as spelling hints", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean, { vocabulary: ["Behrooz"] });
    live.pushSettled(FIRST);
    expect(clean.mock.calls[0][0].context?.vocabulary).toEqual(["Behrooz"]);
    const plain = cleaner(clock, clean, { vocabulary: [] });
    plain.pushSettled(FIRST);
    expect(clean.mock.calls[1][0].context).not.toHaveProperty("vocabulary");
  });

  it("cuts a segment when the speaker pauses", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean);
    live.pushSettled("so we should probably ship it today");
    expect(clean).not.toHaveBeenCalled();
    await clock.advance(699);
    expect(clean).not.toHaveBeenCalled();
    await clock.advance(1);
    expect(clean).toHaveBeenCalledTimes(1);
    expect(clean.mock.calls[0][0].segments[0].text).toBe(
      "so we should probably ship it today"
    );
  });

  it("resets the pause while words keep settling", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean);
    live.pushSettled("so we should probably ship");
    await clock.advance(500);
    live.pushSettled("so we should probably ship it today");
    await clock.advance(500);
    expect(clean).not.toHaveBeenCalled();
    await clock.advance(200);
    expect(clean).toHaveBeenCalledTimes(1);
  });

  it("skips the AI for short dictations", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean);
    live.pushSettled("Um, sounds good.");
    await clock.advance(1_000);
    const result = await live.finish("Um, sounds good.");
    expect(clean).not.toHaveBeenCalled();
    expect(result).toEqual({
      text: "Sounds good.",
      aiSegments: 0,
      localSegments: 1,
      mode: "short",
    });
  });

  it("uses only the local pass when the setting is off", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean, { aiEnabled: false });
    live.pushSettled(FIRST);
    const result = await live.finish(`${FIRST} and uh tell the team`);
    expect(clean).not.toHaveBeenCalled();
    expect(result).toEqual({
      text: "So we should ship the release today. And tell the team",
      aiSegments: 0,
      localSegments: 2,
      mode: "off",
    });
  });

  it("falls back to local and stops asking when the endpoint is missing", async () => {
    const clock = new FakeClock();
    const onUnavailable = mock(() => {});
    const clean = mock(
      (): Promise<DictationCleanResult> =>
        Promise.resolve({ status: "unavailable" })
    );
    const live = cleaner(clock, clean, { onUnavailable });
    live.pushSettled(FIRST);
    await settle();
    live.pushSettled(`${FIRST} Tell the team.`);
    const result = await live.finish(`${FIRST} Tell the team. um and Sam`);
    expect(clean).toHaveBeenCalledTimes(1);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      text: "So we should ship the release today. Tell the team. And Sam",
      aiSegments: 0,
      localSegments: 3,
      mode: "unavailable",
    });
  });

  it("stops asking after a 429", async () => {
    const clock = new FakeClock();
    const clean = mock(
      (): Promise<DictationCleanResult> =>
        Promise.resolve({ status: "rate_limited" })
    );
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    await settle();
    const result = await live.finish(`${FIRST} more words here`);
    expect(clean).toHaveBeenCalledTimes(1);
    expect(result.mode).toBe("unavailable");
  });

  it("uses local for a failed request", async () => {
    const clock = new FakeClock();
    const clean = mock(
      (): Promise<DictationCleanResult> => Promise.reject(new Error("offline"))
    );
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    await settle();
    const finishing = live.finish(FIRST);
    await settle();
    await clock.advance(400);
    expect(await finishing).toMatchObject({
      text: FIRST,
      aiSegments: 0,
      localSegments: 1,
    });
  });

  it("aborts what's in flight when the dictation is discarded", async () => {
    const clock = new FakeClock();
    const { clean, signals } = gateway(clock, () => 500);
    const live = cleaner(clock, clean);
    live.pushSettled(FIRST);
    expect(signals[0].aborted).toBe(false);
    live.cancel();
    expect(signals[0].aborted).toBe(true);
    live.pushSettled(`${FIRST} Another sentence.`);
    await clock.advance(1_000);
    expect(clean).toHaveBeenCalledTimes(1);
    expect((await live.finish(FIRST)).mode).toBe("cancelled");
  });

  it("re-cleans a segment the transcript corrected later", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean);
    live.pushSettled("I will call Jon about the launch.");
    await clock.advance(60);
    live.pushSettled("I will call John about the launch.");
    expect(clean).toHaveBeenCalledTimes(2);
    expect(clean.mock.calls[1][0].segments[0]).toEqual({
      id: "s1",
      text: "I will call John about the launch.",
    });
    await clock.advance(60);
    const result = await live.finish("I will call John about the launch.");
    expect(result.text).toBe("AI(I will call John about the launch.)");
  });

  it("never pastes a stale cleaned segment", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, (request) =>
      clean.mock.calls.length > 1 && request.segments[0].id === "s1" ? 900 : 50
    );
    const live = cleaner(clock, clean);
    live.pushSettled("I will call Jon about the launch.");
    await clock.advance(60);
    // The final transcript corrects the cleaned segment; its re-clean is slow.
    const result = live.finish("I will call John about the launch.");
    await settle();
    await clock.advance(400);
    expect(await result).toMatchObject({
      text: "I will call John about the launch.",
      aiSegments: 0,
      localSegments: 1,
    });
  });

  it("applies a 'scratch that' opening a segment to the one before", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean, { aiEnabled: false });
    const text =
      "Notes are ready. Ship it today. Scratch that. Ship it Monday.";
    live.pushSettled(text);
    const result = await live.finish(text);
    expect(result.text).toBe("Notes are ready. Ship it Monday.");
  });

  it("keeps a pause-cut sentence lower-case where it continues", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean, { aiEnabled: false });
    live.pushSettled("so we should probably");
    await clock.advance(700);
    const result = await live.finish("so we should probably ship it today");
    expect(result.text).toBe("So we should probably ship it today");
  });

  it("keeps the gateway's list lines and sends them on as context", async () => {
    const clock = new FakeClock();
    const first = "We need a few things, number one milk.";
    const second = "Number two eggs and um bread.";
    const lists = new Map([
      [first, "We need a few things:\n1. Milk"],
      [second, "\n2. Eggs and bread"],
    ]);
    const clean = mock(
      (request: DictationCleanRequest): Promise<DictationCleanResult> =>
        Promise.resolve({
          status: "ok",
          segments: new Map(
            request.segments.map((segment) => [
              segment.id,
              lists.get(segment.text) ?? segment.text,
            ])
          ),
        })
    );
    const live = cleaner(clock, clean);
    live.pushSettled(first);
    await settle();
    live.pushSettled(`${first} ${second}`);
    await settle();
    expect(clean.mock.calls[1][0].context?.previous).toBe(
      "We need a few things:\n1. Milk"
    );
    const result = await live.finish(`${first} ${second}`);
    expect(result.text).toBe(
      "We need a few things:\n1. Milk\n2. Eggs and bread"
    );
  });

  it("makes a spoken list locally when the AI is off", async () => {
    const clock = new FakeClock();
    const { clean } = gateway(clock, () => 50);
    const live = cleaner(clock, clean, { aiEnabled: false });
    const result = await live.finish(
      "we need a few things, number one milk number two um eggs"
    );
    expect(result.text).toBe("We need a few things:\n1. Milk\n2. Eggs");
  });
});

describe("joinPiece", () => {
  it("puts a line break or list item on a new line", () => {
    expect(joinPiece("1. A", "\n2. B")).toBe("1. A\n2. B");
    expect(joinPiece("2. B  ", "\nThen we left.")).toBe("2. B\nThen we left.");
    expect(joinPiece("We need", "1. Milk\n2. Eggs")).toBe(
      "We need:\n1. Milk\n2. Eggs"
    );
    expect(joinPiece("We need:", "\n1. Milk")).toBe("We need:\n1. Milk");
    expect(joinPiece("", "\n1. Milk")).toBe("1. Milk");
  });

  it("ends a bare lead-in with a colon, never after a sentence end", () => {
    expect(joinPiece("We need,", "1. Milk")).toBe("We need:\n1. Milk");
    expect(joinPiece("ما نیاز داریم،", "\n1. شیر")).toBe(
      "ما نیاز داریم:\n1. شیر"
    );
    expect(joinPiece("Here's the plan.", "\n1. Milk")).toBe(
      "Here's the plan.\n1. Milk"
    );
    expect(joinPiece("Ready?", "1. Milk")).toBe("Ready?\n1. Milk");
  });

  it("ignores a piece that is only whitespace", () => {
    expect(joinPiece("1. Milk", "\n")).toBe("1. Milk");
    expect(joinPiece("Hi", "  ")).toBe("Hi");
    expect(joinPiece("", "\n ")).toBe("");
  });

  it("joins prose with one space", () => {
    expect(joinPiece("1. Milk", "and eggs")).toBe("1. Milk and eggs");
    expect(joinPiece("Hi.", "There")).toBe("Hi. There");
  });
});
