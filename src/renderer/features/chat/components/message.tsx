import { DOCUMENT_CITATION_EVENT, parseDocumentCitation } from "@renderer/features/documents/lib/document-citations";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CircleIcon, CodeSimpleIcon, File01Icon, RotateClockwiseIcon } from "@hugeicons/core-free-icons";
import { memo, useState, type ReactNode } from "react";
import {
  motion,
  AnimatePresence,
  type HTMLMotionProps,
  useReducedMotion,
} from "framer-motion";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { cn } from "@renderer/lib/utils";
import type { ChatMessage as ChatMessageType, MessagePart } from "./types";
import {
  isImageType,
  isPDFType,
  getFileTypeDisplayName,
} from "@renderer/lib/file-utils";
import { ChatStatusLine } from "./chat-status-line";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { AI_CHAT_EVENTS } from "@renderer/lib/analytics/events";
import { IntegrationMentionChipGroup } from "./integration-mentions";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import {
  OPENMOJI_REHYPE_PLUGINS,
  OPENMOJI_STREAMDOWN_COMPONENTS,
} from "@renderer/features/chat/lib/openmoji";
import { splitStreamingMarkdown } from "@renderer/features/chat/lib/split-streaming-markdown";

const MESSAGE_LAYOUT_TRANSITION = {
  type: "spring" as const,
  bounce: 0.16,
  duration: 0.34,
};

// Hoisted so Streamdown receives a stable reference every render (a fresh
// `{ code }` object on the streaming hot path defeats its internal memoization).
const STREAMDOWN_PLUGINS = { code };

const STREAMDOWN_ANIMATION = {
  animation: "blurIn",
  duration: 250,
  easing: "ease-out",
} as const;

const STREAMDOWN_CONTROLS = {
  table: false,
} as const;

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
      layout={!shouldReduceMotion && !isStreaming}
      initial={false}
      transition={
        shouldReduceMotion || isStreaming
          ? { duration: 0 }
          : { layout: MESSAGE_LAYOUT_TRANSITION }
      }
      className={cn(
        "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
        from === "user"
          ? "rounded-[24px] rounded-br-lg bg-accent px-4 py-2.5 text-[14px] leading-[22px] tracking-[-0.25px] text-accent-foreground shadow-sm"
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
  /** Cloudflare-style answers have no caret. Default keeps other surfaces. */
  showCaret?: boolean;
}

const MarkdownBlock = memo(
  function MarkdownBlock({
    markdown,
    isStreaming,
    showCaret,
    shouldReduceMotion,
  }: {
    markdown: string;
    isStreaming: boolean;
    showCaret: boolean;
    shouldReduceMotion: boolean;
  }) {
    if (!markdown) return null;

    return (
      <Streamdown
        animated={
          shouldReduceMotion || isStreaming ? undefined : STREAMDOWN_ANIMATION
        }
        parseIncompleteMarkdown={isStreaming}
        plugins={STREAMDOWN_PLUGINS}
        components={OPENMOJI_STREAMDOWN_COMPONENTS}
        rehypePlugins={OPENMOJI_REHYPE_PLUGINS}
        caret={showCaret ? "block" : undefined}
        isAnimating={isStreaming && showCaret}
        controls={STREAMDOWN_CONTROLS}
        linkSafety={STREAMDOWN_LINK_SAFETY}
      >
        {markdown}
      </Streamdown>
    );
  },
  (prevProps, nextProps) =>
    prevProps.markdown === nextProps.markdown &&
    prevProps.isStreaming === nextProps.isStreaming &&
    prevProps.showCaret === nextProps.showCaret &&
    prevProps.shouldReduceMotion === nextProps.shouldReduceMotion,
);

export const MessageResponse = memo(
  ({
    children,
    className,
    isStreaming,
    showCaret = true,
  }: MessageResponseProps) => {
    const shouldReduceMotion = useReducedMotion();
    const { stable, tail } = splitStreamingMarkdown(children, Boolean(isStreaming));

    return (
      <div
        onClickCapture={event => {
          const anchor = (event.target as Element).closest("a[href]");
          const href = anchor?.getAttribute("href");
          if (!href || !parseDocumentCitation(href)) return;
          event.preventDefault();
          event.stopPropagation();
          window.dispatchEvent(new CustomEvent(DOCUMENT_CITATION_EVENT, { detail: href }));
        }}
        className={cn(
          "relative max-w-none text-sm leading-relaxed",
          className
        )}
      >
        <MarkdownBlock
          markdown={stable}
          isStreaming={false}
          showCaret={false}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
        />
        <MarkdownBlock
          markdown={tail}
          isStreaming={Boolean(isStreaming)}
          showCaret={showCaret}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
        />
      </div>
    );
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.className === nextProps.className &&
    prevProps.isStreaming === nextProps.isStreaming &&
    prevProps.showCaret === nextProps.showCaret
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
        "flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30",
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
            {message.integrationMentions && (
              <IntegrationMentionChipGroup
                mentions={message.integrationMentions}
                className="justify-end"
              />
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
              <ChatStatusLine
                traceSteps={message.traceSteps}
                assistantParts={message.assistantParts}
                isStreaming={isStreaming}
              />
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
          <HugeiconsIcon icon={File01Icon} size={20} weight="fill" className="text-red-400" />
        ) : (
          <HugeiconsIcon icon={File01Icon} size={20} weight="fill" className="text-muted-foreground" />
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
  return <HugeiconsIcon icon={CodeSimpleIcon} />;
}

function RetryIcon() {
  return <HugeiconsIcon icon={RotateClockwiseIcon} />;
}

function ErrorIcon() {
  return <HugeiconsIcon icon={CircleIcon} />;
}
