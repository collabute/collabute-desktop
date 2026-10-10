import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Copy01Icon } from "@hugeicons/core-free-icons";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { RetrievalSummaryPayload } from "@shared/types";
import { filterVisibleArtifacts } from "@renderer/features/chat/lib/artifact-filter";
import { getHiddenAssistantTextChunkIds } from "@renderer/features/chat/lib/chat-confirmation";
import { cn } from "@renderer/lib/utils";
import {
  buildAssistantTimeline,
  type AssistantTimelineItem,
} from "@renderer/features/chat/lib/assistant-timeline";
import { buildToolWorkGroup } from "@renderer/features/chat/lib/tool-work-group";
import { stripConnectNudgeCopy } from "@renderer/features/chat/lib/connect-prompt-continue";
import { ArtifactRenderer } from "./artifacts";
import { MessageResponse } from "./message";
import { ThinkingPanel } from "./thinking-panel";
import { ToolWorkRow } from "./tool-work-row";
import type { Artifact, AssistantMessagePart, ChatMessage } from "./types";

export const CHAT_MARKDOWN_CLASS =
  "chat-markdown max-w-none space-y-0 text-[14px] leading-[22px] tracking-[-0.25px] text-foreground";

type ArtifactRendererProps = Pick<
  Parameters<typeof ArtifactRenderer>[0],
  | "onViewMeeting"
  | "onViewSchedule"
  | "teamMembers"
  | "onConnectIntegration"
  | "onSkipConnect"
  | "onConfirmAction"
  | "onRetryFailed"
  | "onDisambiguationSelect"
  | "onSuggestionApprove"
  | "onSuggestionModify"
  | "onSuggestionReject"
>;

export type AssistantGenerationMessage = Pick<
  ChatMessage,
  | "id"
  | "content"
  | "isStreaming"
  | "followUpSuggestions"
  | "retrievalSummary"
  | "error"
  | "assistantParts"
  | "artifacts"
  | "reasoning"
  | "reasoningStartedAt"
  | "reasoningUpdatedAt"
> & {
  timestamp?: number;
};

export function ThinkingShimmer({ children }: { children: string }) {
  return (
    <div
      className="thinking-shimmer inline-flex px-1.5 py-1 text-[14px] leading-5 tracking-[-0.25px]"
      role="status"
      aria-live="polite"
    >
      {children}
    </div>
  );
}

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

function formatChatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function collectVisibleText(
  items: AssistantTimelineItem[],
  fallbackText?: string
): string {
  const fromItems = items
    .filter(
      (item): item is Extract<AssistantTimelineItem, { kind: "text" }> =>
        item.kind === "text"
    )
    .map((item) => item.text)
    .join("\n\n");
  return fromItems || fallbackText || "";
}

function buildFallbackItems(
  message: AssistantGenerationMessage,
  timelineArtifacts: Artifact[]
): AssistantTimelineItem[] {
  return [
    ...(message.retrievalSummary
      ? [{ kind: "retrieval" as const, id: `${message.id}-retrieval` }]
      : []),
    ...timelineArtifacts.map((artifact) => ({
      kind: "artifact" as const,
      id: artifact.id,
      artifact,
    })),
  ];
}

export function AssistantGeneration({
  message,
  artifactRendererProps,
  footer,
}: {
  message: AssistantGenerationMessage;
  artifactRendererProps: ArtifactRendererProps;
  footer?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const copiedResetRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedResetRef.current !== null) {
        window.clearTimeout(copiedResetRef.current);
      }
    },
    []
  );

  const { timelineItems, toolGroup, fallbackText, hasConnectCard } =
    useMemo(() => {
      const visibleArtifacts = filterVisibleArtifacts(message.artifacts);
      const parts: AssistantMessagePart[] = message.assistantParts ?? [];
      const hasParts = parts.length > 0;
      const rawItems = hasParts
        ? buildAssistantTimeline(
            parts,
            visibleArtifacts,
            getHiddenAssistantTextChunkIds(message)
          )
        : buildFallbackItems(message, visibleArtifacts);
      const connectPromptData = visibleArtifacts
        .filter((artifact) => artifact.type === "connect_prompt")
        .map((artifact) => artifact.data)
        .filter(
          (
            data
          ): data is NonNullable<Artifact["data"]> & {
            message?: string;
          } => Boolean(data && typeof data === "object")
        );
      const connectCopyPrompts = connectPromptData.map((data) => ({
        message: typeof data.message === "string" ? data.message : "",
      }));
      const timelineItems =
        connectPromptData.length > 0
          ? rawItems.flatMap<AssistantTimelineItem>((item) => {
              if (item.kind !== "text") return [item];
              const text = stripConnectNudgeCopy(item.text, connectCopyPrompts);
              return text ? [{ ...item, text }] : [];
            })
          : rawItems;

      return {
        timelineItems,
        toolGroup: buildToolWorkGroup(
          parts,
          visibleArtifacts,
          message.artifacts ?? [],
          `group-${message.id}`
        ),
        fallbackText: hasParts
          ? undefined
          : connectPromptData.length > 0
            ? stripConnectNudgeCopy(message.content, connectCopyPrompts) ||
              undefined
            : message.content,
        hasConnectCard: visibleArtifacts.some(
          (artifact) => artifact.type === "connect_prompt"
        ),
      };
    }, [message]);

  const hasText = timelineItems.some((item) => item.kind === "text");
  const visibleText = collectVisibleText(timelineItems, fallbackText);
  const reasoning = message.reasoning?.trim() ? message.reasoning : "";
  const thinkingActive =
    Boolean(message.isStreaming) &&
    Boolean(reasoning) &&
    !hasText &&
    !fallbackText &&
    !hasConnectCard;
  const showThinking =
    Boolean(message.isStreaming) &&
    !reasoning &&
    !hasText &&
    !fallbackText &&
    !toolGroup &&
    !hasConnectCard;
  const showActions =
    !message.isStreaming && !message.error && Boolean(visibleText);

  const handleCopy = useCallback(async () => {
    if (!visibleText) return;
    try {
      await navigator.clipboard.writeText(visibleText);
      setCopied(true);
      if (copiedResetRef.current !== null) {
        window.clearTimeout(copiedResetRef.current);
      }
      copiedResetRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedResetRef.current = null;
      }, 1500);
    } catch {
      setCopied(false);
    }
  }, [visibleText]);

  return (
    <div className={cn("min-w-0 w-full", hasConnectCard ? "space-y-6" : "space-y-2")}>
      {showThinking ? <ThinkingShimmer>Thinking</ThinkingShimmer> : null}
      {reasoning ? (
        <ThinkingPanel
          reasoning={reasoning}
          active={thinkingActive}
          durationMs={
            (message.reasoningUpdatedAt ?? 0) - (message.reasoningStartedAt ?? 0)
          }
        />
      ) : null}

      <div
        className={cn(
          "group/agentMessage relative",
          hasConnectCard ? "space-y-6" : "space-y-1.5"
        )}
      >
        {timelineItems.map((item) => {
          if (item.kind === "text") {
            return (
              <div
                key={item.id}
                className="text-[14px] leading-[22px] tracking-[-0.25px] text-foreground"
              >
                <MessageResponse
                  className={CHAT_MARKDOWN_CLASS}
                  isStreaming={message.isStreaming}
                  showCaret={false}
                >
                  {item.text}
                </MessageResponse>
              </div>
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
            <div
              key={item.id}
              className={
                item.artifact.type === "connect_prompt" ? undefined : "my-1"
              }
            >
              <ArtifactRenderer
                artifact={item.artifact}
                {...artifactRendererProps}
              />
            </div>
          );
        })}

        {!hasText && fallbackText ? (
          <div className="text-[14px] leading-[22px] tracking-[-0.25px] text-foreground">
            <MessageResponse
              className={CHAT_MARKDOWN_CLASS}
              isStreaming={message.isStreaming}
              showCaret={false}
            >
              {fallbackText}
            </MessageResponse>
          </div>
        ) : null}

        {showActions ? (
          <div className="mt-0.5 -ml-1 flex items-center gap-1 opacity-100 transition-opacity duration-150 ease-out sm:opacity-0 sm:group-hover/agentMessage:opacity-100 sm:group-focus-within/agentMessage:opacity-100">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex cursor-pointer items-center rounded-md p-1 text-muted-foreground transition-[color,transform] duration-150 ease-out hover:text-foreground focus-visible:text-foreground focus-visible:outline-none active:scale-[0.96]"
              aria-label="Copy message"
            >
              <HugeiconsIcon icon={Copy01Icon} size={15} />
            </button>
            {copied || typeof message.timestamp === "number" ? (
              <span className="px-1 font-mono text-[11px] leading-4 text-muted-foreground">
                {copied
                  ? "Copied"
                  : typeof message.timestamp === "number"
                    ? formatChatTime(message.timestamp)
                    : null}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {toolGroup ? (
        <div className="space-y-1">
          <ToolWorkRow group={toolGroup} />
        </div>
      ) : null}

      {message.error ? (
        <p className="mt-2 text-xs text-red-400">{message.error}</p>
      ) : null}

      {showActions ? footer : null}
    </div>
  );
}
