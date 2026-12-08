import { describe, expect, it } from "bun:test";
import { heardDecision, type HeardLine } from "./heard-decision";

const noWait = async () => {};

describe("heardDecision", () => {
  it("decides from the user's own words, not the model's", async () => {
    const at =
      (text: string, time = 200): (() => HeardLine) =>
      () => ({ text, at: time });
    expect(
      await heardDecision({
        heard: at("yes"),
        since: 100,
        question: "Send?",
        sleep: noWait,
      })
    ).toBe("yes");
    expect(
      await heardDecision({
        heard: at("no"),
        since: 100,
        question: "Send?",
        sleep: noWait,
      })
    ).toBe("no");
    // Nothing heard since the question: no answer, whatever the model says.
    expect(
      await heardDecision({
        heard: () => null,
        since: 100,
        question: "Send?",
        sleep: noWait,
      })
    ).toBeNull();
    expect(
      await heardDecision({
        heard: at("yes", 50),
        since: 100,
        question: "Send?",
        sleep: noWait,
      })
    ).toBeNull();
  });

  it("reads a natural answer against the held title, and treats unclear as no answer", async () => {
    const asked: string[] = [];
    const classify = async (question: string, transcript: string) => {
      asked.push(`${question} | ${transcript}`);
      return transcript.includes("go ahead") ? ("yes" as const) : null;
    };
    const heard = (text: string) => () => ({ text, at: 200 });
    expect(
      await heardDecision({
        heard: heard("yeah go ahead and send it"),
        since: 100,
        question: 'Press "Send" in Mail',
        classify,
        sleep: noWait,
      })
    ).toBe("yes");
    expect(asked).toEqual(['Press "Send" in Mail | yeah go ahead and send it']);
    expect(
      await heardDecision({
        heard: heard("what's the weather"),
        since: 100,
        question: "Send?",
        classify,
        sleep: noWait,
      })
    ).toBeNull();
    const failing = async () => {
      throw new Error("offline");
    };
    expect(
      await heardDecision({
        heard: heard("sounds fine to me"),
        since: 100,
        question: "Send?",
        classify: failing,
        sleep: noWait,
      })
    ).toBeNull();
  });

  it("waits a moment for the answer's transcript to land", async () => {
    let line: HeardLine | null = null;
    let slept = 0;
    const sleep = async () => {
      slept += 1;
      if (slept === 3) line = { text: "yes", at: 200 };
    };
    expect(
      await heardDecision({
        heard: () => line,
        since: 100,
        question: "Send?",
        sleep,
      })
    ).toBe("yes");
    expect(slept).toBe(3);
  });
});
