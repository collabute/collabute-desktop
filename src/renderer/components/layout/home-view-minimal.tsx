import { useState, useEffect, useCallback, useMemo, memo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { HomeChatThread } from "@renderer/features/chat/components/home-chat-thread";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { PAGE_CONTENT_CLASS } from "@renderer/components/layout/page-container";
import {
  proactiveDeckKeys,
  useCalendarEvents,
  useProactiveDeck,
} from "@renderer/hooks";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import {
  type AuthUser,
  type RecordingState,
  type RecordingStartOptions,
  type CalendarEvent,
  type ProactiveCard,
  type ProactiveCardTarget,
  type LinearTeamMember,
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
import type { RecentMeetingData } from "@renderer/features/chat/components/recent-meeting-card";
import { ProactiveDeck } from "@renderer/features/home/components/morning-briefing-card";
import {
  getBriefingMeetingProvider,
  resolveBriefingMeetingStatus,
  type BriefingMeetingItem,
} from "@renderer/features/home/lib/briefing-meeting";
import { useMeeting } from "@renderer/features/meetings/hooks/use-meeting-queries";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";
import { FollowUpChips } from "@renderer/features/chat/components/follow-up-chips";
import { selectVisibleFollowUpSuggestions } from "@renderer/features/chat/lib/follow-up-suggestions";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import {
  buildUpcomingParticipantPreviews,
  type UpcomingMeetingContext,
} from "@renderer/features/meetings/lib/upcoming-meeting";
import { useIntegrationConnectAction } from "@renderer/features/integrations/hooks/use-integration-connect-action";
import {
  buildConnectContinueMessage,
  buildSkipContinueMessage,
  connectResumeSendOptions,
  lastUserMessageContent,
  mergeSkippedIntegrations,
} from "@renderer/features/chat/lib/connect-prompt-continue";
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
  onStopGenerating: () => void;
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
      | "title"
      | "calendarEventId"
      | "meetingUrl"
      | "calendarAttendees"
      | "captureMode"
    >
  ) => Promise<boolean>; // Simplified - uses system default microphone
  onStopRecording: () => void;
  lastCompletedMeeting?: RecentMeetingData | null;
  onViewMeeting?: (meetingId: string) => void;
  onViewSchedule?: (scheduleId: string) => void;
  onViewTask?: (taskId: string) => void;
  onViewProjectTasks?: (projectId: string) => void;
  onViewUpcomingMeeting?: (context: UpcomingMeetingContext) => void;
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
    "This calendar event is the only subject. Stay on its title, time, and attendees.",
    `Meeting title: ${title}`,
    time ? `Meeting time: ${time}` : null,
    attendees ? `Attendees: ${attendees}` : null,
    body ? `Briefing card context for this event only: ${body}` : null,
    sourceIds.length > 0 ? sourceIds.join("\n") : null,
    "Call getMeetingSummary only for a recorded meeting whose title or external attendees match this event. A previous meeting with the same company counts. A different meeting does not.",
    "If no matching notes exist, say there are no prior notes for this meeting. Do not summarize or quote a different meeting.",
    "Mention a task only when it names the same company or people.",
    "Return a concise prep brief for this event: context, likely agenda, open questions, and talking points.",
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
    onStopGenerating,
    onConfirmAction,
    onStartRecording,
    onStopRecording,
    onSubmitSelection,
    lastCompletedMeeting,
    onViewMeeting,
    onViewSchedule,
    onViewTask,
    onViewProjectTasks,
    onViewUpcomingMeeting,
    teamMembers,
    onOpenSettings,
    onConnectIntegration,
    onOpenMcpSettings,
    prefillMessage,
    prefillNonce,
    onPrefillApplied,
  }: HomeViewMinimalProps) {
    const [navigationError, setNavigationError] = useState<string | null>(null);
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
    const { data: refreshedLastCompletedMeeting } = useMeeting(
      lastCompletedMeeting?.id ?? null
    );
    const showProactiveDeck = canLoadProactiveDeck && Boolean(proactiveDeck);
    const briefingMeetings = useMemo<BriefingMeetingItem[]>(() => {
      const meetings: BriefingMeetingItem[] = upcomingEvents.map((event) => ({
        id: event.id,
        title: event.title?.trim() || "Untitled meeting",
        kind: "upcoming",
        provider: getBriefingMeetingProvider(event.meetingUrl),
        startTime: event.startTime,
        prep: event.prep ?? null,
      }));

      if (lastCompletedMeeting) {
        const refreshedMeeting =
          refreshedLastCompletedMeeting?.id === lastCompletedMeeting.id
            ? refreshedLastCompletedMeeting
            : null;
        meetings.push({
          id: lastCompletedMeeting.id,
          title:
            refreshedMeeting?.title?.trim() ||
            lastCompletedMeeting.title?.trim() ||
            "Untitled meeting",
          kind: "completed",
          provider: "calendar",
          startTime:
            refreshedMeeting?.actualStart ?? lastCompletedMeeting.actualStart,
          status: resolveBriefingMeetingStatus(
            lastCompletedMeeting,
            refreshedMeeting
          ),
        });
      }

      return meetings;
    }, [lastCompletedMeeting, refreshedLastCompletedMeeting, upcomingEvents]);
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
      async (
        integrationType: string,
        data?: ConnectPromptArtifactData,
        options?: { projectId?: string; artifactId?: string }
      ) => {
        const connectData =
          data ??
          ({
            type: "connect_prompt",
            notConnected: true,
            integrationType,
            integrationName: integrationType,
            message: "",
          } as ConnectPromptArtifactData);
        const resumeMessage = buildConnectContinueMessage(
          connectData,
          lastUserMessageContent(messages)
        );
        await runIntegrationConnect({
          provider: integrationType,
          data: connectData,
          projectId: options?.projectId,
          resume: () =>
            onSendMessage(
              resumeMessage,
              undefined,
              connectResumeSendOptions(connectData, options)
            ),
        });
      },
      [messages, onSendMessage, runIntegrationConnect]
    );

    const handleSkipConnectFromChat = useCallback(
      async (data: ConnectPromptArtifactData, artifactId: string) => {
        await onSendMessage(buildSkipContinueMessage(data.integrationName, data.integrationType), undefined, {
          hidden: true,
          dismissConnectPromptId: artifactId,
          providerContext: {
            ...data.resume?.providerContext,
            skippedIntegrations: mergeSkippedIntegrations(
              data.resume?.providerContext?.skippedIntegrations,
              data.integrationType
            ),
          },
        });
      },
      [onSendMessage]
    );

    const activeChatAction = useMemo(
      () => getLatestPendingChatAction(messages),
      [messages]
    );
    const followUpSuggestions = useMemo(
      () =>
        selectVisibleFollowUpSuggestions({
          messages,
          isLoading,
          hasPendingAction: Boolean(activeChatAction),
        }),
      [activeChatAction, isLoading, messages]
    );

    const handleStartRecording = useCallback(
      (
        options?: Pick<
          RecordingStartOptions,
          | "title"
          | "calendarEventId"
          | "meetingUrl"
          | "calendarAttendees"
          | "captureMode"
        >
      ) => {
        // Simplified - no mic selection, uses system default.
        return onStartRecording(options);
      },
      [onStartRecording]
    );

    const handleSendMessage = useCallback(
      (message: string, attachments?: File[], options?: ChatSendOptions) => {
        onSendMessage(message, attachments, options);
      },
      [onSendMessage]
    );

    const openUpcomingMeeting = useCallback(
      async (event: CalendarEvent) => {
        if (!onViewMeeting && !onViewUpcomingMeeting) return;

        setNavigationError(null);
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
            "[HomeViewMinimal] Failed to open upcoming meeting:",
            error
          );
          setNavigationError(
            "Could not open meeting details. Please try again."
          );
        }
      },
      [members, onViewMeeting, onViewUpcomingMeeting]
    );

    const handleBriefingMeetingOpen = useCallback(
      (meeting: BriefingMeetingItem) => {
        if (meeting.kind === "completed") {
          onViewMeeting?.(meeting.id);
          return;
        }

        const event = upcomingEvents.find((item) => item.id === meeting.id);
        if (event) void openUpcomingMeeting(event);
      },
      [onViewMeeting, openUpcomingMeeting, upcomingEvents]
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
            await openUpcomingMeeting(event);
            return;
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
        onConnectIntegration,
        onOpenMcpSettings,
        onSendMessage,
        openUpcomingMeeting,
        onViewMeeting,
        onViewTask,
        onViewProjectTasks,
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

    // Idle state — chat-focused when a thread is active.
    // Recording start navigates to the live transcript as soon as meetingId
    // arrives; keep home interactive (no full-screen starting spinner).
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
            onViewSchedule={onViewSchedule}
            teamMembers={teamMembers}
            onOpenSettings={onOpenSettings}
            onConnectIntegration={handleConnectIntegrationFromChat}
            onSkipConnect={handleSkipConnectFromChat}
          />
          <EnhancedChatInput
            recording={recording}
            isLoading={isLoading}
            onSend={handleSendMessage}
            onStopGenerating={onStopGenerating}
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
                  onSkipConnect={handleSkipConnectFromChat}
                  onRetryFailed={handleRetryFailed}
                />
              ) : (
                <FollowUpChips
                  suggestions={followUpSuggestions}
                  onSelect={(text) => onSendMessage(text)}
                />
              )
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
          <div className={PAGE_CONTENT_CLASS}>
            {navigationError ? (
              <InlineNotice tone="error">{navigationError}</InlineNotice>
            ) : null}
            <AnimatePresence>
              {showProactiveDeck || briefingMeetings.length > 0 ? (
                <ProactiveDeck
                  deck={proactiveDeck}
                  onCardOpen={handleProactiveDeckTarget}
                  onEscalateBlocker={handleEscalateBlocker}
                  onSuggestionClick={onSendMessage}
                  userName={user?.name ?? undefined}
                  upcomingMeetings={upcomingEvents.length}
                  meetings={briefingMeetings}
                  onMeetingOpen={handleBriefingMeetingOpen}
                />
              ) : null}
            </AnimatePresence>

            {!showProactiveDeck && briefingMeetings.length === 0 ? (
              <EmptyState onSuggestionClick={onSendMessage} />
            ) : null}
          </div>
        </div>

        <EnhancedChatInput
          recording={recording}
          isLoading={isLoading}
          onSend={handleSendMessage}
          onStopGenerating={onStopGenerating}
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
                onSkipConnect={handleSkipConnectFromChat}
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
