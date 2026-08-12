import { useState, useCallback, useEffect, useRef } from "react";
import type {
  ChatMessage,
  Artifact,
  MessagePart,
  AssistantMessagePart,
  ConfirmationState,
} from "@renderer/features/chat/components/types";
import type {
  ChatStreamEvent,
  ChatMessagePart,
  LinearTeamMember,
  TaskProviderType,
} from "@shared/types";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import { getArtifactType } from "@renderer/features/chat/components/artifacts";
import {
  convertFilesToDataURLs,
  shouldInlineAsText,
  readFileAsText,
} from "@renderer/lib/file-utils";
import {
  buildAttachmentContext,
  buildAttachmentMessage,
} from "@renderer/features/chat/lib/chat-attachments";
import {
  shouldCreateArtifactForTool,
  shouldHideArtifact,
} from "@renderer/features/chat/lib/artifact-filter";
import {
  applyMeetingDateRetrievalOverrides,
  getMeetingQueryEnhancements,
} from "@renderer/features/meetings/lib/meeting-query-hints";
import {
  buildRetrievalConfig,
  isRetrievalContractErrorMessage,
  validateRetrievalConfig,
} from "@shared/retrieval-contract";
import { formatStreamErrorMessage } from "@shared/lib/stream-error";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { CHAT_EVENTS, AI_CHAT_EVENTS } from "@renderer/lib/analytics/events";
import {
  clearConversationContext,
  getConversationContextKey,
  getConversationIdForContext,
  resetConversationContext,
  updateConversationIdFromEvent,
  type ConversationContextMap,
} from "./conversation-context";
import {
  appendConfirmationContinuationMessage,
  patchArtifactsByPendingId,
  runChatConfirmation,
  type ChatConfirmActionResponse,
  type ChatConfirmationContinuation,
} from "@renderer/features/chat/lib/chat-confirmation";
import { normalizeConnectPromptResult } from "@renderer/features/chat/lib/connect-prompt-artifacts";
import {
  buildLinearMemberDirectoryContext,
  shouldAttachLinearMemberContext,
} from "@renderer/features/chat/lib/linear-member-chat-context";
import {
  buildTaskOperationContext,
  shouldAttachTaskOperationContext,
} from "@renderer/features/tasks/lib/task-chat-context";
import { buildChatRequestHistory } from "@renderer/features/chat/lib/chat-history";
import {
  buildLoadedHomeChatMessages,
  buildPersistableHomeChatMessages,
  buildPastedTextDisplayParts,
} from "@renderer/features/chat/lib/home-chat-persistence";
import {
  createCoalescedHomeSessionSync,
  type CoalescedHomeSessionSync,
} from "@renderer/features/chat/lib/home-chat-sync";
import { useLinearStatus } from "@renderer/features/tasks/hooks/use-external-task-queries";
import { useJiraStatus } from "@renderer/features/integrations/hooks/use-jira-queries";
import { useInvalidateHomeChatSessions } from "./use-home-chat-sessions";
import { mergeCompletedToolResultArtifact } from "./use-chat-artifacts";
import { OPENMOJI_RESPONSE_STYLE_HINT } from "@renderer/features/chat/lib/openmoji";
import { buildRequestWithPastedText } from "@renderer/features/chat/lib/pasted-text";
import {
  finalizeChatMessages,
  hasSendableHomeChatContent,
  isEventForActiveChatSession,
  type ChatStreamFinalState,
} from "@renderer/features/chat/lib/chat-stream-lifecycle";

const HOME_CHAT_STREAM_TIMEOUT_MS = 90_000;
const HOME_CHAT_STREAM_TIMEOUT_MESSAGE =
  "The response stopped making progress. Please send your message again.";

interface UseChatOptions {
  meetingId: string | null;
  scheduleId?: string | null;
  providerType?: TaskProviderType | null;
}

interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  sendMessage: (
    question: string,
    attachments?: File[],
    options?: ChatSendOptions
  ) => Promise<void>;
  confirmAction: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  submitSelection: (
    pendingId: string,
    optionId: string,
    optionLabel?: string
  ) => Promise<void>;
  stopGenerating: () => void;
  clearMessages: () => void;
  resetSessionState: () => void;
  loadHomeSession: (sessionId: string) => Promise<void>;
  finalizeHomeChatSession: () => Promise<void>;
  clearError: () => void;
}

function getStreamErrorMessage(error: unknown): string {
  return formatStreamErrorMessage(error);
}

type ChatBridge = Window["collabute"]["chat"];

// The preload `collabute` bridge is exposed with `contextBridge` in
// src/preload/index.ts. It can be absent or only partially present when the
// renderer mounts before the bridge lands, or on a renderer/preload version
// skew. Reading `window.collabute.chat.*` directly then throws
// "Cannot read properties of undefined (reading 'chat')" inside React's effect
// commit. Access the chat bridge through this guard so every caller can degrade
// gracefully instead of crashing chat at mount.
function getChatBridge(): ChatBridge | undefined {
  return (window as { collabute?: { chat?: ChatBridge } }).collabute?.chat;
}

// Poll interval used to re-check the bridge until the preload exposes it, so
// the chat stream subscription recovers once the bridge arrives.
const CHAT_BRIDGE_RETRY_MS = 200;

export function useChat({
  meetingId,
  scheduleId = null,
  providerType,
}: UseChatOptions): UseChatReturn {
  const STREAM_CHUNK_BATCH_MS = 32;
  const { data: linearStatus } = useLinearStatus();
  const { data: jiraStatus } = useJiraStatus();
  const isLinearConnected = linearStatus?.connected ?? false;
  const isJiraConnected = jiraStatus?.connected ?? false;
  const invalidateHomeChatSessions = useInvalidateHomeChatSessions();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const currentAssistantIdRef = useRef<string | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const lastConversationIdRef = useRef<string | null>(null);
  const homeActiveSessionIdRef = useRef<string | null>(null);
  const conversationIdByContextRef = useRef<ConversationContextMap>(
    resetConversationContext()
  );
  const linearTeamMembersCacheRef = useRef<{
    members: LinearTeamMember[];
    fetchedAt: number;
  } | null>(null);
  const linearMemberDirectoryFailureRef = useRef<{
    code?: string;
    failedAt: number;
  } | null>(null);
  const currentContextKeyRef = useRef<string>(
    getConversationContextKey(meetingId, scheduleId)
  );
  const activeConversationContextRef = useRef<string | null>(null);
  const hasTrackedStreamingRef = useRef<Set<string>>(new Set());
  const inFlightConfirmationsRef = useRef<
    Map<string, Promise<ChatConfirmActionResponse>>
  >(new Map());
  const pendingAssistantTextRef = useRef<Record<string, string>>({});
  const pendingAssistantTextFlushTimerRef = useRef<number | null>(null);
  const streamWatchdogTimerRef = useRef<number | null>(null);
  const sendGenerationRef = useRef(0);
  const currentResumeContextRef = useRef<{
    message: string;
    options?: ChatSendOptions;
  } | null>(null);
  const homeSessionSyncRef = useRef<CoalescedHomeSessionSync | null>(null);
  if (!homeSessionSyncRef.current) {
    homeSessionSyncRef.current = createCoalescedHomeSessionSync(
      (sessionId, syncMessages) => {
        const chat = getChatBridge();
        if (typeof chat?.syncHomeSession !== "function") {
          return Promise.resolve();
        }
        return chat.syncHomeSession(sessionId, syncMessages);
      }
    );
  }

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const updateArtifactByPendingId = useCallback(
    (
      pendingId: string,
      patch: {
        confirmationState: ConfirmationState;
        confirmationResult?: Record<string, unknown>;
        confirmationError?: string;
      }
    ) => {
      const nextMessages = patchArtifactsByPendingId(
        messagesRef.current,
        pendingId,
        patch
      );
      messagesRef.current = nextMessages;
      setMessages(nextMessages);
    },
    []
  );

  const appendAssistantPart = useCallback(
    (
      assistantId: string,
      part:
        | AssistantMessagePart
        | ((existing: AssistantMessagePart[]) => AssistantMessagePart[])
    ) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;
          const existing = msg.assistantParts || [];
          const nextParts =
            typeof part === "function" ? part(existing) : [...existing, part];
          return { ...msg, assistantParts: nextParts };
        })
      );
    },
    []
  );

  const upsertTraceStep = useCallback(
    (assistantId: string, step: NonNullable<ChatStreamEvent["step"]>) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;
          const existing = msg.traceSteps || [];
          const index = existing.findIndex(
            (candidate) => candidate.id === step.id
          );
          const nextTraceSteps =
            index === -1
              ? [...existing, step]
              : existing.map((candidate, candidateIndex) =>
                  candidateIndex === index ? step : candidate
                );
          return { ...msg, traceSteps: nextTraceSteps };
        })
      );
    },
    []
  );

  const appendAssistantText = useCallback(
    (assistantId: string, chunk: string) => {
      if (!chunk) return;

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;

          const existing = msg.assistantParts || [];
          const last = existing[existing.length - 1];
          const assistantParts =
            last?.type === "text_chunk"
              ? [
                  ...existing.slice(0, -1),
                  {
                    ...last,
                    text: `${last.text}${chunk}`,
                  },
                ]
              : [
                  ...existing,
                  {
                    id: `part-text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    type: "text_chunk" as const,
                    text: chunk,
                  },
                ];

          return {
            ...msg,
            content: msg.content + chunk,
            assistantParts,
          };
        })
      );
    },
    []
  );

  const flushPendingAssistantText = useCallback(
    (assistantId?: string | null) => {
      if (pendingAssistantTextFlushTimerRef.current !== null) {
        window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
        pendingAssistantTextFlushTimerRef.current = null;
      }

      const ids = assistantId
        ? [assistantId]
        : Object.keys(pendingAssistantTextRef.current);

      for (const id of ids) {
        const pendingChunk = pendingAssistantTextRef.current[id];
        if (!pendingChunk) continue;
        delete pendingAssistantTextRef.current[id];
        appendAssistantText(id, pendingChunk);
      }
    },
    [appendAssistantText]
  );

  const clearStreamWatchdog = useCallback(() => {
    if (streamWatchdogTimerRef.current !== null) {
      window.clearTimeout(streamWatchdogTimerRef.current);
      streamWatchdogTimerRef.current = null;
    }
  }, []);

  const finalizeActiveStream = useCallback(
    ({
      sessionId,
      state,
      error: streamError,
    }: {
      sessionId: string;
      state: ChatStreamFinalState;
      error?: string;
    }): string | null => {
      if (currentSessionIdRef.current !== sessionId) {
        return null;
      }

      clearStreamWatchdog();
      const assistantId = currentAssistantIdRef.current;
      if (assistantId) {
        flushPendingAssistantText(assistantId);
        setMessages((previous) =>
          finalizeChatMessages({
            messages: previous,
            assistantId,
            state,
            error: streamError,
          })
        );
        hasTrackedStreamingRef.current.delete(assistantId);
      }

      setIsLoading(false);
      currentAssistantIdRef.current = null;
      currentSessionIdRef.current = null;
      activeConversationContextRef.current = null;

      if (state === "error") {
        setError(streamError ?? "The response could not be completed.");
      }

      return assistantId;
    },
    [clearStreamWatchdog, flushPendingAssistantText]
  );

  const cancelActiveStream = useCallback(
    (state: "interrupted" | "error" = "interrupted", streamError?: string) => {
      const sessionId = currentSessionIdRef.current;
      if (!sessionId) return;

      const chat = getChatBridge();
      if (typeof chat?.cancel === "function") {
        void chat.cancel(sessionId).catch((cancelError) => {
          console.warn(
            "[useChat] Failed to cancel active stream:",
            cancelError
          );
        });
      }
      finalizeActiveStream({
        sessionId,
        state,
        error: streamError,
      });
    },
    [finalizeActiveStream]
  );

  const armStreamWatchdog = useCallback(
    (sessionId: string) => {
      clearStreamWatchdog();
      streamWatchdogTimerRef.current = window.setTimeout(() => {
        if (currentSessionIdRef.current !== sessionId) return;

        trackEvent(AI_CHAT_EVENTS.RESPONSE_FAILED, {
          meetingId: meetingId ?? undefined,
          contextType: meetingId ? "meeting" : "home",
          errorType: "stream_timeout",
          errorMessage: HOME_CHAT_STREAM_TIMEOUT_MESSAGE,
        });
        cancelActiveStream("error", HOME_CHAT_STREAM_TIMEOUT_MESSAGE);
      }, HOME_CHAT_STREAM_TIMEOUT_MS);
    },
    [cancelActiveStream, clearStreamWatchdog, meetingId]
  );

  const persistHomeChatSessionToServer = useCallback(
    async (sessionId: string, activeAssistantId?: string | null) => {
      // Snapshot pending text BEFORE flushing: flushPendingAssistantText clears
      // the ref and schedules an async setMessages, so neither messagesRef nor
      // the ref reflects the final chunk(s) yet. Merging the snapshot ensures
      // the persisted session includes the final streamed assistant text.
      const pendingAssistantTextSnapshot = {
        ...pendingAssistantTextRef.current,
      };
      flushPendingAssistantText(activeAssistantId);
      const persistableMessages = buildPersistableHomeChatMessages(
        messagesRef.current,
        pendingAssistantTextSnapshot,
        activeAssistantId
      );

      if (persistableMessages.length === 0) {
        return;
      }

      await homeSessionSyncRef.current!.sync(sessionId, persistableMessages);
      homeActiveSessionIdRef.current = sessionId;
    },
    [flushPendingAssistantText]
  );

  const schedulePendingAssistantTextFlush = useCallback(() => {
    if (pendingAssistantTextFlushTimerRef.current !== null) return;

    pendingAssistantTextFlushTimerRef.current = window.setTimeout(() => {
      pendingAssistantTextFlushTimerRef.current = null;
      flushPendingAssistantText();
    }, STREAM_CHUNK_BATCH_MS);
  }, [flushPendingAssistantText]);

  const withTimeout = useCallback(
    async <T>(
      promise: Promise<T>,
      ms: number,
      errorMessage: string
    ): Promise<T> => {
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(errorMessage)), ms);
      });
      try {
        return await Promise.race([promise, timeoutPromise]);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    },
    []
  );

  const getLinearMemberDirectoryContext = useCallback(
    async (query: string): Promise<string> => {
      if (!shouldAttachLinearMemberContext(query)) {
        return "";
      }

      const cached = linearTeamMembersCacheRef.current;
      const now = Date.now();
      if (cached && now - cached.fetchedAt < 5 * 60 * 1000) {
        return buildLinearMemberDirectoryContext(cached.members);
      }
      const recentFailure = linearMemberDirectoryFailureRef.current;
      if (
        (recentFailure?.code === "LINEAR_RECONNECT_REQUIRED" ||
          recentFailure?.code === "JIRA_RECONNECT_REQUIRED") &&
        now - recentFailure.failedAt < 5 * 60 * 1000
      ) {
        return "";
      }

      try {
        const preferredProviderType =
          providerType ??
          (isLinearConnected ? "LINEAR" : isJiraConnected ? "JIRA" : undefined);
        const fetchMembers =
          preferredProviderType === "LINEAR"
            ? window.collabute.linear.getTeamMembers()
            : preferredProviderType === "JIRA"
              ? window.collabute.jira.getTeamMembers().then((members) =>
                  members.map((m) => ({
                    id: m.accountId,
                    name: m.displayName,
                    email: m.emailAddress ?? "",
                    displayName: m.displayName,
                    avatarUrl: m.avatarUrls?.["48x48"],
                    active: m.active,
                    externalId: m.accountId,
                  }))
                )
              : Promise.resolve([]);
        const members = await withTimeout(
          fetchMembers,
          2500,
          "Timed out fetching team members"
        );

        if (members.length > 0) {
          linearTeamMembersCacheRef.current = {
            members,
            fetchedAt: now,
          };
        }
        linearMemberDirectoryFailureRef.current = null;

        return buildLinearMemberDirectoryContext(members);
      } catch (fetchError) {
        const errorCode =
          typeof fetchError === "object" &&
          fetchError !== null &&
          "code" in fetchError &&
          typeof (fetchError as { code?: unknown }).code === "string"
            ? ((fetchError as { code?: string }).code ?? undefined)
            : undefined;
        if (
          errorCode === "LINEAR_RECONNECT_REQUIRED" ||
          errorCode === "JIRA_RECONNECT_REQUIRED"
        ) {
          linearMemberDirectoryFailureRef.current = {
            code: errorCode,
            failedAt: now,
          };
        }
        console.warn(
          "[useChat] Skipping Linear member directory context:",
          fetchError
        );
        return "";
      }
    },
    [isJiraConnected, isLinearConnected, providerType, withTimeout]
  );

  /**
   * Synchronous, ~0ms cache-only read of the Linear member directory context.
   *
   * Kept off the critical path so the chat request can leave the renderer
   * immediately (the async {@link getLinearMemberDirectoryContext} can block up
   * to 2.5s on a cold cache). When the cache is warm we still attach the
   * context; on a cold cache we skip it for this turn and warm the cache in the
   * background for the next one.
   */
  const getCachedLinearMemberDirectoryContext = useCallback(
    (query: string): string => {
      if (!shouldAttachLinearMemberContext(query)) {
        return "";
      }

      const cached = linearTeamMembersCacheRef.current;
      if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
        return buildLinearMemberDirectoryContext(cached.members);
      }

      return "";
    },
    []
  );

  // Sync conversation context when meeting or schedule context changes
  useEffect(() => {
    const contextKey = getConversationContextKey(meetingId, scheduleId);
    currentContextKeyRef.current = contextKey;
    conversationIdRef.current = getConversationIdForContext(
      conversationIdByContextRef.current,
      contextKey
    );
  }, [flushPendingAssistantText, meetingId, scheduleId]);

  useEffect(() => {
    return () => {
      if (pendingAssistantTextFlushTimerRef.current !== null) {
        window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
      }
    };
  }, []);

  // Helper to handle stream events (shared between QA and Chat)
  const handleStreamEvent = useCallback(
    (event: ChatStreamEvent) => {
      const currentSessionId = currentSessionIdRef.current;
      if (!isEventForActiveChatSession(event, currentSessionId)) {
        return;
      }
      const eventSessionId = event.sessionId!;
      armStreamWatchdog(eventSessionId);

      if (event.type === "conversation_id") {
        const contextKey =
          activeConversationContextRef.current ?? currentContextKeyRef.current;
        const updated = updateConversationIdFromEvent(
          conversationIdByContextRef.current,
          contextKey,
          event.conversationId
        );

        if (updated !== conversationIdByContextRef.current) {
          conversationIdByContextRef.current = updated;
          if (contextKey === currentContextKeyRef.current) {
            conversationIdRef.current = getConversationIdForContext(
              updated,
              contextKey
            );
          }
        }
        lastConversationIdRef.current = event.conversationId ?? null;
        if (!meetingId && event.conversationId) {
          homeActiveSessionIdRef.current = event.conversationId;
        }
        return;
      }

      if (event.type === "done") {
        const contextKey =
          activeConversationContextRef.current ?? currentContextKeyRef.current;
        const doneConversationId =
          typeof event.content === "string" && event.content.startsWith("conv_")
            ? event.content
            : undefined;
        const updated = updateConversationIdFromEvent(
          conversationIdByContextRef.current,
          contextKey,
          doneConversationId
        );

        if (updated !== conversationIdByContextRef.current) {
          conversationIdByContextRef.current = updated;
          if (contextKey === currentContextKeyRef.current) {
            conversationIdRef.current = getConversationIdForContext(
              updated,
              contextKey
            );
          }
        }
        if (doneConversationId) {
          lastConversationIdRef.current = doneConversationId;
          if (!meetingId) {
            homeActiveSessionIdRef.current = doneConversationId;
          }
        }

        const activeAssistantId = currentAssistantIdRef.current;
        const assistantMessage = messagesRef.current.find(
          (message) => message.id === activeAssistantId
        );
        const pendingResponseLength = activeAssistantId
          ? (pendingAssistantTextRef.current[activeAssistantId]?.length ?? 0)
          : 0;
        trackEvent(AI_CHAT_EVENTS.RESPONSE_COMPLETED, {
          meetingId: meetingId ?? undefined,
          contextType: meetingId ? "meeting" : "home",
          responseLength:
            (assistantMessage?.content.length ?? 0) + pendingResponseLength,
        });
        const assistantId = finalizeActiveStream({
          sessionId: eventSessionId,
          state: "done",
        });

        if (!meetingId) {
          const sessionId =
            doneConversationId ??
            homeActiveSessionIdRef.current ??
            getConversationIdForContext(
              conversationIdByContextRef.current,
              getConversationContextKey(null)
            ) ??
            lastConversationIdRef.current;

          if (sessionId) {
            void persistHomeChatSessionToServer(sessionId, assistantId)
              .then(() => {
                invalidateHomeChatSessions();
              })
              .catch((syncError) => {
                console.warn(
                  "[useChat] Failed to persist home chat session:",
                  syncError
                );
                invalidateHomeChatSessions();
              });
          } else {
            invalidateHomeChatSessions();
          }
        }
        return;
      }

      if (event.type === "error") {
        const errorMessage = getStreamErrorMessage(event.error);
        console.error("[useChat] Stream error:", errorMessage);
        trackEvent(AI_CHAT_EVENTS.RESPONSE_FAILED, {
          meetingId: meetingId ?? undefined,
          contextType: meetingId ? "meeting" : "home",
          errorType: "stream_error",
          errorMessage,
        });

        finalizeActiveStream({
          sessionId: eventSessionId,
          state: "error",
          error: errorMessage,
        });
        return;
      }

      const assistantId = currentAssistantIdRef.current;
      if (!assistantId) {
        // No active request from this hook, ignore
        return;
      }

      switch (event.type) {
        case "step":
          if (event.step) {
            upsertTraceStep(assistantId, event.step);
          }
          break;

        case "tool_call":
          flushPendingAssistantText(assistantId);
          // Add loading artifact to current assistant message
          if (event.toolCall) {
            const toolCall = event.toolCall;
            if (shouldCreateArtifactForTool(toolCall.name)) {
              const newArtifact: Artifact = {
                id: toolCall.id,
                type: getArtifactType(toolCall.name),
                status: "loading",
                toolName: toolCall.name,
              };

              setMessages((prev) =>
                prev.map((msg) => {
                  if (msg.id !== assistantId) return msg;
                  // A replayed tool_call event must not duplicate the artifact.
                  if (msg.artifacts?.some((a) => a.id === toolCall.id)) {
                    return msg;
                  }
                  return {
                    ...msg,
                    artifacts: [...(msg.artifacts || []), newArtifact],
                  };
                })
              );
            }
            appendAssistantPart(assistantId, (existing) => {
              const hasToolCall = existing.some(
                (part) =>
                  part.type === "tool_call" && part.toolCallId === toolCall.id
              );
              if (hasToolCall) return existing;
              return [
                ...existing,
                {
                  id: `part-tool-call-${toolCall.id}`,
                  type: "tool_call",
                  toolCallId: toolCall.id,
                  toolName: toolCall.name,
                },
              ];
            });
          }
          break;

        case "tool_result":
          flushPendingAssistantText(assistantId);
          // Update artifact with result data
          if (event.toolResult) {
            const toolResult = event.toolResult;
            setMessages((prev) => {
              // Find existing artifact to get toolName for filtering
              const assistantMessage = prev.find((m) => m.id === assistantId);
              const existingArtifact = assistantMessage?.artifacts?.find(
                (a) => a.id === toolResult.id
              );

              if (!existingArtifact) {
                // Artifact not found, skip
                return prev;
              }

              const result = toolResult.result;
              const normalizedResult = normalizeConnectPromptResult(result, {
                toolName: existingArtifact.toolName,
                resume: currentResumeContextRef.current
                  ? {
                      message: currentResumeContextRef.current.message,
                      providerContext:
                        currentResumeContextRef.current.options
                          ?.providerContext,
                    }
                  : undefined,
              });
              const defaultExpanded =
                typeof normalizedResult === "object" &&
                normalizedResult !== null &&
                "openByDefault" in normalizedResult &&
                (normalizedResult as { openByDefault?: boolean })
                  .openByDefault === true;
              const shouldHide = shouldHideArtifact(
                existingArtifact.toolName,
                normalizedResult
              );

              if (shouldHide) {
                // Remove artifact instead of updating it
                return prev.map((msg) =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        artifacts: msg.artifacts?.filter(
                          (a) => a.id !== event.toolResult!.id
                        ),
                      }
                    : msg
                );
              }

              return prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      artifacts: mergeCompletedToolResultArtifact({
                        artifacts: msg.artifacts,
                        toolResultId: toolResult.id,
                        normalizedResult,
                        defaultExpanded,
                      }),
                    }
                  : msg
              );
            });
            appendAssistantPart(assistantId, (existing) => {
              const matchingCall = existing.find(
                (
                  part
                ): part is Extract<
                  AssistantMessagePart,
                  { type: "tool_call" }
                > =>
                  part.type === "tool_call" && part.toolCallId === toolResult.id
              );
              const hasToolResult = existing.some(
                (part) =>
                  part.type === "tool_result" &&
                  part.toolCallId === toolResult.id
              );
              if (hasToolResult) return existing;
              return [
                ...existing,
                {
                  id: `part-tool-result-${toolResult.id}`,
                  type: "tool_result",
                  toolCallId: toolResult.id,
                  toolName: matchingCall?.toolName ?? "unknown",
                },
              ];
            });
          }
          break;

        case "chunk":
          if (typeof event.content === "string" && event.content) {
            // Track streaming response (only once per message)
            if (!hasTrackedStreamingRef.current.has(assistantId)) {
              hasTrackedStreamingRef.current.add(assistantId);
              trackEvent(AI_CHAT_EVENTS.RESPONSE_STREAMING, {
                meetingId: meetingId ?? undefined,
                contextType: meetingId ? "meeting" : "home",
              });
            }
            pendingAssistantTextRef.current[assistantId] = `${
              pendingAssistantTextRef.current[assistantId] ?? ""
            }${event.content}`;
            schedulePendingAssistantTextFlush();
          } else if (event.content != null) {
            console.warn("[useChat] Ignoring non-string chunk content:", event);
          }
          break;

        case "retrieval_summary":
          flushPendingAssistantText(assistantId);
          if (event.retrievalSummary) {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, retrievalSummary: event.retrievalSummary }
                  : msg
              )
            );
            appendAssistantPart(assistantId, (existing) => {
              if (existing.some((p) => p.type === "retrieval_summary"))
                return existing;
              return [
                ...existing,
                {
                  id: `part-retrieval-${Date.now()}`,
                  type: "retrieval_summary",
                },
              ];
            });
          }
          break;
      }
    },
    [
      appendAssistantPart,
      armStreamWatchdog,
      finalizeActiveStream,
      flushPendingAssistantText,
      invalidateHomeChatSessions,
      meetingId,
      persistHomeChatSessionToServer,
      schedulePendingAssistantTextFlush,
      upsertTraceStep,
    ]
  );

  // Subscribe to chat stream events (includes tool_call/tool_result).
  // Guard the preload bridge: if the renderer mounts before `collabute.chat`
  // is exposed, reading it throws inside the effect commit and chat comes up
  // dead. Instead, retry until the bridge lands so chat recovers on its own.
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let retryTimer: number | null = null;

    const subscribe = () => {
      const chat = getChatBridge();
      if (typeof chat?.onStream !== "function") {
        retryTimer = window.setTimeout(subscribe, CHAT_BRIDGE_RETRY_MS);
        return;
      }
      unsubscribe = chat.onStream(handleStreamEvent);
    };

    subscribe();

    return () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      unsubscribe?.();
    };
  }, [handleStreamEvent]);

  const sendMessage = useCallback(
    async (
      question: string,
      attachments?: File[],
      options?: ChatSendOptions
    ) => {
      const trimmedQuestion = question.trim();
      if (
        !hasSendableHomeChatContent({
          question,
          attachmentCount: attachments?.length ?? 0,
          pastedTextCount: options?.pastedTexts?.length ?? 0,
        })
      ) {
        console.warn(
          "[useChat] Cannot send message: question is empty and no context is attached"
        );
        return;
      }

      const sendGeneration = ++sendGenerationRef.current;
      cancelActiveStream();
      setError(null);

      // Separate text files (.md, .txt) from binary files (images, PDFs)
      // Claude API doesn't support text files as attachments — inline them instead
      const textFiles: File[] = [];
      const binaryFiles: File[] = [];

      if (attachments && attachments.length > 0) {
        for (const file of attachments) {
          if (shouldInlineAsText(file)) {
            textFiles.push(file);
          } else {
            binaryFiles.push(file);
          }
        }
      }

      const textFileContents: Array<{ name: string; content: string }> = [];
      if (textFiles.length > 0) {
        const readResults = await Promise.allSettled(
          textFiles.map(async (file) => {
            const content = await readFileAsText(file);
            return { name: file.name, content };
          })
        );
        for (const result of readResults) {
          if (result.status === "fulfilled") {
            textFileContents.push(result.value);
          } else {
            console.error("[useChat] Failed to read text file:", result.reason);
          }
        }
      }

      const attachmentContext = buildAttachmentContext(textFileContents);
      const messageForApi = buildAttachmentMessage(
        trimmedQuestion,
        attachmentContext,
        2000
      );
      const meetingQueryEnhancements =
        getMeetingQueryEnhancements(trimmedQuestion);
      const meetingHistoryHint = meetingQueryEnhancements.hint;
      const assistantHint = options?.assistantHint?.trim();
      const augmentedMessageForApi = [
        messageForApi,
        meetingHistoryHint
          ? `[assistant_hint]\n${meetingHistoryHint}\n[/assistant_hint]`
          : "",
        assistantHint
          ? `[assistant_hint]\n${assistantHint}\n[/assistant_hint]`
          : "",
        `[assistant_hint]\n${OPENMOJI_RESPONSE_STYLE_HINT}\n[/assistant_hint]`,
      ]
        .filter(Boolean)
        .join("\n\n");

      // Convert binary files to data URLs for API, text files to data URLs for UI display only
      const [fileParts, textFileParts] = await Promise.all([
        convertFilesToDataURLs(binaryFiles),
        convertFilesToDataURLs(textFiles),
      ]);
      if (sendGenerationRef.current !== sendGeneration) {
        return;
      }

      // Build message parts array for UI display (file parts only)
      const messageParts: MessagePart[] = [];
      messageParts.push(...textFileParts);
      messageParts.push(...fileParts);

      // Add user message with parts array
      // Display original question (without inlined file content) for cleaner UI
      const userMessage: ChatMessage = {
        id: `user-${crypto.randomUUID()}`,
        role: "user",
        content: trimmedQuestion, // Display text (without inlined files)
        parts: messageParts.length > 0 ? messageParts : undefined,
        displayParts: buildPastedTextDisplayParts(options?.pastedTexts),
        integrationMentions: options?.integrationMentions,
        timestamp: Date.now(),
      };

      // Add placeholder assistant message with empty artifacts array
      const assistantTraceId = crypto.randomUUID();
      const assistantMessage: ChatMessage = {
        id: `assistant-${crypto.randomUUID()}`,
        traceId: assistantTraceId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        artifacts: [],
        assistantParts: [],
        traceSteps: [],
      };

      const sessionId = crypto.randomUUID();
      currentAssistantIdRef.current = assistantMessage.id;
      currentSessionIdRef.current = sessionId;
      currentResumeContextRef.current = {
        message: trimmedQuestion,
        options,
      };
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsLoading(true);

      armStreamWatchdog(sessionId);
      const visibleMessages = messagesRef.current;
      const contextKey = getConversationContextKey(meetingId, scheduleId);
      const contextConversationId = getConversationIdForContext(
        conversationIdByContextRef.current,
        contextKey
      );
      const visibleThreadConversationId =
        visibleMessages.length > 0 ? lastConversationIdRef.current : null;
      const conversationId =
        contextConversationId ?? visibleThreadConversationId;
      if (conversationId && !contextConversationId) {
        conversationIdByContextRef.current = {
          ...conversationIdByContextRef.current,
          [contextKey]: conversationId,
        };
      }
      conversationIdRef.current = conversationId;
      activeConversationContextRef.current = contextKey;

      // Track message sent
      trackEvent(CHAT_EVENTS.MESSAGE_SENT, {
        meetingId: meetingId ?? undefined,
        scheduleId: scheduleId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        hasAttachments: (attachments?.length ?? 0) > 0,
        attachmentCount: attachments?.length ?? 0,
        mentionedIntegrations:
          options?.providerContext?.mentionedIntegrations?.join(","),
      });
      trackEvent(AI_CHAT_EVENTS.QUERY_ASKED, {
        meetingId: meetingId ?? undefined,
        scheduleId: scheduleId ?? undefined,
        contextType: meetingId ? "meeting" : "home",
        queryLength: trimmedQuestion.length,
        mentionedIntegrations:
          options?.providerContext?.mentionedIntegrations?.join(","),
      });

      try {
        // Always use Chat API (with full tools) - meeting view gets meetingId for context
        const requestParts: ChatMessagePart[] = [];
        if (attachmentContext) {
          requestParts.push({ type: "text", text: attachmentContext });
        }

        // Attach member context only when it's already cached (~0ms), so a cold
        // fetch never delays the stream start. Warm the cache in the background
        // for subsequent turns without blocking this request.
        const linearMemberDirectoryContext =
          getCachedLinearMemberDirectoryContext(trimmedQuestion);
        if (linearMemberDirectoryContext) {
          requestParts.push({
            type: "text",
            text: linearMemberDirectoryContext,
          });
        } else {
          void getLinearMemberDirectoryContext(trimmedQuestion);
        }

        if (
          providerType &&
          shouldAttachTaskOperationContext({
            query: trimmedQuestion,
            providerType,
            messages: visibleMessages,
          })
        ) {
          requestParts.push({
            type: "text",
            text: buildTaskOperationContext({
              providerType,
              messages: visibleMessages,
            }),
          });
        }

        const retrievalQuery =
          meetingQueryEnhancements.retrievalQuery ||
          trimmedQuestion ||
          messageForApi;
        const retrievalBase = buildRetrievalConfig(
          retrievalQuery,
          meetingId ? "meeting" : "home",
          {
            meetingId: meetingId ?? undefined,
            overrides: meetingQueryEnhancements.retrievalOverrides,
          }
        );
        const retrieval = applyMeetingDateRetrievalOverrides(
          retrievalBase,
          meetingQueryEnhancements
        );
        const retrievalError = validateRetrievalConfig(retrieval);
        if (retrievalError) {
          throw new Error(retrievalError);
        }

        const structuredRequestContent = buildRequestWithPastedText({
          message: augmentedMessageForApi,
          parts: requestParts,
          pastedTexts: options?.pastedTexts,
        });
        const chatRequest = {
          ...structuredRequestContent,
          conversationId: conversationIdRef.current ?? undefined,
          meetingId: meetingId ?? undefined,
          scheduleId: meetingId ? undefined : (scheduleId ?? undefined),
          providerType: providerType ?? undefined,
          providerContext: options?.providerContext,
          history: buildChatRequestHistory(visibleMessages),
          retrieval,
        };

        const chat = getChatBridge();
        let result: { success: boolean; error?: string };
        if (!chat) {
          result = {
            success: false,
            error: "Chat is not ready yet. Please try again in a moment.",
          };
        } else if (fileParts.length > 0 || requestParts.length > 0) {
          result = await chat.sendMessageWithFiles(
            chatRequest,
            fileParts,
            sessionId
          );
        } else {
          result = await chat.sendMessage(chatRequest, sessionId);
        }

        if (!result.success) {
          if (currentSessionIdRef.current !== sessionId) {
            return;
          }
          console.error("[useChat] API returned failure:", result.error);
          const errorMessage = result.error ?? "Failed to get response";
          const surfacedError = isRetrievalContractErrorMessage(errorMessage)
            ? `Retrieval contract validation failed: ${errorMessage}`
            : errorMessage;
          finalizeActiveStream({
            sessionId,
            state: "error",
            error: surfacedError,
          });
        }
        // Success case is handled by the stream subscription
      } catch (err) {
        if (currentSessionIdRef.current !== sessionId) {
          return;
        }
        console.error("[useChat] API threw exception:", err);
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error";
        const surfacedError = isRetrievalContractErrorMessage(errorMessage)
          ? `Retrieval contract validation failed: ${errorMessage}`
          : errorMessage;
        finalizeActiveStream({
          sessionId,
          state: "error",
          error: surfacedError,
        });
      }
    },
    [
      armStreamWatchdog,
      cancelActiveStream,
      finalizeActiveStream,
      flushPendingAssistantText,
      getCachedLinearMemberDirectoryContext,
      getLinearMemberDirectoryContext,
      meetingId,
      scheduleId,
      providerType,
    ]
  );

  const stopGenerating = useCallback(() => {
    sendGenerationRef.current += 1;
    cancelActiveStream();
  }, [cancelActiveStream]);

  useEffect(() => {
    return () => {
      sendGenerationRef.current += 1;
      clearStreamWatchdog();
      const sessionId = currentSessionIdRef.current;
      currentSessionIdRef.current = null;
      currentAssistantIdRef.current = null;
      if (sessionId) {
        const chat = getChatBridge();
        if (typeof chat?.cancel === "function") {
          void chat.cancel(sessionId).catch(() => {});
        }
      }
    };
  }, [clearStreamWatchdog]);

  const clearMessages = useCallback(() => {
    sendGenerationRef.current += 1;
    cancelActiveStream();
    const contextKey = getConversationContextKey(meetingId, scheduleId);
    conversationIdByContextRef.current = clearConversationContext(
      conversationIdByContextRef.current,
      contextKey
    );
    messagesRef.current = [];
    setMessages([]);
    setError(null);
    setIsLoading(false);
    flushPendingAssistantText();
    currentAssistantIdRef.current = null;
    currentSessionIdRef.current = null;
    conversationIdRef.current = null;
    lastConversationIdRef.current = null;
    if (!meetingId) {
      homeActiveSessionIdRef.current = null;
    }
  }, [cancelActiveStream, meetingId, scheduleId]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const resetSessionState = useCallback(() => {
    sendGenerationRef.current += 1;
    cancelActiveStream();
    messagesRef.current = [];
    setMessages([]);
    setError(null);
    setIsLoading(false);
    flushPendingAssistantText();
    currentAssistantIdRef.current = null;
    currentSessionIdRef.current = null;
    conversationIdRef.current = null;
    lastConversationIdRef.current = null;
    activeConversationContextRef.current = null;
    conversationIdByContextRef.current = resetConversationContext();
    currentContextKeyRef.current = getConversationContextKey(
      meetingId,
      scheduleId
    );
  }, [cancelActiveStream, flushPendingAssistantText, meetingId, scheduleId]);

  const loadHomeSession = useCallback(
    async (sessionId: string) => {
      sendGenerationRef.current += 1;
      cancelActiveStream();
      const chat = getChatBridge();
      if (typeof chat?.getHomeSessionMessages !== "function") {
        console.warn(
          "[useChat] Cannot load home session: chat bridge is unavailable"
        );
        return;
      }
      const result = await chat.getHomeSessionMessages(sessionId);
      const loadedMessages = buildLoadedHomeChatMessages(result.messages);

      const contextKey = getConversationContextKey(null);
      conversationIdByContextRef.current = {
        ...conversationIdByContextRef.current,
        [contextKey]: sessionId,
      };
      conversationIdRef.current = sessionId;
      lastConversationIdRef.current = sessionId;
      homeActiveSessionIdRef.current = sessionId;
      currentContextKeyRef.current = contextKey;
      activeConversationContextRef.current = contextKey;

      flushPendingAssistantText();
      currentAssistantIdRef.current = null;
      currentSessionIdRef.current = null;
      messagesRef.current = loadedMessages;
      setMessages(loadedMessages);
      setError(null);
      setIsLoading(false);
    },
    [cancelActiveStream, flushPendingAssistantText]
  );

  const finalizeHomeChatSession = useCallback(async () => {
    if (meetingId) {
      return;
    }

    const sessionId =
      homeActiveSessionIdRef.current ??
      getConversationIdForContext(
        conversationIdByContextRef.current,
        getConversationContextKey(null)
      ) ??
      conversationIdRef.current ??
      lastConversationIdRef.current;

    if (!sessionId) {
      return;
    }

    try {
      await persistHomeChatSessionToServer(sessionId);
    } catch (syncError) {
      console.warn(
        "[useChat] Failed to finalize home chat session:",
        syncError
      );
    }
  }, [meetingId, persistHomeChatSessionToServer]);

  const appendConfirmationContinuation = useCallback(
    (pendingId: string, continuation: ChatConfirmationContinuation) => {
      const nextMessages = appendConfirmationContinuationMessage(
        messagesRef.current,
        pendingId,
        continuation
      );
      if (nextMessages !== messagesRef.current) {
        messagesRef.current = nextMessages;
        setMessages(nextMessages);
      }

      if (meetingId) {
        return;
      }

      const sessionId =
        homeActiveSessionIdRef.current ??
        getConversationIdForContext(
          conversationIdByContextRef.current,
          getConversationContextKey(null)
        ) ??
        conversationIdRef.current ??
        lastConversationIdRef.current;

      if (!sessionId) {
        console.warn(
          "[useChat] Confirmation completed without a home session id:",
          pendingId
        );
        return;
      }

      void persistHomeChatSessionToServer(sessionId)
        .then(() => {
          invalidateHomeChatSessions();
        })
        .catch((syncError) => {
          console.warn(
            "[useChat] Failed to persist confirmation continuation:",
            syncError
          );
          invalidateHomeChatSessions();
        });
    },
    [invalidateHomeChatSessions, meetingId, persistHomeChatSessionToServer]
  );

  const confirmAction = useCallback(
    async (
      pendingId: string,
      confirmed: boolean,
      modifications?: Record<string, unknown>
    ) => {
      return runChatConfirmation({
        pendingId,
        confirmed,
        modifications,
        confirmAction: async (
          targetPendingId,
          nextConfirmed,
          nextModifications
        ) => {
          const chat = getChatBridge();
          if (typeof chat?.confirmAction !== "function") {
            return {
              success: false,
              error: "Chat is not ready yet. Please try again in a moment.",
            };
          }
          return chat.confirmAction({
            pendingId: targetPendingId,
            confirmed: nextConfirmed,
            modifications: nextModifications,
          });
        },
        inFlightConfirmations: inFlightConfirmationsRef.current,
        applyPatch: (patch) => updateArtifactByPendingId(pendingId, patch),
        onContinuation: (continuation) =>
          appendConfirmationContinuation(pendingId, continuation),
      });
    },
    [appendConfirmationContinuation, updateArtifactByPendingId]
  );

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    confirmAction,
    stopGenerating,
    submitSelection: async (
      pendingId: string,
      optionId: string,
      optionLabel?: string
    ) => {
      if (isLoading) return;
      const userSelectionMessage: ChatMessage = {
        id: `user-selection-${Date.now()}`,
        role: "user",
        content: `Selected: ${optionLabel?.trim() || optionId}`,
        timestamp: Date.now(),
      };
      const assistantTraceId = crypto.randomUUID();
      const assistantMessage: ChatMessage = {
        id: `assistant-${crypto.randomUUID()}`,
        traceId: assistantTraceId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        artifacts: [],
        assistantParts: [],
        traceSteps: [],
      };
      const selectionSessionId = crypto.randomUUID();
      currentAssistantIdRef.current = assistantMessage.id;
      currentSessionIdRef.current = selectionSessionId;
      setMessages((prev) => [...prev, userSelectionMessage, assistantMessage]);
      setIsLoading(true);
      setError(null);
      armStreamWatchdog(selectionSessionId);

      const visibleMessages = messagesRef.current;
      const contextKey = getConversationContextKey(meetingId, scheduleId);
      const contextConversationId = getConversationIdForContext(
        conversationIdByContextRef.current,
        contextKey
      );
      const visibleThreadConversationId =
        visibleMessages.length > 0 ? lastConversationIdRef.current : null;
      const conversationId =
        contextConversationId ?? visibleThreadConversationId;
      if (conversationId && !contextConversationId) {
        conversationIdByContextRef.current = {
          ...conversationIdByContextRef.current,
          [contextKey]: conversationId,
        };
      }
      conversationIdRef.current = conversationId;
      activeConversationContextRef.current = contextKey;

      const retrieval = buildRetrievalConfig(
        "continue with selection",
        meetingId ? "meeting" : "home",
        { meetingId: meetingId ?? undefined }
      );
      const request = {
        message: `Selected option: ${optionLabel?.trim() || optionId}`,
        conversationId: conversationIdRef.current ?? undefined,
        meetingId: meetingId ?? undefined,
        scheduleId: meetingId ? undefined : (scheduleId ?? undefined),
        history: buildChatRequestHistory(visibleMessages),
        selection: { pendingId, optionId },
        retrieval,
      };
      try {
        const chat = getChatBridge();
        const result = chat
          ? await withTimeout(
              chat.sendMessage(request, selectionSessionId),
              15000,
              "Selection timed out. Please try again."
            )
          : {
              success: false,
              error: "Chat is not ready yet. Please try again in a moment.",
            };

        if (!result.success) {
          const errorMessage = result.error ?? "Failed to apply selection";
          finalizeActiveStream({
            sessionId: selectionSessionId,
            state: "error",
            error: errorMessage,
          });
          throw new Error(errorMessage);
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Failed to apply selection";
        finalizeActiveStream({
          sessionId: selectionSessionId,
          state: "error",
          error: errorMessage,
        });
        throw new Error(errorMessage);
      }
    },
    clearMessages,
    resetSessionState,
    loadHomeSession,
    finalizeHomeChatSession,
    clearError,
  };
}
