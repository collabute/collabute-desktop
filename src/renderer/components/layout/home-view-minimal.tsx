import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  Video02Icon,
  File01Icon,
  Image01Icon,
  Plug01Icon,
  SparklesIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";
import { ChatStatusLine } from "../chat/chat-status-line";
import { ToolTraceSummary } from "../chat/tool-trace-summary";
import { Message, MessageContent, MessageResponse } from "../chat/message";
import { LlmFeedback } from "../chat/llm-feedback";
import { Button } from "../ui/button";
import {
  proactiveDeckKeys,
  useCalendarEvents,
  useProactiveDeck,
} from "../../hooks";
import { useTeamMembers } from "../../hooks/use-team-queries";
import { trackEvent } from "../../lib/analytics/tracker";
import { TRANSCRIPT_EVENTS } from "../../lib/analytics/events";
import { toast } from "../../lib/toast";
import {
  type AuthUser,
  type RecordingState,
  type RecordingStartOptions,
  type TranscriptSegment,
  type CalendarEvent,
  type MeetingListItem,
  type ProactiveCard,
  type ProactiveCardTarget,
  type RetrievalSummaryPayload,
  type LinearTeamMember,
  type TeamMember,
  createDefaultMeetingViewerAccess,
} from "../../../shared/types";
import type {
  BulkRetryRequest,
  ChatMessage,
  ConnectPromptArtifactData,
  MessagePart,
} from "../chat/types";
import { ArtifactRenderer } from "../chat/artifacts";
import {
  ChatActionTray,
  getLatestPendingChatAction,
  shouldSuppressInlineChatActionArtifact,
  type ChatActionSubmission,
} from "../chat/action-tray";
import {
  isImageType,
  isPDFType,
  getFileTypeDisplayName,
} from "../../lib/file-utils";
import {
  shouldHideArtifact,
  shouldRenderInlineArtifactWithTrace,
} from "../../lib/artifact-filter";
import { normalizeAssistantToolTrace } from "../../lib/assistant-trace";
import { confirmChatActionOrThrow } from "../../lib/chat-confirmation";
import { serializeBulkRetryPrompt } from "../../lib/linear-task-review";
import {
  RecentMeetingCard,
  type RecentMeetingData,
} from "../chat/recent-meeting-card";
import { ProactiveDeck } from "../home/morning-briefing-card";
import {
  BlockerEscalationPanel,
  type BlockerEscalationTarget,
} from "../home/blocker-escalation-panel";
import { MeetingCardMinimal } from "../meetings/meeting-card-minimal";
import { ParticipantAvatarStack } from "../meetings/participant-avatar-stack";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";
import type { ChatSendOptions } from "../chat/integration-mentions";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
} from "../../lib/speaker-colors";
import {
  buildUpcomingParticipantPreviews,
  type UpcomingMeetingContext,
} from "../../lib/upcoming-meeting";
import { useIntegrationConnectAction } from "../../hooks/use-integration-connect-action";
interface HomeViewMinimalProps {
  user: AuthUser | null;
  recording: RecordingState | null;
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (
    message: string,
    attachments?: File[],
    options?: ChatSendOptions
  ) => void;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onSubmitSelection?: (
    pendingId: string,
    optionId: string,
    optionLabel?: string
  ) => Promise<void>;
  onStartRecording: (
    options?: Pick<
      RecordingStartOptions,
      "title" | "calendarEventId" | "meetingUrl" | "calendarAttendees"
    >
  ) => void; // Simplified - uses system default microphone
  onStopRecording: () => void;
  lastCompletedMeeting?: RecentMeetingData | null;
  onViewMeeting?: (meetingId: string) => void;
  onViewTask?: (taskId: string) => void;
  onViewProjectTasks?: (projectId: string) => void;
  onViewUpcomingMeeting?: (context: UpcomingMeetingContext) => void;
  onAskAboutMeeting?: (meetingId: string) => void;
  onDismissLastMeeting?: () => void;
  teamMembers?: LinearTeamMember[];
  onOpenSettings?: () => void;
  /** Opens settings to integrations tab (e.g. for Connect Linear) */
  onConnectIntegration?: () => void;
  /** Opens settings to MCP tab (e.g. proactive deck MCP setup card) */
  onOpenMcpSettings?: () => void;
  prefillMessage?: string;
  prefillNonce?: number;
  onPrefillApplied?: () => void;
}

interface MeetingPrepPrompt {
  message: string;
  assistantHint: string;
}

function normalizeBriefingText(value: string | null | undefined): string | null {
  const normalized = value?.replace(/\s+/g, " ").trim();
  return normalized ? normalized : null;
}

function getMeetingPrepTime(
  card: ProactiveCard,
  event?: CalendarEvent
): string | null {
  const calendar = card.richContent?.calendar;
  const dateLabel = normalizeBriefingText(calendar?.dateLabel);
  const timeLabel = normalizeBriefingText(calendar?.timeLabel);

  if (dateLabel && timeLabel) return `${dateLabel} at ${timeLabel}`;
  if (timeLabel) return timeLabel;

  if (!event?.startTime) return null;

  return new Date(event.startTime).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getMeetingPrepAttendees(
  card: ProactiveCard,
  event?: CalendarEvent
): string | null {
  const calendarAttendees = card.richContent?.calendar?.attendees ?? [];
  const attendees =
    calendarAttendees.length > 0
      ? calendarAttendees.map(
          (attendee) =>
            normalizeBriefingText(attendee.displayName) ?? attendee.email
        )
      : (event?.attendeeProfiles?.map(
          (attendee) =>
            normalizeBriefingText(attendee.displayName) ?? attendee.email
        ) ?? event?.attendees);

  if (!attendees || attendees.length === 0) return null;

  const visible = attendees.slice(0, 6).join(", ");
  const remaining = attendees.length - 6;
  return remaining > 0 ? `${visible}, +${remaining} more` : visible;
}

function isMeetingPrepTarget(
  card: ProactiveCard,
  target: ProactiveCardTarget,
  isCtaClick: boolean
): boolean {
  if (!isCtaClick) return false;

  const isMeetingCard =
    card.sourceTypes.includes("calendar") ||
    card.sourceTypes.includes("meeting") ||
    Boolean(card.richContent?.calendar) ||
    target.targetType === "calendar" ||
    target.targetType === "meeting";

  if (!isMeetingCard) return false;

  // Only the card kind or an EXPLICIT backend-provided CTA label routes to
  // prep — UI fallback labels must not change navigation behavior.
  const ctaLabel = normalizeBriefingText(card.cta?.label);
  return (
    card.kind === "meeting_prep" ||
    /\bprep(?:are|aring)?\b/i.test(ctaLabel ?? "")
  );
}

function buildMeetingPrepPrompt(
  card: ProactiveCard,
  event?: CalendarEvent
): MeetingPrepPrompt {
  const calendar = card.richContent?.calendar;
  const title =
    normalizeBriefingText(calendar?.title) ??
    normalizeBriefingText(event?.title) ??
    normalizeBriefingText(card.title) ??
    "this meeting";
  const time = getMeetingPrepTime(card, event);
  const attendees = getMeetingPrepAttendees(card, event);
  const body = normalizeBriefingText(card.body);
  const sourceIds = [
    calendar?.eventId ? `Calendar event ID: ${calendar.eventId}` : null,
    event?.id && event.id !== calendar?.eventId
      ? `Calendar event ID: ${event.id}`
      : null,
    card.clickTarget.targetId
      ? `Target ID: ${card.clickTarget.targetId}`
      : null,
  ].filter((sourceId): sourceId is string => Boolean(sourceId));

  const message = time
    ? `Prep me for "${title}" (${time}).`
    : `Prep me for "${title}".`;

  const assistantHint = [
    "Meeting prep mode:",
    "Prepare the user for this upcoming meeting using the calendar event, relevant meeting history, tasks, decisions, blockers, and broader organization context.",
    `Meeting title: ${title}`,
    time ? `Meeting time: ${time}` : null,
    attendees ? `Attendees: ${attendees}` : null,
    body ? `Briefing card context: ${body}` : null,
    sourceIds.length > 0 ? sourceIds.join("\n") : null,
    "Return a concise prep brief with context, likely agenda, important background, open questions, risks/blockers, suggested talking points, and recommended next actions.",
    "Do not open meeting details, create notes, or modify external tools unless the user asks.",
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");

  return { message, assistantHint };
}

export const HomeViewMinimal = memo(
  function HomeViewMinimal({
    user,
    recording,
    messages,
    isLoading,
    onSendMessage,
    onConfirmAction,
    onStartRecording,
    onStopRecording,
    onSubmitSelection,
    lastCompletedMeeting,
    onViewMeeting,
    onViewTask,
    onViewProjectTasks,
    onViewUpcomingMeeting,
    onAskAboutMeeting,
    onDismissLastMeeting,
    teamMembers,
    onOpenSettings,
    onConnectIntegration,
    onOpenMcpSettings,
    prefillMessage,
    prefillNonce,
    onPrefillApplied,
  }: HomeViewMinimalProps) {
    const [liveTranscript, setLiveTranscript] = useState<TranscriptSegment[]>(
      []
    );
    const [showTranscript, setShowTranscript] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
      null
    );
    const [blockerEscalationOpen, setBlockerEscalationOpen] = useState(false);
    const [blockerEscalationTarget, setBlockerEscalationTarget] =
      useState<BlockerEscalationTarget | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const previousMessageCountRef = useRef(messages.length);
    const queryClient = useQueryClient();

    // Use cached calendar events with stale-while-revalidate
    const { data: upcomingEvents = [] } = useCalendarEvents(24);
    const { data: members = [] } = useTeamMembers();
    const briefingProfile = user?.briefingProfile ?? null;
    const canLoadProactiveDeck = Boolean(user?.organizationId);
    const { data: proactiveDeck } = useProactiveDeck({
      enabled: canLoadProactiveDeck,
      userId: user?.id,
      profile: briefingProfile,
    });
    const showProactiveDeck = canLoadProactiveDeck && Boolean(proactiveDeck);
    const calendarQuickCheckKey = useMemo(
      () =>
        upcomingEvents
          .map((event) => `${event.id}:${event.startTime}:${event.endTime}`)
          .join("|"),
      [upcomingEvents]
    );

    useEffect(() => {
      if (!canLoadProactiveDeck || !user?.id || upcomingEvents.length === 0) return;
      let cancelled = false;

      void window.collabute.proactiveDeck
        .get({ refreshReason: "calendar_check" })
        .then((deck) => {
          if (cancelled || !deck) return;
          queryClient.setQueryData(
            proactiveDeckKeys.current(user.id, briefingProfile),
            deck
          );
        })
        .catch((error) => {
          console.warn("[HomeViewMinimal] Proactive deck quick-check failed:", error);
        });

      return () => {
        cancelled = true;
      };
    }, [briefingProfile, calendarQuickCheckKey, canLoadProactiveDeck, queryClient, upcomingEvents.length, user?.id]);

    const currentUserProfile = useMemo(() => {
      if (!user) {
        return { displayName: "User", avatarUrl: null as string | null };
      }

      const normalizedEmail = user.email.trim().toLowerCase();
      const matchedMember =
        members.find((member) => member.userId === user.id) ??
        members.find(
          (member) => member.email.trim().toLowerCase() === normalizedEmail
        );

      const fallbackNameFromEmail =
        normalizedEmail.split("@")[0]?.trim() || "User";
      const displayName =
        matchedMember?.name?.trim() ||
        user.name?.trim() ||
        fallbackNameFromEmail ||
        "User";

      return {
        displayName,
      };
    }, [members, user]);
    const { connect: runIntegrationConnect } = useIntegrationConnectAction({
      onOpenSettings: () => onConnectIntegration?.(),
    });

    const handleConnectIntegrationFromChat = useCallback(
      async (integrationType: string, data?: ConnectPromptArtifactData) => {
        await runIntegrationConnect({
          provider: integrationType,
          data,
          resume: data?.resume?.message
            ? () =>
                onSendMessage(data.resume!.message, undefined, {
                  providerContext: data.resume!.providerContext,
                })
            : undefined,
        });
      },
      [onSendMessage, runIntegrationConnect]
    );

    const isRecording = recording?.status === "recording";
    const isStarting = recording?.status === "starting";
    const activeChatAction = useMemo(
      () => getLatestPendingChatAction(messages),
      [messages]
    );

    // Auto-select the first upcoming event when events load
    useEffect(() => {
      if (upcomingEvents.length > 0 && !selectedEvent) {
        setSelectedEvent(upcomingEvents[0]);
      }
    }, [upcomingEvents, selectedEvent]);

    // Subscribe to live transcript
    useEffect(() => {
      if (!isRecording) {
        setLiveTranscript([]);
        setShowTranscript(false);
        return;
      }

      // Track transcript started streaming
      trackEvent(TRANSCRIPT_EVENTS.STARTED_STREAMING, {
        meetingId: recording?.meetingId,
        contextType: "meeting",
      });

      let firstSegment = true;
      const unsubscribe = window.collabute.transcription.onUpdate(
        (segment: TranscriptSegment) => {
          if (firstSegment) {
            firstSegment = false;
            trackEvent(TRANSCRIPT_EVENTS.UPDATED_REAL_TIME, {
              meetingId: recording?.meetingId,
              contextType: "meeting",
            });
          }
          setLiveTranscript((prev) => {
            const existingIndex = prev.findIndex((s) => s.id === segment.id);
            if (existingIndex >= 0) {
              const updated = [...prev];
              updated[existingIndex] = segment;
              return updated;
            }
            return [...prev, segment];
          });
        }
      );

      return () => unsubscribe();
    }, [isRecording, recording?.meetingId]);

    // Keep streaming responses pinned without stacking smooth-scroll animations.
    useEffect(() => {
      if (!scrollRef.current || showTranscript) return;

      const container = scrollRef.current;
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 150;
      const isStreamingResponse = messages.some(
        (message) => message.isStreaming
      );
      const didMessageCountChange =
        messages.length !== previousMessageCountRef.current;

      previousMessageCountRef.current = messages.length;

      if (!isNearBottom) return;

      requestAnimationFrame(() => {
        container.scrollTo({
          top: container.scrollHeight,
          behavior:
            isStreamingResponse && !didMessageCountChange ? "auto" : "smooth",
        });
      });
    }, [messages, showTranscript]);

    useEffect(() => {
      if (!scrollRef.current || !showTranscript) return;

      const container = scrollRef.current;
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 150;

      if (!isNearBottom) return;

      requestAnimationFrame(() => {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: "smooth",
        });
      });
    }, [liveTranscript, showTranscript]);

    const handleStartRecording = useCallback(() => {
      // Simplified - no mic selection, uses system default
      onStartRecording();
    }, [onStartRecording]);

    const handleSendMessage = useCallback(
      (message: string, attachments?: File[], options?: ChatSendOptions) => {
        onSendMessage(message, attachments, options);
      },
      [onSendMessage]
    );

    const handleProactiveDeckTarget = useCallback(
      async (card: ProactiveCard, target?: ProactiveCardTarget) => {
        const resolvedTarget = target ?? card.clickTarget;
        const isCtaClick = Boolean(target);
        void window.collabute.behavior.recordEvents([
          {
            eventType: target ? "cta_clicked" : "card_opened",
            category: "feature_usage",
            surface: "homepage_proactive_deck",
            targetType: resolvedTarget.targetType,
            targetId: resolvedTarget.targetId ?? card.id,
            metadata: {
              cardId: card.id,
              cardKind: card.kind,
              priority: card.priority,
              sourceTypes: card.sourceTypes,
            },
          },
        ]);

        if (isMeetingPrepTarget(card, resolvedTarget, isCtaClick)) {
          const event =
            resolvedTarget.targetType === "calendar" && resolvedTarget.targetId
              ? upcomingEvents.find((item) => item.id === resolvedTarget.targetId)
              : undefined;
          const prepPrompt = buildMeetingPrepPrompt(card, event);
          onSendMessage(prepPrompt.message, undefined, {
            assistantHint: prepPrompt.assistantHint,
          });
          return;
        }

        if (resolvedTarget.targetType === "meeting" && resolvedTarget.targetId) {
          onViewMeeting?.(resolvedTarget.targetId);
          return;
        }

        if (card.kind === "project_task" && resolvedTarget.targetId) {
          onViewProjectTasks?.(resolvedTarget.targetId);
          return;
        }

        if (resolvedTarget.targetType === "task" && resolvedTarget.targetId) {
          onViewTask?.(resolvedTarget.targetId);
          return;
        }

        if (resolvedTarget.targetType === "calendar" && resolvedTarget.targetId) {
          const event = upcomingEvents.find(
            (item) => item.id === resolvedTarget.targetId
          );
          if (event) {
            try {
              const response =
                await window.collabute.meetings.ensureFromCalendarEvent({
                  eventId: event.id,
                  title: event.title,
                  startTime: event.startTime,
                  meetingUrl: event.meetingUrl,
                });
              const participantsPreview = buildUpcomingParticipantPreviews(
                event.attendees,
                members
              );
              onViewUpcomingMeeting?.({
                meetingId: response.meetingId,
                calendarEventId: event.id,
                meetingUrl: event.meetingUrl,
                startTime: event.startTime,
                endTime: event.endTime,
                calendarAttendees: event.attendees,
                participantCount: Math.max(
                  event.attendees.length,
                  participantsPreview.length
                ),
                participantsPreview,
              });
              return;
            } catch (error) {
              console.error("[HomeViewMinimal] Failed to open proactive calendar card:", error);
              toast.error("Could not open meeting details. Please try again.");
              return;
            }
          }
        }

        if (resolvedTarget.targetType === "integration_settings") {
          onConnectIntegration?.();
          return;
        }

        if (resolvedTarget.targetType === "url" && resolvedTarget.url) {
          void window.collabute.shell.openExternal(resolvedTarget.url);
          return;
        }

        if (resolvedTarget.targetType === "mcp_setup") {
          onOpenMcpSettings?.();
          return;
        }

        if (resolvedTarget.targetType === "chat") {
          onSendMessage(
            resolvedTarget.prompt ||
              `Help me understand this update: ${card.title}`
          );
          return;
        }

        onSendMessage(`Help me understand this update: ${card.title}`);
      },
      [
        members,
        onConnectIntegration,
        onOpenMcpSettings,
        onSendMessage,
        onViewMeeting,
        onViewTask,
        onViewProjectTasks,
        onViewUpcomingMeeting,
        upcomingEvents,
      ]
    );

    const handleEscalateBlocker = useCallback((card: ProactiveCard) => {
      const project = card.richContent?.projectTask;
      const blocker = project?.topBlocker;
      if (!project || !blocker) return;

      setBlockerEscalationTarget({
        blockerId: blocker.id,
        blockerTitle: blocker.title,
        projectId: project.projectId,
        provider: project.provider,
        sourceMeeting: blocker.sourceMeeting,
      });
      setBlockerEscalationOpen(true);
    }, []);

    const handleConfirmChatAction = useCallback(
      (
        pendingId: string,
        confirmed: boolean,
        modifications?: Record<string, unknown>
      ) =>
        confirmChatActionOrThrow(
          onConfirmAction,
          pendingId,
          confirmed,
          modifications
        ),
      [onConfirmAction]
    );

    const handleRetryFailed = useCallback(
      (payload: BulkRetryRequest) =>
        handleSendMessage(serializeBulkRetryPrompt(payload)),
      [handleSendMessage]
    );

    const handleActionSubmit = useCallback(
      async (submission: ChatActionSubmission) => {
        if (submission.kind === "single_select") {
          if (!onSubmitSelection) {
            throw new Error("This interaction is not available.");
          }

          await onSubmitSelection(
            submission.pendingId,
            submission.optionId,
            submission.optionLabel
          );
          return;
        }

        if (submission.kind === "confirm") {
          await handleConfirmChatAction(
            submission.pendingId,
            submission.confirmed
          );
          return;
        }

        if (submission.kind === "connect") {
          await handleConnectIntegrationFromChat(
            submission.integrationType,
            submission.data
          );
          return;
        }

        throw new Error("Unsupported interaction.");
      },
      [
        handleConfirmChatAction,
        handleConnectIntegrationFromChat,
        onSubmitSelection,
      ]
    );

    // Starting state
    if (isStarting) {
      return (
        <div className="flex flex-col h-full bg-background">
          <div className="flex-1 flex flex-col items-center justify-center">
            <SpinnerGapIcon
              size={48}
              weight="bold"
              className="text-accent animate-spin mb-4"
            />
            <p className="text-muted-foreground">Starting recording...</p>
          </div>
        </div>
      );
    }

    // Recording state
    if (isRecording) {
      return (
        <div className="flex flex-col h-full bg-background">
          {/* Main content area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-4">
            <div className="max-w-4xl mx-auto">
              <div className="flex justify-end pb-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!showTranscript) {
                      trackEvent(TRANSCRIPT_EVENTS.VIEWED_LIVE, {
                        meetingId: recording?.meetingId,
                        contextType: "meeting",
                      });
                    }
                    setShowTranscript(!showTranscript);
                  }}
                  className={cn(
                    "px-3 py-1.5 text-xs rounded-md transition-colors",
                    showTranscript
                      ? "bg-accent text-white"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {showTranscript ? "Chat" : "Transcript"}
                </button>
              </div>
              {showTranscript ? (
                <TranscriptView
                  segments={liveTranscript}
                  audioLevel={recording?.audioLevel || 0}
                />
              ) : (
                <ChatView
                  messages={messages}
                  currentUserName={currentUserProfile.displayName}
                  onSuggestionClick={onSendMessage}
                  onDisambiguationSelect={onSubmitSelection}
                  onConfirmAction={onConfirmAction}
                  onViewMeeting={onViewMeeting}
                  teamMembers={teamMembers}
                  isRecording={true}
                  onOpenSettings={onOpenSettings}
                  onConnectIntegration={handleConnectIntegrationFromChat}
                />
              )}
            </div>
          </div>

          {/* Bottom input */}
          <EnhancedChatInput
            recording={recording}
            isLoading={isLoading}
            onSend={handleSendMessage}
            onStartRecording={handleStartRecording}
            onStopRecording={onStopRecording}
            contextType="meeting"
            meetingId={recording?.meetingId || null}
            showRecording={true}
            showAttachments={true}
            showCommands={true}
            suppressCommandPalette={Boolean(activeChatAction)}
            showSuggestions={true}
            placeholder="Ask about this meeting..."
            topContent={
              onSubmitSelection ? (
                <ChatActionTray
                  action={activeChatAction}
                  disabled={isLoading}
                  teamMembers={teamMembers}
                  onSubmit={handleActionSubmit}
                  onConfirmAction={handleConfirmChatAction}
                  onConnectIntegration={handleConnectIntegrationFromChat}
                  onRetryFailed={handleRetryFailed}
                />
              ) : null
            }
            onNavigate={(path, params) => {
              if (path === "meeting" && params?.id) {
                onViewMeeting?.(params.id);
              }
            }}
            onAction={(action, _payload) => {
              if (action === "show-suggestions") {
                // Could navigate to suggestions view or show modal
              }
            }}
          />
        </div>
      );
    }

    // Idle state - show upcoming events and AI chat
    return (
      <div className="flex flex-col h-full bg-background">
        {/* Main content */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
            <AnimatePresence>
              {showProactiveDeck && proactiveDeck ? (
                <ProactiveDeck
                  deck={proactiveDeck}
                  onCardOpen={handleProactiveDeckTarget}
                  onEscalateBlocker={handleEscalateBlocker}
                  onSuggestionClick={onSendMessage}
                  userName={user?.name ?? undefined}
                  upcomingMeetings={upcomingEvents.length}
                />
              ) : null}
            </AnimatePresence>

            {/* Recent meeting card - shown after a meeting ends */}
            <AnimatePresence>
              {lastCompletedMeeting && (
                <RecentMeetingCard
                  meeting={lastCompletedMeeting}
                  onViewDetails={(id) => onViewMeeting?.(id)}
                  onAskAI={(id) => onAskAboutMeeting?.(id)}
                  onDismiss={() => onDismissLastMeeting?.()}
                />
              )}
            </AnimatePresence>

            {/* If there are chat messages, show them */}
            {messages.length > 0 ? (
              <ChatView
                messages={messages}
                currentUserName={currentUserProfile.displayName}
                onSuggestionClick={onSendMessage}
                onConfirmAction={onConfirmAction}
                onViewMeeting={onViewMeeting}
                teamMembers={teamMembers}
                isRecording={false}
                onOpenSettings={onOpenSettings}
                onConnectIntegration={handleConnectIntegrationFromChat}
              />
            ) : upcomingEvents.length > 0 && !lastCompletedMeeting ? (
              // Collapsible "Your schedule" - progressive disclosure
              <CollapsibleScheduleSection
                events={upcomingEvents}
                selectedEvent={selectedEvent}
                onSelectEvent={setSelectedEvent}
                onStartRecording={handleStartRecording}
                onViewMeeting={onViewMeeting}
                onViewUpcomingMeeting={onViewUpcomingMeeting}
                members={members}
              />
            ) : !showProactiveDeck && !lastCompletedMeeting ? (
              // Empty state (only when the proactive deck is not already showing its own empty state)
              <EmptyState onSuggestionClick={onSendMessage} />
            ) : null}
          </div>
        </div>

        {/* Bottom input bar */}
        <EnhancedChatInput
          recording={recording}
          isLoading={isLoading}
          onSend={handleSendMessage}
          onStartRecording={handleStartRecording}
          onStopRecording={onStopRecording}
          contextType="home"
          showRecording={true}
          showAttachments={true}
          showCommands={true}
          showSuggestions={true}
          placeholder="Ask anything"
          prefillMessage={prefillMessage}
          prefillNonce={prefillNonce}
          onPrefillApplied={onPrefillApplied}
          topContent={
            onSubmitSelection && activeChatAction ? (
              <ChatActionTray
                action={activeChatAction}
                disabled={isLoading}
                teamMembers={teamMembers}
                onSubmit={handleActionSubmit}
                onConfirmAction={handleConfirmChatAction}
                onConnectIntegration={handleConnectIntegrationFromChat}
                onRetryFailed={handleRetryFailed}
              />
            ) : onConnectIntegration ? (
              <div className="mb-2 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-tour="connect-first-integration"
                  onClick={onConnectIntegration}
                  className="border-border/70 bg-background/70 text-xs text-muted-foreground hover:text-foreground"
                >
                  <HugeiconsIcon icon={Plug01Icon} size={12} weight="bold" />
                  <span>Connect tools</span>
                </Button>
              </div>
            ) : null
          }
          suppressCommandPalette={Boolean(activeChatAction)}
          onNavigate={(path, params) => {
            if (path === "meeting" && params?.id) {
              onViewMeeting?.(params.id);
            }
          }}
          onAction={(action, payload) => {
            if (action === "show-suggestions") {
              // Could navigate to suggestions view
            } else if (
              action === "open-folder" &&
              payload &&
              typeof payload === "object" &&
              "name" in payload
            ) {
              // Could open folder by name
            }
          }}
        />
        <BlockerEscalationPanel
          open={blockerEscalationOpen}
          target={blockerEscalationTarget}
          onOpenChange={setBlockerEscalationOpen}
          onConnectIntegration={onConnectIntegration}
        />
      </div>
    );
  },
  (prevProps, nextProps) => {
    // Custom comparison - only re-render if key props change
    // Include elapsedSeconds so the recording timer updates every second
    return (
      prevProps.user?.id === nextProps.user?.id &&
      prevProps.recording?.status === nextProps.recording?.status &&
      prevProps.recording?.meetingId === nextProps.recording?.meetingId &&
      prevProps.recording?.elapsedSeconds ===
        nextProps.recording?.elapsedSeconds &&
      prevProps.messages === nextProps.messages &&
      prevProps.isLoading === nextProps.isLoading &&
      prevProps.lastCompletedMeeting?.id ===
        nextProps.lastCompletedMeeting?.id &&
      prevProps.lastCompletedMeeting?.status ===
        nextProps.lastCompletedMeeting?.status &&
      prevProps.lastCompletedMeeting?.title ===
        nextProps.lastCompletedMeeting?.title &&
      prevProps.onViewTask === nextProps.onViewTask &&
      prevProps.onViewProjectTasks === nextProps.onViewProjectTasks &&
      prevProps.prefillNonce === nextProps.prefillNonce &&
      prevProps.prefillMessage === nextProps.prefillMessage
    );
  }
);

// Collapsible schedule section - progressive disclosure per plan
function CollapsibleScheduleSection({
  events,
  selectedEvent,
  onSelectEvent,
  onStartRecording,
  onViewMeeting,
  onViewUpcomingMeeting,
  members,
}: {
  events: CalendarEvent[];
  selectedEvent: CalendarEvent | null;
  onSelectEvent: (event: CalendarEvent | null) => void;
  onStartRecording: (
    options?: Pick<
      RecordingStartOptions,
      "title" | "calendarEventId" | "meetingUrl" | "calendarAttendees"
    >
  ) => void;
  onViewMeeting?: (meetingId: string) => void;
  onViewUpcomingMeeting?: (context: UpcomingMeetingContext) => void;
  members: TeamMember[];
}) {
  if (events.length === 0) return null;

  return (
    <div className="pt-1">
      <UpcomingEventsSection
        selectedEvent={selectedEvent}
        allEvents={events}
        onSelectEvent={onSelectEvent}
        onStartRecording={onStartRecording}
        onViewMeeting={onViewMeeting}
        onViewUpcomingMeeting={onViewUpcomingMeeting}
        members={members}
      />
    </div>
  );
}

// Upcoming Events Section - List view and Detail view
function UpcomingEventsSection({
  selectedEvent: _selectedEvent,
  allEvents,
  onSelectEvent,
  onStartRecording,
  onViewMeeting,
  onViewUpcomingMeeting,
  members,
}: {
  selectedEvent: CalendarEvent | null;
  allEvents: CalendarEvent[];
  onSelectEvent: (event: CalendarEvent | null) => void;
  onStartRecording: (
    options?: Pick<
      RecordingStartOptions,
      "title" | "calendarEventId" | "meetingUrl" | "calendarAttendees"
    >
  ) => void;
  onViewMeeting?: (meetingId: string) => void;
  onViewUpcomingMeeting?: (context: UpcomingMeetingContext) => void;
  members: TeamMember[];
}) {
  const [showAll, setShowAll] = useState(false);
  const [openingEventId, setOpeningEventId] = useState<string | null>(null);
  const displayEvents = showAll ? allEvents : allEvents.slice(0, 5);

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = date.toDateString() === tomorrow.toDateString();

    const time = date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    if (isToday) return `Today ${time}`;
    if (isTomorrow) return `Tomorrow ${time}`;
    return `${date.toLocaleDateString("en-US", { weekday: "long" })} ${time}`;
  };

  const openMeetingDetail = useCallback(
    async (event: CalendarEvent) => {
      if (!onViewMeeting && !onViewUpcomingMeeting) return;
      setOpeningEventId(event.id);
      try {
        const response =
          await window.collabute.meetings.ensureFromCalendarEvent({
            eventId: event.id,
            title: event.title,
            startTime: event.startTime,
            meetingUrl: event.meetingUrl,
          });
        const participantsPreview = buildUpcomingParticipantPreviews(
          event.attendees,
          members
        );

        if (onViewUpcomingMeeting) {
          onViewUpcomingMeeting({
            meetingId: response.meetingId,
            calendarEventId: event.id,
            meetingUrl: event.meetingUrl,
            startTime: event.startTime,
            endTime: event.endTime,
            calendarAttendees: event.attendees,
            participantCount: Math.max(
              event.attendees.length,
              participantsPreview.length
            ),
            participantsPreview,
          });
          return;
        }

        onViewMeeting?.(response.meetingId);
      } catch (error) {
        console.error(
          "[HomeViewMinimal] Failed to ensure meeting record:",
          error
        );
        toast.error("Could not open meeting details. Please try again.");
      } finally {
        setOpeningEventId((current) => (current === event.id ? null : current));
      }
    },
    [members, onViewMeeting, onViewUpcomingMeeting]
  );

  const handleJoinUpcomingMeeting = useCallback(
    (event: CalendarEvent) => {
      const meetingUrl = event.meetingUrl?.trim();
      if (!meetingUrl) return;

      onSelectEvent(event);
      void openMeetingDetail(event);
      void window.collabute.shell.openExternal(meetingUrl);
      onStartRecording({
        title: event.title,
        calendarEventId: event.id,
        meetingUrl,
        calendarAttendees: event.attendees,
      });
    },
    [onSelectEvent, onStartRecording, openMeetingDetail]
  );

  // List View - shows all upcoming events
  return (
    <div className="space-y-1">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-medium text-foreground">Coming up</h2>
        {allEvents.length > 5 && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            {showAll ? "Show less" : "Show more"}
          </button>
        )}
      </div>

      {/* Events List */}
      <div className="space-y-2">
        {displayEvents.map((e) => {
          const participantsPreview = buildUpcomingParticipantPreviews(
            e.attendees,
            members
          );

          return (
            <MeetingCardMinimal
              key={e.id}
              meeting={toUpcomingMeetingCard(e, participantsPreview)}
              dateBadgeVariant="upcoming"
              onClick={() => {
                void openMeetingDetail(e);
              }}
              showFolderControl={false}
              footerBordered={false}
              metadataOverride={formatTime(e.startTime)}
              showParticipantAvatars={false}
              inlineActions={
                <div className="flex items-center gap-3">
                  {participantsPreview.length > 0 ? (
                    <ParticipantAvatarStack
                      participants={participantsPreview}
                      totalCount={Math.max(
                        e.attendees.length,
                        participantsPreview.length
                      )}
                      size="sm"
                      maxVisible={3}
                      tooltipPlacement="top"
                    />
                  ) : null}
                  <Button
                    type="button"
                    onClick={() => {
                      void openMeetingDetail(e);
                    }}
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    disabled={openingEventId === e.id}
                  >
                    <HugeiconsIcon icon={Plug01Icon} size={12} weight="bold" />
                    <span>Notes</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      onSelectEvent(e);
                      onStartRecording();
                    }}
                    variant="outline"
                    size="sm"
                    className="group/capture text-xs"
                  >
                    <HugeiconsIcon icon={Video02Icon} size={12} weight="fill" />
                    <span>Capture</span>
                  </Button>
                  {e.meetingUrl?.trim() && (
                    <Button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleJoinUpcomingMeeting(e);
                      }}
                      variant="outline"
                      size="sm"
                      className="text-xs"
                    >
                      <HugeiconsIcon
                        icon={SquareArrowUp01Icon}
                        size={12}
                        weight="bold"
                      />
                      <span>Join</span>
                    </Button>
                  )}
                </div>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

function toUpcomingMeetingCard(
  event: CalendarEvent,
  participantsPreview: ReturnType<typeof buildUpcomingParticipantPreviews>
): MeetingListItem {
  return {
    id: event.id,
    title: event.title || "Untitled Meeting",
    source: "MANUAL",
    status: "SCHEDULED",
    scheduledStart: event.startTime,
    actualStart: null,
    actualEnd: null,
    createdAt: event.startTime,
    participantCount: event.attendees.length,
    taskCount: 0,
    hasTranscription: false,
    mode: "STANDARD",
    participantsPreview,
    viewerAccess: createDefaultMeetingViewerAccess(),
  };
}

// Empty state when no chat messages — suggestion chips only
function EmptyState({
  onSuggestionClick,
}: {
  onSuggestionClick: (suggestion: string) => void;
}) {
  const suggestions = ["What's on my schedule?", "Show my recent meetings"];

  return (
    <div className="flex flex-col items-center justify-center py-12">
      <p className="text-muted-foreground text-sm mb-8 text-center max-w-md">
        Start a conversation with AI or begin recording.
      </p>
      <div className="flex flex-wrap gap-2 justify-center max-w-md">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="px-3 py-1.5 text-sm text-muted-foreground bg-muted rounded-md hover:bg-muted/80 hover:text-foreground transition-colors"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

// Chat view component
function ChatView({
  messages,
  currentUserName,
  onSuggestionClick,
  onViewMeeting,
  teamMembers,
  isRecording = false,
  onOpenSettings,
  onConnectIntegration,
  onConfirmAction,
  onDisambiguationSelect,
}: {
  messages: ChatMessage[];
  currentUserName: string;
  onSuggestionClick: (question: string) => void;
  onViewMeeting?: (meetingId: string) => void;
  teamMembers?: LinearTeamMember[];
  isRecording?: boolean;
  onOpenSettings?: () => void;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData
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
}) {
  // Hooks must run unconditionally — keep them above the empty-state return.
  const shouldReduceMotion = useReducedMotion();
  // Stable refs so the ChatBubble memo comparator (which checks callbacks)
  // keeps skipping re-renders during streaming.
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
    return (
      <ChatEmptyState
        onSuggestionClick={onSuggestionClick}
        isRecording={isRecording}
      />
    );
  }

  return (
    <div className="space-y-7">
      {/* Limit to last 100 messages for performance (virtual scrolling) */}
      {messages.slice(-100).map((message) => (
        <motion.div
          key={message.id}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: shouldReduceMotion ? 0 : 0.15,
            ease: "easeOut",
          }}
        >
          <ChatBubble
            message={message}
            currentUserName={currentUserName}
            onViewMeeting={onViewMeeting}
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
        </motion.div>
      ))}
    </div>
  );
}

// Chat empty state - shows different suggestions based on context
function ChatEmptyState({
  onSuggestionClick,
  isRecording = false,
}: {
  onSuggestionClick: (question: string) => void;
  isRecording?: boolean;
}) {
  // Different suggestions for recording vs general chat
  const meetingSuggestions = [
    "What's being discussed?",
    "Summarize so far",
    "What action items came up?",
    "Who said what about the deadline?",
  ];

  const generalSuggestions = [
    "What's on my schedule today?",
    "Show my recent meetings",
  ];

  const suggestions = isRecording ? meetingSuggestions : generalSuggestions;
  const title = isRecording ? "Ask about your meeting" : "How can I help?";
  const description = isRecording
    ? "I'm listening to your meeting. Ask me anything about what's being discussed."
    : "Ask me about your schedule, meetings, or anything else.";

  return (
    <div className="flex flex-col items-center justify-center py-8">
      <div className="w-12 h-12 rounded-full bg-accent/20 flex items-center justify-center mb-4">
        {isRecording ? (
          <HugeiconsIcon
            icon={Video02Icon}
            size={24}
            weight="fill"
            className="text-accent"
          />
        ) : (
          <HugeiconsIcon
            icon={SparklesIcon}
            size={24}
            weight="fill"
            className="text-accent"
          />
        )}
      </div>
      <h3 className="text-lg font-medium text-foreground mb-2">{title}</h3>
      <p className="text-muted-foreground text-[13px] leading-5 mb-6 text-center max-w-sm">
        {description}
      </p>
      <div className="flex flex-wrap gap-2 justify-center max-w-md">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="px-3 py-1.5 text-[13px] text-muted-foreground bg-muted rounded-md hover:bg-muted/80 hover:text-foreground transition-colors"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

// Transcript view
function TranscriptView({
  segments,
  audioLevel,
}: {
  segments: TranscriptSegment[];
  audioLevel: number;
}) {
  const colorMapper = useMemo(() => createSpeakerColorMap(), []);

  if (segments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <AudioWaveformLarge level={audioLevel} />
        <p className="text-muted-foreground text-sm mt-4">Listening...</p>
      </div>
    );
  }

  return (
    <div className="max-w-prose space-y-4">
      {segments.map((segment) => {
        const speaker = formatSpeakerLabel(segment.speaker);
        const colorClass = colorMapper.getColor(speaker);
        return (
          <div key={segment.id} className="flex gap-3">
            <span
              className={cn(
                "text-xs font-semibold tracking-wide shrink-0 pt-1 w-16",
                colorClass
              )}
            >
              {speaker}
            </span>
            <p
              className={cn(
                "text-sm leading-relaxed",
                segment.isFinal ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {segment.text}
            </p>
          </div>
        );
      })}
    </div>
  );
}

// File part preview component for user message bubbles
function FilePartBubble({
  part,
}: {
  part: Extract<MessagePart, { type: "file" }>;
}) {
  const isImage = isImageType(part.mediaType);
  const isPDF = isPDFType(part.mediaType);

  if (isImage) {
    return (
      <div className="relative overflow-hidden rounded-lg border border-border/60">
        <img
          src={part.url}
          alt={part.filename ?? "Image attachment"}
          className="max-w-[180px] max-h-[180px] object-cover"
        />
        {part.filename && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-2 py-1 text-[10px] truncate">
            {part.filename}
          </div>
        )}
      </div>
    );
  }

  if (isPDF) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
        <HugeiconsIcon
          icon={File01Icon}
          size={18}
          weight="fill"
          className="text-red-300 shrink-0"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-medium truncate">
            {part.filename ?? "PDF Document"}
          </span>
          <span className="text-[10px] opacity-70">PDF</span>
        </div>
      </div>
    );
  }

  // Generic file preview
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
      {isImageType(part.mediaType) ? (
        <HugeiconsIcon
          icon={Image01Icon}
          size={18}
          weight="fill"
          className="text-blue-300 shrink-0"
        />
      ) : (
        <HugeiconsIcon
          icon={File01Icon}
          size={18}
          weight="fill"
          className="text-muted-foreground shrink-0"
        />
      )}
      <div className="flex flex-col min-w-0">
        <span className="text-xs font-medium truncate">
          {part.filename ?? "File"}
        </span>
        <span className="text-[10px] opacity-70">
          {getFileTypeDisplayName(part.mediaType)}
        </span>
      </div>
    </div>
  );
}

// Chat bubble with artifacts support.
// Memoized so streaming a single message doesn't re-render (and re-parse the
// markdown of) every historical bubble in the list. The comparator intentionally
// ignores callback props — only the message identity and lightweight display
// props determine the rendered output.
const ChatBubble = memo(function ChatBubble({
  message,
  currentUserName,
  onViewMeeting,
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
  teamMembers?: LinearTeamMember[];
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData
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
  const isUser = message.role === "user";

  // Get file parts from message
  const fileParts =
    message.parts?.filter(
      (p): p is Extract<MessagePart, { type: "file" }> => p.type === "file"
    ) ?? [];
  const textContent =
    message.parts?.find(
      (p): p is Extract<MessagePart, { type: "text" }> => p.type === "text"
    )?.text ?? message.content;

  // User message - with file attachments
  if (isUser) {
    return (
      <Message from="user">
        <div className="flex min-w-0 flex-col items-end gap-1">
          <span className="max-w-[200px] truncate text-[11px] font-medium text-accent/90">
            {currentUserName}
          </span>
          <MessageContent
            from="user"
            className="px-3 py-2 text-[13px] leading-5"
          >
            <div className="flex flex-col gap-2">
              {/* Render file attachments first */}
              {fileParts.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {fileParts.map((part, index) => (
                    <FilePartBubble key={index} part={part} />
                  ))}
                </div>
              )}
              {/* Render text content */}
              {textContent && (
                <span className="text-[13px] leading-5 whitespace-pre-wrap">
                  {textContent}
                </span>
              )}
            </div>
          </MessageContent>
        </div>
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
  // Post-turn only: the inline status line owns the in-flight state, but a
  // collapsed summary keeps the tool history inspectable once the turn ends.
  const completedTraceSteps = message.isStreaming
    ? []
    : normalizeAssistantToolTrace({
        traceSteps: message.traceSteps,
        assistantParts: message.assistantParts,
        artifacts: message.artifacts,
        isStreaming: false,
      });
  // Assistant message - render in timeline order if assistantParts exist
  return (
    <Message from="assistant">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="block max-w-[200px] truncate text-[11px] font-medium text-foreground/80">
            Collabute
          </span>
          {message.retrievalSummary?.fallback.used && (
            <span className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              Fallback used
            </span>
          )}
        </div>
        {message.assistantParts && message.assistantParts.length > 0 ? (
          <AnimatePresence initial={false}>
            {message.isStreaming && !message.content ? (
              <MessageContent
                key="active-status"
                from="assistant"
                isStreaming={message.isStreaming}
                className="text-[13px] leading-5"
              >
                <ChatStatusLine
                  traceSteps={message.traceSteps}
                  assistantParts={message.assistantParts}
                  isStreaming={message.isStreaming}
                />
              </MessageContent>
            ) : null}
            {message.assistantParts.map((part, index, parts) => {
              if (part.type === "text_chunk") {
                // Empty chunks render nothing — the dedicated status block
                // above already covers the "streaming, no text yet" state, so
                // rendering a second ChatStatusLine here would duplicate it.
                if (!part.text) return null;
                return (
                  <MessageContent
                    key={part.id}
                    from="assistant"
                    isStreaming={message.isStreaming}
                    className="text-[13px] leading-5"
                  >
                    <MessageResponse
                      isStreaming={message.isStreaming}
                      onSuggestionSelect={onSuggestionSelect}
                    >
                      {part.text}
                    </MessageResponse>
                  </MessageContent>
                );
              }
              if (part.type === "retrieval_summary") {
                return (
                  <RetrievalEvidence
                    key={part.id}
                    summary={message.retrievalSummary}
                  />
                );
              }
              if (part.type === "tool_call" || part.type === "tool_result") {
                const firstPartIndex = parts.findIndex(
                  (candidate) =>
                    (candidate.type === "tool_call" ||
                      candidate.type === "tool_result") &&
                    candidate.toolCallId === part.toolCallId
                );
                if (firstPartIndex !== index) return null;
                const artifact = timelineArtifacts.find(
                  (entry) => entry.id === part.toolCallId
                );
                if (!artifact) return null;
                return (
                  <motion.div
                    key={part.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15, delay: index * 0.02 }}
                    className="my-4"
                  >
                    <ArtifactRenderer
                      artifact={artifact}
                      onViewMeeting={onViewMeeting}
                      teamMembers={teamMembers}
                      onConnectIntegration={onConnectIntegration}
                      onConfirmAction={onConfirmAction}
                      onRetryFailed={onRetryFailed}
                      onDisambiguationSelect={onDisambiguationSelect}
                    />
                  </motion.div>
                );
              }
              return null;
            })}
          </AnimatePresence>
        ) : (
          <>
            {(message.content || message.isStreaming) && (
              <MessageContent
                from="assistant"
                isStreaming={message.isStreaming}
                className="text-[13px] leading-5"
              >
                {message.content ? (
                  <MessageResponse
                    isStreaming={message.isStreaming}
                    onSuggestionSelect={onSuggestionSelect}
                  >
                    {message.content}
                  </MessageResponse>
                ) : (
                  <ChatStatusLine
                    traceSteps={message.traceSteps}
                    assistantParts={message.assistantParts}
                    isStreaming={message.isStreaming}
                  />
                )}
              </MessageContent>
            )}
            <RetrievalEvidence summary={message.retrievalSummary} />
            <AnimatePresence initial={false}>
              {timelineArtifacts.map((artifact, index) => (
                <motion.div
                  key={artifact.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15, delay: index * 0.02 }}
                  className="my-4"
                >
                  <ArtifactRenderer
                    artifact={artifact}
                    onViewMeeting={onViewMeeting}
                    teamMembers={teamMembers}
                    onConnectIntegration={onConnectIntegration}
                    onConfirmAction={onConfirmAction}
                    onRetryFailed={onRetryFailed}
                    onDisambiguationSelect={onDisambiguationSelect}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </>
        )}

        {connectPromptArtifacts.length > 0 ? (
          <AnimatePresence initial={false}>
            {connectPromptArtifacts.map((artifact, index) => (
              <motion.div
                key={artifact.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, delay: index * 0.02 }}
                className="my-3"
              >
                <ArtifactRenderer
                  artifact={artifact}
                  onViewMeeting={onViewMeeting}
                  teamMembers={teamMembers}
                  onConnectIntegration={onConnectIntegration}
                  onConfirmAction={onConfirmAction}
                  onRetryFailed={onRetryFailed}
                  onDisambiguationSelect={onDisambiguationSelect}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        ) : null}

        {completedTraceSteps.length > 0 && (
          <ToolTraceSummary steps={completedTraceSteps} className="!mt-2" />
        )}

        {message.error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 text-red-400 text-xs mt-2"
          >
            <span>{message.error}</span>
          </motion.div>
        )}
        {!message.isStreaming && !message.error && message.content && (
          <LlmFeedback traceId={message.traceId ?? message.id} />
        )}
      </div>
    </Message>
  );
},
// Callbacks are compared too — parents pass stable useCallback refs, so this
// stays cheap while never trapping a bubble on stale handlers.
(prev, next) =>
  prev.message === next.message &&
  prev.currentUserName === next.currentUserName &&
  prev.teamMembers === next.teamMembers &&
  prev.onViewMeeting === next.onViewMeeting &&
  prev.onConnectIntegration === next.onConnectIntegration &&
  prev.onConfirmAction === next.onConfirmAction &&
  prev.onRetryFailed === next.onRetryFailed &&
  prev.onDisambiguationSelect === next.onDisambiguationSelect &&
  prev.onSuggestionSelect === next.onSuggestionSelect);

ChatBubble.displayName = "ChatBubble";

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
      {traces.length > 0 && (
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
      )}
    </div>
  );
}

// Large audio waveform for transcript
function AudioWaveformLarge({ level }: { level: number }) {
  const bars = Array.from({ length: 12 }, (_, i) => {
    const base = Math.sin(i * 0.5) * 0.3 + 0.5;
    return base;
  });
  const clampedLevel = Math.min(1, Math.max(0, level));

  return (
    <div className="flex items-center gap-1 h-16">
      {bars.map((baseHeight, i) => {
        const height = baseHeight * (0.3 + clampedLevel * 0.7);
        return (
          <div
            key={i}
            className="w-1.5 bg-accent rounded-full transition-all duration-75"
            style={{ height: `${height * 100}%` }}
          />
        );
      })}
    </div>
  );
}
