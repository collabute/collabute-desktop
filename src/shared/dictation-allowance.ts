export interface DictationAllowance {
  allowed: boolean;
  limited: boolean;
  used: number;
  limit: number | null;
  reason?: "DICTATION_QUOTA_EXCEEDED" | "PAST_DUE";
}

export function parseDictationAllowance(value: unknown): DictationAllowance | null {
  if (!value || typeof value !== "object") return null;
  const record = value as {
    allowed?: unknown;
    limited?: unknown;
    used?: unknown;
    limit?: unknown;
    reason?: unknown;
  };
  if (typeof record.allowed !== "boolean" || typeof record.limited !== "boolean") return null;
  if (typeof record.used !== "number" || !Number.isFinite(record.used)) return null;
  if (record.limit !== null && (typeof record.limit !== "number" || !Number.isFinite(record.limit))) {
    return null;
  }
  const reason =
    record.reason === "DICTATION_QUOTA_EXCEEDED" || record.reason === "PAST_DUE"
      ? record.reason
      : undefined;
  return {
    allowed: record.allowed,
    limited: record.limited,
    used: record.used,
    limit: record.limit,
    reason,
  };
}
