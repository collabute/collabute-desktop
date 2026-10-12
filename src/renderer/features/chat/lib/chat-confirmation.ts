import type {
  Artifact,
  AssistantMessagePart,
  ChatMessage,
  ConfirmationState,
} from "@renderer/features/chat/components/types";
import { isResolvedReviewArtifact } from "@renderer/features/chat/components/action-tray/types";
import { t } from "@renderer/lib/i18n";

export interface ChatConfirmActionResponse {
  success: boolean;
  result?: Record<string, unknown>;
  error?: string;
  continuation?: ChatConfirmationContinuation;
}

export type ChatConfirmationContinuationState =
  | "succeeded"
  | "failed"
  | "cancelled"
  | "in_progress";

export interface ChatConfirmationContinuation {
  pendingId: string;
  state: ChatConfirmationContinuationState;
  message: string;
  retryable: boolean;
  completedAt?: string;
}

const CONFIRMATION_RECEIPT_ID_PREFIX = "assistant-confirmation-";
const CONFIRMATION_RECEIPT_STATES: ChatConfirmationContinuationState[] = [
  "succeeded",
  "failed",
  "cancelled",
  "in_progress",
];

function isConfirmationReceiptMetadata(
  value: unknown
): value is NonNullable<ChatMessage["confirmationReceipt"]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Partial<
    NonNullable<ChatMessage["confirmationReceipt"]>
  >;
  return (
    typeof candidate.pendingId === "string" &&
    candidate.pendingId.trim().length > 0 &&
    CONFIRMATION_RECEIPT_STATES.includes(
      candidate.state as ChatConfirmationContinuationState
    ) &&
    typeof candidate.retryable === "boolean"
  );
}

export function getConfirmationReceiptMetadata(
  message: Pick<ChatMessage, "id" | "confirmationReceipt">
): NonNullable<ChatMessage["confirmationReceipt"]> | undefined {
  if (isConfirmationReceiptMetadata(message.confirmationReceipt)) {
    return message.confirmationReceipt;
  }
  if (!message.id.startsWith(CONFIRMATION_RECEIPT_ID_PREFIX)) {
    return undefined;
  }

  const state = CONFIRMATION_RECEIPT_STATES.find((candidate) =>
    message.id.endsWith(`-${candidate}`)
  );
  if (!state) {
    return undefined;
  }

  const pendingId = message.id.slice(
    CONFIRMATION_RECEIPT_ID_PREFIX.length,
    -(state.length + 1)
  );
  return pendingId
    ? {
        pendingId,
        state,
        retryable: state === "failed" || state === "in_progress",
      }
    : undefined;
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
  onContinuation?: (
    continuation: ChatConfirmationContinuation,
    response: ChatConfirmActionResponse
  ) => void;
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

export function appendConfirmationContinuationMessage(
  messages: ChatMessage[],
  pendingId: string,
  continuation: ChatConfirmationContinuation,
  now: number = Date.now()
): ChatMessage[] {
  const receiptPrefix = `assistant-confirmation-${pendingId}-`;
  const messageId = `assistant-confirmation-${pendingId}-${continuation.state}`;
  const receiptStates: ChatConfirmationContinuationState[] = [
    "succeeded",
    "failed",
    "cancelled",
    "in_progress",
  ];
  const isReceiptForPendingAction = (message: ChatMessage): boolean =>
    receiptStates.some((state) => message.id === `${receiptPrefix}${state}`);
  const existingReceipts = messages.filter(isReceiptForPendingAction);

  if (
    existingReceipts.length === 1 &&
    existingReceipts[0]?.id === messageId &&
    existingReceipts[0].content === continuation.message
  ) {
    return messages;
  }

  if (existingReceipts.length > 0) {
    let replaced = false;
    return messages.flatMap((message) => {
      if (!isReceiptForPendingAction(message)) {
        return [message];
      }
      if (replaced) {
        return [];
      }

      replaced = true;
      return [
        {
          ...message,
          id: messageId,
          content: continuation.message,
          confirmationReceipt: {
            pendingId,
            state: continuation.state,
            retryable: continuation.retryable,
          },
          timestamp: now,
          isStreaming: false,
        },
      ];
    });
  }

  const completedAt = continuation.completedAt
    ? Date.parse(continuation.completedAt)
    : Number.NaN;

  return [
    ...messages,
    {
      id: messageId,
      role: "assistant",
      content: continuation.message,
      confirmationReceipt: {
        pendingId,
        state: continuation.state,
        retryable: continuation.retryable,
      },
      timestamp: Number.isFinite(completedAt) ? completedAt : now,
      isStreaming: false,
    },
  ];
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
    : {
        message: t("Failed to confirm action"),
        code: getConfirmActionErrorCode(response.result),
      };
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
    throw new Error(t("This interaction is not available."));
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
  onContinuation,
}: RunChatConfirmationOptions): Promise<ChatConfirmActionResponse> {
  const existingConfirmation = inFlightConfirmations.get(pendingId);
  if (existingConfirmation) {
    return existingConfirmation;
  }

  if (!confirmAction) {
    return { success: false, error: t("This interaction is not available.") };
  }

  applyPatch({
    confirmationState: "executing",
    confirmationResult: undefined,
    confirmationError: undefined,
  });

  const confirmationPromise = (async () => {
    try {
      const response = await confirmAction(pendingId, confirmed, modifications);
      const continuation = normalizeChatConfirmationContinuation(
        response,
        pendingId,
        confirmed
      );
      const normalizedResponse = {
        ...response,
        continuation,
      };
      const failure =
        getContinuationFailure(continuation) ??
        getConfirmActionErrorInfo(response);

      if (failure) {
        const failureResult = mergeErrorCode(response.result, failure.code);
        const failedResponse = {
          ...normalizedResponse,
          success: false,
          error: failure.message,
          result: failureResult,
        };
        applyPatch({
          confirmationState: continuation.retryable ? "pending" : "cancelled",
          confirmationResult: failureResult,
          confirmationError: failure.message,
        });
        onContinuation?.(continuation, failedResponse);

        return failedResponse;
      }

      applyPatch({
        confirmationState:
          continuation.state === "cancelled" ? "cancelled" : "done",
        confirmationResult: response.result,
        confirmationError: undefined,
      });
      onContinuation?.(continuation, normalizedResponse);
      return normalizedResponse;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : t("Unknown error");
      const failedResponse: ChatConfirmActionResponse = {
        success: false,
        error: errorMessage,
      };
      const continuation = normalizeChatConfirmationContinuation(
        failedResponse,
        pendingId,
        confirmed
      );
      applyPatch({
        confirmationState: "pending",
        confirmationResult: undefined,
        confirmationError: errorMessage,
      });
      onContinuation?.(continuation, failedResponse);
      return {
        ...failedResponse,
        continuation,
      };
    } finally {
      inFlightConfirmations.delete(pendingId);
    }
  })();

  inFlightConfirmations.set(pendingId, confirmationPromise);
  return confirmationPromise;
}

export function normalizeChatConfirmationContinuation(
  response: ChatConfirmActionResponse,
  pendingId: string,
  confirmed: boolean
): ChatConfirmationContinuation {
  const canonical = getCanonicalContinuation(response);
  if (canonical) {
    return {
      pendingId: canonical.pendingId || pendingId,
      state: canonical.state,
      message: canonical.message,
      retryable: canonical.retryable,
      completedAt: canonical.completedAt,
    };
  }

  const result = response.result;
  const resultType = typeof result?.type === "string" ? result.type : undefined;
  const explicitError = getConfirmActionError(response);
  const resultMessage =
    typeof result?.message === "string" && result.message.trim()
      ? result.message.trim()
      : undefined;

  if (!response.success || explicitError) {
    return {
      pendingId,
      state: "failed",
      message: explicitError ?? t("The action could not be completed."),
      retryable: true,
    };
  }

  if (resultType === "confirmation_in_progress") {
    return {
      pendingId,
      state: "in_progress",
      message:
        resultMessage ??
        t("This action is still processing. Please retry shortly."),
      retryable: true,
    };
  }

  if (resultType === "task_cancelled") {
    if (confirmed) {
      return {
        pendingId,
        state: "failed",
        message:
          resultMessage ??
          t("This action is no longer available. Please try again."),
        retryable: true,
      };
    }
    return {
      pendingId,
      state: "cancelled",
      message: resultMessage ?? t("Action cancelled."),
      retryable: false,
    };
  }

  if (!confirmed) {
    return {
      pendingId,
      state: "cancelled",
      message: resultMessage ?? t("Action cancelled."),
      retryable: false,
    };
  }

  return {
    pendingId,
    state: "succeeded",
    message: resultMessage ?? getLegacySuccessMessage(result),
    retryable: false,
  };
}

function getCanonicalContinuation(
  response: ChatConfirmActionResponse
): ChatConfirmationContinuation | undefined {
  const candidate =
    response.continuation ??
    (response.result?.continuation as ChatConfirmationContinuation | undefined);
  if (!candidate || typeof candidate !== "object") {
    return undefined;
  }

  const state = candidate.state;
  if (
    state !== "succeeded" &&
    state !== "failed" &&
    state !== "cancelled" &&
    state !== "in_progress"
  ) {
    return undefined;
  }

  if (
    typeof candidate.message !== "string" ||
    candidate.message.trim().length === 0
  ) {
    return undefined;
  }

  return {
    pendingId:
      typeof candidate.pendingId === "string" ? candidate.pendingId : "",
    state,
    message: candidate.message.trim(),
    retryable: candidate.retryable === true,
    completedAt:
      typeof candidate.completedAt === "string"
        ? candidate.completedAt
        : undefined,
  };
}

function getContinuationFailure(
  continuation: ChatConfirmationContinuation
): ConfirmationErrorInfo | undefined {
  return continuation.state === "failed" || continuation.state === "in_progress"
    ? { message: continuation.message }
    : undefined;
}

function getLegacySuccessMessage(result?: Record<string, unknown>): string {
  if (!result) {
    return t("Action completed.");
  }

  if (result.type === "company_brain_executed") {
    const action =
      result.action === "correct" || result.action === "remove"
        ? result.action
        : "ingest";
    const source =
      result.source &&
      typeof result.source === "object" &&
      !Array.isArray(result.source)
        ? (result.source as Record<string, unknown>)
        : undefined;
    const title =
      typeof source?.title === "string" && source.title.trim()
        ? source.title.trim()
        : undefined;

    if (action === "remove") {
      return t("Removed the source from the company brain.");
    }
    if (action === "correct") {
      return title
        ? t("Updated company brain source: {title}.", { title })
        : t("Updated the company brain source.");
    }
    return title
      ? t("Saved to company brain: {title}.", { title })
      : t("Saved to company brain.");
  }

  if (result.type === "task_executed") {
    return t("Task action completed.");
  }
  if (result.type === "bulk_task_executed") {
    return t("Task actions completed.");
  }
  if (result.type === "calendar_executed") {
    return t("Calendar action completed.");
  }
  if (result.type === "schedule_executed") {
    return t("Routine created.");
  }
  if (result.type === "notion_executed") {
    return t("Notion action completed.");
  }
  if (result.type === "email_executed") {
    return t("Email action completed.");
  }

  return t("Action completed.");
}

export function getNextConfirmationState(
  confirmed: boolean,
  result?: Record<string, unknown>
): ConfirmationState {
  const resultType = typeof result?.type === "string" ? result.type : undefined;

  return !confirmed ||
    resultType === "task_cancelled" ||
    resultType === "calendar_cancelled" ||
    resultType === "schedule_cancelled"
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
    if (
      part.type !== "tool_result" ||
      !resolvedToolCallIds.has(part.toolCallId)
    ) {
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

/**
 * The implement strip already carries the review. Model follow-up
 * ("Implementation ready…") is a duplicate card in the same turn.
 */
export function getImplementationFollowUpTextChunkIds(message: {
  assistantParts?: AssistantMessagePart[];
  artifacts?: Artifact[];
}): Set<string> {
  const hidden = new Set<string>();
  const parts = message.assistantParts;
  if (!parts?.length || !message.artifacts?.length) {
    return hidden;
  }

  const implementToolCallIds = new Set(
    message.artifacts
      .filter((artifact) => artifact.type === "implementation_preview")
      .map((artifact) => artifact.id)
  );
  if (implementToolCallIds.size === 0) {
    return hidden;
  }

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (
      part.type !== "tool_result" ||
      !implementToolCallIds.has(part.toolCallId)
    ) {
      continue;
    }

    for (let j = i + 1; j < parts.length; j += 1) {
      const next = parts[j];
      if (next.type === "tool_call") break;
      if (next.type === "text_chunk") {
        hidden.add(next.id);
      }
    }
  }

  return hidden;
}

export function getHiddenAssistantTextChunkIds(message: {
  assistantParts?: AssistantMessagePart[];
  artifacts?: Artifact[];
}): Set<string> {
  const hidden = getStaleReviewTextChunkIds(message);
  for (const id of getImplementationFollowUpTextChunkIds(message)) {
    hidden.add(id);
  }
  return hidden;
}
