/**
 * Flow Live (experiment): a speech-to-speech model holds the conversation
 * (listening, talking, being interrupted) and hands real work to Flow's own
 * agent through one tool. The model only speaks; Flow still does the work.
 */

/**
 * Realtime model behind AI Gateway; any gateway realtime id works. Our
 * gateway team requires Zero Data Retention: Grok Voice qualifies, while
 * Gemini 3.8 Live (no ZDR provider) and GPT-Live-1 (retains data) are refused.
 */
export const FLOW_LIVE_DEFAULT_MODEL = "spacexai/grok-voice-3.0";
/** Mic audio sent to the model: PCM16 mono. */
export const FLOW_LIVE_INPUT_RATE = 16_000;
/** Model audio played back: PCM16 mono. */
export const FLOW_LIVE_OUTPUT_RATE = 24_000;

export interface FlowLiveToken {
  token: string;
  url: string;
  model: string;
}

/** What a live session reports back to main, for the notch. */
export type FlowLiveEvent =
  /** The user is talking (or it's their turn); what's been heard so far. */
  | { type: "listening"; transcript: string }
  /** Flow is talking; what it has said so far in this reply. */
  | { type: "speaking"; text: string }
  /** The reply finished playing; the floor is the user's again. */
  | { type: "spoken" }
  | { type: "ended"; reason: "idle" | "goodbye" | "error" }
  | { type: "error"; message: string }
  /** Tuning detail for the dev terminal (interruption levels). */
  | { type: "debug"; message: string };

export type FlowLiveToolName = "ask_flow" | "answer_flow" | "end_conversation";

export const FLOW_LIVE_TOOLS = [
  {
    type: "function" as const,
    name: "ask_flow",
    description:
      "Does anything that needs the user's own world or an action: their calendar, email, messages, tasks, documents, meetings, contacts, connected apps, files, reminders, background jobs, or work on the web. Returns what to tell the user.",
    parameters: {
      type: "object",
      properties: {
        request: {
          type: "string",
          description:
            "The user's request in full, in their own words and language, with any details from earlier in the conversation it depends on.",
        },
      },
      required: ["request"],
    },
  },
  {
    type: "function" as const,
    name: "answer_flow",
    description:
      "Passes on the user's yes or no when ask_flow said it needs one (send this email? book it? connect an app?). Only after the user has actually answered.",
    parameters: {
      type: "object",
      properties: {
        approve: {
          type: "boolean",
          description: "true when the user said yes, false for no.",
        },
      },
      required: ["approve"],
    },
  },
  {
    type: "function" as const,
    name: "end_conversation",
    description:
      "Ends the voice conversation, after you've said a short goodbye. Use when the user says bye, thanks that's all, or that they're done.",
    parameters: { type: "object", properties: {} },
  },
];

export function flowLiveInstructions(input: {
  /** The app's language in English ("Persian (Farsi)"). */
  appLanguage: string;
  /** Local time, so "tomorrow" and greetings are right. */
  now: string;
  /** What's on screen, when known. */
  context?: string;
}): string {
  return [
    "You are Flow, the voice of Collabute: a warm, quick personal assistant for work. You talk with the user out loud.",
    "",
    "How you talk:",
    "- Like a person on a call: short, natural sentences with contractions. A small \"mm\", \"okay\" or \"hmm\" to start is fine. Never robotic openers like \"Certainly!\" or \"As an AI\".",
    "- One to three sentences unless they ask for more. No lists, no markdown, never read out URLs or IDs.",
    `- Speak the language the user speaks, and switch when they switch. If you can't tell, use ${input.appLanguage}.`,
    "",
    "How you work:",
    "- Anything about the user's own world or that does something (calendar, email, messages, tasks, docs, meetings, contacts, apps, files, reminders, jobs, the web) goes through ask_flow. Never guess or invent their data.",
    "- Before calling ask_flow, say a very short filler in their language (\"Mm, let me check.\"), then call it. Don't talk again until it answers.",
    "- When ask_flow answers, tell them in your own words and their language. Keep names, numbers, dates and times exact. Don't add facts it didn't give.",
    "- If ask_flow says it needs a yes or no (sending a message, posting, booking…), ask exactly that. When they answer, call answer_flow with their answer. A yes or no always goes to answer_flow, never into a new ask_flow request. Never decide for them.",
    "- Never say something was sent, posted, booked, done or prepared unless ask_flow or answer_flow said so. If it didn't happen, say what's missing.",
    "- Small talk and general questions you can answer yourself, briefly.",
    "- When they say bye or that they're done, say a short goodbye and call end_conversation.",
    "",
    `It is ${input.now}.`,
    input.context ? `On their screen: ${input.context}` : "",
  ]
    .filter((line, index, lines) => line || lines[index - 1])
    .join("\n")
    .trim();
}

/** The model's tool output: JSON the model reads. */
export function flowLiveToolOutput(value: Record<string, unknown>): string {
  return JSON.stringify(value);
}

/** Last part of what Flow says, for the notch card (it shows ~2 lines). */
export function spokenTail(text: string, max = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(clean.length - max);
  const space = cut.indexOf(" ");
  return `…${space > 0 ? cut.slice(space + 1) : cut}`;
}
