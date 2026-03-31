import type { TaskSuggestion } from "../../../shared/types";

export type SuggestionUpdatedField =
  | "title"
  | "description"
  | "priority"
  | "assignee"
  | "dueDate"
  | "revision";

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function getUpdatedSuggestionFields(
  previous: TaskSuggestion,
  next: TaskSuggestion
): SuggestionUpdatedField[] {
  const fields = new Set<SuggestionUpdatedField>();

  if (
    normalizeText(previous.suggestedTitle || previous.title) !==
    normalizeText(next.suggestedTitle || next.title)
  ) {
    fields.add("title");
  }

  if (
    normalizeText(previous.suggestedDescription || previous.description) !==
    normalizeText(next.suggestedDescription || next.description)
  ) {
    fields.add("description");
  }

  if (
    (previous.suggestedPriority ?? "NONE") !==
    (next.suggestedPriority ?? "NONE")
  ) {
    fields.add("priority");
  }

  if (
    normalizeText(previous.suggestedAssigneeLinearId) !==
      normalizeText(next.suggestedAssigneeLinearId) ||
    normalizeText(previous.suggestedAssigneeName) !==
      normalizeText(next.suggestedAssigneeName)
  ) {
    fields.add("assignee");
  }

  if (
    normalizeText(previous.suggestedDueDate) !==
      normalizeText(next.suggestedDueDate) ||
    normalizeText(previous.rawDueDateExpression) !==
      normalizeText(next.rawDueDateExpression)
  ) {
    fields.add("dueDate");
  }

  if (
    normalizeText(previous.lastModifiedAt) !==
      normalizeText(next.lastModifiedAt) ||
    normalizeText(previous.lastModificationPrompt) !==
      normalizeText(next.lastModificationPrompt) ||
    (previous.revisionCount ?? 0) !== (next.revisionCount ?? 0)
  ) {
    fields.add("revision");
  }

  return Array.from(fields);
}

export function hasSuggestionExpandedContent(
  suggestion: TaskSuggestion
): boolean {
  return Boolean(
    normalizeText(suggestion.lastModifiedAt) ||
    normalizeText(suggestion.lastModificationPrompt) ||
    (suggestion.revisionCount ?? 0) > 0 ||
    (suggestion.proposedChanges?.length ?? 0) > 0
  );
}
