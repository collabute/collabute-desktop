import { getToolLabel } from "@renderer/features/chat/components/artifacts/types";
import type {
  Artifact,
  AssistantMessagePart,
} from "@renderer/features/chat/components/types";
import { isRtl, t } from "@renderer/lib/i18n";

export type ToolWorkStatus = "active" | "complete" | "error";

export interface ToolWorkCall {
  toolCallId: string;
  toolName: string;
  status: ToolWorkStatus;
  args?: Record<string, unknown>;
  resultPreview?: string;
  error?: string;
}

export interface ToolWorkGroup {
  key: string;
  label: string;
  detailLines: string[];
  calls: ToolWorkCall[];
  hasError: boolean;
  iconToolName: string;
}

const TARGET_KEYS = [
  "title",
  "query",
  "q",
  "filename",
  "url",
  "name",
  "channelName",
  "meetingTitle",
  "taskTitle",
] as const;

function getToolTarget(args?: Record<string, unknown>): string | undefined {
  if (!args) return undefined;
  for (const key of TARGET_KEYS) {
    const value = args[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function lowerFirst(text: string): string {
  return text ? text[0].toLowerCase() + text.slice(1) : text;
}

function resolveCallStatus(
  hasResult: boolean,
  artifact: Artifact | undefined,
  error?: string
): ToolWorkStatus {
  if (artifact?.status === "error" || error) return "error";
  if (hasResult) return "complete";
  return "active";
}

/**
 * Successful answer/hitl cards replace the work row (Cloudflare createGadget).
 * Evidence and in-flight/error calls stay in the log.
 */
function shouldKeepInWorkLog(
  call: ToolWorkCall,
  visibleArtifacts: Artifact[]
): boolean {
  const card = visibleArtifacts.find(
    (artifact) => artifact.id === call.toolCallId
  );
  if (!card) return true;
  if (card.status === "loading" || card.status === "error") return true;
  return false;
}

function labelStateForCalls(
  calls: ToolWorkCall[]
): "active" | "complete" | "error" {
  if (calls.some((call) => call.status === "active")) return "active";
  if (calls.every((call) => call.status === "error")) return "error";
  return "complete";
}

function uniqueWorkLabels(
  calls: ToolWorkCall[],
  state: "active" | "complete" | "error"
): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const call of calls) {
    const label = getToolLabel(call.toolName, state);
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  return labels;
}

function buildGroupLabel(calls: ToolWorkCall[]): string {
  const state = labelStateForCalls(calls);
  const labels = uniqueWorkLabels(calls, state);

  if (labels.length === 1) {
    return labels[0];
  }

  if (labels.length <= 3) {
    return labels
      .map((label, index) => (index === 0 ? label : lowerFirst(label)))
      .join(isRtl() ? "، " : ", ");
  }

  return t("{count} tool calls", { count: calls.length });
}

export function buildToolWorkGroup(
  parts: AssistantMessagePart[],
  visibleArtifacts: Artifact[] = [],
  allArtifacts: Artifact[] = [],
  groupKey?: string
): ToolWorkGroup | null {
  const calls = new Map<string, ToolWorkCall>();

  for (const part of parts) {
    if (part.type === "tool_call") {
      const existing = calls.get(part.toolCallId);
      if (existing) {
        if (part.args && !existing.args) existing.args = part.args;
        continue;
      }
      calls.set(part.toolCallId, {
        toolCallId: part.toolCallId,
        toolName: part.toolName,
        status: "active",
        args: part.args,
      });
      continue;
    }

    if (part.type !== "tool_result") continue;

    const artifact = allArtifacts.find((entry) => entry.id === part.toolCallId);
    const error = part.error ?? artifact?.error;
    const status = resolveCallStatus(true, artifact, error);
    const existing = calls.get(part.toolCallId);
    if (existing) {
      existing.status = status;
      existing.error = error;
      existing.resultPreview = part.resultPreview;
      if (part.toolName && part.toolName !== "unknown") {
        existing.toolName = part.toolName;
      }
      continue;
    }
    calls.set(part.toolCallId, {
      toolCallId: part.toolCallId,
      toolName: part.toolName,
      status,
      resultPreview: part.resultPreview,
      error,
    });
  }

  const visible = [...calls.values()].filter((call) =>
    shouldKeepInWorkLog(call, visibleArtifacts)
  );
  if (visible.length === 0) return null;

  const first = visible[0];
  const detailLines = Array.from(
    new Set(
      visible
        .map((call) => getToolTarget(call.args))
        .filter((target): target is string => Boolean(target))
    )
  );

  return {
    key: groupKey ?? `group-${first.toolCallId}`,
    label: buildGroupLabel(visible),
    detailLines,
    calls: visible,
    hasError: visible.some((call) => call.status === "error"),
    iconToolName: first.toolName,
  };
}
