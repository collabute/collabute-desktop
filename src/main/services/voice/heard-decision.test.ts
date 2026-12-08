import { describe, expect, it } from "bun:test";
import {
  heardDecision,
  APPROVAL_QUESTION,
  heardApproval,
  SpokenQuestions,
  type HeardLine,
} from "./heard-decision";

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

describe("heardApproval", () => {
  it("classifies against the fixed question, never the action's title", async () => {
    const asked: string[] = [];
    const answer = await heardApproval({
      heard: () => ({ text: "sure thing, that works", at: 200 }),
      since: 100,
      classify: async (question) => {
        asked.push(question);
        return "yes";
      },
      sleep: noWait,
    });
    expect(answer).toBe("yes");
    expect(asked).toEqual([APPROVAL_QUESTION]);
    expect(APPROVAL_QUESTION).toBe(
      "Do you approve the action shown on screen?"
    );
  });
});

describe("SpokenQuestions", () => {
  it("counts a barge-in during the question as its end", async () => {
    const questions = new SpokenQuestions();
    const pending = { at: 100 };
    const other = { at: 500 };
    questions.speaking(200);
    // The user talks over the question: from now their words count.
    questions.bargeIn(300, [pending, other, null]);
    expect(questions.endOf(pending)).toBe(300);
    // A question put after the reply began isn't the one being said.
    expect(questions.endOf(other)).toBeNull();
    // Flow finishing later doesn't move it.
    questions.spoken(400, [pending]);
    expect(questions.endOf(pending)).toBe(300);
    const answerTo = (at: number) =>
      heardApproval({
        heard: () => ({ text: "yes", at }),
        since: () => questions.endOf(pending),
        waitMs: 0,
        sleep: noWait,
      });
    // The line that cut in started at (or before) the cut-in: it never answers.
    expect(await answerTo(300)).toBeNull();
    expect(await answerTo(250)).toBeNull();
    // A line that starts after it does.
    expect(await answerTo(301)).toBe("yes");
    // Talking while Flow is silent marks nothing.
    const quiet = new SpokenQuestions();
    quiet.bargeIn(50, [pending]);
    expect(quiet.endOf(pending)).toBeNull();
  });

  it("counts only words heard after Flow finished asking", async () => {
    const questions = new SpokenQuestions();
    const pending = { at: 100 };
    // A reply already under way when the question came doesn't say it.
    questions.speaking(90);
    questions.spoken(150, [pending, null]);
    expect(questions.endOf(pending)).toBeNull();
    let heard: HeardLine = { text: "yes", at: 160 };
    const ask = () =>
      heardDecision({
        heard: () => heard,
        since: () => questions.endOf(pending),
        question: "Run it?",
        waitMs: 0,
        sleep: async () => {},
      });
    // Not asked yet: even a yes doesn't count.
    expect(await ask()).toBeNull();
    questions.speaking(200);
    questions.speaking(250);
    questions.spoken(400, [pending]);
    expect(questions.endOf(pending)).toBe(400);
    // Said while Flow was still asking: too early.
    heard = { text: "yes", at: 300 };
    expect(await ask()).toBeNull();
    heard = { text: "yes", at: 450 };
    expect(await ask()).toBe("yes");
    // A later reply doesn't move when the question was asked.
    questions.speaking(500);
    questions.spoken(600, [pending]);
    expect(questions.endOf(pending)).toBe(400);
  });

  it("waits for the question to finish when asked mid-question", async () => {
    const questions = new SpokenQuestions();
    const pending = { at: 0 };
    questions.speaking(10);
    let slept = 0;
    const answer = await heardDecision({
      heard: () => ({ text: "go ahead", at: 60 }),
      since: () => questions.endOf(pending),
      question: "Run it?",
      waitMs: 1_000,
      sleep: async () => {
        slept += 1;
        if (slept === 2) questions.spoken(50, [pending]);
      },
    });
    expect(answer).toBe("yes");
    questions.reset();
  });
});
