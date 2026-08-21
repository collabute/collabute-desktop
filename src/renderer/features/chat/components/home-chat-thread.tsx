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
  HomeChatPastedTextDisplayPart,
  LinearTeamMember,
  RetrievalSummaryPayload,
} from "@shared/types";
import {
  shouldHideArtifact,
  shouldRenderInlineArtifactWithTrace,
} from "@renderer/features/chat/lib/artifact-filter";
import {
  isImageType,
  isPDFType,
  getFileTypeDisplayName,
} from "@renderer/lib/file-utils";
import { selectChatStatus } from "@renderer/features/chat/lib/chat-status";
import { serializeBulkRetryPrompt } from "@renderer/features/tasks/lib/linear-task-review";
import { ArtifactRenderer } from "@renderer/features/chat/components/artifacts";
import {
  isResolvedReviewArtifact,
  shouldSuppressInlineChatActionArtifact,
} from "@renderer/features/chat/components/action-tray";
import {
  getConfirmationReceiptMetadata,
  getHiddenAssistantTextChunkIds,
} from "@renderer/features/chat/lib/chat-confirmation";
import {
  buildAssistantTimeline,
  lastTextItemId,
} from "@renderer/features/chat/lib/assistant-timeline";
import { LlmFeedback } from "./llm-feedback";
import { IntegrationMentionChipGroup } from "./integration-mentions";
import { MessageResponse } from "./message";
import type {
  Artifact,
  BulkRetryRequest,
  ChatMessage,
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
import {
  Message,
  MessageContent,
  MessageHeader,
} from "@renderer/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@renderer/components/ui/message-scroller";

const CHAT_MARKDOWN_CLASS = "chat-markdown max-w-none space-y-0";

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
    options?: { projectId?: string }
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
  onConfirmAction,
  onDisambiguationSelect,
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
              className="mx-auto w-full max-w-3xl gap-4 px-4 py-4"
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
                    onConfirmAction={onConfirmAction}
                    onRetryFailed={handleRetryFailed}
                    onDisambiguationSelect={onDisambiguationSelect}
                    onSuggestionSelect={onSuggestionClick}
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
    "What's on my schedule today?",
    "Show my recent meetings",
  ];

  return (
    <div className="flex flex-col items-center justify-center px-6 py-8">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/20">
        <HugeiconsIcon
          icon={SparklesIcon}
          size={24}
          weight="fill"
          className="text-accent"
        />
      </div>
      <h3 className="mb-2 text-lg font-medium text-foreground">
        How can I help?
      </h3>
      <p className="mb-6 max-w-sm text-center text-[13px] leading-5 text-muted-foreground">
        Ask me about your schedule, meetings, or anything else.
      </p>
      <div className="flex max-w-md flex-wrap justify-center gap-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="rounded-md bg-muted px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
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
            alt={part.filename ?? "Image attachment"}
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
          className={isPDF ? "text-red-300" : "text-muted-foreground"}
        />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>
          {part.filename ?? (isPDF ? "PDF Document" : "File")}
        </AttachmentTitle>
        <AttachmentDescription>
          {isPDF ? "PDF" : getFileTypeDisplayName(part.mediaType)}
        </AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  );
}

function SentPastedTextCard({ part }: { part: HomeChatPastedTextDisplayPart }) {
  return (
    <details className="group w-full min-w-[15rem] max-w-[30rem] overflow-hidden rounded-xl border border-accent-foreground/15 bg-black/10">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-2.5 py-2 outline-none transition-colors hover:bg-black/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-foreground/40 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/10 text-accent-foreground/80">
          <HugeiconsIcon icon={ScanIcon} size={17} weight="regular" />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-xs font-medium">
            {part.label}
          </span>
          <span className="block text-[10px] text-accent-foreground/65">
            Show pasted text
          </span>
        </span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={14}
          weight="regular"
          className="shrink-0 text-accent-foreground/65 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-accent-foreground/15 bg-black/10 px-3 py-2.5">
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans text-[11px] leading-4 text-accent-foreground/85">
          {part.text}
        </pre>
      </div>
    </details>
  );
}

function StreamingStatusMarker({ message }: { message: ChatMessage }) {
  const status = selectChatStatus({
    traceSteps: message.traceSteps,
    assistantParts: message.assistantParts,
    isStreaming: message.isStreaming,
  });

  if (!status) return null;

  return (
    <Bubble align="start" width="wide">
      <BubbleContent surface="status">
        <span className="shimmer font-medium tracking-[0.005em]">
          {status.label}
        </span>
      </BubbleContent>
    </Bubble>
  );
}

type ConnectPromptRendererProps = Pick<
  Parameters<typeof ArtifactRenderer>[0],
  | "onViewMeeting"
  | "onViewSchedule"
  | "teamMembers"
  | "onConnectIntegration"
  | "onConfirmAction"
  | "onRetryFailed"
  | "onDisambiguationSelect"
>;

function InlineConnectPrompts({
  artifacts,
  hasPrecedingText = true,
  ...rendererProps
}: ConnectPromptRendererProps & {
  artifacts: Artifact[];
  hasPrecedingText?: boolean;
}) {
  if (artifacts.length === 0) return null;

  return (
    <>
      {artifacts.map((artifact) => (
        <ArtifactRenderer
          key={artifact.id}
          artifact={artifact}
          layout="inline"
          hasPrecedingText={hasPrecedingText}
          {...rendererProps}
        />
      ))}
    </>
  );
}

const HomeChatBubble = memo(
  function HomeChatBubble({
    message,
    currentUserName,
    onViewMeeting,
    onViewSchedule,
    teamMembers,
    onConnectIntegration,
    onConfirmAction,
    onRetryFailed,
    onDisambiguationSelect,
    onSuggestionSelect,
  }: {
    message: ChatMessage;
    currentUserName: string;
    onViewMeeting?: (meetingId: string) => void;
    onViewSchedule?: (scheduleId: string) => void;
    teamMembers?: LinearTeamMember[];
    onConnectIntegration?: (
      integrationType: string,
      data?: ConnectPromptArtifactData,
      options?: { projectId?: string }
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
    onDisambiguationSelect?: (
      pendingId: string,
      optionId: string
    ) => Promise<void>;
    onSuggestionSelect?: (text: string) => void;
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

    if (message.role === "user") {
      return (
        <Message align="end">
          <MessageContent>
            <MessageHeader className="justify-end px-0 text-accent/90">
              {currentUserName}
            </MessageHeader>
            <Bubble
              align="end"
              width={pastedTextParts.length > 0 ? "wide" : "default"}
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
                  {fileParts.length > 0 ? (
                    <AttachmentGroup className="flex-wrap">
                      {fileParts.map((part, index) => (
                        <ChatFileAttachment
                          key={`${part.url}-${index}`}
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
                    <span className="whitespace-pre-wrap">{textContent}</span>
                  ) : null}
                </div>
              </BubbleContent>
            </Bubble>
          </MessageContent>
        </Message>
      );
    }

    const visibleArtifacts =
      message.artifacts?.filter((artifact) => {
        if (!shouldRenderInlineArtifactWithTrace(artifact)) {
          return false;
        }

        if (
          shouldSuppressInlineChatActionArtifact({
            type: artifact.type,
            toolName: artifact.toolName,
            status: artifact.status,
            data: artifact.data,
          })
        ) {
          return false;
        }

        if (artifact.status === "complete" && artifact.data) {
          const shouldHide = shouldHideArtifact(
            artifact.toolName,
            artifact.data as { type: string; [key: string]: unknown }
          );
          return !shouldHide;
        }
        return true;
      }) ?? [];

    const connectPromptArtifacts = visibleArtifacts.filter(
      (artifact) => artifact.type === "connect_prompt"
    );
    const timelineArtifacts = visibleArtifacts.filter(
      (artifact) => artifact.type !== "connect_prompt"
    );

    // Text chunks the model wrote to preview/ask for confirmation right after a
    // review-type tool call. Once that artifact resolves (done/cancelled) the
    // resolved card renders inline for the first time at its original,
    // pre-confirmation position — ahead of this now-stale question, which
    // reads as a duplicate confirmation prompt. Hide it once resolved.
    const hiddenTextChunkIds = getHiddenAssistantTextChunkIds(message);

    const timelineItems = buildAssistantTimeline(
      message.assistantParts ?? [],
      timelineArtifacts,
      hiddenTextChunkIds
    );
    const lastTextId = lastTextItemId(timelineItems);

    const artifactRendererProps = {
      onViewMeeting,
      onViewSchedule,
      teamMembers,
      onConnectIntegration,
      onConfirmAction,
      onRetryFailed,
      onDisambiguationSelect,
    };

    return (
      <Message align="start">
        <MessageContent>
          <MessageHeader className="gap-2 px-0">
            <span>Collabute</span>
            {message.retrievalSummary?.fallback.used ? (
              <span className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                Fallback used
              </span>
            ) : null}
          </MessageHeader>

          {message.assistantParts && message.assistantParts.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {message.isStreaming && !message.content ? (
                <StreamingStatusMarker message={message} />
              ) : null}
              {timelineItems.map((item, index) => {
                if (item.kind === "text") {
                  const previous = timelineItems[index - 1];
                  const afterImplement =
                    previous?.kind === "artifact" &&
                    previous.artifact.type === "implementation_preview";
                  return (
                    <Bubble key={item.id} align="start" width="full">
                      <BubbleContent
                        surface={afterImplement ? "caption" : "assistant"}
                      >
                        <MessageResponse
                          className={CHAT_MARKDOWN_CLASS}
                          isStreaming={message.isStreaming}
                          onSuggestionSelect={onSuggestionSelect}
                        >
                          {item.text}
                        </MessageResponse>
                        {item.id === lastTextId ? (
                          <InlineConnectPrompts
                            artifacts={connectPromptArtifacts}
                            {...artifactRendererProps}
                          />
                        ) : null}
                      </BubbleContent>
                    </Bubble>
                  );
                }

                if (item.kind === "retrieval") {
                  return (
                    <RetrievalEvidence
                      key={item.id}
                      summary={message.retrievalSummary}
                    />
                  );
                }

                return (
                  <div key={item.id} className="my-2.5">
                    <ArtifactRenderer
                      artifact={item.artifact}
                      {...artifactRendererProps}
                    />
                  </div>
                );
              })}
              {connectPromptArtifacts.length > 0 && lastTextId === null ? (
                <Bubble align="start" width="full">
                  <BubbleContent surface="assistant">
                    <InlineConnectPrompts
                      artifacts={connectPromptArtifacts}
                      hasPrecedingText={false}
                      {...artifactRendererProps}
                    />
                  </BubbleContent>
                </Bubble>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {message.content ||
              message.isStreaming ||
              connectPromptArtifacts.length > 0 ? (
                <Bubble align="start" width="full">
                  <BubbleContent surface="assistant">
                    {message.content ? (
                      <MessageResponse
                        className={CHAT_MARKDOWN_CLASS}
                        isStreaming={message.isStreaming}
                        onSuggestionSelect={onSuggestionSelect}
                      >
                        {message.content}
                      </MessageResponse>
                    ) : message.isStreaming ? (
                      <StreamingStatusMarker message={message} />
                    ) : null}
                    <InlineConnectPrompts
                      artifacts={connectPromptArtifacts}
                      hasPrecedingText={Boolean(message.content)}
                      {...artifactRendererProps}
                    />
                  </BubbleContent>
                </Bubble>
              ) : null}
              <RetrievalEvidence summary={message.retrievalSummary} />
              {timelineArtifacts.map((artifact) => (
                <div key={artifact.id} className="my-2.5">
                  <ArtifactRenderer
                    artifact={artifact}
                    {...artifactRendererProps}
                  />
                </div>
              ))}
            </div>
          )}

          {message.error ? (
            <p className="mt-2 text-xs text-red-400">{message.error}</p>
          ) : null}

          {!message.isStreaming &&
          !message.error &&
          message.content &&
          !getConfirmationReceiptMetadata(message) ? (
            <LlmFeedback traceId={message.traceId ?? message.id} />
          ) : null}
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
    prev.onConfirmAction === next.onConfirmAction &&
    prev.onRetryFailed === next.onRetryFailed &&
    prev.onDisambiguationSelect === next.onDisambiguationSelect &&
    prev.onSuggestionSelect === next.onSuggestionSelect
);

HomeChatBubble.displayName = "HomeChatBubble";

function RetrievalEvidence({ summary }: { summary?: RetrievalSummaryPayload }) {
  if (!summary) return null;

  const memoryItems = summary.memory.items.slice(0, 3);
  const traces = summary.memory.traces.slice(0, 2);

  return (
    <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-foreground/80">
          Memory used
        </span>
        <span className="text-[10px] text-muted-foreground">
          max {summary.memory.maxScore.toFixed(2)}
        </span>
      </div>
      {memoryItems.length > 0 ? (
        <div className="mt-1.5 space-y-1">
          {memoryItems.map((item) => (
            <div key={item.id} className="text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground/80">
                {item.source}
              </span>{" "}
              ({item.score.toFixed(2)}) {item.text}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-1.5 text-[11px] text-muted-foreground">
          No memory evidence matched.
        </div>
      )}
      {traces.length > 0 ? (
        <div className="mt-2 space-y-1 border-t border-border/40 pt-2">
          {traces.map((trace) => (
            <div
              key={trace.nodeId}
              className="text-[10px] text-muted-foreground"
            >
              <span className="font-medium text-foreground/80">Trace:</span>{" "}
              {trace.relationPath?.join(" -> ") || trace.nodeId} ·{" "}
              {trace.whySelected}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
