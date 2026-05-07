import type { SuggestionCreatedEvent } from "../../shared/types";

export function getSuggestionCreatedEventKey(
  event: SuggestionCreatedEvent
): string {
  const suggestionIds = event.suggestions
    .map((suggestion) => suggestion.id)
    .sort();

  if (suggestionIds.length > 0) {
    return suggestionIds.join(",");
  }

  return `${event.meetingId}:${event.suggestionCount}`;
}
