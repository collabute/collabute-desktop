import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import type { TaskSuggestion } from "../../shared/types";
import {
  applySuggestionUpdateToCache,
  mergeUpdatedSuggestionIntoList,
  suggestionKeys,
} from "./use-suggestion-queries";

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

describe("use-suggestion-queries helpers", () => {
  it("replaces an updated suggestion in an existing list", () => {
    const original = createSuggestion();
    const updated = createSuggestion({
      suggestedDescription: "Expanded description",
      lastModifiedAt: "2026-03-25T10:05:00.000Z",
      revisionCount: 1,
    });

    const result = mergeUpdatedSuggestionIntoList(
      [
        original,
        createSuggestion({ id: "suggestion-2", title: "Other suggestion" }),
      ],
      updated
    );

    expect(result).toEqual([
      updated,
      createSuggestion({ id: "suggestion-2", title: "Other suggestion" }),
    ]);
  });

  it("updates suggestion detail and every cached list without changing pending count", () => {
    const queryClient = new QueryClient();
    const original = createSuggestion();
    const updated = createSuggestion({
      suggestedDescription: "Expanded description",
      suggestedAssigneeLinearId: "linear-user-2",
      suggestedAssigneeName: "Sadi",
      lastModifiedAt: "2026-03-25T10:05:00.000Z",
      lastModificationPrompt: "make it more specific",
      revisionCount: 1,
    });
    const other = createSuggestion({ id: "suggestion-2", title: "Other suggestion" });

    queryClient.setQueryData(suggestionKeys.detail(original.id), original);
    queryClient.setQueryData(suggestionKeys.list({ status: "PENDING" }), [
      original,
      other,
    ]);
    queryClient.setQueryData(
      suggestionKeys.list({ status: "PENDING", meetingId: "meeting-1" }),
      [original]
    );
    queryClient.setQueryData(suggestionKeys.pendingCount(), 2);

    applySuggestionUpdateToCache(queryClient, updated);

    expect(queryClient.getQueryData(suggestionKeys.detail(original.id))).toEqual(
      updated
    );
    expect(
      queryClient.getQueryData(suggestionKeys.list({ status: "PENDING" }))
    ).toEqual([updated, other]);
    expect(
      queryClient.getQueryData(
        suggestionKeys.list({ status: "PENDING", meetingId: "meeting-1" })
      )
    ).toEqual([updated]);
    expect(queryClient.getQueryData(suggestionKeys.pendingCount())).toBe(2);
  });
});
