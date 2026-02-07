import { memo, useState, type ReactNode } from "react"
import { motion, AnimatePresence, useReducedMotion, type HTMLMotionProps } from "framer-motion"
import { Streamdown } from "streamdown"
import { FileIcon, ImageIcon } from "@phosphor-icons/react"
import { cn } from "../../lib/utils"
import type { ChatMessage as ChatMessageType, MessagePart } from "./types"
import { isImageType, isPDFType, getFileTypeDisplayName } from "../../lib/file-utils"
import { StreamingIndicator } from "./streaming-indicator"
import { trackEvent } from "../../lib/analytics/tracker"
import { AI_CHAT_EVENTS } from "../../lib/analytics/events"
import { useTheme } from "../../lib/theme/theme-provider"

// Message container
interface MessageProps extends Omit<HTMLMotionProps<"div">, "from"> {
  from: "user" | "assistant"
}

export function Message({ className, from, ...props }: MessageProps) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.div
      initial={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 0, y: 5 }
      }
      animate={{ opacity: 1, y: 0 }}
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : { opacity: 0 }
      }
      transition={{ duration: shouldReduceMotion ? 0 : 0.15, ease: "easeOut" }}
      className={cn(
        "group flex w-full max-w-[95%] flex-col gap-2",
        from === "user" ? "ml-auto items-end" : "items-start",
        className
      )}
      {...props}
    />
  )
}

// Message content wrapper
interface MessageContentProps extends Omit<HTMLMotionProps<"div">, "from"> {
  from: "user" | "assistant"
  isStreaming?: boolean
}

export function MessageContent({
  children,
  className,
  from,
  isStreaming,
  ...props
}: MessageContentProps) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.div
      animate={
        isStreaming && !shouldReduceMotion
          ? {
              opacity: [1, 0.99, 1],
            }
          : { opacity: 1 }
      }
      transition={
        isStreaming && !shouldReduceMotion
          ? {
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut",
            }
          : undefined
      }
      className={cn(
        "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
        from === "user"
          ? "rounded-2xl bg-accent px-4 py-3 text-white"
          : "text-foreground",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}

// Markdown response renderer using Streamdown for AI streaming
interface MessageResponseProps {
  children: string
  className?: string
  isStreaming?: boolean
}

export const MessageResponse = memo(
  ({ children, className, isStreaming }: MessageResponseProps) => {
    const shouldReduceMotion = useReducedMotion()
    const { resolvedTheme } = useTheme()

    return (
      <motion.div
        initial={isStreaming && !shouldReduceMotion ? { opacity: 0 } : { opacity: 1 }}
        animate={{ opacity: 1 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
        className={cn(
          "prose prose-sm max-w-none",
          resolvedTheme === "dark" && "prose-invert",
          "[&_p]:mb-2 [&_p:last-child]:mb-0",
          "[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-4 [&_ul:last-child]:mb-0",
          "[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-4 [&_ol:last-child]:mb-0",
          "[&_li]:mb-1",
          "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_code]:font-mono [&_code]:text-accent/80",
          "[&_pre]:mb-2 [&_pre]:overflow-hidden [&_pre]:rounded-lg [&_pre:last-child]:mb-0",
          "[&_pre_code]:block [&_pre_code]:p-3 [&_pre_code]:overflow-x-auto",
          "[&_a]:text-accent [&_a]:underline hover:[&_a]:text-accent/80",
          "[&_strong]:font-semibold",
          "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-muted-foreground",
          // Table styles - scrollable container with proper sizing
          "[&_table]:mb-2 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:rounded-lg [&_table]:border [&_table]:border-border",
          "[&_thead]:bg-muted/60",
          "[&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-foreground",
          "[&_td]:whitespace-nowrap [&_td]:px-3 [&_td]:py-2 [&_td]:text-xs [&_td]:text-muted-foreground",
          "[&_tr]:border-b [&_tr]:border-border/60 [&_tr:last-child]:border-0",
          className
        )}
      >
        <Streamdown parseIncompleteMarkdown={isStreaming}>
          {children}
        </Streamdown>
      </motion.div>
    )
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.isStreaming === nextProps.isStreaming
)

MessageResponse.displayName = "MessageResponse"

// Message actions container
interface MessageActionsProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children?: ReactNode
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
      className={cn(
        "flex items-center gap-1",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}

// Message action button
interface MessageActionProps
  extends Omit<HTMLMotionProps<"button">, "onClick"> {
  label: string
  icon: ReactNode
  isCopy?: boolean
  onClick?: () => void
}

export function MessageAction({
  className,
  label,
  icon,
  isCopy,
  onClick,
  ...props
}: MessageActionProps) {
  const [copied, setCopied] = useState(false)

  const handleClick = () => {
    if (isCopy) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
    onClick?.()
  }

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
  )
}

// Full chat message component
interface ChatMessageProps {
  message: ChatMessageType
  onCopy?: (content: string) => void
  onRetry?: () => void
}

export function ChatMessage({ message, onCopy, onRetry }: ChatMessageProps) {
  const isUser = message.role === "user"
  const isStreaming = message.isStreaming
  const hasError = !!message.error

  // Get file parts from message
  const fileParts = message.parts?.filter((p): p is Extract<MessagePart, { type: 'file' }> => p.type === 'file') ?? []
  // For user messages, use `content` (clean display text without inlined file content)
  // For assistant messages, use the text part or content
  const textContent = isUser
    ? message.content
    : (message.parts?.find((p): p is Extract<MessagePart, { type: 'text' }> => p.type === 'text')?.text ?? message.content)

  return (
    <Message from={message.role}>
      <MessageContent from={message.role} isStreaming={isStreaming}>
        {isUser ? (
          <div className="flex flex-col gap-2">
            {/* Render file attachments first */}
            {fileParts.length > 0 && (
              <div className="flex flex-wrap gap-2">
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

      {message.role === "assistant" && message.traces && message.traces.length > 0 && !message.isStreaming && (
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
  )
}

// File part preview component for user messages
interface FilePartPreviewProps {
  part: Extract<MessagePart, { type: 'file' }>
}

function FilePartPreview({ part }: FilePartPreviewProps) {
  const isImage = isImageType(part.mediaType)
  const isPDF = isPDFType(part.mediaType)

  if (isImage) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative overflow-hidden rounded-lg border border-border/60"
      >
        <img
          src={part.url}
          alt={part.filename ?? 'Image attachment'}
          className="max-w-[200px] max-h-[200px] object-cover"
        />
        {part.filename && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-2 py-1 text-[10px] truncate">
            {part.filename}
          </div>
        )}
      </motion.div>
    )
  }

  if (isPDF) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2"
      >
        <FileIcon size={20} weight="fill" className="text-red-400 shrink-0" />
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-medium truncate">
            {part.filename ?? 'PDF Document'}
          </span>
          <span className="text-[10px] opacity-70">PDF</span>
        </div>
      </motion.div>
    )
  }

  // Generic file preview
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2"
    >
      {isImageType(part.mediaType) ? (
        <ImageIcon size={20} weight="fill" className="text-blue-400 shrink-0" />
      ) : (
        <FileIcon size={20} weight="fill" className="text-muted-foreground shrink-0" />
      )}
      <div className="flex flex-col min-w-0">
        <span className="text-xs font-medium truncate">
          {part.filename ?? 'File'}
        </span>
        <span className="text-[10px] opacity-70">
          {getFileTypeDisplayName(part.mediaType)}
        </span>
      </div>
    </motion.div>
  )
}


// Icons
function CopyIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function RetryIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  )
}

function ErrorIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  )
}
