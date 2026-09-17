import { noul, TypeSafeClient } from "@typesafe-ai/sdk";
import { isQuestionText } from "../../../shared/lib/live-cues";

/** Opt-in trial. Noul has no separate confidence; treat mid-range as "don't coach". */
export const TYPESAFE_LIVE_COACH_THRESHOLD = 0.7;

export type CoachJudge = (text: string) => Promise<boolean>;

export function isTypesafeLiveCoachEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env.TYPESAFE_LIVE_COACH === "1" && Boolean(env.TYPESAFE_API_KEY?.trim());
}

export function shouldOfferCoachFromNoul(
  noulValue: number,
  threshold = TYPESAFE_LIVE_COACH_THRESHOLD
): boolean {
  return noulValue >= threshold;
}

export function createTypesafeCoachJudge(
  env: NodeJS.ProcessEnv = process.env
): CoachJudge | null {
  const apiKey = env.TYPESAFE_API_KEY?.trim();
  if (env.TYPESAFE_LIVE_COACH !== "1" || !apiKey) {
    return null;
  }

  const client = new TypeSafeClient({
    apiKey,
    timeout: 2500,
    logLevel: "warn",
  });

  return async (text: string): Promise<boolean> => {
    try {
      const { answers } = await client.systemOne({
        state: { utterance: text },
        questions: {
          needsReply: noul(
            "Does `utterance` ask the user something that needs a spoken reply right now?",
            {
              true: "A direct question, request, or check that expects the user to answer.",
              false:
                "Small talk, rhetorical speech, statements, or questions aimed at someone else.",
            }
          ),
        },
      });
      const offer = shouldOfferCoachFromNoul(answers.needsReply.noul);
      console.info("[TypesafeCoach]", {
        noul: answers.needsReply.noul,
        offer,
      });
      return offer;
    } catch (error) {
      console.warn(
        "[TypesafeCoach] Judgment failed, falling back to heuristic:",
        error
      );
      return isQuestionText(text);
    }
  };
}
