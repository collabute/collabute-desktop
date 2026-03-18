import { describe, expect, it } from "bun:test";
import type {
  SuggestionCreatedEvent,
  TaskSuggestion,
} from "../../shared/types";
import { getSuggestionCreatedEventKey } from "./suggestion-events";

function createSuggestion(id: string): TaskSuggestion {
  return {
    id,
    type: "CREATE_TASK",
    status: "PENDING",
    title: `Suggestion ${id}`,
    description: null,
    confidence: 0.9,
    sourceType: "meeting",
    sourceMeetingId: "meeting-1",
    sourceContext: null,
    suggestedTitle: null,
    suggestedDescription: null,
    suggestedPriority: "MEDIUM",
    suggestedDueDate: null,
    targetExternalTaskId: null,
    proposedChanges: null,
    providerType: "LINEAR",
    connectionId: null,
    targetProjectId: null,
    expiresAt: null,
    createdAt: "2026-03-15T10:00:00.000Z",
  };
}

function createEvent(
  overrides: Partial<SuggestionCreatedEvent> = {}
): SuggestionCreatedEvent {
  return {
    meetingId: "meeting-1",
    suggestionCount: 2,
    suggestions: [createSuggestion("b"), createSuggestion("a")],
    ...overrides,
  };
}

describe("getSuggestionCreatedEventKey", () => {
  it("uses sorted suggestion ids for stable deduping", () => {
    const event = createEvent();

    expect(getSuggestionCreatedEventKey(event)).toBe("a,b");
  });

  it("falls back to meeting id and count when ids are unavailable", () => {
    const event = createEvent({ suggestionCount: 0, suggestions: [] });

    expect(getSuggestionCreatedEventKey(event)).toBe("meeting-1:0");
  });
});
