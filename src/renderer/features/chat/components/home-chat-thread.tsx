import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowDown01Icon,
  File01Icon,
  Image01Icon,
  ScanIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { memo, useCallback, useMemo } from "react";
import type {
  HomeChatAttachedDocumentDisplayPart,
  HomeChatPastedTextDisplayPart,
  LinearTeamMember,
} from "@shared/types";
import {
  isImageType,
  isPDFType,
  getFileTypeDisplayName,
} from "@renderer/lib/file-utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { serializeBulkRetryPrompt } from "@renderer/features/tasks/lib/linear-task-review";
import { isResolvedReviewArtifact } from "@renderer/features/chat/components/action-tray";
import { getConfirmationReceiptMetadata } from "@renderer/features/chat/lib/chat-confirmation";
import { AssistantGeneration } from "./assistant-generation";
import { LlmFeedback } from "./llm-feedback";
import { IntegrationMentionChipGroup } from "./integration-mentions";
import type {
  BulkRetryRequest,
  ChatMessage,
  ConnectIntegrationOptions,
  ConnectPromptArtifactData,
  MessagePart,
} from "./types";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@renderer/components/ui/attachment";
import { Bubble, BubbleContent } from "@renderer/components/ui/bubble";
import { Message, MessageContent } from "@renderer/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@renderer/components/ui/message-scroller";

export interface HomeChatThreadProps {
  messages: ChatMessage[];
  isLoading: boolean;
  currentUserName: string;
  onSuggestionClick: (question: string) => void;
  onViewMeeting?: (meetingId: string) => void;
  onViewSchedule?: (scheduleId: string) => void;
  teamMembers?: LinearTeamMember[];
  onOpenSettings?: () => void;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: ConnectIntegrationOptions
  ) => Promise<void> | void;
  onSkipConnect?: (
    data: ConnectPromptArtifactData,
    artifactId: string
  ) => Promise<void> | void;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onDisambiguationSelect?: (
    pendingId: string,
    optionId: string
  ) => Promise<void>;
  /** The open chat's id, so its answers can be shared by link. */
  conversationId?: string | null;
}

export function HomeChatThread({
  messages,
  isLoading,
  currentUserName,
  onSuggestionClick,
  onViewMeeting,
  onViewSchedule,
  teamMembers,
  onOpenSettings,
  onConnectIntegration,
  onSkipConnect,
  onConfirmAction,
  onDisambiguationSelect,
  conversationId = null,
}: HomeChatThreadProps) {
  const fallbackConnectIntegration = useCallback(() => {
    onOpenSettings?.();
  }, [onOpenSettings]);

  const handleRetryFailed = useCallback(
    (payload: BulkRetryRequest) => {
      onSuggestionClick(serializeBulkRetryPrompt(payload));
    },
    [onSuggestionClick]
  );

  if (messages.length === 0) {
    return <HomeChatEmptyState onSuggestionClick={onSuggestionClick} />;
  }

  const recentMessages = messages.slice(-100);
  const terminalConfirmationArtifactPendingIds =
    getTerminalConfirmationArtifactPendingIds(recentMessages);
  const visibleMessages = recentMessages.filter((message) => {
    const receiptPendingId = getConfirmationReceiptMetadata(message)?.pendingId;
    if (
      receiptPendingId &&
      terminalConfirmationArtifactPendingIds.has(receiptPendingId)
    ) {
      return false;
    }

    return hasRenderableMessageContent(message);
  });

  return (
    <MessageScrollerProvider autoScroll>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <MessageScroller className="flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent
              aria-busy={isLoading}
              className="mx-auto w-full max-w-[46rem] gap-5 px-4 py-4"
            >
              {visibleMessages.map((message) => (
                <MessageScrollerItem
                  key={message.id}
                  messageId={message.id}
                  scrollAnchor={message.role === "user"}
                >
                  <HomeChatBubble
                    message={message}
                    currentUserName={currentUserName}
                    onViewMeeting={onViewMeeting}
                    onViewSchedule={onViewSchedule}
                    teamMembers={teamMembers}
                    onConnectIntegration={
                      onConnectIntegration ??
                      (onOpenSettings ? fallbackConnectIntegration : undefined)
                    }
                    onSkipConnect={onSkipConnect}
                    onConfirmAction={onConfirmAction}
                    onRetryFailed={handleRetryFailed}
                    onSendFollowUp={onSuggestionClick}
                    onDisambiguationSelect={onDisambiguationSelect}
                    conversationId={conversationId}
                  />
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </div>
    </MessageScrollerProvider>
  );
}

function getTerminalConfirmationArtifactPendingIds(
  messages: ChatMessage[]
): Set<string> {
  const ids = new Set<string>();

  for (const message of messages) {
    for (const artifact of message.artifacts ?? []) {
      if (!isResolvedReviewArtifact(artifact)) {
        continue;
      }

      if (
        !artifact.data ||
        typeof artifact.data !== "object" ||
        Array.isArray(artifact.data)
      ) {
        continue;
      }

      const pendingId = (artifact.data as { pendingId?: unknown }).pendingId;
      if (typeof pendingId === "string" && pendingId.trim().length > 0) {
        ids.add(pendingId);
      }
    }
  }

  return ids;
}

function hasRenderableMessageContent(message: ChatMessage): boolean {
  return Boolean(
    message.role === "user" ||
    message.content ||
    message.error ||
    message.isStreaming ||
    message.parts?.length ||
    message.assistantParts?.length ||
    message.artifacts?.length ||
    message.retrievalSummary
  );
}

function HomeChatEmptyState({
  onSuggestionClick,
}: {
  onSuggestionClick: (question: string) => void;
}) {
  const suggestions = [
    t("What's on my schedule today?"),
    t("Show my recent meetings"),
  ];

  return (
    <div className="flex flex-col items-center justify-center px-6 py-8">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-chat-raised">
        <HugeiconsIcon
          icon={SparklesIcon}
          size={18}
          className="text-muted-foreground"
        />
      </div>
      <h3 className="text-[15px] font-medium leading-[22px] text-foreground">
        {t("How can I help?")}
      </h3>
      <p className="mb-5 mt-1 max-w-sm text-center text-small leading-5 text-muted-foreground">
        {t("Ask me about your schedule, meetings, or anything else.")}
      </p>
      <div className="flex max-w-md flex-wrap justify-center gap-1.5">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="inline-flex h-[30px] items-center rounded-full border border-border px-3 text-small text-muted-foreground outline-none transition-colors hover:border-chat-border-strong hover:bg-chat-inset hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatFileAttachment({
  part,
}: {
  part: Extract<MessagePart, { type: "file" }>;
}) {
  const isImage = isImageType(part.mediaType);
  const isPDF = isPDFType(part.mediaType);

  if (isImage) {
    return (
      <Attachment orientation="vertical" size="sm" className="max-w-[180px]">
        <AttachmentMedia variant="image">
          <img
            src={part.url}
            alt={part.filename ?? t("Image attachment")}
            className="max-h-[180px] object-cover"
          />
        </AttachmentMedia>
        {part.filename ? (
          <AttachmentContent>
            <AttachmentTitle>{part.filename}</AttachmentTitle>
          </AttachmentContent>
        ) : null}
      </Attachment>
    );
  }

  return (
    <Attachment size="sm">
      <AttachmentMedia variant="icon">
        <HugeiconsIcon
          icon={
            isPDF
              ? File01Icon
              : isImageType(part.mediaType)
                ? Image01Icon
                : File01Icon
          }
          size={16}
          weight="fill"
          className={isPDF ? "text-destructive" : "text-muted-foreground"}
        />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>
          {part.filename ?? (isPDF ? t("PDF document") : t("File"))}
        </AttachmentTitle>
        <AttachmentDescription>
          {isPDF ? "PDF" : getFileTypeDisplayName(part.mediaType)}
        </AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  );
}

function SentDocumentAttachment({
  part,
}: {
  part: HomeChatAttachedDocumentDisplayPart;
}) {
  return (
    <Attachment size="sm">
      <AttachmentMedia variant="icon">
        <HugeiconsIcon
          icon={File01Icon}
          size={16}
          weight="fill"
          className="text-muted-foreground"
        />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle dir="auto">{part.name}</AttachmentTitle>
        <AttachmentDescription>{t("Saved to Documents")}</AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  );
}

function SentPastedTextCard({ part }: { part: HomeChatPastedTextDisplayPart }) {
  return (
    <details className="group w-full min-w-[15rem] max-w-[30rem] overflow-hidden rounded-xl border border-border bg-card/70">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-2.5 py-2 outline-none transition-colors hover:bg-chat-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-chat-raised text-muted-foreground">
          <HugeiconsIcon icon={ScanIcon} size={17} weight="regular" />
        </span>
        <span className="min-w-0 flex-1 text-start">
          <span dir="auto" className="block truncate text-xs font-medium">
            {part.label}
          </span>
          <span className="block text-xs leading-4 text-chat-faint">
            {t("Show pasted text")}
          </span>
        </span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={14}
          weight="regular"
          className="shrink-0 text-chat-faint transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-border px-3 py-2.5">
        <pre
          dir="auto"
          className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-5 text-muted-foreground"
        >
          {part.text}
        </pre>
      </div>
    </details>
  );
}

function formatChatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(getIntlLocale(), {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const HomeChatBubble = memo(
  function HomeChatBubble({
    message,
    currentUserName,
    onViewMeeting,
    onViewSchedule,
    teamMembers,
    onConnectIntegration,
    onSkipConnect,
    onConfirmAction,
    onRetryFailed,
    onSendFollowUp,
    onDisambiguationSelect,
    conversationId = null,
  }: {
    message: ChatMessage;
    currentUserName: string;
    onViewMeeting?: (meetingId: string) => void;
    onViewSchedule?: (scheduleId: string) => void;
    teamMembers?: LinearTeamMember[];
    onConnectIntegration?: (
      integrationType: string,
      data?: ConnectPromptArtifactData,
      options?: ConnectIntegrationOptions
    ) => Promise<void> | void;
    onSkipConnect?: (
      data: ConnectPromptArtifactData,
      artifactId: string
    ) => Promise<void> | void;
    onConfirmAction?: (
      pendingId: string,
      confirmed: boolean,
      modifications?: Record<string, unknown>
    ) => Promise<{
      success: boolean;
      result?: Record<string, unknown>;
      error?: string;
    }>;
    onRetryFailed?: (payload: BulkRetryRequest) => void;
    onSendFollowUp?: (message: string) => void;
    onDisambiguationSelect?: (
      pendingId: string,
      optionId: string
    ) => Promise<void>;
    conversationId?: string | null;
  }) {
    const fileParts = useMemo(
      () =>
        message.parts?.filter(
          (part): part is Extract<MessagePart, { type: "file" }> =>
            part.type === "file"
        ) ?? [],
      [message.parts]
    );

    const textContent =
      message.parts?.find(
        (part): part is Extract<MessagePart, { type: "text" }> =>
          part.type === "text"
      )?.text ?? message.content;

    const pastedTextParts = useMemo(
      () =>
        message.displayParts?.filter(
          (part): part is HomeChatPastedTextDisplayPart =>
            part.type === "pasted_text"
        ) ?? [],
      [message.displayParts]
    );
    const documentParts = useMemo(
      () =>
        message.displayParts?.filter(
          (part): part is HomeChatAttachedDocumentDisplayPart =>
            part.type === "attached_document"
        ) ?? [],
      [message.displayParts]
    );

    if (message.role === "user") {
      return (
        <Message align="end" data-chat-role="user">
          <MessageContent>
            <Bubble
              align="end"
              width={pastedTextParts.length > 0 ? "wide" : "default"}
              className="max-w-[min(680px,78%)]"
            >
              {message.integrationMentions &&
              message.integrationMentions.length > 0 ? (
                <IntegrationMentionChipGroup
                  mentions={message.integrationMentions}
                  className="self-start gap-1"
                  chipClassName="h-6 max-w-[190px]"
                />
              ) : null}
              <BubbleContent surface="user" className="self-end">
                <div className="flex flex-col gap-1.5">
                  {fileParts.length > 0 || documentParts.length > 0 ? (
                    <AttachmentGroup className="flex-wrap">
                      {fileParts.map((part, index) => (
                        <ChatFileAttachment
                          key={`${part.url}-${index}`}
                          part={part}
                        />
                      ))}
                      {documentParts.map((part) => (
                        <SentDocumentAttachment
                          key={part.documentId}
                          part={part}
                        />
                      ))}
                    </AttachmentGroup>
                  ) : null}
                  {pastedTextParts.map((part, index) => (
                    <SentPastedTextCard
                      key={`${message.id}-pasted-text-${index}`}
                      part={part}
                    />
                  ))}
                  {textContent ? (
                    <span dir="auto" className="whitespace-pre-wrap">
                      {textContent}
                    </span>
                  ) : null}
                </div>
              </BubbleContent>
            </Bubble>
            <div className="mt-0.5 flex items-center justify-end gap-2 pe-1 text-xs leading-4 text-chat-faint opacity-0 transition-opacity duration-150 ease-out group-hover/message:opacity-100 group-focus-within/message:opacity-100">
              <span>{currentUserName}</span>
              <span className="tabular-nums">
                {formatChatTime(message.timestamp)}
              </span>
            </div>
          </MessageContent>
        </Message>
      );
    }

    const artifactRendererProps = {
      onViewMeeting,
      onViewSchedule,
      teamMembers,
      onConnectIntegration,
      onSkipConnect,
      onConfirmAction,
      onRetryFailed,
      onSendFollowUp,
      onDisambiguationSelect,
    };

    return (
      <Message align="start" data-chat-role="assistant">
        <MessageContent>
          {message.retrievalSummary?.fallback.used ? (
            <span className="inline-flex h-5 items-center rounded-full bg-warning/13 px-2 text-caption font-medium text-warning">
              {t("Fallback used")}
            </span>
          ) : null}
          <AssistantGeneration
            message={message}
            artifactRendererProps={artifactRendererProps}
            shareConversationId={conversationId}
            footer={
              getConfirmationReceiptMetadata(message) ? null : (
                <LlmFeedback traceId={message.traceId ?? message.id} />
              )
            }
          />
        </MessageContent>
      </Message>
    );
  },
  (prev, next) =>
    prev.message === next.message &&
    prev.currentUserName === next.currentUserName &&
    prev.teamMembers === next.teamMembers &&
    prev.onViewMeeting === next.onViewMeeting &&
    prev.onViewSchedule === next.onViewSchedule &&
    prev.onConnectIntegration === next.onConnectIntegration &&
    prev.onSkipConnect === next.onSkipConnect &&
    prev.onConfirmAction === next.onConfirmAction &&
    prev.onRetryFailed === next.onRetryFailed &&
    prev.onSendFollowUp === next.onSendFollowUp &&
    prev.onDisambiguationSelect === next.onDisambiguationSelect &&
    prev.conversationId === next.conversationId
);

HomeChatBubble.displayName = "HomeChatBubble";
