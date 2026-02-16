import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import {
  MicrophoneIcon,
  SpinnerGapIcon,
  CalendarIcon,
  UsersIcon,
  CaretDownIcon,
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
import { DateBadge } from "../ui/date-badge";
import { BackButton } from "../ui/back-button";
import { useCalendarEvents } from "../../hooks";
import { trackEvent } from "../../lib/analytics/tracker";
import { TRANSCRIPT_EVENTS } from "../../lib/analytics/events";
import type {
  AuthUser,
  RecordingState,
  TranscriptSegment,
  CalendarEvent,
  SuggestionModifications,
  SuggestionApproveResponse,
  LinearTeamMember,
} from "../../../shared/types";
import type { ChatMessage, MessagePart } from "../chat/types";
import { ArtifactRenderer } from "../chat/artifacts";
import {
  isImageType,
  isPDFType,
  getFileTypeDisplayName,
} from "../../lib/file-utils";
import { shouldHideArtifact } from "../../lib/artifact-filter";
import {
  RecentMeetingCard,
  type RecentMeetingData,
} from "../chat/recent-meeting-card";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
} from "../../lib/speaker-colors";

interface HomeViewMinimalProps {
  user: AuthUser | null;
  recording: RecordingState | null;
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (message: string, attachments?: File[]) => void;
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
    lastCompletedMeeting,
    onViewMeeting,
    onAskAboutMeeting,
    onDismissLastMeeting,
    onSuggestionApprove,
    onSuggestionReject,
    teamMembers,
    onOpenSettings,
    onConnectIntegration,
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
            <div className="max-w-2xl mx-auto">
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
                  onSuggestionClick={(q) => onSendMessage(q)}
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
          <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">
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
        nextProps.lastCompletedMeeting?.title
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
          <div
            key={e.id}
            className="group flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-muted/60 transition-colors"
          >
            <button
              type="button"
              onClick={() => setViewingEvent(e)}
              className="flex-1 flex items-center gap-3 text-left"
            >
              <DateBadge date={e.startTime} />

              {/* Event Info */}
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-foreground truncate">
                  {e.title}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {formatTime(e.startTime)}
                </p>
              </div>
            </button>

            {/* Action buttons - visible on hover */}
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {/* Start Recording */}
              <div className="relative group/tooltip">
                <button
                  type="button"
                  onClick={(evt) => {
                    evt.stopPropagation();
                    onSelectEvent(e);
                    onStartRecording();
                  }}
                  className="p-1.5 text-muted-foreground hover:text-accent hover:bg-accent/20 rounded transition-colors"
                >
                  <MicrophoneIcon size={14} weight="fill" />
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity">
                  Record
                </span>
              </div>

              {/* Join meeting - only show if has meeting URL */}
              {e.meetingUrl && (
                <div className="relative group/tooltip">
                  <button
                    type="button"
                    onClick={(evt) => {
                      evt.stopPropagation();
                      window.collabute.shell.openExternal(e.meetingUrl!);
                    }}
                    className="p-1.5 text-muted-foreground hover:text-accent hover:bg-accent/20 rounded transition-colors"
                  >
                    <ArrowSquareOutIcon size={14} weight="bold" />
                  </button>
                  <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity">
                    Join
                  </span>
                </div>
              )}
            </div>

            {/* Arrow indicator */}
            <button
              type="button"
              onClick={() => setViewingEvent(e)}
              className="p-1 text-muted-foreground hover:text-foreground transition-colors"
            >
              <CaretDownIcon
                size={14}
                weight="bold"
                className="rotate-[-90deg]"
              />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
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
  onSuggestionClick,
  onViewMeeting,
  onSuggestionApprove,
  onSuggestionReject,
  teamMembers,
  isRecording = false,
  onOpenSettings,
  onConnectIntegration,
}: {
  messages: ChatMessage[];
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
    <div className="space-y-12">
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
      <p className="text-muted-foreground text-sm mb-6 text-center max-w-sm">
        {description}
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
  onViewMeeting,
  onSuggestionApprove,
  onSuggestionReject,
  teamMembers,
  onConnectIntegration,
  onConfirmAction,
  onRetryFailed,
}: {
  message: ChatMessage;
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
        <MessageContent from="user">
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
              <span className="text-sm whitespace-pre-wrap">{textContent}</span>
            )}
          </div>
        </MessageContent>
      </Message>
    );
  }

  // Assistant message - with artifacts
  return (
    <Message from="assistant">
      <div className="space-y-2">
        {/* Text content */}
        {(message.content || message.isStreaming) && (
          <MessageContent from="assistant" isStreaming={message.isStreaming}>
            {message.content ? (
              <MessageResponse isStreaming={message.isStreaming}>
                {message.content}
              </MessageResponse>
            ) : (
              <StreamingIndicator />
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
          </MessageContent>
        )}

        {/* Artifacts rendered after text */}
        <AnimatePresence mode="wait">
          {message.artifacts
            ?.filter((artifact) => {
              // Filter out artifacts that should be hidden (defensive measure)
              // Only filter completed artifacts - loading artifacts should still show
              if (artifact.status === "complete" && artifact.data) {
                // Check if this completed artifact should be hidden
                // artifact.data matches ToolResultInfo['result'] structure
                const shouldHide = shouldHideArtifact(
                  artifact.toolName,
                  artifact.data as { type: string; [key: string]: unknown }
                );
                return !shouldHide;
              }
              // Keep loading artifacts and error artifacts visible
              return true;
            })
            .map((artifact, index) => (
              <motion.div
                key={artifact.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 0.15,
                  delay: index * 0.02, // Reduced delay
                }}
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
                />
              </motion.div>
            ))}
        </AnimatePresence>
      </div>
    </Message>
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
