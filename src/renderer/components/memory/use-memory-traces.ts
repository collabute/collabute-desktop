import { useMemo } from "react";
import type { MemoryTrace } from "../../../shared/types";

export interface TracedSegment {
  text: string;
  trace?: MemoryTrace;
}

const TRACE_PATTERN = /\[\[trace:([^\]]+)\]\]/g;

export function useMemoryTraces(
  text: string,
  traces: MemoryTrace[]
): TracedSegment[] {
  return useMemo(() => {
    if (!traces.length) return [{ text }];

    const traceMap = new Map(traces.map((t) => [t.id, t]));
    const segments: TracedSegment[] = [];
    let lastIndex = 0;

    const markerRegex = new RegExp(TRACE_PATTERN);
    let match: RegExpExecArray | null;

    while ((match = markerRegex.exec(text)) !== null) {
      const traceId = match[1];
      const trace = traceMap.get(traceId);

      if (match.index > lastIndex) {
        segments.push({ text: text.slice(lastIndex, match.index) });
      }

      if (trace?.phrase) {
        const afterMarker = text.indexOf(
          trace.phrase,
          match.index + match[0].length
        );
        if (afterMarker !== -1) {
          if (afterMarker > match.index + match[0].length) {
            segments.push({
              text: text.slice(match.index + match[0].length, afterMarker),
            });
          }
          segments.push({ text: trace.phrase, trace });
          lastIndex = afterMarker + trace.phrase.length;
        } else {
          lastIndex = match.index + match[0].length;
        }
      } else {
        lastIndex = match.index + match[0].length;
      }
    }

    if (segments.length === 0) {
      return buildPhraseMatchSegments(text, traces);
    }

    if (lastIndex < text.length) {
      segments.push({ text: text.slice(lastIndex) });
    }

    return segments.length > 0 ? segments : [{ text }];
  }, [text, traces]);
}

function buildPhraseMatchSegments(
  text: string,
  traces: MemoryTrace[]
): TracedSegment[] {
  const phraseTraces = traces.filter((t) => t.phrase && t.phrase.length >= 3);
  if (!phraseTraces.length) return [{ text }];

  phraseTraces.sort(
    (a, b) => (b.phrase?.length ?? 0) - (a.phrase?.length ?? 0)
  );

  const matches: { start: number; end: number; trace: MemoryTrace }[] = [];
  for (const trace of phraseTraces) {
    const phrase = trace.phrase!;
    const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx !== -1) {
      const overlaps = matches.some(
        (m) => idx < m.end && idx + phrase.length > m.start
      );
      if (!overlaps) {
        matches.push({ start: idx, end: idx + phrase.length, trace });
      }
    }
  }

  if (!matches.length) return [{ text }];

  matches.sort((a, b) => a.start - b.start);

  const segments: TracedSegment[] = [];
  let cursor = 0;

  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ text: text.slice(cursor, m.start) });
    }
    segments.push({ text: text.slice(m.start, m.end), trace: m.trace });
    cursor = m.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }

  return segments;
}
