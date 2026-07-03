import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  SparklesIcon,
  Edit02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import type { TaskProviderType } from "@shared/types";
import { useTaskListChat } from "@renderer/features/tasks/hooks/use-task-list-chat";
import { cn } from "@renderer/lib/utils";
import { StreamingIndicator } from "@renderer/features/chat/components/streaming-indicator";
import { ChatStatusLine } from "@renderer/features/chat/components/chat-status-line";
import { ArtifactRenderer } from "@renderer/features/chat/components/artifacts/artifact-renderer";
import {
  IntegrationMentionChipGroup,
  IntegrationMentionInlineOverlay,
  IntegrationMentionPicker,
  type ChatSendOptions,
  useIntegrationMentionComposer,
} from "@renderer/features/chat/components/integration-mentions";
import { useConnectedIntegrationMentionOptions } from "@renderer/features/integrations/hooks/use-connected-integration-mentions";
import { useIntegrationConnectAction } from "@renderer/features/integrations/hooks/use-integration-connect-action";
import type { ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";

/* ─── Animation ─────────────────────────────────────────── */

const MOTION = {
  spring: { type: "spring" as const, stiffness: 300, damping: 28 },
  transition: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const },
};

const CHAT_PANE_MAX_HEIGHT = "55vh";

/* ─── Props ─────────────────────────────────────────────── */

interface TasksAiBarProps {
  providerType: TaskProviderType | null;
  onOpenSettings?: () => void;
}

/* ─── Main Component ────────────────────────────────────── */

export const TasksAiBar = memo(function TasksAiBar({
  providerType,
  onOpenSettings,
}: TasksAiBarProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [paneOpen, setPaneOpen] = useState(false);
  const [inputPrefill, setInputPrefill] = useState<string | null>(null);
  const integrationMentionOptions = useConnectedIntegrationMentionOptions();

  const {
    messages,
    isLoading,
    sendMessage,
    confirmAction,
    stopGenerating,
    clearMessages,
  } = useTaskListChat({
    providerType,
    enabled: true,
  });
  const { connect: runIntegrationConnect } = useIntegrationConnectAction({
    onOpenSettings,
  });

  const handleSend = useCallback(
    (text: string, options?: ChatSendOptions) => {
      if (!text.trim()) return;
      // Auto-expand pane on first message
      setPaneOpen(true);
      void sendMessage(text, options);
    },
    [sendMessage]
  );

  const handleConnectIntegration = useCallback(
    async (integrationType: string, data?: ConnectPromptArtifactData) => {
      setPaneOpen(true);
      await runIntegrationConnect({
        provider: integrationType,
        data,
        resume: data?.resume?.message
          ? () =>
              sendMessage(data.resume!.message, {
                providerContext: data.resume!.providerContext,
              })
          : undefined,
      });
    },
    [runIntegrationConnect, sendMessage]
  );

  const handleClose = useCallback(() => {
    setPaneOpen(false);
  }, []);

  const handleClear = useCallback(() => {
    clearMessages();
    setPaneOpen(false);
  }, [clearMessages]);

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

  // Auto-expand when streaming starts
  useEffect(() => {
    if (isLoading && !paneOpen) {
      setPaneOpen(true);
    }
  }, [isLoading, paneOpen]);

  // Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && paneOpen) {
        e.preventDefault();
        setPaneOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [paneOpen]);

  const hasChat = messages.length > 0;
  const containerRef = useRef<HTMLDivElement>(null);

  // Click outside to close pane
  useEffect(() => {
    if (!paneOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setPaneOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [paneOpen]);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pb-4">
      <div
        ref={containerRef}
        className="pointer-events-auto w-full max-w-3xl overflow-hidden rounded-lg border border-border bg-card shadow-lg"
      >
        {/* ── Chat pane (accordion — expands upward) ──────── */}
        <AnimatePresence initial={false}>
          {paneOpen && hasChat && (
            <motion.div
              initial={
                shouldReduceMotion
                  ? { height: 0, opacity: 0 }
                  : { height: 0, opacity: 0 }
              }
              animate={{ height: "auto", opacity: 1 }}
              exit={
                shouldReduceMotion
                  ? { height: 0, opacity: 0 }
                  : { height: 0, opacity: 0 }
              }
              transition={MOTION.spring}
              className="overflow-hidden"
              style={{ maxHeight: CHAT_PANE_MAX_HEIGHT }}
            >
              {/* Pane header */}
              <button
                type="button"
                onClick={handleClose}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <HugeiconsIcon
                      icon={SparklesIcon}
                      size={12}
                      weight="fill"
                    />
                  </span>
                  <span className="text-sm font-medium text-foreground/70">
                    AI Chat
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span
                    role="button"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClear();
                    }}
                    title="New chat"
                  >
                    <HugeiconsIcon icon={Edit02Icon} size={13} />
                  </span>
                  <span className="flex h-6 w-6 items-center justify-center text-muted-foreground">
                    <HugeiconsIcon icon={ArrowDown01Icon} size={13} />
                  </span>
                </div>
              </button>

              {/* Messages */}
              <div
                ref={chatScrollRef}
                className="overflow-y-auto px-4 pb-3"
                style={{ maxHeight: `calc(${CHAT_PANE_MAX_HEIGHT} - 44px)` }}
              >
                <div className="space-y-4">
                  {messages.map((msg) => {
                    if (msg.role === "user") {
                      return (
                        <motion.div
                          key={msg.id}
                          initial={
                            shouldReduceMotion
                              ? { opacity: 1 }
                              : { opacity: 0, y: 6 }
                          }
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
                            <p className="text-base text-foreground">
                              {msg.content}
                            </p>
                          </div>
                        </motion.div>
                      );
                    }

                    const isStreaming = msg.isStreaming ?? false;
                    const text = buildAssistantText(msg.assistantParts);

                    return (
                      <motion.div
                        key={msg.id}
                        initial={
                          shouldReduceMotion
                            ? { opacity: 1 }
                            : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        transition={MOTION.transition}
                        className="space-y-1"
                      >
                        {text ? (
                          <div
                            className={cn(
                              "prose prose-base prose-invert max-w-none text-base leading-relaxed text-foreground/90",
                              "[&_pre]:bg-transparent [&_pre]:border-0 [&_pre]:shadow-none [&_pre]:p-0 [&_pre]:m-0 [&_pre]:rounded-none",
                              "[&_[data-code-block-wrapper]]:bg-transparent [&_[data-code-block-wrapper]]:border-0 [&_[data-code-block-wrapper]]:shadow-none [&_[data-code-block-wrapper]]:p-0 [&_[data-code-block-wrapper]]:rounded-none",
                              "[&_figure]:bg-transparent [&_figure]:border-0 [&_figure]:shadow-none [&_figure]:p-0 [&_figure]:m-0 [&_figure]:rounded-none",
                              "[&_.code-block]:bg-transparent [&_.code-block]:border-0 [&_.code-block]:shadow-none [&_.code-block]:p-0 [&_.code-block]:rounded-none"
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
                        {msg.artifacts?.map((artifact) => (
                          <ArtifactRenderer
                            key={artifact.id}
                            artifact={artifact}
                            onConfirmAction={confirmAction}
                            onConnectIntegration={handleConnectIntegration}
                          />
                        ))}
                        {msg.error && (
                          <p className="text-sm text-destructive">
                            {msg.error}
                          </p>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Input bar (always visible) ─────────────────── */}
        <div className="px-3 py-2.5">
          {/* Quick actions — shown when no conversation */}
          {!hasChat && !paneOpen && (
            <div className="flex items-center gap-1.5 pb-2">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.prompt}
                  type="button"
                  onClick={() => handleSend(action.prompt)}
                  disabled={isLoading}
                  className={cn(
                    "rounded-full border border-border/40 bg-transparent px-2.5 py-1 text-xs text-muted-foreground",
                    "transition-colors hover:border-border hover:bg-muted/30 hover:text-foreground",
                    "disabled:cursor-not-allowed disabled:opacity-40"
                  )}
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}

          {/* Collapsed re-expand hint */}
          {hasChat && !paneOpen && (
            <div className="flex items-center justify-between pb-2">
              <button
                type="button"
                onClick={() => setPaneOpen(true)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={ArrowUp01Icon} size={12} />
                Continue chat
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                New chat
              </button>
            </div>
          )}

          <ChatInput
            onSubmit={handleSend}
            onStop={stopGenerating}
            isLoading={isLoading}
            placeholder="Ask AI about your tasks…"
            onFocus={hasChat && !paneOpen ? () => setPaneOpen(true) : undefined}
            prefill={inputPrefill}
            onPrefillConsumed={() => setInputPrefill(null)}
            integrationMentionOptions={integrationMentionOptions}
          />
        </div>
      </div>
    </div>
  );
});

/* ─── Quick Actions ─────────────────────────────────────── */

const QUICK_ACTIONS = [
  {
    label: "Summarize queue",
    prompt: "Summarize my current task queue and priorities",
  },
  {
    label: "What's overdue?",
    prompt: "What tasks are overdue or at risk?",
  },
  {
    label: "Spot blockers",
    prompt: "Identify blockers or risks in my current task queue",
  },
];

/* ─── Chat Input ────────────────────────────────────────── */

function ChatInput({
  onSubmit,
  onStop,
  isLoading,
  disabled,
  placeholder,
  onFocus,
  prefill,
  onPrefillConsumed,
  integrationMentionOptions,
}: {
  onSubmit: (text: string, options?: ChatSendOptions) => void;
  onStop?: () => void;
  isLoading: boolean;
  disabled?: boolean;
  placeholder: string;
  onFocus?: () => void;
  prefill?: string | null;
  onPrefillConsumed?: () => void;
  integrationMentionOptions: ReturnType<
    typeof useConnectedIntegrationMentionOptions
  >;
}) {
  const [value, setValue] = useState("");
  const [mentionOverlayScroll, setMentionOverlayScroll] = useState({
    top: 0,
    left: 0,
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mentionComposer = useIntegrationMentionComposer({
    value,
    setValue,
    textareaRef,
    options: integrationMentionOptions,
    disabled: isLoading || disabled,
  });

  // Apply prefill
  useEffect(() => {
    if (prefill != null) {
      setValue(prefill);
      onPrefillConsumed?.();
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.selectionStart = el.selectionEnd = el.value.length;
        }
      });
    }
  }, [prefill, onPrefillConsumed]);

  // Auto-resize
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  const submit = () => {
    const message = mentionComposer.serializeValue(value);
    if (message && !isLoading && !disabled) {
      onSubmit(message, mentionComposer.sendOptions);
      setValue("");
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

  const hasContent = mentionComposer.serializeValue(value).length > 0;
  const inlineMentionOverlayActive =
    mentionComposer.integrationMentions.length > 0;
  const [focused, setFocused] = useState(false);

  return (
    <div
      className={cn(
        "relative flex flex-col gap-1 px-2 py-1",
        focused && "ai-glow-border"
      )}
    >
      <IntegrationMentionPicker
        options={mentionComposer.filteredOptions}
        selectedIndex={mentionComposer.selectedIndex}
        onSelect={mentionComposer.selectMention}
        onHover={mentionComposer.setSelectedIndex}
      />
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <IntegrationMentionInlineOverlay
            value={value}
            mentions={mentionComposer.integrationMentions}
            placeholder={placeholder}
            active={inlineMentionOverlayActive}
            scrollTop={mentionOverlayScroll.top}
            scrollLeft={mentionOverlayScroll.left}
            className="px-1 py-1 text-base leading-relaxed"
          />
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              mentionComposer.updateTrigger(
                e.target.value,
                e.target.selectionStart
              );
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
            onFocus={() => {
              setFocused(true);
              onFocus?.();
            }}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            disabled={isLoading || disabled}
            rows={1}
            className={cn(
              "flex-1 w-full resize-none bg-transparent px-1 py-1 text-base leading-relaxed",
              "text-foreground placeholder:text-muted-foreground/50",
              "focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              "min-h-[28px] max-h-[120px]",
              inlineMentionOverlayActive &&
                "text-transparent placeholder:text-transparent caret-foreground selection:bg-accent/30"
            )}
          />
        </div>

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
              disabled={isLoading || disabled}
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
              <svg
                width={10}
                height={10}
                viewBox="0 0 10 10"
                fill="currentColor"
              >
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
