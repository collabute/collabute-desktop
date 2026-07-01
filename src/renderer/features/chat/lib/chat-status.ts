import type { StreamStepInfo } from "@shared/types";
import { getToolLabel } from "@renderer/features/chat/components/artifacts/types";
import type { AssistantMessagePart } from "@renderer/features/chat/components/types";

export interface ChatStatus {
  /** Stable identity for the current phase (used as animation key). */
  key: string;
  /** User-facing copy for the current phase. */
  label: string;
}

/**
 * Curated desktop copy for backend system/context step keys.
 *
 * `null` means "intentionally skip this step" (merge into a neighbouring state or
 * let the streamed text take over), so the status line never surfaces it as its
 * own line. Unknown keys fall back to {@link DEFAULT_STATUS_LABEL}.
 */
const SYSTEM_STEP_COPY: Record<string, string | null> = {
  load_history: "Getting up to speed",
  // Scope loading is fast and overlaps history — fold it into the prior state.
  load_scope: null,
  classify_or_route: "Working out the best way to help",
  // Finer keys the backend may emit later (additive — handled by fallback today).
  checking_integrations: "Checking your connected tools",
  choosing_tools: "Picking the right tools",
  loading_memory: "Recalling relevant context",
  // The answer is about to stream — fade out instead of showing a line.
  generate_answer: null,
};

/** Shown before any step event arrives, or when the active step is intentionally skipped. */
export const DEFAULT_STATUS_LABEL = "Working on it";

const NON_TOOL_SOURCES: ReadonlySet<StreamStepInfo["source"]> = new Set([
  "system",
  "context",
  "model",
]);

interface SelectChatStatusInput {
  traceSteps?: StreamStepInfo[];
  assistantParts?: AssistantMessagePart[];
  isStreaming?: boolean;
}

interface ToolPhase {
  order: number;
  toolName: string;
  started: boolean;
  ended: boolean;
}

/** Resolve copy for a system/context/model step key. Returns null when skipped. */
function resolveSystemStepLabel(key: string): string | null {
  if (key in SYSTEM_STEP_COPY) {
    return SYSTEM_STEP_COPY[key];
  }
  return DEFAULT_STATUS_LABEL;
}

/** The latest tool that has started but not yet produced a result. */
function getActiveToolStatus(
  traceSteps: StreamStepInfo[] | undefined,
  assistantParts: AssistantMessagePart[] | undefined
): ChatStatus | null {
  const phases = new Map<string, ToolPhase>();
  let order = 0;

  if (traceSteps?.length) {
    for (const step of traceSteps) {
      if (step.source !== "tool") continue;
      const id = step.toolCallId ?? step.id;
      const phase = phases.get(id) ?? {
        order: order++,
        toolName: step.key,
        started: false,
        ended: false,
      };
      if (step.key) phase.toolName = step.key;
      if (step.status === "started") phase.started = true;
      if (step.status === "complete" || step.status === "error") {
        phase.ended = true;
      }
      phases.set(id, phase);
    }
  }

  if (assistantParts?.length) {
    for (const part of assistantParts) {
      if (part.type !== "tool_call" && part.type !== "tool_result") continue;
      const phase = phases.get(part.toolCallId) ?? {
        order: order++,
        toolName: part.toolName,
        started: false,
        ended: false,
      };
      if (part.toolName && part.toolName !== "unknown") {
        phase.toolName = part.toolName;
      }
      if (part.type === "tool_call") phase.started = true;
      if (part.type === "tool_result") phase.ended = true;
      phases.set(part.toolCallId, phase);
    }
  }

  let active: ToolPhase | null = null;
  for (const phase of phases.values()) {
    if (!phase.started || phase.ended) continue;
    if (!active || phase.order > active.order) active = phase;
  }

  if (!active) return null;
  return {
    key: `tool:${active.toolName}`,
    label: getToolLabel(active.toolName, "active"),
  };
}

/** The latest non-tool step that is still in progress (and not intentionally skipped). */
function getActiveSystemStatus(
  traceSteps: StreamStepInfo[] | undefined
): ChatStatus | null {
  if (!traceSteps?.length) return null;

  const status = new Map<string, StreamStepInfo["status"]>();
  const order: string[] = [];

  for (const step of traceSteps) {
    if (!NON_TOOL_SOURCES.has(step.source)) continue;
    if (!status.has(step.key)) order.push(step.key);
    status.set(step.key, step.status);
  }

  for (let index = order.length - 1; index >= 0; index--) {
    const key = order[index];
    if (status.get(key) !== "started") continue;
    const label = resolveSystemStepLabel(key);
    if (label === null) continue;
    return { key: `system:${key}`, label };
  }

  return null;
}

/**
 * Derive the SINGLE current status to surface in the inline status line.
 *
 * Precedence: an in-flight tool call (most recent) wins, then the latest active
 * system/context step, then a generic fallback while streaming. Returns null when
 * there is nothing to show.
 */
export function selectChatStatus({
  traceSteps,
  assistantParts,
  isStreaming,
}: SelectChatStatusInput): ChatStatus | null {
  const toolStatus = getActiveToolStatus(traceSteps, assistantParts);
  if (toolStatus) return toolStatus;

  const systemStatus = getActiveSystemStatus(traceSteps);
  if (systemStatus) return systemStatus;

  if (isStreaming) {
    return { key: "default", label: DEFAULT_STATUS_LABEL };
  }

  return null;
}
