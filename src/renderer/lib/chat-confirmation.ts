import type { Artifact, ConfirmationState } from "../components/chat/types";

export interface ChatConfirmActionResponse {
  success: boolean;
  result?: Record<string, unknown>;
  error?: string;
}

export type ChatConfirmActionFn = (
  pendingId: string,
  confirmed: boolean,
  modifications?: Record<string, unknown>
) => Promise<ChatConfirmActionResponse>;

export interface ConfirmationArtifactPatch {
  confirmationState: ConfirmationState;
  confirmationResult?: Record<string, unknown>;
  confirmationError?: string;
}

export function patchArtifactsByPendingId<T extends { artifacts?: Artifact[] }>(
  messages: T[],
  pendingId: string,
  patch: ConfirmationArtifactPatch
): T[] {
  return messages.map((message) => {
    if (!message.artifacts?.length) return message;

    let changed = false;
    const artifacts = message.artifacts.map((artifact) => {
      if (artifact.status !== "complete" || !artifact.data) return artifact;
      if (typeof artifact.data !== "object" || Array.isArray(artifact.data)) {
        return artifact;
      }

      const data = artifact.data as Record<string, unknown>;
      if (data.pendingId !== pendingId) return artifact;

      changed = true;
      return {
        ...artifact,
        data: {
          ...data,
          confirmationState: patch.confirmationState,
          confirmationResult: patch.confirmationResult,
          confirmationError: patch.confirmationError,
        },
      };
    });

    return changed ? { ...message, artifacts } : message;
  });
}

export function getConfirmActionError(
  response: ChatConfirmActionResponse
): string | undefined {
  if (typeof response.error === "string" && response.error.trim().length > 0) {
    return response.error;
  }

  const resultError = response.result?.error;
  if (typeof resultError === "string" && resultError.trim().length > 0) {
    return resultError;
  }

  return response.success ? undefined : "Failed to confirm action";
}

export function assertConfirmActionSucceeded(
  response: ChatConfirmActionResponse
): ChatConfirmActionResponse {
  const error = getConfirmActionError(response);
  if (error) {
    throw new Error(error);
  }

  return response;
}

export async function confirmChatActionOrThrow(
  confirmAction: ChatConfirmActionFn | undefined,
  pendingId: string,
  confirmed: boolean,
  modifications?: Record<string, unknown>
): Promise<ChatConfirmActionResponse> {
  if (!confirmAction) {
    throw new Error("This interaction is not available.");
  }

  const response = await confirmAction(pendingId, confirmed, modifications);
  return assertConfirmActionSucceeded(response);
}

export function getNextConfirmationState(
  confirmed: boolean,
  result?: Record<string, unknown>
): ConfirmationState {
  const resultType = typeof result?.type === "string" ? result.type : undefined;

  return !confirmed ||
    resultType === "task_cancelled" ||
    resultType === "calendar_cancelled"
    ? "cancelled"
    : "done";
}
