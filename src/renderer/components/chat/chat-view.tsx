import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Streamdown } from "streamdown";
import { FileIcon, ImageIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import type { ChatMessage, MessagePart } from "./types";
import { isImageType, isPDFType, getFileTypeDisplayName } from "../../lib/file-utils";
import { StreamingIndicator } from "./streaming-indicator";
import { useTheme } from "../../lib/theme/theme-provider";

interface ChatViewProps {
  messages: ChatMessage[];
  isLoading: boolean;
  className?: string;
}

export function ChatView({ messages, isLoading, className }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Smart auto-scroll: only scroll if user is near bottom
  useEffect(() => {
    if (!scrollRef.current) return;
    
    const container = scrollRef.current;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 150; // 150px threshold
    
    // Only auto-scroll if user is near bottom
    if (isNearBottom) {
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTo({
            top: container.scrollHeight,
            behavior: "smooth",
          });
        }
      });
    }
  }, [messages]);

  if (messages.length === 0) {
    return null;
  }

  return (
    <div ref={scrollRef} className={cn("space-y-12 overflow-y-auto", className)}>
      {messages.map((message, index) => (
        <ChatBubble key={message.id} message={message} index={index} />
      ))}
      {isLoading && messages[messages.length - 1]?.role === "assistant" && 
       messages[messages.length - 1]?.content === "" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex justify-start"
        >
          <div className="bg-card rounded-2xl px-4 py-3">
            <StreamingIndicator />
          </div>
        </motion.div>
      )}
    </div>
  );
}

function ChatBubble({ message, index = 0 }: { message: ChatMessage; index?: number }) {
  const isUser = message.role === "user";
  const shouldReduceMotion = useReducedMotion();
  const { resolvedTheme } = useTheme();

  // Get file parts from message
  const fileParts =
    message.parts?.filter(
      (p): p is Extract<MessagePart, { type: "file" }> => p.type === "file",
    ) ?? [];
  const textContent =
    message.parts?.find(
      (p): p is Extract<MessagePart, { type: "text" }> => p.type === "text",
    )?.text ?? message.content;

  return (
    <motion.div
      initial={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 0, y: 5 }
      }
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: shouldReduceMotion ? 0 : 0.15,
        delay: index * 0.02, // Reduced delay
        ease: "easeOut",
      }}
      className={cn("flex", isUser ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "max-w-[85%] px-4 py-3",
          isUser
            ? "rounded-[var(--radius)] bg-accent text-white"
            : "rounded-2xl bg-card text-foreground"
        )}
      >
        {isUser ? (
          <div className="space-y-2">
            {/* Render file attachments first */}
            {fileParts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {fileParts.map((part, index) => (
                  <FilePartPreview key={index} part={part} />
                ))}
              </div>
            )}
            {/* Render text content */}
            {textContent && (
              <p className="text-sm whitespace-pre-wrap">{textContent}</p>
            )}
          </div>
        ) : message.content ? (
          <div
            className={cn(
              "prose prose-sm max-w-none text-foreground",
              resolvedTheme === "dark" && "prose-invert",
              "[&_p]:text-sm [&_p]:mb-2 [&_p:last-child]:mb-0",
              "[&_ul]:list-disc [&_ul]:list-inside [&_ul]:text-sm [&_ul]:space-y-1 [&_ul]:mb-2",
              "[&_ol]:list-decimal [&_ol]:list-inside [&_ol]:text-sm [&_ol]:space-y-1 [&_ol]:mb-2",
              "[&_li]:text-foreground",
              "[&_strong]:font-semibold [&_strong]:text-foreground",
              "[&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:text-accent/80",
              "[&_pre]:bg-muted [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:text-xs [&_pre]:mb-2",
              "[&_a]:text-accent hover:[&_a]:underline",
              // Table styles - horizontal scroll wrapper
              "[&_table]:block [&_table]:overflow-x-auto [&_table]:whitespace-nowrap [&_table]:mb-3 [&_table]:text-xs",
              "[&_table]:border [&_table]:border-border [&_table]:rounded-lg",
              "[&_thead]:bg-muted/60",
              "[&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:text-foreground [&_th]:border-b [&_th]:border-border",
              "[&_td]:px-3 [&_td]:py-2 [&_td]:border-b [&_td]:border-border/70",
              "[&_tr:last-child_td]:border-b-0",
              "[&_tbody_tr:hover]:bg-muted/60"
            )}
          >
            <Streamdown parseIncompleteMarkdown={message.isStreaming}>
              {message.content}
            </Streamdown>
          </div>
        ) : message.isStreaming ? (
          <StreamingIndicator />
        ) : null}

        {message.error && (
          <p className="text-xs text-red-400 mt-2">{message.error}</p>
        )}
      </div>
    </motion.div>
  );
}

// File part preview for user messages
function FilePartPreview({
  part,
}: {
  part: Extract<MessagePart, { type: "file" }>;
}) {
  const isImage = isImageType(part.mediaType);
  const isPDF = isPDFType(part.mediaType);

  if (isImage) {
    return (
      <div className="relative overflow-hidden rounded-lg border border-border/60">
        <img
          src={part.url}
          alt={part.filename ?? "Image attachment"}
          className="max-w-[180px] max-h-[180px] object-cover"
        />
        {part.filename && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-2 py-1 text-[10px] truncate">
            {part.filename}
          </div>
        )}
      </div>
    );
  }

  if (isPDF) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
        <FileIcon size={18} weight="fill" className="text-red-300 shrink-0" />
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-medium truncate">
            {part.filename ?? "PDF Document"}
          </span>
          <span className="text-[10px] opacity-70">PDF</span>
        </div>
      </div>
    );
  }

  // Generic file preview
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
      {isImageType(part.mediaType) ? (
        <ImageIcon size={18} weight="fill" className="text-blue-300 shrink-0" />
      ) : (
        <FileIcon size={18} weight="fill" className="text-muted-foreground shrink-0" />
      )}
      <div className="flex flex-col min-w-0">
        <span className="text-xs font-medium truncate">
          {part.filename ?? "File"}
        </span>
        <span className="text-[10px] opacity-70">
          {getFileTypeDisplayName(part.mediaType)}
        </span>
      </div>
    </div>
  );
}

