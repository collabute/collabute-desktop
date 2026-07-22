export interface PendingSuggestionCountPage {
  sourceMeetingId: string | null;
}

interface PendingSuggestionPageRequest {
  limit: number;
  offset: number;
}

export async function collectPendingSuggestionCountsByMeeting(
  fetchPage: (
    request: PendingSuggestionPageRequest
  ) => Promise<PendingSuggestionCountPage[]>,
  batchSize = 200
): Promise<Record<string, number>> {
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new Error("batchSize must be a positive integer");
  }

  const counts: Record<string, number> = {};
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    const suggestions = await fetchPage({ limit: batchSize, offset });

    for (const suggestion of suggestions) {
      if (!suggestion.sourceMeetingId) continue;
      counts[suggestion.sourceMeetingId] =
        (counts[suggestion.sourceMeetingId] ?? 0) + 1;
    }

    hasMore = suggestions.length === batchSize;
    offset += suggestions.length;
  }

  return counts;
}
