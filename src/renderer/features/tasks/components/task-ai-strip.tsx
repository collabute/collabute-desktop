import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowUp01Icon,
  Attachment01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ExternalTask, TaskProviderType } from "@shared/types";
import { useTaskInsight } from "@renderer/features/tasks/hooks/use-task-insight";
import { useTaskChat } from "@renderer/features/tasks/hooks/use-task-chat";
import { cn } from "@renderer/lib/utils";
import { StreamingIndicator } from "@renderer/features/chat/components/streaming-indicator";
import { ChatStatusLine } from "@renderer/features/chat/components/chat-status-line";
import {
  IntegrationMentionChipGroup,
  IntegrationMentionInlineOverlay,
  IntegrationMentionPicker,
  type ChatSendOptions,
  useIntegrationMentionComposer,
} from "@renderer/features/chat/components/integration-mentions";
import { useConnectedIntegrationMentionOptions } from "@renderer/features/integrations/hooks/use-connected-integration-mentions";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";

/* ─────────────────────────────────────────────────────────
 * ANIMATION
 * ───────────────────────────────────────────────────────── */

const MOTION = {
  transition: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const },
  spring: { type: "spring" as const, stiffness: 340, damping: 30 },
  chipStagger: 0.04,
};

interface TaskAIStripProps {
  taskId: string;
  providerType: TaskProviderType;
  task: ExternalTask;
}

/**
 * AI chat panel for the task detail page.
 * Takes up 50 % of the page width as a right-side panel.
 */
export const TaskAIStrip = memo(function TaskAIStrip({
  taskId,
  providerType,
}: TaskAIStripProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const integrationMentionOptions = useConnectedIntegrationMentionOptions();

  const {
    data: insight,
    isLoading: insightLoading,
    error: insightError,
  } = useTaskInsight({ taskId, providerType });

  const {
    messages,
    isLoading: chatLoading,
    sendMessage,
    stopGenerating,
  } = useTaskChat({ taskId, providerType });

  const handleSend = useCallback(
    (text: string, options?: ChatSendOptions) => {
      if (text.trim()) void sendMessage(text, options);
    },
    [sendMessage]
  );

  // Auto-scroll on new messages
  const prevCountRef = useRef(0);
  useEffect(() => {
    if (messages.length > prevCountRef.current && chatScrollRef.current) {
      chatScrollRef.current.scrollTo({
        top: chatScrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  const hasInsight = insight && insight.insight;
  const hasSuggestions = insight?.suggestions && insight.suggestions.length > 0;
  const hasChat = messages.length > 0;

  return (
    <motion.aside
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={MOTION.spring}
      className="flex min-h-0 w-1/2 shrink-0 flex-col border-l border-border/50"
    >
      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-4 py-3">
        <SparkleIconStyled />
        <span className="text-sm font-medium text-foreground">
          AI Assistant
        </span>
      </div>

      {/* ── Scrollable body ────────────────────────────────── */}
      <div
        ref={chatScrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-4"
      >
        {/* Loading state */}
        {insightLoading && !hasChat && (
          <div className="flex items-center gap-2.5 py-3">
            <span className="text-sm text-muted-foreground animate-pulse">
              Analysing this task…
            </span>
          </div>
        )}

        {/* Insight banner */}
        {hasInsight && (
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={MOTION.transition}
            className="rounded-lg bg-primary/5 border border-primary/10 px-3 py-2.5 mb-3"
          >
            <p className="text-sm leading-relaxed text-foreground/85">
              {insight.insight}
            </p>
          </motion.div>
        )}

        {/* Chat messages */}
        {hasChat && (
          <div className="space-y-4 pb-4">
            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <motion.div
                    key={msg.id}
                    initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={MOTION.transition}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary/10 px-3.5 py-2">
                      {msg.integrationMentions && (
                        <IntegrationMentionChipGroup
                          mentions={msg.integrationMentions}
                          className="mb-1 justify-end"
                        />
                      )}
                      <p className="text-sm text-foreground">{msg.content}</p>
                    </div>
                  </motion.div>
                );
              }

              const isStreaming = msg.isStreaming ?? false;
              const text = buildAssistantText(msg.assistantParts);

              return (
                <motion.div
                  key={msg.id}
                  initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={MOTION.transition}
                  className="space-y-1"
                >
                  {text ? (
                    <div
                      className={cn(
                        "prose prose-sm prose-invert max-w-none text-sm leading-relaxed text-foreground/90",
                        // Flatten all nested code-block boxes from Streamdown/code plugin
                        "[&_pre]:bg-transparent [&_pre]:border-0 [&_pre]:shadow-none [&_pre]:p-0 [&_pre]:m-0 [&_pre]:rounded-none",
                        "[&_[data-code-block-wrapper]]:bg-transparent [&_[data-code-block-wrapper]]:border-0 [&_[data-code-block-wrapper]]:shadow-none [&_[data-code-block-wrapper]]:p-0 [&_[data-code-block-wrapper]]:rounded-none",
                        "[&_figure]:bg-transparent [&_figure]:border-0 [&_figure]:shadow-none [&_figure]:p-0 [&_figure]:m-0 [&_figure]:rounded-none",
                        "[&_.code-block]:bg-transparent [&_.code-block]:border-0 [&_.code-block]:shadow-none [&_.code-block]:p-0 [&_.code-block]:rounded-none",
                      )}
                    >
                      <Streamdown
                        mode={isStreaming ? "streaming" : "static"}
                        plugins={{ code }}
                        linkSafety={STREAMDOWN_LINK_SAFETY}
                      >
                        {text}
                      </Streamdown>
                      {isStreaming && (
                        <StreamingIndicator className="mt-1.5" />
                      )}
                    </div>
                  ) : isStreaming ? (
                    <ChatStatusLine
                      traceSteps={msg.traceSteps}
                      assistantParts={msg.assistantParts}
                      isStreaming={isStreaming}
                      className="py-2"
                    />
                  ) : null}
                  {msg.error && (
                    <p className="text-xs text-destructive">{msg.error}</p>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Empty state */}
        {!insightLoading && !insightError && !hasInsight && !hasChat && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <SparkleIconStyled className="mb-3 h-8 w-8 rounded-xl [&>svg]:h-4 [&>svg]:w-4" />
            <p className="text-sm font-medium text-foreground/70 mb-1">
              Ask anything about this task
            </p>
            <p className="text-xs text-muted-foreground/60 max-w-[220px]">
              Get help breaking it down, drafting updates, or finding related context.
            </p>
          </div>
        )}
      </div>

      {/* ── Floating input island ──────────────────────────── */}
      <div className="shrink-0 p-3">
        {/* Suggestion chips — directly above the input */}
        {hasSuggestions && !hasChat && (
          <div className="flex flex-wrap gap-1.5 pb-2">
            {insight.suggestions.map((suggestion, i) => (
              <motion.button
                key={suggestion.prompt}
                type="button"
                initial={
                  shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...MOTION.transition,
                  delay: shouldReduceMotion ? 0 : i * MOTION.chipStagger,
                }}
                onClick={() => handleSend(suggestion.prompt)}
                disabled={chatLoading}
                className={cn(
                  "rounded-full border border-border/50 bg-background/80 px-3 py-1 text-xs text-muted-foreground",
                  "transition-colors hover:border-border hover:bg-muted/50 hover:text-foreground",
                  "disabled:cursor-wait disabled:opacity-50"
                )}
              >
                {suggestion.label}
              </motion.button>
            ))}
          </div>
        )}

        <TaskChatInput
          onSubmit={handleSend}
          onStop={stopGenerating}
          isLoading={chatLoading}
          placeholder="Ask about this task…"
          integrationMentionOptions={integrationMentionOptions}
        />
      </div>
    </motion.aside>
  );
});

/* ─── Sub-components ─────────────────────────────────────── */

function SparkleIconStyled({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-5 w-5 items-center justify-center rounded-md bg-primary/10 text-primary",
        className
      )}
    >
      <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
    </span>
  );
}

/**
 * Floating island input — matches the home page EnhancedChatInput style.
 * Rounded card with attachment button, auto-resizing textarea, and send button.
 */
function TaskChatInput({
  onSubmit,
  onStop,
  isLoading,
  placeholder,
  integrationMentionOptions,
}: {
  onSubmit: (text: string, options?: ChatSendOptions) => void;
  onStop?: () => void;
  isLoading: boolean;
  placeholder: string;
  integrationMentionOptions: ReturnType<typeof useConnectedIntegrationMentionOptions>;
}) {
  const [value, setValue] = useState("");
  const [mentionOverlayScroll, setMentionOverlayScroll] = useState({
    top: 0,
    left: 0,
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const mentionComposer = useIntegrationMentionComposer({
    value,
    setValue,
    textareaRef,
    options: integrationMentionOptions,
    disabled: isLoading,
  });

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const submit = () => {
    const message = mentionComposer.serializeValue(value);
    if (message && !isLoading) {
      onSubmit(message, mentionComposer.sendOptions);
      setValue("");
      setAttachments([]);
      mentionComposer.clearMentions();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionComposer.handleMentionKeyDown(e)) {
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAttachments((prev) => [...prev, ...files].slice(0, 5));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const hasContent = mentionComposer.serializeValue(value).length > 0;
  const inlineMentionOverlayActive =
    mentionComposer.integrationMentions.length > 0;

  return (
    <div className="relative flex flex-col rounded-lg border border-border bg-card shadow-sm">
      <IntegrationMentionPicker
        options={mentionComposer.filteredOptions}
        selectedIndex={mentionComposer.selectedIndex}
        onSelect={mentionComposer.selectMention}
        onHover={mentionComposer.setSelectedIndex}
      />
      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3 pt-2.5">
          {attachments.map((file, i) => (
            <div
              key={`${file.name}-${i}`}
              className="flex items-center gap-1.5 rounded-md bg-muted/50 px-2 py-1 text-xs text-muted-foreground"
            >
              <span className="max-w-[120px] truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => handleRemoveAttachment(i)}
                className="text-muted-foreground/60 hover:text-foreground transition-colors"
                aria-label={`Remove ${file.name}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {/* Main input row */}
      <div className="flex items-center gap-2 px-3 py-2.5">
        {/* Attachment button */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isLoading || attachments.length >= 5}
          className={cn(
            "p-1.5 rounded-md transition-colors shrink-0",
            "text-muted-foreground hover:text-foreground hover:bg-muted/50",
            "disabled:opacity-40 disabled:cursor-not-allowed"
          )}
          aria-label="Attach file"
          title="Attach file"
        >
          <HugeiconsIcon icon={Attachment01Icon} size={18} weight="regular" />
        </button>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,application/pdf,.doc,.docx,.txt,.md"
          onChange={handleFileSelect}
          className="hidden"
        />

        {/* Textarea */}
        <div className="relative flex-1">
          <IntegrationMentionInlineOverlay
            value={value}
            mentions={mentionComposer.integrationMentions}
            placeholder={placeholder}
            active={inlineMentionOverlayActive}
            scrollTop={mentionOverlayScroll.top}
            scrollLeft={mentionOverlayScroll.left}
            className="px-1 py-1 text-sm leading-relaxed"
          />
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              mentionComposer.updateTrigger(e.target.value, e.target.selectionStart);
            }}
            onKeyDown={handleKeyDown}
            onKeyUp={() => mentionComposer.updateTrigger()}
            onClick={() => mentionComposer.updateTrigger()}
            onScroll={() => {
              const el = textareaRef.current;
              setMentionOverlayScroll({
                top: el?.scrollTop ?? 0,
                left: el?.scrollLeft ?? 0,
              });
            }}
            placeholder={placeholder}
            disabled={isLoading}
            rows={1}
            className={cn(
              "flex-1 w-full resize-none bg-transparent px-1 py-1 text-sm leading-relaxed",
              "text-foreground placeholder:text-muted-foreground",
              "focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              "min-h-[36px] max-h-[200px]",
              inlineMentionOverlayActive &&
                "text-transparent placeholder:text-transparent caret-foreground selection:bg-accent/30"
            )}
          />
        </div>

        {/* Send button */}
        <AnimatePresence mode="wait">
          {hasContent ? (
            <motion.button
              key="send"
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.12 }}
              onClick={submit}
              disabled={isLoading}
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                "bg-primary text-primary-foreground",
                "transition-colors hover:bg-primary/90",
                "disabled:opacity-50 disabled:cursor-not-allowed"
              )}
              aria-label="Send message"
            >
              <HugeiconsIcon icon={ArrowUp01Icon} size={14} />
            </motion.button>
          ) : isLoading ? (
            <motion.button
              key="stop"
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.12 }}
              onClick={onStop}
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                "bg-destructive/10 text-destructive",
                "transition-colors hover:bg-destructive/20"
              )}
              aria-label="Stop generating"
            >
              <svg width={10} height={10} viewBox="0 0 10 10" fill="currentColor">
                <rect width={10} height={10} rx={1.5} />
              </svg>
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ─── Helpers ────────────────────────────────────────────── */

function buildAssistantText(
  parts?: Array<{ type: string; text?: string }>
): string {
  if (!parts) return "";
  return parts
    .filter((p) => p.type === "text_chunk" && p.text)
    .map((p) => p.text)
    .join("");
}
