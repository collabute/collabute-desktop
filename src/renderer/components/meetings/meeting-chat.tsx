import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { Conversation, ConversationEmptyState } from "../chat/conversation";
import { ChatMessage } from "../chat/message";
import type { MeetingTranscriptResponse } from "../../../shared/types";

interface ChatMessageType {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  isStreaming?: boolean;
  error?: string;
}

interface MeetingChatProps {
  meetingId: string;
  transcript: MeetingTranscriptResponse | null;
  context?: string;
  className?: string;
}

export function MeetingChat({
  meetingId,
  transcript,
  context,
  className,
}: MeetingChatProps) {
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const currentAssistantIdRef = useRef<string | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);

  // Subscribe to Q&A stream events
  useEffect(() => {
    const unsubscribe = window.collabute.qa.onStream((event) => {
      // Filter by sessionId - only process events for our session
      const currentSessionId = currentSessionIdRef.current;
      if (event.sessionId && currentSessionId && event.sessionId !== currentSessionId) {
        return;
      }

      const assistantId = currentAssistantIdRef.current;
      if (!assistantId) return;

      switch (event.type) {
        case "chunk":
          if (event.content) {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, content: msg.content + event.content }
                  : msg
              )
            );
          }
          break;

        case "done":
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId ? { ...msg, isStreaming: false } : msg
            )
          );
          setIsLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
          break;

        case "error":
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, isStreaming: false, error: event.error }
                : msg
            )
          );
          setIsLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
          break;
      }
    });

    return () => unsubscribe();
  }, []);

  const handleSend = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || isLoading) return;

      setInput("");

      // Add user message
      const userMessage: ChatMessageType = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
      };

      // Add placeholder assistant message
      const assistantMessage: ChatMessageType = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
      };

      currentAssistantIdRef.current = assistantMessage.id;
      currentSessionIdRef.current = crypto.randomUUID();
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsLoading(true);

      const sessionId = currentSessionIdRef.current;

      try {
        const result = await window.collabute.qa.askQuestion(meetingId, {
          question: trimmed,
          context: context,
        }, sessionId);

        if (!result.success) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: result.error }
                : msg
            )
          );
          setIsLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
        }
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error";
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, isStreaming: false, error: errorMessage }
              : msg
          )
        );
        setIsLoading(false);
        currentAssistantIdRef.current = null;
        currentSessionIdRef.current = null;
      }
    },
    [isLoading, meetingId, context]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(input);
    }
  };

  const handleCopy = useCallback((content: string) => {
    navigator.clipboard.writeText(content);
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = inputRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  }, [input]);

  const showEmptyState = messages.length === 0;

  return (
    <div className={cn("flex flex-col h-full", className)}>
      <Conversation className="flex-1">
        {showEmptyState ? (
          <ConversationEmptyState
            title="Ask about this meeting"
            description="Ask questions about the transcript and get AI-powered answers"
          >
            {/* Stats instead of suggestions */}
            {transcript && (transcript.wordCount || transcript.durationSeconds) && (
              <div className="mt-6 w-full max-w-md">
                <div className="grid grid-cols-2 gap-4">
                  {transcript.wordCount && (
                    <div className="bg-muted/60 border border-border rounded-lg p-4 text-center">
                      <p className="text-2xl font-semibold text-foreground">
                        {transcript.wordCount.toLocaleString()}
                      </p>
                      <p className="text-sm text-muted-foreground">Words</p>
                    </div>
                  )}
                  {transcript.durationSeconds && (
                    <div className="bg-muted/60 border border-border rounded-lg p-4 text-center">
                      <p className="text-2xl font-semibold text-foreground">
                        {Math.ceil(transcript.durationSeconds / 60)}
                      </p>
                      <p className="text-sm text-muted-foreground">Minutes</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </ConversationEmptyState>
        ) : (
          messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              onCopy={handleCopy}
            />
          ))
        )}
      </Conversation>

      {/* Simple input without recording controls - sticky at bottom */}
      <div className="sticky bottom-0 bg-background p-4">
        <div className="mx-auto max-w-3xl">
          <div className="relative flex flex-col rounded-xl border border-border bg-card shadow-lg transition-colors focus-within:border-accent/50">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about this meeting..."
              disabled={isLoading}
              rows={1}
              className="max-h-48 min-h-[56px] w-full resize-none bg-transparent px-4 py-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="flex items-center justify-end border-t border-border px-3 py-2">
              <button
                type="button"
                onClick={() => handleSend(input)}
                disabled={!input.trim() || isLoading}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg transition-all",
                  !input.trim() || isLoading
                    ? "cursor-not-allowed text-muted-foreground"
                    : "bg-accent text-white hover:bg-accent/90"
                )}
                aria-label="Send message"
              >
                {isLoading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-current" />
                ) : (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M22 2L11 13" />
                    <path d="M22 2L15 22L11 13L2 9L22 2Z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
