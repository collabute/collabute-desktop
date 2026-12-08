import { classifyConfirmation } from "../../../shared/voice-agent";

/** What Flow Live last heard the user say, and when. */
export type HeardLine = { text: string; at: number };

export type HeardDecisionInput = {
  /** The latest line heard from the user (the "heard:" transcript). */
  heard: () => HeardLine | null;
  /** Only words heard after this count: the answer, not the request. */
  since: number;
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
    const line = input.heard();
    return line && line.at >= input.since && line.text.trim()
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
