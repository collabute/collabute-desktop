/**
 * How one Flow dictation commit went, sent to the main window for analytics.
 * Never carries transcript text.
 */
export interface DictationCommitMetrics {
  /** From the finish tap (or the commit, if no tap was seen) to the paste. */
  latencyMs: number;
  /** Of that, the time spent finishing the clean-up. */
  cleanMs: number;
  /** Segments pasted as the gateway cleaned them. */
  aiSegments: number;
  /** Segments pasted after the local pass only. */
  localSegments: number;
  /** live | off | short | unavailable | cancelled */
  cleanMode: string;
  /** The style used for the app dictated into. */
  style: string;
}

export function parseDictationCommitMetrics(
  value: unknown
): DictationCommitMetrics | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const number = (key: string) =>
    typeof record[key] === "number" && Number.isFinite(record[key])
      ? Math.max(0, Math.round(record[key] as number))
      : 0;
  return {
    latencyMs: number("latencyMs"),
    cleanMs: number("cleanMs"),
    aiSegments: number("aiSegments"),
    localSegments: number("localSegments"),
    cleanMode: typeof record.cleanMode === "string" ? record.cleanMode : "",
    style: typeof record.style === "string" ? record.style : "",
  };
}
