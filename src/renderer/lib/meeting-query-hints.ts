import type { RetrievalConfig } from "../../shared/types";

const MONTH_PATTERN =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const DATE_PATTERNS: RegExp[] = [
  new RegExp(`\\b${MONTH_PATTERN}\\s+\\d{1,2}(?:,\\s*\\d{4})?\\b`, "i"),
  /\b\d{4}-\d{2}-\d{2}\b/,
  /\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/,
];

const MEETING_HISTORY_PATTERNS: RegExp[] = [
  /\bmeeting\b/i,
  /\btranscript\b/i,
  /\bsummary\b/i,
  /\baction items?\b/i,
  /\bdecisions?\b/i,
  /\bwhat (?:did|was|we) (?:decide|discuss)\b/i,
  /\bpast\b/i,
];

function hasDateReference(query: string): boolean {
  return DATE_PATTERNS.some((pattern) => pattern.test(query));
}

function isMeetingHistoryIntent(query: string): boolean {
  return MEETING_HISTORY_PATTERNS.some((pattern) => pattern.test(query));
}

export function buildMeetingHistoryHint(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "";
  if (!hasDateReference(trimmed) || !isMeetingHistoryIntent(trimmed)) return "";

  return [
    "Assistant routing hint:",
    "The user is asking about past meeting history for a date reference.",
    "Treat date values as date filters only, never as meetingId.",
    "Prefer getRecentMeetings/searchMeetings (meeting history + transcript) before calendar-only tools.",
    "Only call getMeetingSummary after you have a valid meeting ID from meeting search/list results.",
    "Tool budget can be limited. Avoid exploratory chains of multiple searches.",
    "Use a single broad meeting search first (month token + topic keywords, higher limit), then synthesize.",
    "If exact-date result is missing, present nearest-date matches and ask one disambiguation question.",
    "Always provide a final text answer in the same turn after tool output.",
    "If exact date has no match, search nearby dates and fuzzy text in meeting transcripts.",
  ].join(" ");
}

export interface MeetingQueryEnhancements {
  isDateMeetingQuery: boolean;
  hint: string;
  retrievalQuery: string;
  retrievalOverrides?: {
    minScoreToAnswer?: number;
    minItemsToSkipFallback?: number;
    memoryTopK?: number;
    fallbackTopK?: number;
  };
}

export function getMeetingQueryEnhancements(
  query: string
): MeetingQueryEnhancements {
  const trimmed = query.trim();
  const isDateMeetingQuery =
    trimmed.length > 0 &&
    hasDateReference(trimmed) &&
    isMeetingHistoryIntent(trimmed);

  if (!isDateMeetingQuery) {
    return {
      isDateMeetingQuery: false,
      hint: "",
      retrievalQuery: trimmed,
    };
  }

  return {
    isDateMeetingQuery: true,
    hint: buildMeetingHistoryHint(trimmed),
    retrievalQuery: `${trimmed} transcript meeting summary decisions action items`,
    retrievalOverrides: {
      minScoreToAnswer: 0.5,
      minItemsToSkipFallback: 1,
      memoryTopK: 24,
      fallbackTopK: 24,
    },
  };
}

export function applyMeetingDateRetrievalOverrides(
  retrieval: RetrievalConfig,
  enhancements: MeetingQueryEnhancements
): RetrievalConfig {
  if (!enhancements.isDateMeetingQuery || !enhancements.retrievalOverrides) {
    return retrieval;
  }

  return {
    ...retrieval,
    thresholds: {
      ...retrieval.thresholds,
      minScoreToAnswer:
        enhancements.retrievalOverrides.minScoreToAnswer ??
        retrieval.thresholds.minScoreToAnswer,
      minItemsToSkipFallback:
        enhancements.retrievalOverrides.minItemsToSkipFallback ??
        retrieval.thresholds.minItemsToSkipFallback,
    },
    limits: {
      ...retrieval.limits,
      memoryTopK:
        enhancements.retrievalOverrides.memoryTopK ??
        retrieval.limits.memoryTopK,
      fallbackTopK:
        enhancements.retrievalOverrides.fallbackTopK ??
        retrieval.limits.fallbackTopK,
    },
  };
}
