import type {
  Artifact,
  AssistantMessagePart,
  ConfirmationState,
} from "@renderer/features/chat/components/types";
import { isResolvedReviewArtifact } from "@renderer/features/chat/components/action-tray";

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

export interface ConfirmationErrorInfo {
  message: string;
  code?: string;
}

export interface RunChatConfirmationOptions {
  pendingId: string;
  confirmed: boolean;
  modifications?: Record<string, unknown>;
  confirmAction: ChatConfirmActionFn | undefined;
  inFlightConfirmations: Map<string, Promise<ChatConfirmActionResponse>>;
  applyPatch: (patch: ConfirmationArtifactPatch) => void;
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
  return getConfirmActionErrorInfo(response)?.message;
}

export function getConfirmActionErrorInfo(
  response: ChatConfirmActionResponse
): ConfirmationErrorInfo | undefined {
  if (typeof response.error === "string" && response.error.trim().length > 0) {
    return {
      message: response.error,
      code: getConfirmActionErrorCode(response.result),
    };
  }

  const resultError = response.result?.error;
  if (typeof resultError === "string" && resultError.trim().length > 0) {
    return {
      message: resultError,
      code: getConfirmActionErrorCode(response.result),
    };
  }

  return response.success
    ? undefined
    : { message: "Failed to confirm action", code: getConfirmActionErrorCode(response.result) };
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

export async function runChatConfirmation({
  pendingId,
  confirmed,
  modifications,
  confirmAction,
  inFlightConfirmations,
  applyPatch,
}: RunChatConfirmationOptions): Promise<ChatConfirmActionResponse> {
  const existingConfirmation = inFlightConfirmations.get(pendingId);
  if (existingConfirmation) {
    return existingConfirmation;
  }

  if (!confirmAction) {
    return { success: false, error: "This interaction is not available." };
  }

  applyPatch({
    confirmationState: "executing",
    confirmationResult: undefined,
    confirmationError: undefined,
  });

  const confirmationPromise = (async () => {
    try {
      const response = await confirmAction(pendingId, confirmed, modifications);
      const failure = getConfirmActionErrorInfo(response);

      if (failure) {
        applyPatch({
          confirmationState: "pending",
          confirmationResult: mergeErrorCode(response.result, failure.code),
          confirmationError: failure.message,
        });

        return {
          success: false,
          error: failure.message,
          result: mergeErrorCode(response.result, failure.code),
        };
      }

      applyPatch({
        confirmationState: getNextConfirmationState(confirmed, response.result),
        confirmationResult: response.result,
        confirmationError: undefined,
      });
      return response;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      applyPatch({
        confirmationState: "pending",
        confirmationResult: undefined,
        confirmationError: errorMessage,
      });
      return { success: false, error: errorMessage };
    } finally {
      inFlightConfirmations.delete(pendingId);
    }
  })();

  inFlightConfirmations.set(pendingId, confirmationPromise);
  return confirmationPromise;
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

function getConfirmActionErrorCode(
  result?: Record<string, unknown>
): string | undefined {
  if (!result) return undefined;

  const candidate =
    typeof result.errorCode === "string"
      ? result.errorCode
      : typeof result.code === "string"
        ? result.code
        : typeof result.reason === "string"
          ? result.reason
          : undefined;

  return candidate?.trim() || undefined;
}

function mergeErrorCode(
  result: Record<string, unknown> | undefined,
  code: string | undefined
): Record<string, unknown> | undefined {
  if (!result || !code || result.errorCode === code || result.code === code) {
    return result;
  }

  return {
    ...result,
    errorCode: code,
  };
}

/**
 * Finds the trailing text_chunk part that immediately follows a now-resolved
 * review artifact's tool_result (up to the next tool_call, if any). That
 * last chunk is the model's own "here's the preview, want me to go ahead?"
 * question, written before the user answered. The interactive card for that
 * artifact is suppressed from the inline timeline while pending (see
 * shouldSuppressInlineChatActionArtifact) and only renders inline once
 * resolved — at its original, pre-confirmation position, ahead of this
 * now-stale question. Left alone, the resolved card reads as followed by a
 * duplicate confirmation prompt. Only the final chunk in the span is the
 * question itself — earlier chunks may contain substantive answer content
 * streamed alongside it, so those stay visible. Shared by every surface that
 * renders a message's assistantParts (home chat, meeting chat each define
 * their own otherwise-identical ChatMessage shape, so this takes only the
 * two fields it needs).
 */
export function getStaleReviewTextChunkIds(message: {
  assistantParts?: AssistantMessagePart[];
  artifacts?: Artifact[];
}): Set<string> {
  const staleIds = new Set<string>();
  const parts = message.assistantParts;
  if (!parts?.length || !message.artifacts?.length) {
    return staleIds;
  }

  const resolvedToolCallIds = new Set(
    message.artifacts
      .filter((artifact) => isResolvedReviewArtifact(artifact))
      .map((artifact) => artifact.id)
  );
  if (resolvedToolCallIds.size === 0) {
    return staleIds;
  }

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part.type !== "tool_result" || !resolvedToolCallIds.has(part.toolCallId)) {
      continue;
    }

    let lastTextChunkId: string | undefined;
    for (let j = i + 1; j < parts.length; j += 1) {
      const next = parts[j];
      if (next.type === "tool_call") break;
      if (next.type === "text_chunk") {
        lastTextChunkId = next.id;
      }
    }

    if (lastTextChunkId) {
      staleIds.add(lastTextChunkId);
    }
  }

  return staleIds;
}
