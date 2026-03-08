import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import {
  motion,
  AnimatePresence,
  useAnimationControls,
  useReducedMotion,
  type HTMLMotionProps,
} from "framer-motion";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { FileIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import type { ChatMessage as ChatMessageType, MessagePart } from "./types";
import {
  isImageType,
  isPDFType,
  getFileTypeDisplayName,
} from "../../lib/file-utils";
import { StreamingIndicator } from "./streaming-indicator";
import { trackEvent } from "../../lib/analytics/tracker";
import { AI_CHAT_EVENTS } from "../../lib/analytics/events";
import { useTheme } from "../../lib/theme/theme-provider";

const MESSAGE_LAYOUT_TRANSITION = {
  type: "spring" as const,
  bounce: 0.16,
  duration: 0.34,
};

const STREAM_APPEND_TEXT_TRANSITION = {
  duration: 0.42,
  ease: [0.22, 1, 0.36, 1] as const,
};

// Message container
interface MessageProps extends Omit<HTMLMotionProps<"div">, "from"> {
  from: "user" | "assistant";
}

export function Message({ className, from, ...props }: MessageProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15, ease: "easeOut" }}
      className={cn(
        "group flex w-full max-w-[95%] flex-col gap-2",
        from === "user" ? "ml-auto items-end" : "items-start",
        className
      )}
      {...props}
    />
  );
}

// Message content wrapper
interface MessageContentProps extends Omit<HTMLMotionProps<"div">, "from"> {
  from: "user" | "assistant";
  isStreaming?: boolean;
}

export function MessageContent({
  children,
  className,
  from,
  isStreaming,
  ...props
}: MessageContentProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      layout={!shouldReduceMotion}
      initial={false}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { layout: MESSAGE_LAYOUT_TRANSITION }
      }
      className={cn(
        "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
        from === "user"
          ? "rounded-[var(--radius)] bg-accent px-4 py-3 text-white"
          : "text-foreground",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// Markdown response renderer using Streamdown for AI streaming
interface MessageResponseProps {
  children: string;
  className?: string;
  isStreaming?: boolean;
}

export const MessageResponse = memo(
  ({ children, className, isStreaming }: MessageResponseProps) => {
    const shouldReduceMotion = useReducedMotion();
    const { resolvedTheme } = useTheme();
    const appendControls = useAnimationControls();
    const previousLengthRef = useRef(children.length);

    useEffect(() => {
      const previousLength = previousLengthRef.current;
      const nextLength = children.length;

      previousLengthRef.current = nextLength;

      if (
        shouldReduceMotion ||
        !isStreaming ||
        nextLength <= previousLength
      ) {
        return;
      }

      void appendControls.start({
        opacity: [1, 0.992, 1],
        filter: ["brightness(1)", "brightness(1.012)", "brightness(1)"],
        transition: STREAM_APPEND_TEXT_TRANSITION,
      });
    }, [appendControls, children, isStreaming, shouldReduceMotion]);

    return (
      <motion.div
        layout={!shouldReduceMotion}
        initial={
          isStreaming && !shouldReduceMotion ? { opacity: 0 } : { opacity: 1 }
        }
        animate={{ opacity: 1 }}
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : {
                duration: 0.24,
                layout: MESSAGE_LAYOUT_TRANSITION,
              }
        }
        className={cn(
          "relative prose prose-sm max-w-none",
          resolvedTheme === "dark" && "prose-invert",
          className
        )}
      >
        <motion.div animate={appendControls}>
          <Streamdown
            parseIncompleteMarkdown={isStreaming}
            plugins={{ code }}
            caret="block"
            isAnimating={isStreaming}
            linkSafety={{ enabled: true }}
          >
            {children}
          </Streamdown>
        </motion.div>
      </motion.div>
    );
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.isStreaming === nextProps.isStreaming
);

MessageResponse.displayName = "MessageResponse";

// Message actions container
interface MessageActionsProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children?: ReactNode;
}

export function MessageActions({
  className,
  children,
  ...props
}: MessageActionsProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      whileHover={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className={cn("flex items-center gap-1", className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// Message action button
interface MessageActionProps extends Omit<
  HTMLMotionProps<"button">,
  "onClick"
> {
  label: string;
  icon: ReactNode;
  isCopy?: boolean;
  onClick?: () => void;
}

export function MessageAction({
  className,
  label,
  icon,
  isCopy,
  onClick,
  ...props
}: MessageActionProps) {
  const [copied, setCopied] = useState(false);

  const handleClick = () => {
    if (isCopy) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
    onClick?.();
  };

  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className
      )}
      title={label}
      onClick={handleClick}
      {...props}
    >
      <AnimatePresence mode="wait">
        {copied ? (
          <motion.svg
            key="check"
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, rotate: 180 }}
            transition={{ duration: 0.2 }}
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <polyline points="20 6 9 17 4 12" />
          </motion.svg>
        ) : (
          <motion.div
            key="icon"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={{ duration: 0.15 }}
          >
            {icon}
          </motion.div>
        )}
      </AnimatePresence>
      <span className="sr-only">{label}</span>
    </motion.button>
  );
}

// Full chat message component
interface ChatMessageProps {
  message: ChatMessageType;
  onCopy?: (content: string) => void;
  onRetry?: () => void;
}

export function ChatMessage({ message, onCopy, onRetry }: ChatMessageProps) {
  const isUser = message.role === "user";
  const isStreaming = message.isStreaming;
  const hasError = !!message.error;

  // Get file parts from message
  const fileParts =
    message.parts?.filter(
      (p): p is Extract<MessagePart, { type: "file" }> => p.type === "file"
    ) ?? [];
  // For user messages, use `content` (clean display text without inlined file content)
  // For assistant messages, use the text part or content
  const textContent = isUser
    ? message.content
    : (message.parts?.find(
        (p): p is Extract<MessagePart, { type: "text" }> => p.type === "text"
      )?.text ?? message.content);

  return (
    <Message from={message.role}>
      <MessageContent from={message.role} isStreaming={isStreaming}>
        {isUser ? (
          <div className="flex flex-col gap-2">
            {/* Render file attachments first */}
            {fileParts.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {fileParts.map((part, index) => (
                  <FilePartPreview key={index} part={part} />
                ))}
              </div>
            )}
            {/* Render text content */}
            {textContent && <span>{textContent}</span>}
          </div>
        ) : (
          <>
            {message.content ? (
              <MessageResponse isStreaming={isStreaming}>
                {message.content}
              </MessageResponse>
            ) : isStreaming ? (
              <StreamingIndicator />
            ) : null}
            {hasError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 text-red-400 text-xs"
              >
                <ErrorIcon />
                <span>{message.error}</span>
              </motion.div>
            )}
          </>
        )}
      </MessageContent>

      {message.role === "assistant" &&
        message.traces &&
        message.traces.length > 0 &&
        !message.isStreaming && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="mt-1.5 flex flex-wrap gap-1"
          >
            {message.traces.slice(0, 4).map((trace, index) => (
              <motion.span
                key={trace.id}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.05 }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-muted-foreground bg-muted/60 rounded border border-border hover:text-foreground hover:border-border transition-colors cursor-default"
                title={`${trace.type}: ${trace.title}`}
              >
                {trace.title}
              </motion.span>
            ))}
            {message.traces.length > 4 && (
              <span className="text-[10px] text-muted-foreground px-1 py-0.5">
                +{message.traces.length - 4}
              </span>
            )}
          </motion.div>
        )}

      {!isUser && !isStreaming && message.content && (
        <MessageActions>
          {onCopy && (
            <MessageAction
              label="Copy"
              icon={<CopyIcon />}
              isCopy
              onClick={() => {
                trackEvent(AI_CHAT_EVENTS.RESPONSE_COPIED, {
                  messageId: message.id,
                });
                onCopy(message.content);
              }}
            />
          )}
          {onRetry && hasError && (
            <MessageAction
              label="Retry"
              icon={<RetryIcon />}
              onClick={onRetry}
            />
          )}
        </MessageActions>
      )}
    </Message>
  );
}

// File part preview component for user messages
interface FilePartPreviewProps {
  part: Extract<MessagePart, { type: "file" }>;
}

function FilePartPreview({ part }: FilePartPreviewProps) {
  const isImage = isImageType(part.mediaType);
  const isPDF = isPDFType(part.mediaType);
  const fileSize = getFileSizeLabel(part.url);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex max-w-[280px] items-center gap-3 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 shadow-sm transition-colors hover:border-border hover:bg-muted/60"
    >
      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border border-border/70 bg-background/40 shrink-0">
        {isImage ? (
          <img
            src={part.url}
            alt={part.filename ?? "Image attachment"}
            className="h-full w-full object-cover"
          />
        ) : isPDF ? (
          <FileIcon size={20} weight="fill" className="text-red-400" />
        ) : (
          <FileIcon size={20} weight="fill" className="text-muted-foreground" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs font-medium text-foreground truncate">
          {part.filename ?? "File"}
        </span>
        <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="rounded bg-muted/70 px-1.5 py-0.5">
            {getFileLabel(part)}
          </span>
          {fileSize && (
            <span className="rounded bg-muted/50 px-1.5 py-0.5">
              {fileSize}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function getFileLabel(part: Extract<MessagePart, { type: "file" }>): string {
  if (isPDFType(part.mediaType)) return "PDF";
  if (isImageType(part.mediaType)) return "IMG";

  const extension = part.filename?.split(".").pop()?.toLowerCase();
  if (extension === "md" || extension === "markdown") return "MD";
  if (extension === "txt") return "TXT";

  return getFileTypeDisplayName(part.mediaType).toUpperCase();
}

function getFileSizeLabel(dataUrl: string): string | null {
  const match = dataUrl.match(/^data:.*;base64,(.+)$/);
  if (!match) return null;

  const base64Length = match[1]?.length ?? 0;
  if (base64Length === 0) return null;

  const bytes = Math.max(0, Math.floor((base64Length * 3) / 4));
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Icons
function CopyIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
