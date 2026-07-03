export type ExtractedItemType = "decision" | "action";

export interface TranscriptFocus {
  startTime: number;
  endTime?: number | null;
  primarySegmentId?: string | null;
  segmentIds?: string[] | null;
  highlightText?: string | null;
  extractedItemType?: ExtractedItemType | null;
  extractedItemId?: string | null;
}

export interface MeetingSearchCitationFields {
  snippet?: string | null;
  matchType?: string | null;
  score?: number | null;
  startTime?: number | null;
  endTime?: number | null;
  speakerLabel?: string | null;
  primarySegmentId?: string | null;
  segmentIds?: string[] | null;
  extractedItemType?: ExtractedItemType | null;
  extractedItemId?: string | null;
  highlightText?: string | null;
}

export const TRANSCRIPT_CONTEXT_PADDING_SECONDS = 30;

export function buildTranscriptFocusFromSearch(
  search: MeetingSearchCitationFields
): TranscriptFocus | null {
  if (search.startTime == null || !Number.isFinite(search.startTime)) {
    return null;
  }

  return {
    startTime: search.startTime,
    endTime: search.endTime ?? search.startTime,
    primarySegmentId: search.primarySegmentId ?? null,
    segmentIds: search.segmentIds ?? null,
    highlightText: search.highlightText ?? search.snippet ?? null,
    extractedItemType: search.extractedItemType ?? null,
    extractedItemId: search.extractedItemId ?? null,
  };
}

export function buildTranscriptFocusFromSuggestion(input: {
  sourceSegmentId?: string | null;
  sourceStartTime?: number | null;
  sourceEndTime?: number | null;
  sourceContext?: string | null;
  suggestionId: string;
}): TranscriptFocus | null {
  if (input.sourceStartTime == null || !Number.isFinite(input.sourceStartTime)) {
    return null;
  }

  return {
    startTime: input.sourceStartTime,
    endTime: input.sourceEndTime ?? input.sourceStartTime,
    primarySegmentId: input.sourceSegmentId ?? null,
    highlightText: input.sourceContext ?? null,
    extractedItemType: "action",
    extractedItemId: input.suggestionId,
  };
}

export function selectSegmentsInContextWindow<
  T extends { startTime: number; endTime: number },
>(segments: T[], focus: TranscriptFocus, paddingSeconds = TRANSCRIPT_CONTEXT_PADDING_SECONDS): T[] {
  const windowStart = Math.max(0, focus.startTime - paddingSeconds);
  const windowEnd = (focus.endTime ?? focus.startTime) + paddingSeconds;

  return segments.filter(
    (segment) =>
      segment.endTime >= windowStart && segment.startTime <= windowEnd
  );
}

export function findHighlightRange(
  text: string,
  highlightText?: string | null
): { start: number; end: number } | null {
  if (!highlightText?.trim()) return null;

  const normalizedText = text.replace(/\s+/g, " ").trim();
  const normalizedHighlight = highlightText.replace(/\s+/g, " ").trim();
  if (!normalizedHighlight) return null;

  const index = normalizedText
    .toLowerCase()
    .indexOf(normalizedHighlight.toLowerCase());

  if (index === -1) return null;

  return {
    start: index,
    end: index + normalizedHighlight.length,
  };
}
