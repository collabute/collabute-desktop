import type { Artifact } from "@renderer/features/chat/components/types";
import { resolveArtifactTypeForResult } from "@renderer/features/chat/lib/artifact-type-resolver";

function getPendingActionId(data: unknown): string | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }

  const pendingId = (data as { pendingId?: unknown }).pendingId;
  return typeof pendingId === "string" && pendingId.trim().length > 0
    ? pendingId
    : null;
}

export function mergeCompletedToolResultArtifact({
  artifacts,
  toolResultId,
  normalizedResult,
  defaultExpanded,
}: {
  artifacts: Artifact[] | undefined;
  toolResultId: string;
  normalizedResult: Record<string, unknown>;
  defaultExpanded: boolean;
}): Artifact[] | undefined {
  if (!artifacts?.length) return artifacts;

  const existingArtifact = artifacts.find(
    (artifact) => artifact.id === toolResultId
  );
  if (!existingArtifact) return artifacts;

  const pendingActionId = getPendingActionId(normalizedResult);

  return artifacts.flatMap((artifact) => {
    if (
      pendingActionId &&
      artifact.id !== toolResultId &&
      artifact.status === "complete" &&
      getPendingActionId(artifact.data) === pendingActionId
    ) {
      return [];
    }

    if (artifact.id !== toolResultId) {
      return [artifact];
    }

    return [
      {
        ...artifact,
        status: "complete" as const,
        data: normalizedResult,
        defaultExpanded,
        type: resolveArtifactTypeForResult(artifact.type, normalizedResult),
      },
    ];
  });
}
