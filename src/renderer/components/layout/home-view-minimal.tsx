import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import {
  MicrophoneIcon,
  SpinnerGapIcon,
  CalendarIcon,
  UsersIcon,
  CaretDownIcon,
  CaretRightIcon,
  SparkleIcon,
  ArrowSquareOutIcon,
  FolderPlusIcon,
  PlayIcon,
  FileIcon,
  ImageIcon,
} from "@phosphor-icons/react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";
import { StreamingIndicator } from "../chat/streaming-indicator";
import { Message, MessageContent, MessageResponse } from "../chat/message";
import { ChainOfThought } from "../chat/chain-of-thought";
import { LlmFeedback } from "../chat/llm-feedback";
import { BackButton } from "../ui/back-button";
import { useCalendarEvents } from "../../hooks";
import { useTeamMembers } from "../../hooks/use-team-queries";
import { trackEvent } from "../../lib/analytics/tracker";
import { TRANSCRIPT_EVENTS } from "../../lib/analytics/events";
import type {
  AuthUser,
  RecordingState,
  TranscriptSegment,
  CalendarEvent,
  MeetingListItem,
  RetrievalSummaryPayload,
  SuggestionModifications,
  SuggestionApproveResponse,
  LinearTeamMember,
} from "../../../shared/types";
import type {
  ChatMessage,
  MessagePart,
  DisambiguationPromptArtifactData,
} from "../chat/types";
import { ArtifactRenderer } from "../chat/artifacts";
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
import {
  RecentMeetingCard,
  type RecentMeetingData,
} from "../chat/recent-meeting-card";
import { MeetingCardMinimal } from "../meetings/meeting-card-minimal";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";
import { DisambiguationAccordion } from "../chat/disambiguation/disambiguation-accordion";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
} from "../../lib/speaker-colors";

function getLatestDisambiguationPrompt(
  messages: ChatMessage[]
): DisambiguationPromptArtifactData | null {
  for (let messageIndex = messages.length - 1; messageIndex >= 0; messageIndex -= 1) {
    const message = messages[messageIndex];
    if (message.role !== "assistant" || !message.artifacts?.length) continue;

    for (
      let artifactIndex = message.artifacts.length - 1;
      artifactIndex >= 0;
      artifactIndex -= 1
    ) {
      const artifact = message.artifacts[artifactIndex];
      if (artifact.status !== "complete" || !artifact.data) continue;

      const data = artifact.data as { type?: string };
      if (data.type === "disambiguation_prompt") {
        return artifact.data as DisambiguationPromptArtifactData;
      }
    }
  }

  return null;
}

function shouldSuppressInlineDisambiguationArtifact(artifact: {
  type: string;
  toolName: string;
}): boolean {
  return (
    artifact.type === "disambiguation_prompt" ||
    artifact.toolName === "requestDisambiguation" ||
    artifact.toolName === "resolveDisambiguationSelection"
  );
}

interface HomeViewMinimalProps {
  user: AuthUser | null;
  recording: RecordingState | null;
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (message: string, attachments?: File[]) => void;
  onSubmitSelection?: (
    pendingId: string,
    optionId: string,
    optionLabel?: string
  ) => Promise<void>;
  onStartRecording: () => void; // Simplified - uses system default microphone
  onStopRecording: () => void;
  lastCompletedMeeting?: RecentMeetingData | null;
  onViewMeeting?: (meetingId: string) => void;
  onAskAboutMeeting?: (meetingId: string) => void;
  onDismissLastMeeting?: () => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  onOpenSettings?: () => void;
  /** Opens settings to integrations tab (e.g. for Connect Linear) */
  onConnectIntegration?: () => void;
  prefillMessage?: string;
  prefillNonce?: number;
  onPrefillApplied?: () => void;
}

export const HomeViewMinimal = memo(
  function HomeViewMinimal({
    user,
    recording,
    messages,
    isLoading,
    onSendMessage,
    onStartRecording,
    onStopRecording,
    onSubmitSelection,
    lastCompletedMeeting,
    onViewMeeting,
    onAskAboutMeeting,
    onDismissLastMeeting,
    onSuggestionApprove,
    onSuggestionReject,
    teamMembers,
    onOpenSettings,
    onConnectIntegration,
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
    const scrollRef = useRef<HTMLDivElement>(null);

    // Use cached calendar events with stale-while-revalidate
    const { data: upcomingEvents = [] } = useCalendarEvents(24);
    const { data: members = [] } = useTeamMembers();

    const currentUserProfile = useMemo(() => {
      if (!user) {
        return { displayName: "User", avatarUrl: null as string | null };
      }

      const normalizedEmail = user.email.trim().toLowerCase();
      const matchedMember =
        members.find((member) => member.userId === user.id) ??
        members.find((member) => member.email.trim().toLowerCase() === normalizedEmail);

      const fallbackNameFromEmail = normalizedEmail.split("@")[0]?.trim() || "User";
      const displayName =
        matchedMember?.name?.trim() ||
        user.name?.trim() ||
        fallbackNameFromEmail ||
        "User";

      return {
        displayName,
      };
    }, [members, user]);

    const isRecording = recording?.status === "recording";
    const isStarting = recording?.status === "starting";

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

    // Smart auto-scroll: only scroll if user is near bottom
    useEffect(() => {
      if (!scrollRef.current) return;

      const container = scrollRef.current;
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 150; // 150px threshold

      // Only auto-scroll if user is near bottom
      if (isNearBottom) {
        // Use requestAnimationFrame to ensure DOM has updated
        requestAnimationFrame(() => {
          if (container) {
            container.scrollTo({
              top: container.scrollHeight,
              behavior: "smooth",
            });
          }
        });
      }
    }, [messages, liveTranscript]);

    const handleStartRecording = useCallback(() => {
      // Simplified - no mic selection, uses system default
      onStartRecording();
    }, [onStartRecording]);

    const handleSendMessage = useCallback(
      (message: string, attachments?: File[]) => {
        onSendMessage(message, attachments);
      },
      [onSendMessage]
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
                  onSuggestionClick={(q) => onSendMessage(q)}
                  onDisambiguationSelect={onSubmitSelection}
                  onViewMeeting={onViewMeeting}
                  onSuggestionApprove={onSuggestionApprove}
                  onSuggestionReject={onSuggestionReject}
                  teamMembers={teamMembers}
                  isRecording={true}
                  onOpenSettings={onOpenSettings}
                  onConnectIntegration={onConnectIntegration}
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
            showSuggestions={true}
            placeholder="Ask about this meeting..."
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
                onSuggestionClick={(q) => onSendMessage(q)}
                onViewMeeting={onViewMeeting}
                onSuggestionApprove={onSuggestionApprove}
                onSuggestionReject={onSuggestionReject}
                teamMembers={teamMembers}
                isRecording={false}
                onOpenSettings={onOpenSettings}
                onConnectIntegration={onConnectIntegration}
              />
            ) : upcomingEvents.length > 0 && !lastCompletedMeeting ? (
              // Collapsible "Your schedule" - progressive disclosure
              <CollapsibleScheduleSection
                events={upcomingEvents}
                selectedEvent={selectedEvent}
                onSelectEvent={setSelectedEvent}
                onStartRecording={handleStartRecording}
              />
            ) : !lastCompletedMeeting ? (
              // Empty state (only if no recent meeting card)
              <EmptyState user={user} onSuggestionClick={onSendMessage} />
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
            onSubmitSelection ? (
              <DisambiguationAccordion
                prompt={getLatestDisambiguationPrompt(messages)}
                disabled={isLoading}
                onSelect={onSubmitSelection}
              />
            ) : null
          }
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
}: {
  events: CalendarEvent[];
  selectedEvent: CalendarEvent | null;
  onSelectEvent: (event: CalendarEvent | null) => void;
  onStartRecording: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (events.length === 0) return null;
  if (!selectedEvent) return null;

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/50 transition-colors"
      >
        <span className="text-sm font-medium text-foreground">
          Your schedule
        </span>
        <span className="text-xs text-muted-foreground">
          {events.length} {events.length === 1 ? "event" : "events"}
        </span>
        <CaretDownIcon
          weight="bold"
          className={cn(
            "w-4 h-4 text-muted-foreground transition-transform",
            expanded && "rotate-180"
          )}
        />
      </button>
      {expanded && (
        <div className="border-t border-border px-4 py-4">
          <UpcomingEventsSection
            selectedEvent={selectedEvent}
            allEvents={events}
            onSelectEvent={onSelectEvent}
            onStartRecording={onStartRecording}
          />
        </div>
      )}
    </div>
  );
}

// Upcoming Events Section - List view and Detail view
function UpcomingEventsSection({
  selectedEvent: _selectedEvent,
  allEvents,
  onSelectEvent,
  onStartRecording,
}: {
  selectedEvent: CalendarEvent;
  allEvents: CalendarEvent[];
  onSelectEvent: (event: CalendarEvent | null) => void;
  onStartRecording: () => void;
}) {
  const [viewingEvent, setViewingEvent] = useState<CalendarEvent | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [notes, setNotes] = useState("");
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

  // Detail View - when an event is clicked
  if (viewingEvent) {
    return (
      <div className="space-y-6">
        {/* Header with back + title */}
        <div className="flex items-center gap-2.5">
          <BackButton
            onClick={() => setViewingEvent(null)}
            size="xs"
            aria-label="Back to calendar"
          />
          <h1 className="text-2xl font-semibold text-foreground">
            {viewingEvent.title}
          </h1>
        </div>

        {/* Metadata Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-muted rounded-md text-sm text-muted-foreground">
            <CalendarIcon size={14} weight="fill" />
            {formatTime(viewingEvent.startTime)}
          </div>

          {viewingEvent.attendees.length > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-muted rounded-md text-sm text-muted-foreground">
              <UsersIcon size={14} weight="fill" />
              {viewingEvent.attendees.length} attendee
              {viewingEvent.attendees.length !== 1 ? "s" : ""}
            </div>
          )}

          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-muted hover:bg-muted/80 rounded-full text-sm text-muted-foreground transition-colors"
          >
            <FolderPlusIcon size={14} weight="fill" />
            Add to folder
          </button>

          {viewingEvent.meetingUrl && (
            <button
              type="button"
              onClick={() =>
                window.collabute.shell.openExternal(viewingEvent.meetingUrl!)
              }
              className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/20 hover:bg-accent/30 rounded-md text-sm text-accent transition-colors"
            >
              <ArrowSquareOutIcon size={14} weight="bold" />
              Join meeting
            </button>
          )}
        </div>

        {/* Notes Area */}
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Write notes..."
          className="w-full min-h-[200px] p-4 bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none resize-none"
        />

        {/* Start Recording */}
        <button
          type="button"
          onClick={onStartRecording}
          className="flex items-center gap-2 px-5 py-2.5 bg-accent hover:bg-accent/90 rounded-xl text-white text-sm font-medium transition-colors"
        >
          <PlayIcon size={16} weight="fill" />
          Start Recording
        </button>
      </div>
    );
  }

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
      <div className="space-y-0.5">
        {displayEvents.map((e) => (
          <MeetingCardMinimal
            key={e.id}
            meeting={toUpcomingMeetingCard(e)}
            className="border-none"
            onClick={() => setViewingEvent(e)}
            showFolderControl={false}
            metadataOverride={formatTime(e.startTime)}
            footerActions={
              <>
                <button
                  type="button"
                  onClick={() => setViewingEvent(e)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                >
                  <span>View details</span>
                  <CaretRightIcon size={12} weight="bold" />
                </button>
                <div className="w-px bg-border/80" />
                <button
                  type="button"
                  onClick={() => {
                    onSelectEvent(e);
                    onStartRecording();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                >
                  <MicrophoneIcon size={12} weight="fill" />
                  <span>Record</span>
                </button>
              </>
            }
          />
        ))}
      </div>
    </div>
  );
}

function toUpcomingMeetingCard(event: CalendarEvent): MeetingListItem {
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
  };
}

// Empty state when no events - suggestions for general AI chat
function EmptyState({
  user,
  onSuggestionClick,
}: {
  user: AuthUser | null;
  onSuggestionClick: (suggestion: string) => void;
}) {
  const firstName = user?.name?.split(" ")[0] || "there";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const suggestions = ["What's on my schedule?", "Show my recent meetings"];

  return (
    <div className="flex flex-col items-center justify-center py-12">
      <h1 className="text-2xl font-medium text-foreground mb-2">
        {greeting}, {firstName}
      </h1>
      <p className="text-muted-foreground text-sm mb-8 text-center max-w-md">
        No upcoming meetings. Start a conversation with AI or begin recording.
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
  onSuggestionApprove,
  onSuggestionReject,
  teamMembers,
  isRecording = false,
  onOpenSettings,
  onConnectIntegration,
  onDisambiguationSelect,
}: {
  messages: ChatMessage[];
  currentUserName: string;
  onSuggestionClick: (question: string) => void;
  onViewMeeting?: (meetingId: string) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  isRecording?: boolean;
  onOpenSettings?: () => void;
  onConnectIntegration?: () => void;
  onDisambiguationSelect?: (
    pendingId: string,
    optionId: string
  ) => Promise<void>;
}) {
  if (messages.length === 0) {
    return (
      <ChatEmptyState
        onSuggestionClick={onSuggestionClick}
        isRecording={isRecording}
      />
    );
  }

  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="space-y-7">
      {/* Limit to last 100 messages for performance (virtual scrolling) */}
      {messages.slice(-100).map((message, index) => (
        <motion.div
          key={message.id}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: shouldReduceMotion ? 0 : 0.15,
            delay: index * 0.02, // Reduced delay
            ease: "easeOut",
          }}
        >
          <ChatBubble
            message={message}
            currentUserName={currentUserName}
            onViewMeeting={onViewMeeting}
            onSuggestionApprove={onSuggestionApprove}
            onSuggestionReject={onSuggestionReject}
            teamMembers={teamMembers}
            onConnectIntegration={onConnectIntegration ?? onOpenSettings}
            onConfirmAction={(pendingId, confirmed, modifications) =>
              window.collabute.chat.confirmAction({
                pendingId,
                confirmed,
                modifications,
              })
            }
            onRetryFailed={(titles) =>
              onSuggestionClick(`Retry creating these tasks: ${titles.join(", ")}`)
            }
            onDisambiguationSelect={onDisambiguationSelect}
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
          <MicrophoneIcon size={24} weight="fill" className="text-accent" />
        ) : (
          <SparkleIcon size={24} weight="fill" className="text-accent" />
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
        <FileIcon size={18} weight="fill" className="text-red-300 shrink-0" />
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
        <ImageIcon size={18} weight="fill" className="text-blue-300 shrink-0" />
      ) : (
        <FileIcon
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

// Chat bubble with artifacts support
function ChatBubble({
  message,
  currentUserName,
  onViewMeeting,
  onSuggestionApprove,
  onSuggestionReject,
  teamMembers,
  onConnectIntegration,
  onConfirmAction,
  onRetryFailed,
  onDisambiguationSelect,
}: {
  message: ChatMessage;
  currentUserName: string;
  onViewMeeting?: (meetingId: string) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  onConnectIntegration?: () => void;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{ success: boolean; result?: Record<string, unknown>; error?: string }>;
  onRetryFailed?: (failedTitles: string[]) => void;
  onDisambiguationSelect?: (
    pendingId: string,
    optionId: string
  ) => Promise<void>;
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
        shouldSuppressInlineDisambiguationArtifact({
          type: artifact.type,
          toolName: artifact.toolName,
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
  const traceSteps = normalizeAssistantToolTrace({
    assistantParts: message.assistantParts,
    artifacts: message.artifacts,
    isStreaming: Boolean(message.isStreaming),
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
        {traceSteps.length > 0 && (
          <ChainOfThought
            steps={traceSteps}
            isStreaming={message.isStreaming}
            className="!my-3"
          />
        )}

        {message.assistantParts && message.assistantParts.length > 0 ? (
          <AnimatePresence mode="wait">
            {message.assistantParts.map((part, index, parts) => {
              if (part.type === "text_chunk") {
                return (
                  <MessageContent
                    key={part.id}
                    from="assistant"
                    isStreaming={message.isStreaming}
                    className="text-[13px] leading-5"
                  >
                    {part.text ? (
                      <MessageResponse isStreaming={message.isStreaming}>
                        {part.text}
                      </MessageResponse>
                    ) : (
                      <StreamingIndicator />
                    )}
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
                const artifact = visibleArtifacts.find(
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
                    className="my-3"
                  >
                    <ArtifactRenderer
                      artifact={artifact}
                      onViewMeeting={onViewMeeting}
                      onSuggestionApprove={onSuggestionApprove}
                      onSuggestionReject={onSuggestionReject}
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
                  <MessageResponse isStreaming={message.isStreaming}>
                    {message.content}
                  </MessageResponse>
                ) : (
                  <StreamingIndicator />
                )}
              </MessageContent>
            )}
            <RetrievalEvidence summary={message.retrievalSummary} />
            <AnimatePresence mode="wait">
              {visibleArtifacts.map((artifact, index) => (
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
                    onSuggestionApprove={onSuggestionApprove}
                    onSuggestionReject={onSuggestionReject}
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
}

function RetrievalEvidence({
  summary,
}: {
  summary?: RetrievalSummaryPayload;
}) {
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
            <div key={trace.nodeId} className="text-[10px] text-muted-foreground">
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
