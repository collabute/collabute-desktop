import { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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
            ? "bg-blue-600 text-white"
            : "bg-neutral-900 text-neutral-200"
        )}
      >
        {isUser ? (
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        ) : message.content ? (
          <div className="prose prose-sm prose-invert max-w-none">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => (
                  <p className="text-sm text-neutral-200 mb-2 last:mb-0">
                    {children}
                  </p>
                ),
                ul: ({ children }) => (
                  <ul className="list-disc list-inside text-sm space-y-1 mb-2">
                    {children}
                  </ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal list-inside text-sm space-y-1 mb-2">
                    {children}
                  </ol>
                ),
                li: ({ children }) => (
                  <li className="text-neutral-200">{children}</li>
                ),
                strong: ({ children }) => (
                  <strong className="font-semibold text-white">{children}</strong>
                ),
                code: ({ children }) => (
                  <code className="bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-blue-300">
                    {children}
                  </code>
                ),
                pre: ({ children }) => (
                  <pre className="bg-neutral-800 p-3 rounded-lg overflow-x-auto text-xs mb-2">
                    {children}
                  </pre>
                ),
                a: ({ href, children }) => (
                  <a
                    href={href}
                    className="text-blue-400 hover:underline"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {children}
                  </a>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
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
