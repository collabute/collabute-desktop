import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Attachment01Icon,
  Cancel01Icon,
  Mic02Icon,
  RecordIcon,
  SentIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  type FormEvent,
  type KeyboardEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { cn } from "@renderer/lib/utils";
import type { RecordingState } from "@shared/types";
import { TranscriptPopover } from "@renderer/features/chat/components/transcript-popover";
import {
  useCommandPalette,
  type Command,
  type CommandContext,
} from "@renderer/hooks/use-command-palette";
import { useCommandExecutor } from "@renderer/features/chat/hooks/use-command-executor";
import { useSpeechDictation } from "@renderer/features/chat/hooks/use-speech-dictation";
import { useConnectedIntegrationMentionOptions } from "@renderer/features/integrations/hooks/use-connected-integration-mentions";
import { CommandPalette } from "./command-palette";
import {
  trackRecordingAction,
  trackShortcutUsage,
} from "@renderer/lib/analytics/helpers";
import type { SpeechDraftState } from "./speech-dictation-state";
import {
  IntegrationMentionInlineOverlay,
  IntegrationMentionPicker,
  type ChatSendOptions,
  useIntegrationMentionComposer,
} from "@renderer/features/chat/components/integration-mentions";

type ChatStatus = "idle" | "submitted" | "streaming" | "error";

export interface EnhancedChatInputProps extends Omit<
  HTMLAttributes<HTMLFormElement>,
  "onSubmit"
> {
  // Core
  onSend: (
    message: string,
    attachments?: File[],
    options?: ChatSendOptions
  ) => void;
  isLoading: boolean;

  // Recording (simplified - no mic selector)
  recording?: RecordingState | null;
  onStartRecording?: () => void; // No deviceId parameter - uses default/system mic
  onStopRecording?: () => void;

  // Context
  meetingId?: string | null;
  contextType?: "home" | "meeting";

  // Features
  showSuggestions?: boolean;
  showCommands?: boolean;
  suppressCommandPalette?: boolean;
  showAttachments?: boolean;
  showRecording?: boolean;
  showSpeechInput?: boolean;
  hideRecordingIndicator?: boolean;

  // Placeholder
  placeholder?: string;
  prefillMessage?: string;
  prefillNonce?: number;
  onPrefillApplied?: () => void;

  // Command execution callbacks
  onNavigate?: (path: string, params?: Record<string, string>) => void;
  onAction?: (action: string, payload: unknown) => void;
  onClearChat?: () => void;
  topContent?: ReactNode;
}

export function EnhancedChatInput({
  recording,
  isLoading,
  onSend,
  onStartRecording,
  onStopRecording,
  meetingId,
  contextType = "home",
  showSuggestions: _showSuggestions = true,
  showCommands = true,
  suppressCommandPalette = false,
  showAttachments = true,
  showRecording = true,
  showSpeechInput = true,
  hideRecordingIndicator = false,
  placeholder,
  prefillMessage,
  prefillNonce = 0,
  onPrefillApplied,
  onNavigate,
  onAction,
  onClearChat,
  topContent,
  className,
  ...props
}: EnhancedChatInputProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [mentionOverlayScroll, setMentionOverlayScroll] = useState({
    top: 0,
    left: 0,
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const transcriptButtonRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const integrationMentionOptions = useConnectedIntegrationMentionOptions();

  // Command context
  const commandContext: CommandContext = useMemo(
    () => ({
      contextType,
      meetingId: meetingId || null,
    }),
    [contextType, meetingId]
  );

  // Command executor
  const { executeCommand: executeCommandAction } = useCommandExecutor({
    onSendMessage: onSend,
    onNavigate,
    onAction,
    onStartRecording,
    onClearChat,
  });

  // Command palette integration
  const handleCommandExecute = useCallback(
    async (command: Command, args: string[], context: CommandContext) => {
      try {
        await executeCommandAction(command, args, context);
        setInput("");
      } catch (error) {
        console.error("[EnhancedChatInput] Command execution error:", error);
        // Fallback: send as message
        const message = `/${command.name}${args.length > 0 ? ` ${args.join(" ")}` : ""}`;
        onSend(message);
        setInput("");
      }
    },
    [executeCommandAction, onSend]
  );

  const {
    isCommandMode,
    currentCommand: _currentCommand,
    suggestions,
    selectedIndex,
    setSelectedIndex,
    selectNext,
    selectPrevious,
    executeCommand,
    parseCommand,
    context: _paletteContext,
  } = useCommandPalette(input, commandContext, handleCommandExecute);

  const isRecording = recording?.status === "recording";
  const isProcessing =
    recording?.status === "starting" || recording?.status === "stopping";
  const audioLevel = recording?.audioLevel ?? 0;
  const meetingRecordingActive = Boolean(
    recording &&
    recording.status !== "idle" &&
    recording.status !== "processing"
  );

  const status: ChatStatus = isLoading ? "streaming" : "idle";

  const {
    isSpeechSupported,
    speechState,
    displayValue,
    draftState,
    overlayRef,
    readOnly: speechReadOnly,
    showOverlay,
    isSpeechDisabled,
    speechDisabledReason,
    speechFeedback,
    onToggleSpeechInput,
    onSyncOverlayScroll,
  } = useSpeechDictation({
    input,
    setInput,
    textareaRef,
    meetingRecordingActive,
  });

  const mentionComposer = useIntegrationMentionComposer({
    value: input,
    setValue: setInput,
    textareaRef,
    options: integrationMentionOptions,
    disabled: isLoading || speechReadOnly,
  });
  const inlineMentionOverlayActive =
    mentionComposer.integrationMentions.length > 0 && !showOverlay;
  const sendableValue = mentionComposer.serializeValue(displayValue);

  useEffect(() => {
    const nextPrefill = prefillMessage?.trim();
    if (!nextPrefill) return;

    setInput(nextPrefill);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const cursor = nextPrefill.length;
      textarea.setSelectionRange(cursor, cursor);
    });

    onPrefillApplied?.();
  }, [prefillMessage, prefillNonce, onPrefillApplied]);

  // Smart placeholder based on context and command mode
  const defaultPlaceholder = useMemo(() => {
    if (isCommandMode) {
      return "Type a command...";
    }
    return (
      placeholder ||
      (contextType === "meeting"
        ? "Ask about this meeting..."
        : "Ask about meetings, tickets, decisions...")
    );
  }, [placeholder, contextType, isCommandMode]);

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const message = mentionComposer.serializeValue(displayValue);
      if (!message || isLoading) return;

      try {
        onSend(
          message,
          attachments.length > 0 ? attachments : undefined,
          mentionComposer.sendOptions
        );
        setInput("");
        setAttachments([]);
        mentionComposer.clearMentions();
      } catch (error) {
        console.error("[EnhancedChatInput] Error submitting message:", error);
        // Don't clear input on error so user can retry
      }
    },
    [attachments, displayValue, isLoading, mentionComposer, onSend]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      // Command palette navigation
      if (mentionComposer.handleMentionKeyDown(e)) {
        return;
      }

      if (isCommandMode && showCommands) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          selectNext();
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          selectPrevious();
          return;
        }
        if (e.key === "Enter" && !e.shiftKey && suggestions.length > 0) {
          e.preventDefault();
          const selectedCommand = suggestions[selectedIndex];
          if (selectedCommand) {
            const { args } = parseCommand(input);
            executeCommand(selectedCommand, args).catch((error: unknown) => {
              console.error(
                "[EnhancedChatInput] Error executing command:",
                error
              );
              setInput("");
            });
          }
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setInput("");
          return;
        }
      }

      // Ctrl + R to toggle recording
      if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        if (showRecording && onStartRecording && onStopRecording) {
          if (isRecording) {
            // Track hotkey stop
            trackShortcutUsage("USED_STOP_RECORDING", {
              feature: "recording",
              shortcut: "ctrl+r",
              contextType,
              meetingId: meetingId ?? undefined,
            });
            trackRecordingAction("STOPPED_MANUAL", {
              trigger: "hotkey",
            });
            onStopRecording();
          } else if (!isProcessing) {
            // Track hotkey start
            trackShortcutUsage("USED_START_RECORDING", {
              feature: "recording",
              shortcut: "ctrl+r",
              contextType,
              meetingId: meetingId ?? undefined,
            });
            trackRecordingAction("STARTED_FROM_HOTKEY", {
              trigger: "hotkey",
            });
            onStartRecording();
          }
        }
        return;
      }

      if (speechReadOnly) {
        if (e.key === "Escape") {
          e.preventDefault();
          void onToggleSpeechInput();
        }
        return;
      }

      // Enter to submit (Shift+Enter for new line)
      if (e.key === "Enter" && !e.shiftKey && !isCommandMode) {
        e.preventDefault();
        handleSubmit();
        return;
      }

      // Esc to close transcript popover
      if (e.key === "Escape" && isTranscriptOpen) {
        setIsTranscriptOpen(false);
      }
    },
    [
      isCommandMode,
      showCommands,
      suggestions,
      selectedIndex,
      selectNext,
      selectPrevious,
      executeCommand,
      parseCommand,
      input,
      handleSubmit,
      isRecording,
      isProcessing,
      showRecording,
      onStartRecording,
      onStopRecording,
      contextType,
      meetingId,
      mentionComposer,
      speechReadOnly,
      onToggleSpeechInput,
      isTranscriptOpen,
    ]
  );

  const handleRecordingToggle = useCallback(() => {
    if (isProcessing || !onStartRecording || !onStopRecording) return;
    if (isRecording) {
      trackRecordingAction("STOPPED_MANUAL", {
        trigger: "button_click",
      });
      onStopRecording();
    } else {
      trackRecordingAction("STARTED_FROM_FLOAT_BUTTON", {
        trigger: "button_click",
      });
      onStartRecording(); // No deviceId - uses system default
    }
  }, [isRecording, isProcessing, onStartRecording, onStopRecording]);

  // File validation helper
  const validateFiles = useCallback((files: File[]): File[] => {
    const validFiles: File[] = [];
    const maxSize = 10 * 1024 * 1024; // 10MB
    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
      "text/markdown",
      "audio/mpeg",
      "audio/wav",
      "audio/mp4",
    ];

    files.forEach((file) => {
      if (file.size > maxSize) {
        console.warn(`File ${file.name} exceeds 10MB limit`);
        return;
      }
      if (!allowedTypes.includes(file.type)) {
        console.warn(`File type ${file.type} not supported`);
        return;
      }
      validFiles.push(file);
    });

    return validFiles;
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;

      const validFiles = validateFiles(files);
      setAttachments((prev) => [...prev, ...validFiles].slice(0, 5)); // Max 5 files
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [validateFiles]
  );

  // Drag-and-drop handler
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (!showAttachments) return;
      const validFiles = validateFiles(acceptedFiles);
      setAttachments((prev) => [...prev, ...validFiles].slice(0, 5)); // Max 5 files
    },
    [showAttachments, validateFiles]
  );

  const {
    getRootProps,
    getInputProps: _getDropzoneInputProps,
    isDragActive,
  } = useDropzone({
    onDrop,
    noClick: true, // Don't trigger file dialog on click
    accept: {
      "image/*": [".png", ".jpeg", ".jpg", ".gif", ".webp"],
      "application/pdf": [".pdf"],
      "application/msword": [".doc"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        [".docx"],
      "text/*": [".txt", ".md"],
      "audio/*": [".mp3", ".wav", ".m4a", ".ogg"],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  const handleRemoveAttachment = useCallback((index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleAttachmentClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleEditorScroll = useCallback(() => {
    const textarea = textareaRef.current;
    setMentionOverlayScroll({
      top: textarea?.scrollTop ?? 0,
      left: textarea?.scrollLeft ?? 0,
    });
    onSyncOverlayScroll();
  }, [onSyncOverlayScroll]);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  }, [displayValue]);

  // Focus input on mount
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  // Close transcript popover when recording stops
  useEffect(() => {
    if (!isRecording) {
      setIsTranscriptOpen(false);
    }
  }, [isRecording]);

  return (
    <div
      {...(showAttachments ? getRootProps() : {})}
      className={cn(
        "relative bg-background p-4",
        isDragActive &&
          showAttachments &&
          "ring-2 ring-accent ring-offset-2 ring-offset-background",
        className
      )}
    >
      {/* Transcript Popover */}
      {contextType === "meeting" && (
        <TranscriptPopover
          isOpen={isTranscriptOpen}
          onClose={() => setIsTranscriptOpen(false)}
          anchorRef={transcriptButtonRef}
        />
      )}

      {/* Drag overlay */}
      {isDragActive && showAttachments && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-accent/10 backdrop-blur-sm rounded-lg">
          <div className="flex flex-col items-center gap-2 text-accent">
            <HugeiconsIcon icon={Attachment01Icon} size={32} weight="fill" />
            <p className="text-sm font-medium">Drop files here to attach</p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        data-tour={contextType === "home" ? "ask-collabute-chat" : undefined}
        className={cn(
          "mx-auto",
          contextType === "meeting"
            ? "max-w-[62rem] xl:max-w-[68rem] 2xl:max-w-[74rem]"
            : "max-w-3xl"
        )}
        {...props}
      >
        {topContent}
        {/* Attachment previews */}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {attachments.map((file, index) => (
              <AttachmentPreview
                key={index}
                file={file}
                onRemove={() => handleRemoveAttachment(index)}
              />
            ))}
          </div>
        )}
        <motion.div
          className={cn(
            "relative flex flex-col rounded-xl border border-border bg-card shadow-sm",
            "transition-[border-color,box-shadow] duration-150",
            "focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/15",
            isDragActive && showAttachments && "border-accent/60"
          )}
          transition={{ duration: 0.15 }}
        >
          {/* Command Palette - positioned above input */}
          {showCommands && isCommandMode && !suppressCommandPalette && (
            <CommandPalette
              isOpen={isCommandMode}
              suggestions={suggestions}
              selectedIndex={selectedIndex}
              input={displayValue}
              context={commandContext}
              onSelect={async (command) => {
                try {
                  const { args } = parseCommand(input);
                  await executeCommand(command, args);
                } catch (error) {
                  console.error(
                    "[EnhancedChatInput] Error selecting command:",
                    error
                  );
                  setInput("");
                }
              }}
              onClose={() => setInput("")}
              onHover={setSelectedIndex}
            />
          )}
          {mentionComposer.trigger && !isCommandMode && (
            <IntegrationMentionPicker
              options={mentionComposer.filteredOptions}
              selectedIndex={mentionComposer.selectedIndex}
              onSelect={mentionComposer.selectMention}
              onHover={mentionComposer.setSelectedIndex}
            />
          )}
          {/* Main input row */}
          <div className="flex items-center gap-2 px-3 py-2.5">
            {/* Attachment button */}
            {showAttachments && (
              <button
                type="button"
                onClick={handleAttachmentClick}
                disabled={isLoading || attachments.length >= 5}
                className={cn(
                  "p-1.5 rounded-md transition-colors shrink-0",
                  "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                  "disabled:opacity-40 disabled:cursor-not-allowed"
                )}
                aria-label="Attach file"
                title="Attach file"
              >
                <HugeiconsIcon
                  icon={Attachment01Icon}
                  size={18}
                  weight="regular"
                />
              </button>
            )}

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.doc,.docx,.txt,.md,audio/*"
              onChange={handleFileSelect}
              className="hidden"
            />

            {/* Textarea */}
            <div className="relative flex-1">
              <IntegrationMentionInlineOverlay
                value={displayValue}
                mentions={mentionComposer.integrationMentions}
                placeholder={defaultPlaceholder}
                active={inlineMentionOverlayActive}
                scrollTop={mentionOverlayScroll.top}
                scrollLeft={mentionOverlayScroll.left}
                className="px-2 py-1.5 text-sm leading-relaxed"
              />
              <textarea
                ref={textareaRef}
                value={displayValue}
                onChange={(e) => {
                  setInput(e.target.value);
                  mentionComposer.updateTrigger(
                    e.target.value,
                    e.target.selectionStart
                  );
                }}
                onKeyDown={handleKeyDown}
                onKeyUp={() => mentionComposer.updateTrigger()}
                onClick={() => mentionComposer.updateTrigger()}
                onScroll={handleEditorScroll}
                placeholder={defaultPlaceholder}
                disabled={isLoading}
                readOnly={speechReadOnly}
                rows={1}
                className={cn(
                  "flex-1 w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-relaxed",
                  "text-foreground placeholder:text-muted-foreground",
                  "focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                  "transition-colors min-h-[36px] max-h-[200px]",
                  inlineMentionOverlayActive &&
                    "text-transparent placeholder:text-transparent caret-foreground selection:bg-accent/30",
                  showOverlay &&
                    "text-transparent placeholder:text-transparent caret-transparent selection:bg-transparent",
                  speechReadOnly && "cursor-default"
                )}
              />
              {showOverlay && (
                <DictationOverlay
                  overlayRef={overlayRef}
                  draftState={draftState}
                  placeholder={defaultPlaceholder}
                />
              )}
            </div>

            {/* Action buttons container */}
            <div className="flex items-center gap-1 shrink-0">
              {showSpeechInput && isSpeechSupported && (
                <SpeechInputButton
                  state={speechState}
                  disabled={isSpeechDisabled}
                  disabledReason={speechDisabledReason}
                  onToggle={onToggleSpeechInput}
                />
              )}

              {/* Recording button (simplified - no mic selector) */}
              {showRecording && onStartRecording && onStopRecording && (
                <RecordingButton
                  isRecording={isRecording}
                  isProcessing={isProcessing}
                  audioLevel={audioLevel}
                  onToggleRecording={handleRecordingToggle}
                  onToggleTranscript={
                    contextType === "meeting" && !hideRecordingIndicator
                      ? () => setIsTranscriptOpen((prev) => !prev)
                      : undefined
                  }
                  transcriptButtonRef={transcriptButtonRef}
                  hideIndicator={hideRecordingIndicator}
                />
              )}

              {/* Submit button */}
              <SubmitButton
                disabled={!sendableValue || isLoading || speechReadOnly}
                status={status}
              />
            </div>
          </div>

          {/* Footer row - improved spacing */}
          <div className="flex items-center justify-between gap-4 border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
            <div className="flex min-w-0 items-center gap-4">
              {showCommands && !isCommandMode && (
                <span className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted/60 rounded text-[10px] font-medium">
                    /
                  </kbd>
                  <span>for commands</span>
                </span>
              )}
              {isCommandMode && suggestions.length > 0 && (
                <span className="text-muted-foreground">
                  {suggestions.length} command
                  {suggestions.length !== 1 ? "s" : ""} available
                </span>
              )}
              {showRecording && onStartRecording && !isCommandMode && (
                <span className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted/60 rounded text-[10px] font-medium">
                    ⌃
                  </kbd>
                  <span>+</span>
                  <kbd className="px-1.5 py-0.5 bg-muted/60 rounded text-[10px] font-medium">
                    R
                  </kbd>
                  <span>to record</span>
                </span>
              )}
            </div>
            <span
              className={cn(
                "min-w-0 truncate text-[10px]",
                speechState.status === "error" && "text-destructive",
                speechState.status === "listening" && "text-accent"
              )}
            >
              {speechFeedback ||
                (isCommandMode
                  ? "↑↓ navigate • Enter select • Esc cancel"
                  : "\u00A0")}
            </span>
          </div>
        </motion.div>
      </form>
    </div>
  );
}

// Recording button component (simplified)
interface RecordingButtonProps {
  isRecording: boolean;
  isProcessing: boolean;
  audioLevel: number;
  onToggleRecording: () => void;
  onToggleTranscript?: () => void;
  transcriptButtonRef: React.RefObject<HTMLButtonElement>;
  hideIndicator?: boolean;
}

function RecordingButton({
  isRecording,
  isProcessing,
  audioLevel: _audioLevel,
  onToggleRecording,
  onToggleTranscript,
  transcriptButtonRef,
  hideIndicator = false,
}: RecordingButtonProps) {
  if (isProcessing) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex h-8 items-center gap-2 rounded-[var(--radius)] px-3 text-sm font-medium text-muted-foreground"
      >
        <LoadingSpinner />
      </motion.div>
    );
  }

  if (!isRecording) {
    return (
      <motion.button
        type="button"
        onClick={onToggleRecording}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/50 hover:text-destructive transition-colors shrink-0"
        aria-label="Start recording"
        title="Start recording (⌘R)"
      >
        <HugeiconsIcon icon={RecordIcon} size={18} weight="fill" />
      </motion.button>
    );
  }

  // Recording state: show pulsing record icon (clickable for transcript if available) + stop button
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex items-center gap-1 shrink-0"
    >
      {/* Recording indicator - pulsing red icon, hidden when transcript is already inline */}
      {!hideIndicator &&
        (onToggleTranscript ? (
          <motion.button
            ref={transcriptButtonRef}
            type="button"
            onClick={onToggleTranscript}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            animate={{
              boxShadow: [
                "0 0 0px rgba(239, 68, 68, 0)",
                "0 0 8px rgba(239, 68, 68, 0.5)",
                "0 0 0px rgba(239, 68, 68, 0)",
              ],
            }}
            transition={{
              boxShadow: {
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut",
              },
            }}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors"
            aria-label="Show live transcript"
            title="Show live transcript (click to view)"
          >
            <HugeiconsIcon icon={RecordIcon} size={16} weight="fill" />
          </motion.button>
        ) : (
          <motion.div
            animate={{
              boxShadow: [
                "0 0 0px rgba(239, 68, 68, 0)",
                "0 0 8px rgba(239, 68, 68, 0.5)",
                "0 0 0px rgba(239, 68, 68, 0)",
              ],
            }}
            transition={{
              boxShadow: {
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut",
              },
            }}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-destructive/20 text-destructive"
            title="Recording"
          >
            <HugeiconsIcon icon={RecordIcon} size={16} weight="fill" />
          </motion.div>
        ))}

      {/* Stop button */}
      <motion.button
        type="button"
        onClick={onToggleRecording}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="flex h-8 w-8 items-center justify-center rounded-md bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors"
        aria-label="Stop recording"
        title="Stop recording"
      >
        <HugeiconsIcon icon={StopIcon} size={14} weight="fill" />
      </motion.button>
    </motion.div>
  );
}

interface SpeechInputButtonProps {
  state: ReturnType<typeof useSpeechDictation>["speechState"];
  disabled: boolean;
  disabledReason?: string;
  onToggle: () => void | Promise<void>;
}

function SpeechInputButton({
  state,
  disabled,
  disabledReason,
  onToggle,
}: SpeechInputButtonProps) {
  const isListening =
    state.status === "connecting" ||
    state.status === "listening" ||
    state.status === "finalizing";
  const isError = state.status === "error";
  const amplitude = 1 + state.audioLevel * 0.12;

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={() => {
        void onToggle();
      }}
      whileHover={disabled ? {} : { scale: 1.05 }}
      whileTap={disabled ? {} : { scale: 0.95 }}
      animate={isError ? { x: [0, -3, 3, -2, 2, 0] } : { scale: amplitude }}
      transition={
        isError ? { duration: 0.28 } : { duration: 0.18, ease: "easeOut" }
      }
      className={cn(
        "relative flex h-8 w-8 items-center justify-center rounded-md transition-colors shrink-0",
        disabled
          ? "cursor-not-allowed text-muted-foreground/50"
          : isListening
            ? "bg-accent/15 text-accent"
            : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
      )}
      aria-label="Speech to text"
      title={disabled ? disabledReason : "Speech to text"}
    >
      <AnimatePresence>
        {isListening && (
          <motion.span
            className="absolute inset-0 rounded-md border border-accent/30"
            initial={{ opacity: 0.3, scale: 0.9 }}
            animate={{ opacity: [0.25, 0.7, 0.25], scale: [0.9, 1.12, 0.9] }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
      </AnimatePresence>
      <motion.span
        animate={
          isListening
            ? { y: [0, -1.5, 0], opacity: [0.7, 1, 0.7] }
            : { y: 0, opacity: 1 }
        }
        transition={{ duration: 0.8, repeat: isListening ? Infinity : 0 }}
        className="relative z-10"
      >
        {state.status === "finalizing" ? (
          <HugeiconsIcon icon={StopIcon} size={16} weight="fill" />
        ) : (
          <HugeiconsIcon
            icon={Mic02Icon}
            size={18}
            weight={isListening ? "fill" : "regular"}
          />
        )}
      </motion.span>
    </motion.button>
  );
}

interface DictationOverlayProps {
  overlayRef: React.RefObject<HTMLDivElement>;
  draftState: SpeechDraftState | null;
  placeholder: string;
}

function DictationOverlay({
  overlayRef,
  draftState,
  placeholder,
}: DictationOverlayProps) {
  const beforeText = draftState?.baseBefore ?? "";
  const finalText = draftState?.finalText ?? "";
  const interimText = draftState?.interimText ?? "";
  const afterText = draftState?.baseAfter ?? "";
  const hasText = Boolean(beforeText || finalText || interimText || afterText);

  return (
    <div
      ref={overlayRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden px-2 py-1.5 text-sm leading-relaxed",
        "whitespace-pre-wrap break-words text-foreground"
      )}
    >
      {!hasText ? (
        <motion.span
          initial={{ opacity: 0.45 }}
          animate={{ opacity: [0.45, 0.7, 0.45] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }}
          className="text-muted-foreground"
        >
          {placeholder}
        </motion.span>
      ) : (
        <>
          <span>{beforeText}</span>
          <motion.span
            key={`speech-final-${draftState?.animationKey ?? 0}`}
            initial={{ backgroundColor: "rgba(245, 158, 11, 0.28)" }}
            animate={{ backgroundColor: "rgba(245, 158, 11, 0)" }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="rounded-sm"
          >
            {finalText}
          </motion.span>
          <motion.span
            key={`speech-interim-${interimText}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 0.72, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="text-accent"
          >
            {interimText}
          </motion.span>
          <span>{afterText}</span>
        </>
      )}
    </div>
  );
}

// Submit button component
interface SubmitButtonProps {
  disabled: boolean;
  status: ChatStatus;
}

function SubmitButton({ disabled, status }: SubmitButtonProps) {
  return (
    <motion.button
      type="submit"
      disabled={disabled}
      whileHover={disabled ? {} : { scale: 1.1 }}
      whileTap={disabled ? {} : { scale: 0.9 }}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-md transition-colors shrink-0",
        disabled
          ? "cursor-not-allowed text-muted-foreground"
          : "bg-primary text-primary-foreground hover:bg-primary/90"
      )}
      aria-label="Send message"
    >
      <AnimatePresence mode="wait">
        {status === "streaming" || status === "submitted" ? (
          <motion.div
            key="spinner"
            initial={{ rotate: 0 }}
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          >
            <LoadingSpinner />
          </motion.div>
        ) : (
          <motion.div
            key="send"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={{ duration: 0.15 }}
          >
            <HugeiconsIcon icon={SentIcon} size={16} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

// Attachment preview component
interface AttachmentPreviewProps {
  file: File;
  onRemove: () => void;
}

function AttachmentPreview({ file, onRemove }: AttachmentPreviewProps) {
  const isImage = file.type.startsWith("image/");
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (isImage) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [file, isImage]);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex items-center gap-2 rounded-[var(--radius)] border border-border bg-muted/50 px-2 py-1.5 text-xs">
      {isImage && preview ? (
        <img
          src={preview}
          alt={file.name}
          className="h-8 w-8 rounded object-cover"
        />
      ) : (
        <div className="flex h-8 w-8 items-center justify-center rounded bg-muted">
          <HugeiconsIcon icon={Attachment01Icon} size={16} weight="regular" />
        </div>
      )}
      <div className="flex flex-col min-w-0">
        <span className="truncate font-medium">{file.name}</span>
        <span className="text-muted-foreground">
          {formatFileSize(file.size)}
        </span>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="ml-1 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        aria-label="Remove attachment"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} weight="bold" />
      </button>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
  );
}
