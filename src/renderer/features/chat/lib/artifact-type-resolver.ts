import type { ArtifactType } from "@renderer/features/chat/components/types";
import { RENDERABLE_ARTIFACT_TYPES } from "@renderer/features/chat/lib/artifact-registry";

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
