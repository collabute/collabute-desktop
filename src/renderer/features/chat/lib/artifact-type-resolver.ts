import type { ArtifactType } from "@renderer/features/chat/components/types";

const RENDERABLE_ARTIFACT_TYPES: ReadonlySet<ArtifactType> = new Set([
  "calendar_events",
  "meetings",
  "meeting_summary",
  "task_suggestions",
  "task_preview",
  "bulk_task_preview",
  "calendar_event_preview",
  "email_preview",
  "notion_page_preview",
  "connect_prompt",
  "vercel_project_selection",
  "vercel_deployment_status",
  "vercel_build_log_summary",
  "vercel_runtime_incident_summary",
  "vercel_billing_summary",
  "provider_result",
  "disambiguation_prompt",
]);

const EXECUTED_TASK_RESULT_TYPES = new Set([
  "task_executed",
  "bulk_task_executed",
]);

export function resolveArtifactTypeForResult(
  currentType: ArtifactType,
  result: unknown
): ArtifactType {
  const resultType =
    result && typeof result === "object" && !Array.isArray(result)
      ? (result as { type?: unknown }).type
      : undefined;

  if (typeof resultType !== "string") {
    return currentType;
  }

  if (
    (currentType === "task_preview" || currentType === "bulk_task_preview") &&
    EXECUTED_TASK_RESULT_TYPES.has(resultType)
  ) {
    return currentType;
  }

  return isRenderableArtifactType(resultType) ? resultType : currentType;
}

function isRenderableArtifactType(value: string): value is ArtifactType {
  return RENDERABLE_ARTIFACT_TYPES.has(value as ArtifactType);
}
