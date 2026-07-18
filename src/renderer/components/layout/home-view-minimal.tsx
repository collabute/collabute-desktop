import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  Video02Icon,
  Plug01Icon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { HomeChatThread } from "@renderer/features/chat/components/home-chat-thread";
import { Button } from "@renderer/components/ui/button";
import {
  proactiveDeckKeys,
  useCalendarEvents,
  useProactiveDeck,
} from "@renderer/hooks";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { TRANSCRIPT_EVENTS } from "@renderer/lib/analytics/events";
import { toast } from "@renderer/lib/toast";
import {
  type AuthUser,
  type RecordingState,
  type RecordingStartOptions,
  type TranscriptSegment,
  type CalendarEvent,
  type MeetingListItem,
  type ProactiveCard,
  type ProactiveCardTarget,
  type LinearTeamMember,
  type TeamMember,
  createDefaultMeetingViewerAccess,
} from "@shared/types";
import type {
  BulkRetryRequest,
  ChatMessage,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import {
  ChatActionTray,
  getLatestPendingChatAction,
  type ChatActionSubmission,
} from "@renderer/features/chat/components/action-tray";
import { confirmChatActionOrThrow } from "@renderer/features/chat/lib/chat-confirmation";
import { serializeBulkRetryPrompt } from "@renderer/features/tasks/lib/linear-task-review";
import {
  RecentMeetingCard,
  type RecentMeetingData,
} from "@renderer/features/chat/components/recent-meeting-card";
import { ProactiveDeck } from "@renderer/features/home/components/morning-briefing-card";
import { MeetingCardMinimal } from "@renderer/features/meetings/components/meeting-card-minimal";
import { ParticipantAvatarStack } from "@renderer/features/meetings/components/participant-avatar-stack";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
} from "@renderer/features/meetings/lib/speaker-colors";
import {
  buildUpcomingParticipantPreviews,
  type UpcomingMeetingContext,
} from "@renderer/features/meetings/lib/upcoming-meeting";
import { useIntegrationConnectAction } from "@renderer/features/integrations/hooks/use-integration-connect-action";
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

function normalizeBriefingText(
  value: string | null | undefined
): string | null {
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
    const transcriptScrollRef = useRef<HTMLDivElement>(null);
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
      if (!canLoadProactiveDeck || !user?.id || upcomingEvents.length === 0)
        return;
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
          console.warn(
            "[HomeViewMinimal] Proactive deck quick-check failed:",
            error
          );
        });

      return () => {
        cancelled = true;
      };
    }, [
      briefingProfile,
      calendarQuickCheckKey,
      canLoadProactiveDeck,
      queryClient,
      upcomingEvents.length,
      user?.id,
    ]);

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

    useEffect(() => {
      if (!transcriptScrollRef.current || !showTranscript) return;

      const container = transcriptScrollRef.current;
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

    const handleStartRecording = useCallback(
      (
        options?: Pick<
          RecordingStartOptions,
          "title" | "calendarEventId" | "meetingUrl" | "calendarAttendees"
        >
      ) => {
        // Simplified - no mic selection, uses system default.
        onStartRecording(options);
      },
      [onStartRecording]
    );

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
              ? upcomingEvents.find(
                  (item) => item.id === resolvedTarget.targetId
                )
              : undefined;
          const prepPrompt = buildMeetingPrepPrompt(card, event);
          onSendMessage(prepPrompt.message, undefined, {
            assistantHint: prepPrompt.assistantHint,
          });
          return;
        }

        if (
          resolvedTarget.targetType === "meeting" &&
          resolvedTarget.targetId
        ) {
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

        if (
          resolvedTarget.targetType === "calendar" &&
          resolvedTarget.targetId
        ) {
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
                  endTime: event.endTime,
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
              console.error(
                "[HomeViewMinimal] Failed to open proactive calendar card:",
                error
              );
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

    const handleEscalateBlocker = useCallback(
      (card: ProactiveCard) => {
        const project = card.richContent?.projectTask;
        const blocker = project?.topBlocker;
        if (!project || !blocker) return;

        const providerLabel = project.provider === "jira" ? "Jira" : "Linear";
        const sourceMeeting = blocker.sourceMeeting;
        const prompt = [
          `Create a ${providerLabel} task to resolve this blocker.`,
          "",
          `Project: ${project.projectName}`,
          `Project ID: ${project.projectId}`,
          `Blocker ID: ${blocker.id}`,
          `Blocker: ${blocker.title}`,
          blocker.description ? `Details: ${blocker.description}` : "",
          sourceMeeting
            ? `Meeting context: ${sourceMeeting.title}${
                sourceMeeting.dateLabel ? ` · ${sourceMeeting.dateLabel}` : ""
              }`
            : "",
          "",
          "Use the normal task preview flow so I can edit fields before approval. Do not create the task until I approve it.",
        ]
          .filter(Boolean)
          .join("\n");

        onSendMessage(prompt, undefined, {
          providerContext: {
            mentionedIntegrations: [project.provider],
          },
          assistantHint:
            "Generate a task preview artifact for this blocker escalation. The user must be able to modify title, description, priority, assignee, and due date before confirming.",
        });
      },
      [onSendMessage]
    );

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
        <div className="flex h-full flex-col bg-background">
          <div className="mx-auto flex w-full max-w-4xl shrink-0 justify-end px-6 pb-3 pt-4">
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
                "rounded-md px-3 py-1.5 text-xs transition-colors",
                showTranscript
                  ? "bg-accent text-white"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {showTranscript ? "Chat" : "Transcript"}
            </button>
          </div>

          {showTranscript ? (
            <div
              ref={transcriptScrollRef}
              className="min-h-0 flex-1 overflow-y-auto px-6 py-4"
            >
              <div className="mx-auto max-w-4xl">
                <TranscriptView
                  segments={liveTranscript}
                  audioLevel={recording?.audioLevel || 0}
                />
              </div>
            </div>
          ) : (
            <HomeChatThread
              messages={messages}
              isLoading={isLoading}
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

    // Idle state — chat-focused when a thread is active
    if (messages.length > 0) {
      return (
        <div className="flex h-full flex-col bg-background">
          <HomeChatThread
            messages={messages}
            isLoading={isLoading}
            currentUserName={currentUserProfile.displayName}
            onSuggestionClick={onSendMessage}
            onConfirmAction={onConfirmAction}
            onViewMeeting={onViewMeeting}
            teamMembers={teamMembers}
            isRecording={false}
            onOpenSettings={onOpenSettings}
            onConnectIntegration={handleConnectIntegrationFromChat}
          />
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
              ) : null
            }
            suppressCommandPalette={Boolean(activeChatAction)}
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

    return (
      <div className="flex h-full flex-col bg-background">
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl space-y-6 px-6 py-8">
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

            <AnimatePresence>
              {lastCompletedMeeting ? (
                <RecentMeetingCard
                  meeting={lastCompletedMeeting}
                  onViewDetails={(id) => onViewMeeting?.(id)}
                  onAskAI={(id) => onAskAboutMeeting?.(id)}
                  onDismiss={() => onDismissLastMeeting?.()}
                />
              ) : null}
            </AnimatePresence>

            {upcomingEvents.length > 0 && !lastCompletedMeeting ? (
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
              <EmptyState onSuggestionClick={onSendMessage} />
            ) : null}
          </div>
        </div>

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
  const [meetingBotAutomationEnabled, setMeetingBotAutomationEnabled] =
    useState(false);
  const displayEvents = showAll ? allEvents : allEvents.slice(0, 5);

  useEffect(() => {
    let mounted = true;
    void window.collabute.meetingCapture.getAutomation().then((automation) => {
      if (mounted) setMeetingBotAutomationEnabled(automation.enabled);
    });
    return () => {
      mounted = false;
    };
  }, []);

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
            endTime: event.endTime,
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
                      onStartRecording({
                        title: e.title,
                        calendarEventId: e.id,
                        meetingUrl: e.meetingUrl,
                        calendarAttendees: e.attendees,
                      });
                    }}
                    variant="outline"
                    size="sm"
                    className="group/capture text-xs"
                  >
                    <HugeiconsIcon icon={Video02Icon} size={12} weight="fill" />
                    <span>
                      {meetingBotAutomationEnabled
                        ? "Send notetaker"
                        : "Capture"}
                    </span>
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
        <p className="mt-4 text-sm text-muted-foreground">Listening...</p>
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
                "w-16 shrink-0 pt-1 text-xs font-semibold tracking-wide",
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
