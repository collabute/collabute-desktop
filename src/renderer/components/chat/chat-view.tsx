import { useEffect, useRef } from "react";
import { Streamdown } from "streamdown";
import { cn } from "../../lib/utils";
import type { ChatMessage } from "./types";

interface ChatViewProps {
  messages: ChatMessage[];
  isLoading: boolean;
  className?: string;
}

export function ChatView({ messages, isLoading, className }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages]);

  if (messages.length === 0) {
    return null;
  }

  return (
    <div ref={scrollRef} className={cn("space-y-4 overflow-y-auto", className)}>
      {messages.map((message) => (
        <ChatBubble key={message.id} message={message} />
      ))}
      {isLoading && messages[messages.length - 1]?.role === "assistant" && 
       messages[messages.length - 1]?.content === "" && (
        <div className="flex justify-start">
          <div className="bg-neutral-900 rounded-2xl px-4 py-3">
            <StreamingDots />
          </div>
        </div>
      )}
    </div>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-3",
          isUser
            ? "bg-amber-600 text-white"
            : "bg-neutral-900 text-neutral-200"
        )}
      >
        {isUser ? (
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        ) : message.content ? (
          <div
            className={cn(
              "prose prose-sm prose-invert max-w-none text-neutral-200",
              "[&_p]:text-sm [&_p]:mb-2 [&_p:last-child]:mb-0",
              "[&_ul]:list-disc [&_ul]:list-inside [&_ul]:text-sm [&_ul]:space-y-1 [&_ul]:mb-2",
              "[&_ol]:list-decimal [&_ol]:list-inside [&_ol]:text-sm [&_ol]:space-y-1 [&_ol]:mb-2",
              "[&_li]:text-neutral-200",
              "[&_strong]:font-semibold [&_strong]:text-white",
              "[&_code]:bg-neutral-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:text-amber-300",
              "[&_pre]:bg-neutral-800 [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:text-xs [&_pre]:mb-2",
              "[&_a]:text-amber-400 hover:[&_a]:underline",
              // Table styles - horizontal scroll wrapper
              "[&_table]:block [&_table]:overflow-x-auto [&_table]:whitespace-nowrap [&_table]:mb-3 [&_table]:text-xs",
              "[&_table]:border [&_table]:border-neutral-700 [&_table]:rounded-lg",
              "[&_thead]:bg-neutral-800",
              "[&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:text-neutral-300 [&_th]:border-b [&_th]:border-neutral-700",
              "[&_td]:px-3 [&_td]:py-2 [&_td]:border-b [&_td]:border-neutral-800",
              "[&_tr:last-child_td]:border-b-0",
              "[&_tbody_tr:hover]:bg-neutral-800/50"
            )}
          >
            <Streamdown parseIncompleteMarkdown={message.isStreaming}>
              {message.content}
            </Streamdown>
          </div>
        ) : message.isStreaming ? (
          <StreamingDots />
        ) : null}

        {message.error && (
          <p className="text-xs text-red-400 mt-2">{message.error}</p>
        )}
      </div>
    </div>
  );
}

function StreamingDots() {
  return (
    <span className="flex items-center gap-1">
      <span className="h-2 w-2 animate-pulse rounded-full bg-neutral-500" />
      <span
        className="h-2 w-2 animate-pulse rounded-full bg-neutral-500"
        style={{ animationDelay: "0.2s" }}
      />
      <span
        className="h-2 w-2 animate-pulse rounded-full bg-neutral-500"
        style={{ animationDelay: "0.4s" }}
      />
    </span>
  );
}
