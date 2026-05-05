import { useState, useCallback, useEffect, useRef } from "react";
import type {
  ChatMessage,
  Artifact,
  AssistantMessagePart,
} from "../components/chat/types";
import type {
  TaskListChatStreamEvent,
  TaskProviderType,
  SuggestionContext,
  SuggestionSummary,
  ToolResultInfo,
} from "../../shared/types";
import { getArtifactType } from "../components/chat/artifacts";
import {
  shouldCreateArtifactForTool,
  shouldHideArtifact,
} from "../lib/artifact-filter";
import {
  buildRetrievalConfig,
  validateRetrievalConfig,
} from "../../shared/retrieval-contract";
import type { ChatSendOptions } from "../components/chat/integration-mentions";

interface SendMessageOptions extends ChatSendOptions {
  suggestionContext?: SuggestionContext;
  suggestions?: SuggestionSummary[];
}

interface UseTaskListChatOptions {
  providerType: TaskProviderType | null;
  enabled?: boolean;
  onSuggestionToolResult?: (suggestionId: string) => void;
}

interface UseTaskListChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  sendMessage: (text: string, options?: SendMessageOptions) => Promise<void>;
  stopGenerating: () => void;
  clearMessages: () => void;
  clearError: () => void;
}

const SUGGESTION_TOOL_NAMES = new Set([
  "modify_suggestion",
  "update_suggestion",
  "edit_suggestion",
]);

function extractSuggestionIdFromToolResult(
  toolResult: ToolResultInfo
): string | null {
  const result = toolResult.result;
  if (result?.suggestionId && typeof result.suggestionId === "string") {
    return result.suggestionId;
  }
  return null;
}

export function useTaskListChat({
  providerType,
  enabled = true,
  onSuggestionToolResult,
}: UseTaskListChatOptions): UseTaskListChatReturn {
  const STREAM_CHUNK_BATCH_MS = 32;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentAssistantIdRef = useRef<string | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const pendingAssistantTextRef = useRef<Record<string, string>>({});
  const pendingAssistantTextFlushTimerRef = useRef<number | null>(null);

  // ── Text helpers ──────────────────────────────────────────────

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
                  { ...last, text: `${last.text}${chunk}` },
                ]
              : [
                  ...existing,
                  {
                    id: `part-text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    type: "text_chunk" as const,
                    text: chunk,
                  },
                ];
          return { ...msg, content: msg.content + chunk, assistantParts };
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
        const pending = pendingAssistantTextRef.current[id];
        if (!pending) continue;
        delete pendingAssistantTextRef.current[id];
        appendAssistantText(id, pending);
      }
    },
    [appendAssistantText]
  );

  const schedulePendingFlush = useCallback(() => {
    if (pendingAssistantTextFlushTimerRef.current !== null) return;
    pendingAssistantTextFlushTimerRef.current = window.setTimeout(() => {
      pendingAssistantTextFlushTimerRef.current = null;
      flushPendingAssistantText();
    }, STREAM_CHUNK_BATCH_MS);
  }, [flushPendingAssistantText]);

  // ── Part helpers ──────────────────────────────────────────────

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
    (
      assistantId: string,
      step: NonNullable<TaskListChatStreamEvent["step"]>
    ) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== assistantId) return msg;
          const existing = msg.traceSteps || [];
          const index = existing.findIndex((s) => s.id === step.id);
          const next =
            index === -1
              ? [...existing, step]
              : existing.map((s, i) => (i === index ? step : s));
          return { ...msg, traceSteps: next };
        })
      );
    },
    []
  );

  // Helper to resolve tool name from stored message parts
  const matchingToolName = useCallback(
    (assistantId: string, toolCallId: string): string | undefined => {
      // We need to peek into current messages to find the tool_call part
      // This is synchronous because setMessages updater gives us prev
      let found: string | undefined;
      setMessages((prev) => {
        const msg = prev.find((m) => m.id === assistantId);
        const part = msg?.assistantParts?.find(
          (p): p is Extract<AssistantMessagePart, { type: "tool_call" }> =>
            p.type === "tool_call" && p.toolCallId === toolCallId
        );
        found = part?.toolName;
        return prev; // no mutation
      });
      return found;
    },
    []
  );

  // ── Stream handler ────────────────────────────────────────────

  const handleStreamEvent = useCallback(
    (event: TaskListChatStreamEvent) => {
      const currentSessionId = currentSessionIdRef.current;
      if (
        event.sessionId &&
        currentSessionId &&
        event.sessionId !== currentSessionId
      ) {
        return;
      }

      if (event.type === "done") {
        if (event.content) {
          conversationIdRef.current = event.content;
        }
        const assistantId = currentAssistantIdRef.current;
        if (assistantId) {
          flushPendingAssistantText(assistantId);
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId ? { ...msg, isStreaming: false } : msg
            )
          );
        }
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
        return;
      }

      if (event.type === "error") {
        console.error("[useTaskListChat] Stream error:", event.error);
        const assistantId = currentAssistantIdRef.current;
        if (assistantId) {
          flushPendingAssistantText(assistantId);
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, isStreaming: false, error: event.error }
                : msg
            )
          );
        }
        setError(event.error ?? "An error occurred");
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
        return;
      }

      const assistantId = currentAssistantIdRef.current;
      if (!assistantId) return;

      switch (event.type) {
        case "step":
          if (event.step) upsertTraceStep(assistantId, event.step);
          break;

        case "tool_call":
          flushPendingAssistantText(assistantId);
          if (event.toolCall) {
            if (shouldCreateArtifactForTool(event.toolCall.name)) {
              const newArtifact: Artifact = {
                id: event.toolCall.id,
                type: getArtifactType(event.toolCall.name),
                status: "loading",
                toolName: event.toolCall.name,
              };
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        artifacts: [...(msg.artifacts || []), newArtifact],
                      }
                    : msg
                )
              );
            }
            appendAssistantPart(assistantId, {
              id: `part-tool-call-${event.toolCall.id}`,
              type: "tool_call",
              toolCallId: event.toolCall.id,
              toolName: event.toolCall.name,
            });
          }
          break;

        case "tool_result":
          flushPendingAssistantText(assistantId);
          if (event.toolResult) {
            const toolResult = event.toolResult;
            setMessages((prev) => {
              const assistantMsg = prev.find((m) => m.id === assistantId);
              const existing = assistantMsg?.artifacts?.find(
                (a) => a.id === toolResult.id
              );
              if (!existing) return prev;

              const result = toolResult.result;
              const defaultExpanded =
                typeof result === "object" &&
                result !== null &&
                "openByDefault" in result &&
                (result as { openByDefault?: boolean }).openByDefault === true;

              if (shouldHideArtifact(existing.toolName, result)) {
                return prev.map((msg) =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        artifacts: msg.artifacts?.filter(
                          (a) => a.id !== toolResult.id
                        ),
                      }
                    : msg
                );
              }

              return prev.map((msg) =>
                msg.id === assistantId
                  ? {
                      ...msg,
                      artifacts: msg.artifacts?.map((a) =>
                        a.id === toolResult.id
                          ? {
                              ...a,
                              status: "complete" as const,
                              data: toolResult.result,
                              defaultExpanded,
                              type:
                                (toolResult.result?.type as Artifact["type"]) ||
                                a.type,
                            }
                          : a
                      ),
                    }
                  : msg
              );
            });
            appendAssistantPart(assistantId, (existing) => {
              const matchingCall = existing.find(
                (
                  p
                ): p is Extract<AssistantMessagePart, { type: "tool_call" }> =>
                  p.type === "tool_call" && p.toolCallId === toolResult.id
              );
              if (
                existing.some(
                  (p) =>
                    p.type === "tool_result" &&
                    p.toolCallId === toolResult.id
                )
              ) {
                return existing;
              }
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

            // Detect suggestion modification tool results
            const resolvedToolName =
              matchingToolName(assistantId, toolResult.id) ??
              toolResult.name;
            if (
              resolvedToolName &&
              SUGGESTION_TOOL_NAMES.has(resolvedToolName)
            ) {
              const suggestionId =
                extractSuggestionIdFromToolResult(toolResult);
              if (suggestionId) {
                onSuggestionToolResult?.(suggestionId);
              }
            }
          }
          break;

        case "chunk":
          if (event.content) {
            pendingAssistantTextRef.current[assistantId] = `${
              pendingAssistantTextRef.current[assistantId] ?? ""
            }${event.content}`;
            schedulePendingFlush();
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
      flushPendingAssistantText,
      matchingToolName,
      onSuggestionToolResult,
      schedulePendingFlush,
      upsertTraceStep,
    ]
  );

  // Subscribe to task list chat stream
  useEffect(() => {
    if (!enabled) return;
    const unsubscribe =
      window.collabute.taskListChat.onStream(handleStreamEvent);
    return () => unsubscribe();
  }, [handleStreamEvent, enabled]);

  // Cleanup timers on unmount
  useEffect(
    () => () => {
      if (pendingAssistantTextFlushTimerRef.current !== null) {
        window.clearTimeout(pendingAssistantTextFlushTimerRef.current);
      }
    },
    []
  );

  // Hydrate persisted messages on mount
  useEffect(() => {
    if (!enabled) return;

    setMessages([]);
    setError(null);
    setIsLoading(false);
    conversationIdRef.current = null;
    currentAssistantIdRef.current = null;
    currentSessionIdRef.current = null;

    let cancelled = false;
    window.collabute.taskListChat
      .getMessages()
      .then((persisted) => {
        if (cancelled || persisted.length === 0) return;
        const hydrated: ChatMessage[] = persisted.map((m, i) => ({
          id: `persisted-${i}-${m.createdAt}`,
          role: m.role,
          content: m.content,
          timestamp: new Date(m.createdAt).getTime(),
          assistantParts:
            m.role === "assistant"
              ? [
                  {
                    id: `part-text-persisted-${i}`,
                    type: "text_chunk" as const,
                    text: m.content,
                  },
                ]
              : undefined,
        }));
        setMessages(hydrated);
      })
      .catch((err) => {
        console.warn("[useTaskListChat] Failed to hydrate messages:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  // ── Public API ────────────────────────────────────────────────

  const sendMessage = useCallback(
    async (text: string, options?: SendMessageOptions) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading || !providerType) return;

      setError(null);

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
        integrationMentions: options?.integrationMentions,
        timestamp: Date.now(),
      };

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        artifacts: [],
        assistantParts: [],
        traceSteps: [],
      };

      currentAssistantIdRef.current = assistantMessage.id;
      currentSessionIdRef.current = crypto.randomUUID();
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsLoading(true);

      const sessionId = currentSessionIdRef.current;

      try {
        const retrieval = buildRetrievalConfig(trimmed, "task-list");
        const validationError = validateRetrievalConfig(retrieval);
        if (validationError) throw new Error(validationError);

        const result = await window.collabute.taskListChat.sendMessage(
          {
            message: trimmed,
            conversationId: conversationIdRef.current ?? undefined,
            providerType,
            providerContext: options?.providerContext,
            retrieval,
            suggestionContext: options?.suggestionContext,
            suggestions: options?.suggestions,
          },
          sessionId
        );

        if (!result.success) {
          const errorMessage = result.error ?? "Failed to get response";
          flushPendingAssistantText(assistantMessage.id);
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: errorMessage }
                : msg
            )
          );
          setError(errorMessage);
          setIsLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
        }
        // Success: stream events handled via subscription
      } catch (err) {
        console.error("[useTaskListChat] Send error:", err);
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error";
        flushPendingAssistantText(assistantMessage.id);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, isStreaming: false, error: errorMessage }
              : msg
          )
        );
        setError(errorMessage);
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
      }
    },
    [flushPendingAssistantText, isLoading, providerType]
  );

  const stopGenerating = useCallback(() => {
    const assistantId = currentAssistantIdRef.current;
    if (assistantId) {
      flushPendingAssistantText(assistantId);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantId ? { ...msg, isStreaming: false } : msg
        )
      );
    }
    setIsLoading(false);
    currentAssistantIdRef.current = null;
    currentSessionIdRef.current = null;
  }, [flushPendingAssistantText]);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setError(null);
    conversationIdRef.current = null;
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    stopGenerating,
    clearMessages,
    clearError,
  };
}
