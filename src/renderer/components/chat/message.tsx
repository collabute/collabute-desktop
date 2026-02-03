import { memo, useState, type ReactNode } from "react"
import { motion, AnimatePresence, type HTMLMotionProps } from "framer-motion"
import { Streamdown } from "streamdown"
import { cn } from "../../lib/utils"
import type { ChatMessage as ChatMessageType } from "./types"

// Message container
interface MessageProps extends Omit<HTMLMotionProps<"div">, "from"> {
  from: "user" | "assistant"
}

export function Message({ className, from, ...props }: MessageProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, x: from === "user" ? 20 : -20 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.95, x: from === "user" ? 20 : -20 }}
      transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
      layout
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
  return (
    <motion.div
      animate={isStreaming ? { opacity: [1, 0.95, 1] } : { opacity: 1 }}
      transition={
        isStreaming
          ? { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
          : undefined
      }
      className={cn(
        "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
        from === "user"
          ? "rounded-2xl bg-amber-600 px-4 py-3 text-white"
          : "text-neutral-100",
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
  ({ children, className, isStreaming }: MessageResponseProps) => (
    <div
      className={cn(
        "prose prose-invert prose-sm max-w-none",
        "[&_p]:mb-2 [&_p:last-child]:mb-0",
        "[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-4 [&_ul:last-child]:mb-0",
        "[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-4 [&_ol:last-child]:mb-0",
        "[&_li]:mb-1",
        "[&_code]:rounded [&_code]:bg-neutral-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_code]:font-mono [&_code]:text-amber-300",
        "[&_pre]:mb-2 [&_pre]:overflow-hidden [&_pre]:rounded-lg [&_pre:last-child]:mb-0",
        "[&_pre_code]:block [&_pre_code]:p-3 [&_pre_code]:overflow-x-auto",
        "[&_a]:text-amber-400 [&_a]:underline hover:[&_a]:text-amber-300",
        "[&_strong]:font-semibold",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-neutral-600 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-neutral-400",
        // Table styles - scrollable container with proper sizing
        "[&_table]:mb-2 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:rounded-lg [&_table]:border [&_table]:border-neutral-700",
        "[&_thead]:bg-neutral-800/50",
        "[&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-neutral-300",
        "[&_td]:whitespace-nowrap [&_td]:px-3 [&_td]:py-2 [&_td]:text-xs [&_td]:text-neutral-400",
        "[&_tr]:border-b [&_tr]:border-neutral-700/50 [&_tr:last-child]:border-0",
        className
      )}
    >
      <Streamdown parseIncompleteMarkdown={isStreaming}>
        {children}
      </Streamdown>
    </div>
  ),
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
        "flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200",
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

  return (
    <Message from={message.role}>
      <MessageContent from={message.role} isStreaming={isStreaming}>
        {isUser ? (
          <span>{message.content}</span>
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
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-neutral-500 bg-neutral-800/50 rounded border border-neutral-800 hover:text-neutral-400 hover:border-neutral-700 transition-colors cursor-default"
              title={`${trace.type}: ${trace.title}`}
            >
              {trace.title}
            </motion.span>
          ))}
          {message.traces.length > 4 && (
            <span className="text-[10px] text-neutral-600 px-1 py-0.5">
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
              onClick={() => onCopy(message.content)}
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

// Streaming indicator
function StreamingIndicator() {
  return (
    <div className="flex items-center gap-1">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="h-2 w-2 rounded-full bg-amber-400"
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.5, 1, 0.5],
          }}
          transition={{
            duration: 1,
            repeat: Infinity,
            delay: i * 0.2,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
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
