import { describe, expect, it } from "bun:test";
import type { TaskSuggestion } from "../../../shared/types";
import {
  getUpdatedSuggestionFields,
  hasSuggestionExpandedContent,
} from "./suggestion-modify-state";

function createSuggestion(
  overrides: Partial<TaskSuggestion> = {}
): TaskSuggestion {
  return {
    id: "suggestion-1",
    type: "CREATE_TASK",
    status: "PENDING",
    title: "Review roadmap",
    description: "Initial description",
    confidence: 0.88,
    sourceType: "meeting",
    sourceMeetingId: "meeting-1",
    sourceContext: "Meeting context",
    suggestedTitle: null,
    suggestedDescription: null,
    suggestedPriority: "HIGH",
    suggestedDueDate: null,
    targetExternalTaskId: null,
    proposedChanges: null,
    providerType: "LINEAR",
    connectionId: null,
    targetProjectId: null,
    expiresAt: null,
    createdAt: "2026-03-25T10:00:00.000Z",
    ...overrides,
  };
}

describe("getUpdatedSuggestionFields", () => {
  it("returns an empty list when nothing relevant changed", () => {
    const current = createSuggestion({
      lastModifiedAt: "2026-03-25T10:05:00.000Z",
      lastModificationPrompt: "make it more specific",
      revisionCount: 1,
    });

    expect(getUpdatedSuggestionFields(current, { ...current })).toEqual([]);
  });

  it("detects title, description, priority, assignee, due date, and revision changes", () => {
    const previous = createSuggestion();
    const next = createSuggestion({
      suggestedTitle: "Review roadmap with provider",
      suggestedDescription: "Add detailed next steps and owner",
      suggestedPriority: "URGENT",
      suggestedAssigneeLinearId: "linear-user-2",
      suggestedAssigneeName: "Sadi",
      suggestedDueDate: "2026-04-15T00:00:00.000Z",
      rawDueDateExpression: "mid-April 2026",
      lastModifiedAt: "2026-03-25T10:05:00.000Z",
      lastModificationPrompt: "be more specific and assign it",
      revisionCount: 1,
    });

    expect(getUpdatedSuggestionFields(previous, next)).toEqual([
      "title",
      "description",
      "priority",
      "assignee",
      "dueDate",
      "revision",
    ]);
  });
});

describe("hasSuggestionExpandedContent", () => {
  it("returns false when a suggestion has no edit details", () => {
    const suggestion = createSuggestion({
      proposedChanges: null,
      lastModifiedAt: null,
      lastModificationPrompt: null,
      revisionCount: 0,
    });

    expect(hasSuggestionExpandedContent(suggestion)).toBe(false);
  });

  it("returns true when revision details exist", () => {
    const suggestion = createSuggestion({
      sourceContext: null,
      providerType: null,
      lastModifiedAt: "2026-03-25T10:05:00.000Z",
      lastModificationPrompt: "make it more specific",
      revisionCount: 1,
    });

    expect(hasSuggestionExpandedContent(suggestion)).toBe(true);
  });

  it("returns false for non-edit metadata on its own", () => {
    expect(
      hasSuggestionExpandedContent(
        createSuggestion({
          sourceContext: "Customer asked for a clearer owner and due date",
        })
      )
    ).toBe(false);
    expect(
      hasSuggestionExpandedContent(
        createSuggestion({
          sourceContext: null,
          providerType: "LINEAR",
        })
      )
    ).toBe(false);
  });

  it("returns true when proposed changes exist", () => {
    expect(
      hasSuggestionExpandedContent(
        createSuggestion({
          sourceContext: null,
          providerType: "LINEAR",
          proposedChanges: [{ field: "title", oldValue: "A", newValue: "B" }],
        })
      )
    ).toBe(true);
  });
});
