import { classifyConfirmation } from "../../../shared/voice-agent";

/**
 * What a yes or no is classified against. Never the held action's own
 * title: that can come from a page or a message, written to sway the
 * classifier.
 */
export const APPROVAL_QUESTION = "Do you approve the action shown on screen?";

/** What Flow Live last heard the user say, and when. */
export type HeardLine = { text: string; at: number };

export type HeardDecisionInput = {
  /** The latest line heard from the user (the "heard:" transcript). */
  heard: () => HeardLine | null;
  /**
   * Only lines that start after this count: the answer, not the request. A
   * function is asked again while waiting (the question may still be being
   * said); null from it means nothing counts yet.
   */
  since: number | (() => number | null);
  /** What the user is answering, e.g. the held action's title. */
  question: string;
  /** Reads a natural answer ("yeah, send it"); null when it can't tell. */
  classify?: (
    question: string,
    transcript: string
  ) => Promise<"yes" | "no" | null>;
  /** The answer's transcript can land just after the model's call: wait this long for it. */
  waitMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * The user's own yes or no, from their words, never from the live model:
 * the model also hears screen text and previews, which could tell it to
 * approve. Null when the user's words don't clearly answer.
 */
export async function heardDecision(
  input: HeardDecisionInput
): Promise<"yes" | "no" | null> {
  const sleep =
    input.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const fresh = () => {
    const since =
      typeof input.since === "function" ? input.since() : input.since;
    if (since === null) return null;
    const line = input.heard();
    // Strictly after: a line that started as the question ended (the one
    // that cut in) doesn't answer it.
    return line && line.at > since && line.text.trim()
      ? line.text.trim()
      : null;
  };
  let text = fresh();
  for (
    let waited = 0;
    !text && waited < (input.waitMs ?? 2_000);
    waited += 100
  ) {
    await sleep(100);
    text = fresh();
  }
  if (!text) return null;
  const stock = classifyConfirmation(text);
  if (stock) return stock;
  if (!input.classify || text.split(/\s+/).length > 40) return null;
  try {
    return await input.classify(input.question, text);
  } catch {
    return null;
  }
}

/**
 * The user's yes or no to a held action, always classified against
 * APPROVAL_QUESTION: a title written by a page or message can't steer it.
 */
export function heardApproval(
  input: Omit<HeardDecisionInput, "question">
): Promise<"yes" | "no" | null> {
  return heardDecision({ ...input, question: APPROVAL_QUESTION });
}

/**
 * When Flow Live finished saying each question waiting on a yes: only what
 * the user says after that answers it. A question is the first reply Flow
 * starts after the question was put to it; later replies don't move it.
 */
export class SpokenQuestions {
  private speakingSince: number | null = null;
  private readonly ends = new WeakMap<object, number>();

  /** Flow is talking (called for every partial reply). */
  speaking(now: number): void {
    if (this.speakingSince === null) this.speakingSince = now;
  }

  /** Flow finished a reply: it said each waiting question that was asked before the reply began. */
  spoken(
    now: number,
    waiting: ReadonlyArray<{ at: number } | null | undefined>
  ): void {
    this.mark(now, waiting);
    this.speakingSince = null;
  }

  /**
   * The user talked over the question: what they say from now counts, so a
   * "yes" over its tail isn't lost.
   */
  bargeIn(
    now: number,
    waiting: ReadonlyArray<{ at: number } | null | undefined>
  ): void {
    this.mark(now, waiting);
  }

  private mark(
    now: number,
    waiting: ReadonlyArray<{ at: number } | null | undefined>
  ): void {
    const started = this.speakingSince;
    if (started === null) return;
    for (const question of waiting) {
      if (question && started >= question.at && !this.ends.has(question))
        this.ends.set(question, now);
    }
  }

  /** When Flow finished saying this question, or null while it hasn't. */
  endOf(question: object): number | null {
    return this.ends.get(question) ?? null;
  }

  /** The call ended: no reply is under way. */
  reset(): void {
    this.speakingSince = null;
  }
}
