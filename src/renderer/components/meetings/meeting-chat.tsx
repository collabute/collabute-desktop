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

  // Subscribe to Q&A stream events
  useEffect(() => {
    const unsubscribe = window.collabute.qa.onStream((event) => {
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
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsLoading(true);

      try {
        const result = await window.collabute.qa.askQuestion(meetingId, {
          question: trimmed,
          context: context,
        });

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
                    <div className="bg-neutral-800/50 border border-neutral-700 rounded-lg p-4 text-center">
                      <p className="text-2xl font-semibold text-white">
                        {transcript.wordCount.toLocaleString()}
                      </p>
                      <p className="text-sm text-neutral-400">Words</p>
                    </div>
                  )}
                  {transcript.durationSeconds && (
                    <div className="bg-neutral-800/50 border border-neutral-700 rounded-lg p-4 text-center">
                      <p className="text-2xl font-semibold text-white">
                        {Math.ceil(transcript.durationSeconds / 60)}
                      </p>
                      <p className="text-sm text-neutral-400">Minutes</p>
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
      <div className="sticky bottom-0 border-t border-neutral-800 bg-neutral-950 p-4">
        <div className="mx-auto max-w-3xl">
          <div className="relative flex flex-col rounded-xl border border-neutral-700 bg-neutral-900 shadow-lg transition-colors focus-within:border-violet-500/50">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about this meeting..."
              disabled={isLoading}
              rows={1}
              className="max-h-48 min-h-[56px] w-full resize-none bg-transparent px-4 py-4 text-sm text-white placeholder:text-neutral-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="flex items-center justify-end border-t border-neutral-800 px-3 py-2">
              <button
                type="button"
                onClick={() => handleSend(input)}
                disabled={!input.trim() || isLoading}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg transition-all",
                  !input.trim() || isLoading
                    ? "cursor-not-allowed text-neutral-600"
                    : "bg-violet-600 text-white hover:bg-violet-500"
                )}
                aria-label="Send message"
              >
                {isLoading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-500 border-t-current" />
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
