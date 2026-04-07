import type { RetrievalConfig, RetrievalContextScope } from "./types";

export const RETRIEVAL_DEFAULTS = {
  minScoreToAnswer: 0.62,
  minItemsToSkipFallback: 3,
  memoryTopK: 12,
  fallbackTopK: 8,
} as const;

export const RETRIEVAL_VALIDATION_ERROR_CODES = {
  INVALID_RETRIEVAL_CONTRACT: "INVALID_RETRIEVAL_CONTRACT",
  RETRIEVAL_VALIDATION_FAILED: "RETRIEVAL_VALIDATION_FAILED",
  RETRIEVAL_SUMMARY_EMIT_FAILED: "RETRIEVAL_SUMMARY_EMIT_FAILED",
} as const;

type RetrievalOverrides = {
  minScoreToAnswer?: number;
  minItemsToSkipFallback?: number;
  memoryTopK?: number;
  fallbackTopK?: number;
};

export function buildRetrievalConfig(
  query: string,
  contextScope: RetrievalContextScope,
  options?: { meetingId?: string; taskId?: string; overrides?: RetrievalOverrides }
): RetrievalConfig {
  const normalizedQuery = query.trim();
  const overrides = options?.overrides;

  return {
    mode: "memory_first",
    contextScope,
    query: normalizedQuery,
    meetingId: options?.meetingId,
    taskId: options?.taskId,
    thresholds: {
      minScoreToAnswer:
        overrides?.minScoreToAnswer ?? RETRIEVAL_DEFAULTS.minScoreToAnswer,
      minItemsToSkipFallback:
        overrides?.minItemsToSkipFallback ??
        RETRIEVAL_DEFAULTS.minItemsToSkipFallback,
    },
    limits: {
      memoryTopK: overrides?.memoryTopK ?? RETRIEVAL_DEFAULTS.memoryTopK,
      fallbackTopK: overrides?.fallbackTopK ?? RETRIEVAL_DEFAULTS.fallbackTopK,
    },
  };
}

export function validateRetrievalConfig(
  retrieval: RetrievalConfig
): string | null {
  if (!retrieval || retrieval.mode !== "memory_first") {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.INVALID_RETRIEVAL_CONTRACT}: retrieval.mode must be "memory_first"`;
  }

  if (
    retrieval.contextScope !== "home" &&
    retrieval.contextScope !== "meeting" &&
    retrieval.contextScope !== "task" &&
    retrieval.contextScope !== "task-list"
  ) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.INVALID_RETRIEVAL_CONTRACT}: retrieval.contextScope must be "home", "meeting", "task", or "task-list"`;
  }

  if (!retrieval.query?.trim()) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.INVALID_RETRIEVAL_CONTRACT}: retrieval.query is required`;
  }

  if (retrieval.contextScope === "meeting" && !retrieval.meetingId?.trim()) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.INVALID_RETRIEVAL_CONTRACT}: retrieval.meetingId is required when contextScope is "meeting"`;
  }

  if (retrieval.contextScope === "task" && !retrieval.taskId?.trim()) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.INVALID_RETRIEVAL_CONTRACT}: retrieval.taskId is required when contextScope is "task"`;
  }

  const { minScoreToAnswer, minItemsToSkipFallback } = retrieval.thresholds;
  const { memoryTopK, fallbackTopK } = retrieval.limits;

  if (minScoreToAnswer < 0 || minScoreToAnswer > 1) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.RETRIEVAL_VALIDATION_FAILED}: thresholds.minScoreToAnswer must be between 0 and 1`;
  }
  if (!Number.isInteger(minItemsToSkipFallback) || minItemsToSkipFallback < 1) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.RETRIEVAL_VALIDATION_FAILED}: thresholds.minItemsToSkipFallback must be >= 1`;
  }
  if (!Number.isInteger(memoryTopK) || memoryTopK < 1 || memoryTopK > 50) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.RETRIEVAL_VALIDATION_FAILED}: limits.memoryTopK must be between 1 and 50`;
  }
  if (
    !Number.isInteger(fallbackTopK) ||
    fallbackTopK < 1 ||
    fallbackTopK > 50
  ) {
    return `${RETRIEVAL_VALIDATION_ERROR_CODES.RETRIEVAL_VALIDATION_FAILED}: limits.fallbackTopK must be between 1 and 50`;
  }

  return null;
}

export function isRetrievalContractErrorMessage(message: string): boolean {
  return Object.values(RETRIEVAL_VALIDATION_ERROR_CODES).some((code) =>
    message.includes(code)
  );
}
