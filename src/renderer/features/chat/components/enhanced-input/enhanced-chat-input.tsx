import { DocumentSources } from "@renderer/features/documents/components/document-sources";
import {
  clearChatComposerDocuments,
  useDocumentCapabilities,
  useDocumentUploads,
  useDocuments,
} from "@renderer/features/documents/lib/use-documents";
import {
  hasExplicitDocumentContext,
  resolveSelectedDocuments,
  useDocumentContext,
} from "@renderer/features/documents/lib/document-state";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowUp02Icon,
  Attachment01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Mic02Icon,
  PlusSignIcon,
  RecordIcon,
  ScanIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  type FormEvent,
  type KeyboardEvent,
  type ClipboardEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { t } from "@renderer/lib/i18n";
import { isWindowsPlatform } from "@renderer/lib/platform";
import { cn } from "@renderer/lib/utils";
import type { RecordingState } from "@shared/types";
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
import {
  getPastedTextLabel,
  MAX_PASTED_TEXT_ATTACHMENTS,
  MAX_PASTED_TEXT_CHARACTERS,
  MAX_TOTAL_PASTED_TEXT_CHARACTERS,
  shouldCollapsePastedText,
  type PastedTextAttachment,
} from "@renderer/features/chat/lib/pasted-text";
import { appendPrefill } from "./append-prefill";
import { QueuedMessages } from "@renderer/features/chat/components/queued-messages";
import type { MessageQueue } from "@renderer/features/chat/hooks/use-message-queue";

let claimedBootText: string | null = null;

const claimBootComposer = (): string | null => {
  if (claimedBootText != null) return claimedBootText;

  const shell = document.getElementById("boot-composer");
  if (!shell) return null;

  const field = shell.querySelector("textarea");
  claimedBootText = field instanceof HTMLTextAreaElement ? field.value : "";
  shell.remove();
  requestAnimationFrame(() => {
    claimedBootText = null;
  });
  return claimedBootText;
};

type ChatStatus = "idle" | "submitted" | "streaming" | "error";

const PASTED_TEXT_ONLY_PROMPT =
  "Use the attached pasted text as my request and context.";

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
  onStopGenerating?: () => void;
  /** Messages sent during a reply wait here instead of stopping it. */
  messageQueue?: MessageQueue;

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
  showFooterHints?: boolean;

  // Placeholder
  placeholder?: string;
  prefillMessage?: string;
  prefillNonce?: number;
  onPrefillApplied?: () => void;
  /** Clears the unsent draft when this identity changes. Does not remount the field. */
  draftKey?: string;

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
  onStopGenerating,
  messageQueue,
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
  showFooterHints = true,
  placeholder,
  prefillMessage,
  prefillNonce = 0,
  onPrefillApplied,
  draftKey,
  onNavigate,
  onAction,
  onClearChat,
  topContent,
  className,
  ...props
}: EnhancedChatInputProps) {
  const [input, setInput] = useState("");
  const [documentPickerOpen, setDocumentPickerOpen] = useState(false);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const documentState = useDocumentContext();
  const documentCapabilities = useDocumentCapabilities();
  const documentUploads = useDocumentUploads();
  const savedDocuments = useDocuments(
    documentState.context.selectedIds.length > 0
  );
  const documentsEnabled = contextType === "home" && showAttachments;
  const documentBlocked =
    documentsEnabled &&
    (documentState.loading ||
      Boolean(documentState.error) ||
      documentUploads.items.some(
        (item) => item.origin === "chat" && item.status !== "ready"
      ) ||
      resolveSelectedDocuments(
        documentState.selected,
        savedDocuments.data
      ).some((doc) => doc.status !== "ready"));
  const [attachments, setAttachments] = useState<File[]>([]);
  const [pastedTexts, setPastedTexts] = useState<PastedTextAttachment[]>([]);
  const [pastedTextError, setPastedTextError] = useState<string | null>(null);
  const [mentionOverlayScroll, setMentionOverlayScroll] = useState({
    top: 0,
    left: 0,
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftKeyRef = useRef(draftKey);
  const bootHandoffDoneRef = useRef(false);
  const bootCursorRef = useRef<string | null>(null);

  useEffect(() => {
    if (draftKeyRef.current === draftKey) return;
    draftKeyRef.current = draftKey;
    setInput("");
    setAttachments([]);
    setPastedTexts([]);
    setPastedTextError(null);
  }, [draftKey]);

  useLayoutEffect(() => {
    if (contextType !== "home" || bootHandoffDoneRef.current) return;
    bootHandoffDoneRef.current = true;

    const bootValue = claimBootComposer();
    if (bootValue == null) return;

    const existing = textareaRef.current?.value ?? "";
    if (bootValue && !existing) {
      bootCursorRef.current = bootValue;
      setInput(bootValue);
      return;
    }

    textareaRef.current?.focus();
  }, [contextType]);

  useLayoutEffect(() => {
    const bootValue = bootCursorRef.current;
    if (!bootValue || input !== bootValue) return;
    bootCursorRef.current = null;
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    const cursor = textarea.value.length;
    textarea.setSelectionRange(cursor, cursor);
  }, [input]);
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

  // A paused meeting is still being recorded: offer Stop, not a new start.
  const isRecording =
    recording?.status === "recording" || recording?.status === "paused";
  const isProcessing =
    recording?.status === "starting" || recording?.status === "stopping";
  const meetingRecordingActive = Boolean(
    recording &&
    recording.status !== "idle" &&
    recording.status !== "processing"
  );

  const status: ChatStatus = isLoading ? "streaming" : "idle";
  const inputBlocked = isLoading && !onStopGenerating;
  const queueing = isLoading && Boolean(messageQueue);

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
    onDismissSpeechError,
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
    disabled: inputBlocked || speechReadOnly,
  });
  const inlineMentionOverlayActive =
    mentionComposer.integrationMentions.length > 0 && !showOverlay;
  const sendableValue = mentionComposer.serializeValue(displayValue);

  useEffect(() => {
    if (!prefillMessage) return;

    setInput((current) => appendPrefill(current, prefillMessage));
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const cursor = textarea.value.length;
      textarea.setSelectionRange(cursor, cursor);
    });

    onPrefillApplied?.();
  }, [prefillMessage, prefillNonce, onPrefillApplied]);

  // Smart placeholder based on context and command mode
  const defaultPlaceholder = useMemo(() => {
    if (isCommandMode) {
      return t("Type a command...");
    }
    return (
      placeholder ||
      (contextType === "meeting"
        ? t("Ask about this meeting...")
        : t("Ask about meetings, tickets, decisions..."))
    );
  }, [placeholder, contextType, isCommandMode]);

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const serializedMessage = mentionComposer.serializeValue(displayValue);
      if (
        (!serializedMessage && pastedTexts.length === 0) ||
        inputBlocked ||
        documentBlocked
      ) {
        return;
      }

      const message = serializedMessage || PASTED_TEXT_ONLY_PROMPT;
      const sendOptions: ChatSendOptions | undefined =
        pastedTexts.length > 0
          ? {
              ...mentionComposer.sendOptions,
              pastedTexts: pastedTexts.map(({ label, text }) => ({
                label,
                text,
              })),
            }
          : mentionComposer.sendOptions;
      const documentContext =
        documentsEnabled && hasExplicitDocumentContext(documentState.context)
          ? documentState.context
          : undefined;
      const attachedDocuments = documentContext
        ? documentState.selected
            .filter(
              (doc) =>
                documentContext.selectedIds.includes(doc.id) &&
                !documentContext.excludedIds.includes(doc.id)
            )
            .map(({ id, name }) => ({ id, name }))
        : [];

      const send = queueing && messageQueue ? messageQueue.enqueue : onSend;
      try {
        send(
          message,
          attachments.length > 0 ? attachments : undefined,
          documentContext
            ? {
                ...sendOptions,
                documentContext,
                ...(attachedDocuments.length ? { attachedDocuments } : {}),
              }
            : sendOptions
        );
        setInput("");
        setAttachments([]);
        setPastedTexts([]);
        setPastedTextError(null);
        mentionComposer.clearMentions();
        if (documentsEnabled) clearChatComposerDocuments();
      } catch (error) {
        console.error("[EnhancedChatInput] Error submitting message:", error);
        // Don't clear input on error so user can retry
      }
    },
    [
      attachments,
      documentBlocked,
      documentsEnabled,
      documentState.context,
      documentState.selected,
      displayValue,
      inputBlocked,
      mentionComposer,
      messageQueue,
      onSend,
      pastedTexts,
      queueing,
    ]
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      if (inputBlocked || speechReadOnly) return;

      const text = event.clipboardData.getData("text/plain");
      if (!shouldCollapsePastedText(text)) return;

      event.preventDefault();
      if (text.length > MAX_PASTED_TEXT_CHARACTERS) {
        setPastedTextError(
          t(
            "Pasted text is larger than the {limit} character limit. Split it into smaller sections.",
            { limit: MAX_PASTED_TEXT_CHARACTERS }
          )
        );
        return;
      }
      if (pastedTexts.length >= MAX_PASTED_TEXT_ATTACHMENTS) {
        setPastedTextError(
          t("You can add up to {count} pasted text sections.", {
            count: MAX_PASTED_TEXT_ATTACHMENTS,
          })
        );
        return;
      }
      const totalCharacters =
        pastedTexts.reduce((total, item) => total + item.text.length, 0) +
        text.length;
      if (totalCharacters > MAX_TOTAL_PASTED_TEXT_CHARACTERS) {
        setPastedTextError(
          t("Pasted text is limited to {limit} characters per message.", {
            limit: MAX_TOTAL_PASTED_TEXT_CHARACTERS,
          })
        );
        return;
      }

      setPastedTextError(null);
      setPastedTexts((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          label: getPastedTextLabel(text),
          text,
        },
      ]);
    },
    [inputBlocked, pastedTexts.length, speechReadOnly]
  );

  const handleRemovePastedText = useCallback((id: string) => {
    setPastedTexts((current) => current.filter((item) => item.id !== id));
    setPastedTextError(null);
  }, []);

  const handleRestorePastedText = useCallback(
    (id: string) => {
      const pastedText = pastedTexts.find((item) => item.id === id);
      if (!pastedText) return;

      const nextInput = input
        ? `${input}\n\n${pastedText.text}`
        : pastedText.text;
      setInput(nextInput);
      setPastedTexts((current) => current.filter((item) => item.id !== id));
      setPastedTextError(null);

      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        textarea.setSelectionRange(nextInput.length, nextInput.length);
        mentionComposer.updateTrigger(nextInput, nextInput.length);
      });
    },
    [input, mentionComposer, pastedTexts]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.nativeEvent.isComposing) return;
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

      // Shift+Enter inserts a newline (default textarea behavior).
      if (e.key === "Enter" && e.shiftKey) {
        return;
      }

      // Enter to submit
      if (e.key === "Enter" && !isCommandMode) {
        e.preventDefault();
        handleSubmit();
        return;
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

      if (documentsEnabled) {
        const docs = files.filter(
          (file) =>
            !file.type.startsWith("image/") && !file.type.startsWith("audio/")
        );
        const other = files.filter(
          (file) =>
            file.type.startsWith("image/") || file.type.startsWith("audio/")
        );
        if (docs.length && documentCapabilities.data)
          void documentUploads.upload(docs, "chat", documentCapabilities.data);
        if (docs.length && !documentCapabilities.data)
          setPastedTextError(
            t("Document uploads are unavailable. Please retry shortly.")
          );
        setAttachments((prev) =>
          [...prev, ...validateFiles(other)].slice(0, 5)
        );
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
      const validFiles = validateFiles(files);
      setAttachments((prev) => [...prev, ...validFiles].slice(0, 5)); // Max 5 files
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [
      validateFiles,
      documentsEnabled,
      documentCapabilities.data,
      documentUploads,
    ]
  );

  // Drag-and-drop handler
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (!showAttachments) return;
      if (documentsEnabled) {
        const docs = acceptedFiles.filter(
          (file) =>
            !file.type.startsWith("image/") && !file.type.startsWith("audio/")
        );
        if (docs.length && documentCapabilities.data)
          void documentUploads.upload(docs, "chat", documentCapabilities.data);
        if (docs.length && !documentCapabilities.data)
          setPastedTextError(
            t("Document uploads are unavailable. Please retry shortly.")
          );
        setAttachments((prev) =>
          [
            ...prev,
            ...validateFiles(
              acceptedFiles.filter(
                (file) =>
                  file.type.startsWith("image/") ||
                  file.type.startsWith("audio/")
              )
            ),
          ].slice(0, 5)
        );
        return;
      }
      const validFiles = validateFiles(acceptedFiles);
      setAttachments((prev) => [...prev, ...validFiles].slice(0, 5)); // Max 5 files
    },
    [
      showAttachments,
      validateFiles,
      documentsEnabled,
      documentCapabilities.data,
      documentUploads,
    ]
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
      "text/*": [".txt", ".md", ".csv"],
      "audio/*": [".mp3", ".wav", ".m4a", ".ogg"],
    },
    onDropRejected: (rejected) =>
      setPastedTextError(
        rejected
          .map(
            (item) =>
              `${item.file.name}: ${item.errors.map((error) => error.message).join(", ")}`
          )
          .join("; ")
      ),
    maxSize: documentCapabilities.data?.maxBytes ?? 10 * 1024 * 1024,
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

  // Grow with the message up to 200px, then scroll.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }, [displayValue]);

  // Focus input on mount
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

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
      {/* Drag overlay */}
      {isDragActive && showAttachments && (
        <div className="absolute inset-0 z-50 flex items-center justify-center rounded-full bg-accent/10 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 text-accent">
            <HugeiconsIcon icon={Attachment01Icon} size={32} weight="fill" />
            <p className="text-sm font-medium">
              {t("Drop files here to attach")}
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={cn(
          "mx-auto",
          contextType === "meeting"
            ? "max-w-[62rem] xl:max-w-[68rem] 2xl:max-w-[74rem]"
            : "max-w-3xl"
        )}
        {...props}
      >
        {topContent}
        {/* Attachments sit above the composer so the input and Record stay compact */}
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
        {documentsEnabled && (
          <DocumentSources
            pickerOpen={documentPickerOpen}
            onPickerOpenChange={setDocumentPickerOpen}
          />
        )}
        {pastedTexts.length > 0 && (
          <div
            className="mb-2 flex flex-wrap gap-2"
            aria-label={t("Pasted text attachments")}
          >
            {pastedTexts.map((pastedText) => (
              <PastedTextPreview
                key={pastedText.id}
                pastedText={pastedText}
                onRemove={() => handleRemovePastedText(pastedText.id)}
                onRestore={() => handleRestorePastedText(pastedText.id)}
              />
            ))}
          </div>
        )}
        {pastedTextError && (
          <p role="alert" className="mb-2 px-1.5 text-xs text-destructive">
            {pastedTextError}
          </p>
        )}
        {messageQueue && (
          <QueuedMessages queue={messageQueue} isReplying={isLoading} />
        )}
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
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
                onKeepGoing={async (command) => {
                  try {
                    await executeCommand(command, ["keep"]);
                  } catch (error) {
                    console.error(
                      "[EnhancedChatInput] Error starting routine:",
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
            {documentsEnabled && attachmentMenuOpen && (
              <div className="absolute bottom-full start-0 z-20 mb-1.5 flex gap-2 rounded-lg border border-border bg-popover p-2 shadow-sm">
                <button
                  type="button"
                  className="rounded-md px-3 py-2 text-xs hover:bg-muted"
                  onClick={() => {
                    setAttachmentMenuOpen(false);
                    handleAttachmentClick();
                  }}
                >
                  {t("Upload files")}
                </button>
                <button
                  type="button"
                  className="rounded-md px-3 py-2 text-xs hover:bg-muted"
                  onClick={() => {
                    setAttachmentMenuOpen(false);
                    setDocumentPickerOpen(true);
                  }}
                >
                  {t("Choose from Documents")}
                </button>
              </div>
            )}
            <motion.div
              className={cn(
                "relative flex min-w-0 flex-col overflow-hidden rounded-[24px] border border-border bg-card shadow-chat",
                "transition-[border-color,box-shadow] duration-150",
                "focus-within:border-chat-border-strong focus-within:ring-[3px] focus-within:ring-accent/14",
                isDragActive && showAttachments && "border-accent/60"
              )}
              transition={{ duration: 0.15 }}
            >
              {/* One row: attach, message, mic or send. Buttons stay on the
              last line while a Shift+Enter message grows. Send stays on the
              right in RTL too; only the text inside runs right to left. */}
              <div className="flex items-end gap-1 p-2 rtl:flex-row-reverse">
                {/* Attachment button */}
                {showAttachments && (
                  <button
                    type="button"
                    onClick={() =>
                      documentsEnabled
                        ? setAttachmentMenuOpen(!attachmentMenuOpen)
                        : handleAttachmentClick()
                    }
                    disabled={inputBlocked || attachments.length >= 5}
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full transition-colors",
                      "text-chat-faint hover:bg-chat-raised hover:text-foreground",
                      "disabled:cursor-not-allowed disabled:opacity-40"
                    )}
                    aria-label={t("Add files or documents")}
                    title={t("Attach file")}
                  >
                    <HugeiconsIcon
                      icon={PlusSignIcon}
                      size={16}
                      weight="regular"
                    />
                  </button>
                )}

                {/* Hidden file input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={
                    documentsEnabled
                      ? [
                          "image/*",
                          "audio/*",
                          ...(documentCapabilities.data?.extensions ?? []),
                        ].join(",")
                      : "image/*,application/pdf,.doc,.docx,.txt,.md,audio/*"
                  }
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {/* Textarea */}
                <div className="relative min-w-0 flex-1 overflow-hidden">
                  <IntegrationMentionInlineOverlay
                    value={displayValue}
                    mentions={mentionComposer.integrationMentions}
                    placeholder={defaultPlaceholder}
                    active={inlineMentionOverlayActive}
                    scrollTop={mentionOverlayScroll.top}
                    scrollLeft={mentionOverlayScroll.left}
                    className="px-1 py-[5px] text-sm leading-[22px]"
                  />
                  <textarea
                    data-chat-composer
                    aria-label={t("Message")}
                    ref={textareaRef}
                    value={displayValue}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setInput(nextValue);
                      mentionComposer.updateTrigger(
                        nextValue,
                        e.target.selectionStart
                      );
                    }}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    onKeyUp={() => mentionComposer.updateTrigger()}
                    onClick={() => mentionComposer.updateTrigger()}
                    onScroll={handleEditorScroll}
                    placeholder={defaultPlaceholder}
                    disabled={inputBlocked}
                    readOnly={speechReadOnly}
                    rows={1}
                    className={cn(
                      "block w-full resize-none bg-transparent px-1 py-[5px] text-sm leading-[22px]",
                      "text-foreground placeholder:text-chat-faint",
                      "focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                      "min-h-8 max-h-[200px] overflow-y-auto transition-colors",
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

                {/* While a reply streams, typed text gets its own send button
                so Stop stays in place. */}
                {status === "streaming" &&
                  onStopGenerating &&
                  !speechReadOnly &&
                  Boolean(sendableValue.trim() || pastedTexts.length > 0) && (
                    <QueueSubmitButton
                      queues={Boolean(messageQueue)}
                      disabled={documentBlocked}
                    />
                  )}

                {/* Action button — mic while dictating; else STT when empty, submit when typed */}
                <InputActionSlot
                  showSubmit={
                    !speechReadOnly &&
                    (Boolean(sendableValue.trim() || pastedTexts.length > 0) ||
                      status !== "idle")
                  }
                  showSpeech={showSpeechInput && isSpeechSupported}
                  submitDisabled={
                    (!sendableValue && pastedTexts.length === 0) ||
                    inputBlocked ||
                    documentBlocked ||
                    speechReadOnly
                  }
                  status={status}
                  onStop={onStopGenerating}
                  speechState={speechState}
                  isSpeechDisabled={isSpeechDisabled}
                  speechDisabledReason={speechDisabledReason}
                  onToggleSpeechInput={onToggleSpeechInput}
                />
              </div>
            </motion.div>
          </div>
          {showRecording && onStartRecording && onStopRecording && (
            <ExternalRecordButton
              isRecording={isRecording}
              isProcessing={isProcessing}
              onToggleRecording={handleRecordingToggle}
            />
          )}
        </div>

        {/* Footer row - floating hints below the input card */}
        {showFooterHints ? (
          <div className="mt-2 flex items-center justify-between gap-4 px-1.5 text-xs text-chat-faint">
            <div className="flex min-w-0 items-center gap-4">
              {showCommands && !isCommandMode && (
                <span className="flex items-center gap-1.5">
                  <kbd className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-[5px] border border-chat-border-strong bg-card px-1 font-sans text-caption leading-none text-muted-foreground">
                    /
                  </kbd>
                  <span>{t("for commands")}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("Shift + Enter for a new line")}</span>
                </span>
              )}
              {isCommandMode && suggestions.length > 0 && (
                <span className="text-muted-foreground">
                  {suggestions.length === 1
                    ? t("1 command available")
                    : t("{count} commands available", {
                        count: suggestions.length,
                      })}
                </span>
              )}
              {showRecording && onStartRecording && !isCommandMode && (
                <span className="flex items-center gap-1.5">
                  <kbd className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-[5px] border border-chat-border-strong bg-card px-1 font-sans text-caption leading-none text-muted-foreground">
                    {isWindowsPlatform() ? "Ctrl" : "⌃"}
                  </kbd>
                  <span>+</span>
                  <kbd className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-[5px] border border-chat-border-strong bg-card px-1 font-sans text-caption leading-none text-muted-foreground">
                    R
                  </kbd>
                  <span>{t("to record")}</span>
                </span>
              )}
            </div>
            <span
              className={cn(
                "min-w-0 truncate text-micro",
                speechState.status === "listening" && "text-accent"
              )}
            >
              {speechState.status === "error" ? (
                <span className="flex min-w-0 items-center gap-2 text-destructive">
                  <span className="min-w-0 truncate">{speechFeedback}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void onToggleSpeechInput();
                    }}
                    className="shrink-0 font-medium underline decoration-destructive/70 underline-offset-2 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    {t("Retry")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onDismissSpeechError();
                    }}
                    className="shrink-0 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                    aria-label={t("Dismiss dictation error")}
                  >
                    {t("Dismiss")}
                  </button>
                </span>
              ) : (
                speechFeedback ||
                (isCommandMode
                  ? t("↑↓ navigate · Enter select · Esc cancel")
                  : "\u00A0")
              )}
            </span>
          </div>
        ) : null}
      </form>
    </div>
  );
}

interface PastedTextPreviewProps {
  pastedText: PastedTextAttachment;
  onRemove: () => void;
  onRestore: () => void;
}

function PastedTextPreview({
  pastedText,
  onRemove,
  onRestore,
}: PastedTextPreviewProps) {
  return (
    <div className="flex min-w-0 max-w-full items-center gap-2.5 rounded-[10px] border border-border bg-chat-inset p-1.5 pe-2 sm:w-[24rem]">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-chat-raised text-muted-foreground">
        <HugeiconsIcon icon={ScanIcon} size={24} weight="regular" />
      </div>
      <div className="min-w-0 flex-1">
        <p
          dir="auto"
          className="truncate text-small font-medium leading-5 text-foreground"
        >
          {pastedText.label}
        </p>
        <button
          type="button"
          onClick={onRestore}
          className="inline-flex items-center gap-1 text-xs leading-4 text-chat-faint transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {t("Show in text field")}
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            size={13}
            weight="regular"
            className="rtl:-scale-x-100"
            aria-hidden="true"
          />
        </button>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-chat-faint transition-colors hover:bg-chat-raised hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        aria-label={t("Remove pasted text: {label}", {
          label: pastedText.label,
        })}
        title={t("Remove pasted text")}
      >
        <HugeiconsIcon
          icon={Cancel01Icon}
          size={16}
          weight="bold"
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

// External record button — sits beside the chat input card
interface ExternalRecordButtonProps {
  isRecording: boolean;
  isProcessing: boolean;
  onToggleRecording: () => void;
}

function ExternalRecordButton({
  isRecording,
  isProcessing,
  onToggleRecording,
}: ExternalRecordButtonProps) {
  if (isProcessing) {
    return (
      <div className="flex h-12 shrink-0 self-center items-center justify-center rounded-full border border-border bg-card px-2.5 shadow-sm">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <motion.button
      data-press="none"
      type="button"
      onClick={onToggleRecording}
      whileTap={{ scale: 0.97 }}
      className={cn(
        "flex h-12 shrink-0 self-center items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-2 shadow-sm transition-colors",
        isRecording
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
      )}
      aria-label={isRecording ? t("Stop recording") : t("Start recording")}
      title={
        isRecording
          ? t("Stop recording")
          : t("Start recording ({shortcut})", {
              shortcut: isWindowsPlatform() ? "Ctrl+R" : "⌃R",
            })
      }
    >
      <HugeiconsIcon
        icon={isRecording ? StopIcon : RecordIcon}
        size={16}
        weight="fill"
        className={isRecording ? "text-destructive" : "text-recording"}
      />
      <span className="text-sm font-medium">
        {isRecording ? t("Stop") : t("Record")}
      </span>
    </motion.button>
  );
}

interface InputActionSlotProps {
  showSubmit: boolean;
  showSpeech: boolean;
  submitDisabled: boolean;
  status: ChatStatus;
  onStop?: () => void;
  speechState: ReturnType<typeof useSpeechDictation>["speechState"];
  isSpeechDisabled: boolean;
  speechDisabledReason?: string;
  onToggleSpeechInput: () => void | Promise<void>;
}

function InputActionSlot({
  showSubmit,
  showSpeech,
  submitDisabled,
  status,
  onStop,
  speechState,
  isSpeechDisabled,
  speechDisabledReason,
  onToggleSpeechInput,
}: InputActionSlotProps) {
  const actionTransition = {
    duration: 0.15,
    ease: [0.23, 1, 0.32, 1] as const,
  };

  // Both buttons are absolutely stacked, so they crossfade in place. No
  // mode="wait": that left the slot empty for ~300ms on the first keystroke.
  return (
    <div className="relative h-8 w-8 shrink-0">
      <AnimatePresence initial={false}>
        {showSubmit ? (
          <motion.div
            key="submit"
            initial={{ opacity: 0, scale: 0.82 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.82 }}
            transition={actionTransition}
            className="absolute inset-0"
          >
            <SubmitButton
              disabled={submitDisabled}
              status={status}
              onStop={onStop}
            />
          </motion.div>
        ) : showSpeech ? (
          <motion.div
            key="speech"
            initial={{ opacity: 0, scale: 0.82 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.82 }}
            transition={actionTransition}
            className="absolute inset-0"
          >
            <SpeechInputButton
              state={speechState}
              disabled={isSpeechDisabled}
              disabledReason={speechDisabledReason}
              onToggle={onToggleSpeechInput}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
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
      data-press="none"
      type="button"
      disabled={disabled}
      onClick={() => {
        void onToggle();
      }}
      whileTap={disabled ? {} : { scale: 0.97 }}
      animate={isError ? { x: [0, -3, 3, -2, 2, 0] } : { scale: amplitude }}
      transition={
        isError ? { duration: 0.28 } : { duration: 0.18, ease: "easeOut" }
      }
      className={cn(
        "relative flex h-8 w-8 items-center justify-center rounded-full transition-colors shrink-0",
        disabled
          ? "cursor-not-allowed text-chat-faint/50"
          : isListening
            ? "bg-accent/12 text-accent"
            : "text-chat-faint hover:bg-chat-raised hover:text-foreground"
      )}
      aria-label={t("Speech to text")}
      title={disabled ? disabledReason : t("Speech to text")}
    >
      <AnimatePresence>
        {isListening && (
          <motion.span
            className="absolute inset-0 rounded-full border border-accent/30"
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
      dir="auto"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden px-1 py-[5px] text-sm leading-[22px]",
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

// Sends typed text while a reply streams. With a queue it waits its turn.
function QueueSubmitButton({
  queues,
  disabled,
}: {
  queues: boolean;
  disabled: boolean;
}) {
  const label = queues ? t("Queue message") : t("Send message");
  return (
    <motion.button
      data-press="none"
      type="submit"
      disabled={disabled}
      initial={{ opacity: 0, scale: 0.82 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      whileTap={disabled ? {} : { scale: 0.97 }}
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-[background-color,opacity]",
        disabled ? "cursor-not-allowed opacity-25" : "hover:bg-foreground/85"
      )}
      aria-label={label}
      title={label}
    >
      <HugeiconsIcon icon={ArrowUp02Icon} size={16} strokeWidth={1.5} />
    </motion.button>
  );
}

// Submit button component
interface SubmitButtonProps {
  disabled: boolean;
  status: ChatStatus;
  onStop?: () => void;
}

function SubmitButton({ disabled, status, onStop }: SubmitButtonProps) {
  if (status === "streaming" && onStop) {
    return (
      <motion.button
        data-press="none"
        type="button"
        onClick={onStop}
        whileTap={{ scale: 0.97 }}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chat-raised text-foreground transition-colors hover:bg-chat-raised/70"
        aria-label={t("Stop generating")}
        title={t("Stop generating")}
      >
        <HugeiconsIcon icon={StopIcon} size={16} weight="fill" />
      </motion.button>
    );
  }

  return (
    <motion.button
      data-press="none"
      type="submit"
      disabled={disabled}
      whileTap={disabled ? {} : { scale: 0.97 }}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,opacity] shrink-0",
        disabled
          ? "cursor-not-allowed bg-foreground text-background opacity-25"
          : "bg-foreground text-background hover:bg-foreground/85"
      )}
      aria-label={t("Send message")}
    >
      <AnimatePresence mode="wait">
        {status === "submitted" || (status === "streaming" && !onStop) ? (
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
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.12, ease: [0.23, 1, 0.32, 1] }}
          >
            <HugeiconsIcon icon={ArrowUp02Icon} size={16} strokeWidth={1.5} />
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
    const oneDecimal = (value: number) => Math.round(value * 10) / 10;
    if (bytes < 1024) return t("{size} B", { size: bytes });
    if (bytes < 1024 * 1024) {
      return t("{size} KB", { size: oneDecimal(bytes / 1024) });
    }
    return t("{size} MB", { size: oneDecimal(bytes / (1024 * 1024)) });
  };

  return (
    <div className="flex h-12 items-center gap-2.5 rounded-[10px] border border-border bg-chat-inset px-1.5 text-xs">
      {isImage && preview ? (
        <img
          src={preview}
          alt={file.name}
          className="h-9 w-9 rounded-lg object-cover"
        />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-chat-raised text-muted-foreground">
          <HugeiconsIcon icon={Attachment01Icon} size={16} weight="regular" />
        </div>
      )}
      <div className="flex flex-col min-w-0">
        <span dir="auto" className="truncate text-small font-medium leading-5">
          {file.name}
        </span>
        <span className="text-xs leading-4 text-chat-faint">
          {formatFileSize(file.size)}
        </span>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="ms-1 grid size-6 place-items-center rounded-md text-chat-faint transition-colors hover:bg-chat-raised hover:text-foreground"
        aria-label={t("Remove attachment")}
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
