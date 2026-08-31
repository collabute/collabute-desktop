import type { AssistantMessagePart } from "@renderer/features/chat/components/types";

const RESULT_PREVIEW_LIMIT = 2000;
const SECRET_KEY =
  /token|secret|password|authorization|api[_-]?key|cookie|session|refresh/i;

export function compactToolResult(result: unknown): {
  preview?: string;
  error?: string;
} {
  if (result == null) return {};

  if (typeof result === "string") {
    return { preview: truncate(result, RESULT_PREVIEW_LIMIT) };
  }

  if (typeof result !== "object") {
    return { preview: String(result) };
  }

  const record = result as Record<string, unknown>;
  const error =
    typeof record.error === "string" && record.error.trim()
      ? record.error.trim()
      : undefined;

  return { preview: summarizeRecord(record), error };
}

export function formatToolArgsPreview(
  args?: Record<string, unknown>
): string | null {
  if (!args || Object.keys(args).length === 0) return null;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (SECRET_KEY.test(key)) continue;
    safe[key] = value;
  }
  if (Object.keys(safe).length === 0) return null;
  try {
    return truncate(JSON.stringify(safe, null, 2), RESULT_PREVIEW_LIMIT);
  } catch {
    return null;
  }
}

function summarizeRecord(record: Record<string, unknown>): string {
  const type = typeof record.type === "string" ? record.type : "result";
  const extras: string[] = [];

  for (const [key, value] of Object.entries(record)) {
    if (key === "type" || key === "error") continue;
    if (SECRET_KEY.test(key)) continue;
    if (Array.isArray(value)) {
      extras.push(`${value.length} ${key}`);
      continue;
    }
    if (typeof value === "number" || typeof value === "boolean") {
      extras.push(`${key}=${value}`);
      continue;
    }
    if (typeof value === "string" && value.length > 0 && value.length <= 80) {
      extras.push(`${key}=${value}`);
    }
  }

  return extras.length > 0 ? `${type} · ${extras.join(" · ")}` : type;
}

function truncate(value: string, limit: number): string {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

export function toToolCallPart(toolCall: {
  id: string;
  name: string;
  arguments?: Record<string, unknown>;
}): Extract<AssistantMessagePart, { type: "tool_call" }> {
  return {
    id: `part-tool-call-${toolCall.id}`,
    type: "tool_call",
    toolCallId: toolCall.id,
    toolName: toolCall.name,
    args: toolCall.arguments,
  };
}

export function appendToolResultPart(
  existing: AssistantMessagePart[],
  toolResult: { id: string; name?: string; result?: unknown }
): AssistantMessagePart[] {
  const matchingCall = existing.find(
    (part): part is Extract<AssistantMessagePart, { type: "tool_call" }> =>
      part.type === "tool_call" && part.toolCallId === toolResult.id
  );
  if (
    existing.some(
      (part) => part.type === "tool_result" && part.toolCallId === toolResult.id
    )
  ) {
    return existing;
  }

  const compact = compactToolResult(toolResult.result);
  return [
    ...existing,
    {
      id: `part-tool-result-${toolResult.id}`,
      type: "tool_result",
      toolCallId: toolResult.id,
      toolName: matchingCall?.toolName ?? toolResult.name ?? "unknown",
      resultPreview: compact.preview,
      error: compact.error,
    },
  ];
}
