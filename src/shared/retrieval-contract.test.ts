import { describe, expect, it } from "bun:test";
import {
  RETRIEVAL_DEFAULTS,
  RETRIEVAL_VALIDATION_ERROR_CODES,
  buildRetrievalConfig,
  validateRetrievalConfig,
} from "./retrieval-contract";

describe("retrieval contract", () => {
  it("builds a valid home retrieval config with defaults", () => {
    const retrieval = buildRetrievalConfig("  what should we build  ", "home");
    const validationError = validateRetrievalConfig(retrieval);

    expect(validationError).toBeNull();
    expect(retrieval.query).toBe("what should we build");
    expect(retrieval.thresholds.minScoreToAnswer).toBe(
      RETRIEVAL_DEFAULTS.minScoreToAnswer
    );
    expect(retrieval.limits.memoryTopK).toBe(RETRIEVAL_DEFAULTS.memoryTopK);
  });

  it("builds a valid meeting retrieval config when meetingId is provided", () => {
    const retrieval = buildRetrievalConfig("status update", "meeting", {
      meetingId: "meeting_123",
    });
    const validationError = validateRetrievalConfig(retrieval);

    expect(validationError).toBeNull();
    expect(retrieval.meetingId).toBe("meeting_123");
  });

  it("fails when meeting scope is used without meetingId", () => {
    const retrieval = buildRetrievalConfig("status update", "meeting");
    const validationError = validateRetrievalConfig(retrieval);

    expect(validationError).toContain(
      RETRIEVAL_VALIDATION_ERROR_CODES.INVALID_RETRIEVAL_CONTRACT
    );
  });

  it("fails when thresholds are invalid", () => {
    const retrieval = buildRetrievalConfig("status update", "home", {
      overrides: { minScoreToAnswer: 2 },
    });
    const validationError = validateRetrievalConfig(retrieval);

    expect(validationError).toContain(
      RETRIEVAL_VALIDATION_ERROR_CODES.RETRIEVAL_VALIDATION_FAILED
    );
  });

  it("fails when limits are outside allowed range", () => {
    const retrieval = buildRetrievalConfig("status update", "home", {
      overrides: { memoryTopK: 0 },
    });
    const validationError = validateRetrievalConfig(retrieval);

    expect(validationError).toContain(
      RETRIEVAL_VALIDATION_ERROR_CODES.RETRIEVAL_VALIDATION_FAILED
    );
  });
});
