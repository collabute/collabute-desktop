import type { ToolResultInfo } from "@shared/types";
import type { Artifact } from "@renderer/features/chat/components/types";
import { getArtifactType } from "@renderer/features/chat/components/artifacts/types";
import {
  ALWAYS_VISIBLE_TOOLS,
  ALWAYS_VISIBLE_RESULT_TYPES,
  INLINE_ARTIFACT_TYPES_WITH_TRACE,
  isHiddenAsProviderResult,
} from "@renderer/features/chat/lib/artifact-registry";

const TRACE_ONLY_TOOLS = new Set<string>(["fetchWorkspaceContext"]);

/**
 * Determines if an artifact should be hidden from the user based on its result.
 * Hides list dumps, empty results, and background errors so the assistant
 * text carries the answer. Connect/confirm cards stay visible.
 *
 * @param toolName - The name of the tool that was called
 * @param result - The tool result data
 * @returns true if the artifact should be hidden, false otherwise
 */
export function shouldHideArtifact(
  toolName: string,
  result: ToolResultInfo["result"]
): boolean {
  const resultType = result?.type;
  const isAlwaysVisible =
    ALWAYS_VISIBLE_TOOLS.has(toolName) ||
    (typeof resultType === "string" &&
      ALWAYS_VISIBLE_RESULT_TYPES.has(resultType));

  // Connect / disambiguation prompts must always surface — including when a
  // read-only provider tool (PostHog/GitHub) would otherwise be hidden.
  if (
    resultType === "connect_prompt" ||
    resultType === "disambiguation_prompt" ||
    resultType === "access_prompt" ||
    (result &&
      typeof result === "object" &&
      (result as { notConnected?: unknown }).notConnected === true)
  ) {
    return false;
  }

  // List dumps (meetings, calendar, Slack/Teams reads, …) are evidence for
  // the model. Showing them as the reply stops the assistant from writing
  // the answer the user asked for.
  if (isHiddenAsProviderResult(getArtifactType(toolName))) {
    return true;
  }

  // Always show artifacts with errors if they're user-facing actions
  // But hide background tool calls that failed

  // Check for error states
  if (result.error) {
    // Keep errors for user-facing actions so users can still confirm/cancel or connect integrations.
    if (isAlwaysVisible) {
      return false;
    }

    // Hide errors from background tool calls.
    return true;
  }

  // Check result type and content
  switch (resultType) {
    case "meetings":
    case "calendar_events":
    case "product_insights":
    case "build_recommendations":
    case "feedback_search":
    case "project_status":
      return true;

    case "task_suggestions": {
      // Always show task suggestions - they're user-facing actions
      return false;
    }

    default:
      // Always-visible preview/prompt types (task_preview, bulk_task_preview,
      // calendar_event_preview, email_preview, notion_page_preview,
      // disambiguation_prompt, connect_prompt, …) — user must confirm,
      // cancel, or connect, so always show. Driven by the artifact-type
      // registry rather than a hardcoded case list here.
      if (typeof resultType === "string" && ALWAYS_VISIBLE_RESULT_TYPES.has(resultType)) {
        return false;
      }

      // Tools with the generic provider_result treatment (Slack/Teams reads,
      // email search, Linear reads, web search, …) have no dedicated card —
      // the assistant's text carries their content, so a raw result card
      // would only leak tool internals into the conversation.
      if (isHiddenAsProviderResult(getArtifactType(toolName))) {
        return true;
      }
      // For other unknown types, be conservative and show them
      // Unless there's an explicit error
      return false;
  }
}

export function shouldCreateArtifactForTool(toolName: string): boolean {
  return !TRACE_ONLY_TOOLS.has(toolName);
}

export function shouldShowToolInTrace(toolName: string): boolean {
  return !TRACE_ONLY_TOOLS.has(toolName);
}

/**
 * Determines if an artifact should render inline when trace rows are shown.
 * Keeps rich, user-facing cards and suppresses low-signal progress-only rows.
 */
export function shouldRenderInlineArtifactWithTrace(
  artifact: Pick<Artifact, "type">
): boolean {
  return INLINE_ARTIFACT_TYPES_WITH_TRACE.has(artifact.type);
}
