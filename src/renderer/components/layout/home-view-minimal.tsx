import { ChatPendingBar } from "@renderer/features/chat/components/chat-pending-bar";
import { useState, useCallback, useMemo, memo } from "react";
import { HomeChatThread } from "@renderer/features/chat/components/home-chat-thread";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { useCalendarEvents } from "@renderer/hooks";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import {
  type AuthUser,
  type RecordingState,
  type RecordingStartOptions,
  type CalendarEvent,
  type LinearTeamMember,
} from "@shared/types";
import type {
  ChatMessage,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import {
  getLatestPendingChatAction,
  getPendingChatActions,
} from "@renderer/features/chat/components/action-tray";
import { FlowHome } from "@renderer/features/home/components/flow-home";
import { EnhancedChatInput } from "@renderer/features/chat/components/enhanced-input/enhanced-chat-input";
import { FollowUpChips } from "@renderer/features/chat/components/follow-up-chips";
import { selectVisibleFollowUpSuggestions } from "@renderer/features/chat/lib/follow-up-suggestions";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import type { MessageQueue } from "@renderer/features/chat/hooks/use-message-queue";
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
import {
  BrowserSplitView,
  FillThisPageChip,
  useFillThisPageAvailable,
} from "@renderer/features/browser";
import { t } from "@renderer/lib/i18n";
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
  messageQueue?: MessageQueue;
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
    >
  ) => Promise<boolean>; // Simplified - uses system default microphone
  onStopRecording: () => void;
  onViewMeeting?: (meetingId: string) => void;
  onViewSchedule?: (scheduleId: string) => void;
  onViewUpcomingMeeting?: (context: UpcomingMeetingContext) => void;
  /** Flow home's job and inbox links. */
  onOpenActivity?: () => void;
  teamMembers?: LinearTeamMember[];
  onOpenSettings?: () => void;
  /** Settings › Refer & earn. */
  onOpenReferrals?: () => void;
  /** Opens settings to integrations tab (e.g. for Connect Linear) */
  onConnectIntegration?: () => void;
  prefillMessage?: string;
  prefillNonce?: number;
  onPrefillApplied?: () => void;
  /** Active home session, or "new" before the first message is stored. */
  draftKey?: string;
}

export const HomeViewMinimal = memo(
  function HomeViewMinimal({
    user,
    recording,
    messages,
    isLoading,
    onSendMessage,
    onStopGenerating,
    messageQueue,
    onConfirmAction,
    onStartRecording,
    onStopRecording,
    onSubmitSelection,
    onViewMeeting,
    onViewSchedule,
    onViewUpcomingMeeting,
    onOpenActivity,
    teamMembers,
    onOpenSettings,
    onOpenReferrals,
    onConnectIntegration,
    prefillMessage,
    prefillNonce,
    onPrefillApplied,
    draftKey = "new",
  }: HomeViewMinimalProps) {
    const [navigationError, setNavigationError] = useState<string | null>(null);

    // Use cached calendar events with stale-while-revalidate
    const { data: upcomingEvents = [] } = useCalendarEvents(24);
    const { data: members = [] } = useTeamMembers();
    const currentUserProfile = useMemo(() => {
      if (!user) {
        return { displayName: t("User"), avatarUrl: null as string | null };
      }

      const normalizedEmail = user.email.trim().toLowerCase();
      const matchedMember =
        members.find((member) => member.userId === user.id) ??
        members.find(
          (member) => member.email.trim().toLowerCase() === normalizedEmail
        );

      const fallbackNameFromEmail =
        normalizedEmail.split("@")[0]?.trim() || t("User");
      const displayName =
        matchedMember?.name?.trim() ||
        user.name?.trim() ||
        fallbackNameFromEmail ||
        t("User");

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
        await onSendMessage(
          buildSkipContinueMessage(data.integrationName, data.integrationType),
          undefined,
          {
            hidden: true,
            dismissConnectPromptId: artifactId,
            providerContext: {
              ...data.resume?.providerContext,
              skippedIntegrations: mergeSkippedIntegrations(
                data.resume?.providerContext?.skippedIntegrations,
                data
              ),
            },
          }
        );
      },
      [onSendMessage]
    );

    const activeChatAction = useMemo(
      () => getLatestPendingChatAction(messages),
      [messages]
    );
    const pendingChatActions = useMemo(
      () => getPendingChatActions(messages),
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
            t("Could not open meeting details. Please try again.")
          );
        }
      },
      [members, onViewMeeting, onViewUpcomingMeeting]
    );

    // Idle state — chat-focused when a thread is active.
    // Recording start navigates to the live transcript as soon as meetingId
    // arrives; keep home interactive (no full-screen starting spinner).
    const threadOpen = messages.length > 0;
    const fillThisPageAvailable = useFillThisPageAvailable();
    const composerTopContent =
      pendingChatActions.length > 0 ? (
        <ChatPendingBar actions={pendingChatActions} />
      ) : (
        <FollowUpChips
          suggestions={threadOpen ? followUpSuggestions : []}
          onSelect={(text) => onSendMessage(text)}
          leading={
            fillThisPageAvailable && !isLoading ? (
              <FillThisPageChip onSelect={(text) => onSendMessage(text)} />
            ) : null
          }
        />
      );

    return (
      <BrowserSplitView>
        <div className="flex h-full flex-col bg-background">
          {threadOpen ? (
            <HomeChatThread
              conversationId={draftKey === "new" ? null : draftKey}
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
              onDisambiguationSelect={
                onSubmitSelection
                  ? (pendingId, optionId) =>
                      onSubmitSelection(pendingId, optionId)
                  : undefined
              }
            />
          ) : (
            <div className="flex-1 overflow-y-auto overscroll-contain">
              <FlowHome
                userName={currentUserProfile.displayName}
                recording={recording}
                events={upcomingEvents}
                onOpenEvent={(event) => void openUpcomingMeeting(event)}
                onRecordEvent={(event: CalendarEvent) =>
                  void handleStartRecording({
                    title: event.title,
                    calendarEventId: event.id,
                    meetingUrl: event.meetingUrl ?? undefined,
                  })
                }
                onOpenActivity={onOpenActivity}
                userId={user?.id ?? null}
                onOpenReferrals={onOpenReferrals}
                notice={
                  navigationError ? (
                    <InlineNotice tone="error">{navigationError}</InlineNotice>
                  ) : null
                }
              />
            </div>
          )}

          <EnhancedChatInput
            draftKey={draftKey}
            recording={recording}
            isLoading={isLoading}
            onSend={handleSendMessage}
            onStopGenerating={onStopGenerating}
            messageQueue={messageQueue}
            onStartRecording={handleStartRecording}
            onStopRecording={onStopRecording}
            contextType="home"
            showRecording={true}
            showAttachments={true}
            showCommands={true}
            showSuggestions={true}
            placeholder={t("Ask anything")}
            prefillMessage={prefillMessage}
            prefillNonce={prefillNonce}
            onPrefillApplied={onPrefillApplied}
            topContent={composerTopContent}
            suppressCommandPalette={Boolean(activeChatAction)}
            onNavigate={(path, params) => {
              if (path === "meeting" && params?.id) {
                onViewMeeting?.(params.id);
              }
            }}
            onAction={(action, payload) => {
              if (action === "show-suggestions") {
                // Could navigate to suggestions view or show modal
                return;
              }
              if (
                !threadOpen &&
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
      </BrowserSplitView>
    );
  },
  (prevProps, nextProps) => {
    // Custom comparison - only re-render if key props change
    return (
      prevProps.user?.id === nextProps.user?.id &&
      prevProps.recording?.status === nextProps.recording?.status &&
      prevProps.recording?.meetingId === nextProps.recording?.meetingId &&
      prevProps.messages === nextProps.messages &&
      prevProps.isLoading === nextProps.isLoading &&
      prevProps.messageQueue === nextProps.messageQueue &&
      prevProps.onOpenActivity === nextProps.onOpenActivity &&
      prevProps.prefillNonce === nextProps.prefillNonce &&
      prevProps.prefillMessage === nextProps.prefillMessage &&
      prevProps.draftKey === nextProps.draftKey
    );
  }
);
