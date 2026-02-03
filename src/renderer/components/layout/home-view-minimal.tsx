import { useState, useEffect, useRef, useCallback } from "react";
import {
  Microphone,
  Stop,
  SpinnerGap,
  Calendar,
  Users,
  CaretDown,
  CaretUp,
  Sparkle,
  ArrowSquareOut,
  FolderPlus,
  Play,
} from "@phosphor-icons/react";
import { Streamdown } from "streamdown";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../../lib/utils";
import { DateBadge } from "../ui/date-badge";
import { useCalendarEvents } from "../../hooks";
import type {
  AuthUser,
  RecordingState,
  TranscriptSegment,
  SpeakerLabel,
  CalendarEvent,
  SuggestionModifications,
  SuggestionApproveResponse,
  LinearTeamMember,
} from "../../../shared/types";
import type { ChatMessage } from "../chat/types";
import { ArtifactRenderer } from "../chat/artifacts";
import {
  RecentMeetingCard,
  type RecentMeetingData,
} from "../chat/recent-meeting-card";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";

interface HomeViewMinimalProps {
  user: AuthUser | null;
  recording: RecordingState | null;
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (message: string) => void;
  onStartRecording: () => void; // Simplified - uses system default microphone
  onStopRecording: () => void;
  lastCompletedMeeting?: RecentMeetingData | null;
  onViewMeeting?: (meetingId: string) => void;
  onAskAboutMeeting?: (meetingId: string) => void;
  onDismissLastMeeting?: () => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications,
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  onOpenSettings?: () => void;
}

export function HomeViewMinimal({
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
}: HomeViewMinimalProps) {
  const [liveTranscript, setLiveTranscript] = useState<TranscriptSegment[]>([]);
  const [showTranscript, setShowTranscript] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
    null,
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


  // Format elapsed time
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Subscribe to live transcript
  useEffect(() => {
    if (!isRecording) {
      setLiveTranscript([]);
      setShowTranscript(false);
      return;
    }

    const unsubscribe = window.collabute.transcription.onUpdate(
      (segment: TranscriptSegment) => {
        setLiveTranscript((prev) => {
          const existingIndex = prev.findIndex((s) => s.id === segment.id);
          if (existingIndex >= 0) {
            const updated = [...prev];
            updated[existingIndex] = segment;
            return updated;
          }
          return [...prev, segment];
        });
      },
    );

    return () => unsubscribe();
  }, [isRecording]);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, liveTranscript]);


  const handleStartRecording = useCallback(() => {
    // Simplified - no mic selection, uses system default
    onStartRecording();
  }, [onStartRecording]);

  const handleSendMessage = useCallback(
    (message: string, _attachments?: File[]) => {
      // For now, attachments are not yet supported in the backend
      // Will be implemented in Phase 4
      onSendMessage(message);
    },
    [onSendMessage],
  );


  // Starting state
  if (isStarting) {
    return (
      <div className="flex flex-col h-full bg-background">
        <div className="flex-1 flex flex-col items-center justify-center">
          <SpinnerGap
            size={48}
            weight="bold"
            className="text-amber-500 animate-spin mb-4"
          />
          <p className="text-neutral-400">Starting recording...</p>
        </div>
      </div>
    );
  }

  // Recording state
  if (isRecording) {
    return (
      <div className="flex flex-col h-full bg-background">
        {/* Recording header */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-neutral-900">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
            </span>
            <span className="text-sm font-medium text-white tabular-nums">
              {formatTime(recording?.elapsedSeconds || 0)}
            </span>
            {recording?.meetingName && (
              <span className="text-neutral-500 text-sm">
                {recording.meetingName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTranscript(!showTranscript)}
              className={cn(
                "px-3 py-1.5 text-xs rounded-md transition-colors",
                showTranscript
                  ? "bg-amber-600 text-white"
                  : "bg-neutral-800 text-neutral-400 hover:text-white",
              )}
            >
              {showTranscript ? "Chat" : "Transcript"}
            </button>
            <button
              type="button"
              onClick={onStopRecording}
              className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs rounded-md transition-colors"
            >
              <Stop size={12} weight="fill" />
              Stop
            </button>
          </div>
        </div>

        {/* Main content area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-4">
          <div className="max-w-2xl mx-auto">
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
            />
          ) : selectedEvent && !lastCompletedMeeting ? (
            // Show upcoming events list or event detail
            <UpcomingEventsSection
              selectedEvent={selectedEvent}
              allEvents={upcomingEvents}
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
          } else if (action === "open-folder" && payload && typeof payload === "object" && "name" in payload) {
            // Could open folder by name
          }
        }}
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
        {/* Back button */}
        <button
          type="button"
          onClick={() => setViewingEvent(null)}
          className="flex items-center gap-2 text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          <CaretUp size={16} weight="bold" className="rotate-[-90deg]" />
          <span className="text-sm">Back</span>
        </button>

        {/* Title */}
        <h1 className="text-2xl font-semibold text-white">
          {viewingEvent.title}
        </h1>

        {/* Metadata Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 rounded-md text-sm text-neutral-400">
            <Calendar size={14} weight="fill" />
            {formatTime(viewingEvent.startTime)}
          </div>

          {viewingEvent.attendees.length > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 rounded-md text-sm text-neutral-400">
              <Users size={14} weight="fill" />
              {viewingEvent.attendees.length} attendee
              {viewingEvent.attendees.length !== 1 ? "s" : ""}
            </div>
          )}

          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 rounded-full text-sm text-neutral-400 transition-colors"
          >
            <FolderPlus size={14} weight="fill" />
            Add to folder
          </button>

          {viewingEvent.meetingUrl && (
            <button
              type="button"
              onClick={() =>
                window.collabute.shell.openExternal(viewingEvent.meetingUrl!)
              }
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 rounded-md text-sm text-amber-400 transition-colors"
            >
              <ArrowSquareOut size={14} weight="bold" />
              Join meeting
            </button>
          )}
        </div>

        {/* Notes Area */}
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Write notes..."
          className="w-full min-h-[200px] p-4 bg-transparent text-neutral-200 placeholder:text-neutral-600 focus:outline-none resize-none"
        />

        {/* Start Recording */}
        <button
          type="button"
          onClick={onStartRecording}
          className="flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-500 rounded-xl text-white text-sm font-medium transition-colors"
        >
          <Play size={16} weight="fill" />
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
        <h2 className="text-lg font-medium text-white">Coming up</h2>
        {allEvents.length > 5 && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="text-sm text-neutral-500 hover:text-neutral-300 transition-colors"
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
            className="group flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-neutral-800/50 transition-colors"
          >
            <button
              type="button"
              onClick={() => setViewingEvent(e)}
              className="flex-1 flex items-center gap-3 text-left"
            >
              <DateBadge date={e.startTime} />

              {/* Event Info */}
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-neutral-200 truncate">
                  {e.title}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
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
                  className="p-1.5 text-neutral-400 hover:text-amber-400 hover:bg-amber-600/20 rounded transition-colors"
                >
                  <Microphone size={14} weight="fill" />
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-white bg-neutral-800 rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity">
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
                    className="p-1.5 text-neutral-400 hover:text-amber-400 hover:bg-amber-600/20 rounded transition-colors"
                  >
                    <ArrowSquareOut size={14} weight="bold" />
                  </button>
                  <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-white bg-neutral-800 rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity">
                    Join
                  </span>
                </div>
              )}
            </div>

            {/* Arrow indicator */}
            <button
              type="button"
              onClick={() => setViewingEvent(e)}
              className="p-1 text-neutral-600 hover:text-neutral-400 transition-colors"
            >
              <CaretDown size={14} weight="bold" className="rotate-[-90deg]" />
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

  const suggestions = [
    "What's on my schedule?",
    "Show my recent meetings",
    "Summarize my last meeting",
  ];

  return (
    <div className="flex flex-col items-center justify-center py-16">
      <h1 className="text-2xl font-medium text-white mb-2">
        {greeting}, {firstName}
      </h1>
      <p className="text-neutral-500 text-sm mb-8 text-center max-w-md">
        No upcoming meetings. Start a conversation with AI or begin recording.
      </p>
      <div className="flex flex-wrap gap-2 justify-center max-w-md">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="px-3 py-1.5 text-sm text-neutral-400 bg-neutral-900 rounded-md hover:bg-neutral-800 hover:text-white transition-colors"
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
}: {
  messages: ChatMessage[];
  onSuggestionClick: (question: string) => void;
  onViewMeeting?: (meetingId: string) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications,
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  isRecording?: boolean;
  onOpenSettings?: () => void;
}) {
  if (messages.length === 0) {
    return (
      <ChatEmptyState
        onSuggestionClick={onSuggestionClick}
        isRecording={isRecording}
      />
    );
  }

  return (
    <div className="space-y-4">
      {messages.map((message) => (
        <ChatBubble
          key={message.id}
          message={message}
          onViewMeeting={onViewMeeting}
          onSuggestionApprove={onSuggestionApprove}
          onSuggestionReject={onSuggestionReject}
          teamMembers={teamMembers}
          onConnectIntegration={onOpenSettings}
        />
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
    "Summarize my last meeting",
    "What do I have tomorrow?",
  ];

  const suggestions = isRecording ? meetingSuggestions : generalSuggestions;
  const title = isRecording ? "Ask about your meeting" : "How can I help?";
  const description = isRecording
    ? "I'm listening to your meeting. Ask me anything about what's being discussed."
    : "Ask me about your schedule, meetings, or anything else.";

  return (
    <div className="flex flex-col items-center justify-center py-8">
      <div className="w-12 h-12 rounded-full bg-amber-600/20 flex items-center justify-center mb-4">
        {isRecording ? (
          <Microphone size={24} weight="fill" className="text-amber-400" />
        ) : (
          <Sparkle size={24} weight="fill" className="text-amber-400" />
        )}
      </div>
      <h3 className="text-lg font-medium text-white mb-2">{title}</h3>
      <p className="text-neutral-500 text-sm mb-6 text-center max-w-sm">
        {description}
      </p>
      <div className="flex flex-wrap gap-2 justify-center max-w-md">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="px-3 py-1.5 text-sm text-neutral-400 bg-neutral-900 rounded-md hover:bg-neutral-800 hover:text-white transition-colors"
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
  if (segments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <AudioWaveformLarge level={audioLevel} />
        <p className="text-neutral-500 text-sm mt-4">Listening...</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {segments.map((segment) => (
        <div key={segment.id} className="flex gap-3">
          <span
            className={cn(
              "text-xs font-medium shrink-0 pt-1 w-16",
              segment.speaker === "me" ? "text-amber-400" : "text-emerald-400",
            )}
          >
            {formatSpeaker(segment.speaker)}
          </span>
          <p
            className={cn(
              "text-sm",
              segment.isFinal ? "text-neutral-200" : "text-neutral-500",
            )}
          >
            {segment.text}
          </p>
        </div>
      ))}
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
}: {
  message: ChatMessage;
  onViewMeeting?: (meetingId: string) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications,
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  onConnectIntegration?: () => void;
}) {
  const isUser = message.role === "user";

  // User message - simple bubble
  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex justify-end"
      >
        <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-amber-600 text-white">
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        </div>
      </motion.div>
    );
  }

  // Assistant message - with artifacts
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex justify-start"
    >
      <div className="max-w-[85%] space-y-2">
        {/* Artifacts rendered first */}
        <AnimatePresence mode="popLayout">
          {message.artifacts?.map((artifact) => (
            <motion.div
              key={artifact.id}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
            >
              <ArtifactRenderer
                artifact={artifact}
                onViewMeeting={onViewMeeting}
                onSuggestionApprove={onSuggestionApprove}
                onSuggestionReject={onSuggestionReject}
                teamMembers={teamMembers}
                onConnectIntegration={onConnectIntegration}
              />
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Text content */}
        {(message.content || message.isStreaming) && (
          <div className="bg-neutral-900 rounded-2xl px-4 py-3 text-neutral-200">
            {message.content ? (
              <div
                className={cn(
                  "prose prose-sm prose-invert max-w-none text-neutral-200",
                  "[&_p]:text-sm [&_p]:mb-2 [&_p:last-child]:mb-0",
                  "[&_ul]:list-disc [&_ul]:list-inside [&_ul]:text-sm [&_ul]:space-y-1 [&_ul]:mb-2",
                  "[&_ol]:list-decimal [&_ol]:list-inside [&_ol]:text-sm [&_ol]:space-y-1 [&_ol]:mb-2",
                  "[&_li]:text-neutral-200",
                  "[&_strong]:font-semibold [&_strong]:text-white",
                  "[&_code]:bg-neutral-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:text-amber-300",
                )}
              >
                <Streamdown parseIncompleteMarkdown={message.isStreaming}>
                  {message.content}
                </Streamdown>
              </div>
            ) : (
              <StreamingDots />
            )}
          </div>
        )}

        {message.error && (
          <p className="text-xs text-red-400 px-4">{message.error}</p>
        )}
      </div>
    </motion.div>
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
            className="w-1.5 bg-amber-500 rounded-full transition-all duration-75"
            style={{ height: `${height * 100}%` }}
          />
        );
      })}
    </div>
  );
}

function StreamingDots() {
  return (
    <span className="flex items-center gap-1">
      <span className="h-2 w-2 animate-pulse rounded-full bg-neutral-500" />
      <span
        className="h-2 w-2 animate-pulse rounded-full bg-neutral-500"
        style={{ animationDelay: "0.2s" }}
      />
      <span
        className="h-2 w-2 animate-pulse rounded-full bg-neutral-500"
        style={{ animationDelay: "0.4s" }}
      />
    </span>
  );
}

function formatSpeaker(speaker: SpeakerLabel): string {
  if (speaker === "me") return "You";
  if (speaker === "unknown") return "Speaker";
  if (speaker.startsWith("them-")) {
    const num = speaker.replace("them-", "");
    return `Speaker ${parseInt(num) + 1}`;
  }
  return speaker;
}
