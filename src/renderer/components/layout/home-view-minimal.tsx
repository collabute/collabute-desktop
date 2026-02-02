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
  AudioDevice,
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

interface HomeViewMinimalProps {
  user: AuthUser | null;
  recording: RecordingState | null;
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (message: string) => void;
  onStartRecording: (microphoneDeviceId?: string) => void;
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
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [selectedMic, setSelectedMic] = useState<string | null>(null);
  const [showMicDropdown, setShowMicDropdown] = useState(false);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const micDropdownRef = useRef<HTMLDivElement>(null);

  // Use cached calendar events with stale-while-revalidate
  const { data: upcomingEvents = [] } = useCalendarEvents(24);

  const isRecording = recording?.status === "recording";
  const isStarting = recording?.status === "starting";

  // Load audio devices
  useEffect(() => {
    async function loadDevices() {
      try {
        const devices = await window.collabute.audio.listDevices();
        const mics = devices.filter((d) => d.isInput);
        setAudioDevices(mics);
        if (mics.length > 0 && !selectedMic) {
          setSelectedMic(mics[0].id);
        }
      } catch (error) {
        console.error("Failed to load audio devices:", error);
      }
    }
    loadDevices();
  }, [selectedMic]);

  // Auto-select the first upcoming event when events load
  useEffect(() => {
    if (upcomingEvents.length > 0 && !selectedEvent) {
      setSelectedEvent(upcomingEvents[0]);
    }
  }, [upcomingEvents, selectedEvent]);

  // Close mic dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        micDropdownRef.current &&
        !micDropdownRef.current.contains(event.target as Node)
      ) {
        setShowMicDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Format elapsed time
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Format event time
  const formatEventTime = (dateStr: string): string => {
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

    if (isToday) {
      const diffMs = date.getTime() - now.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 0) return `Started ${Math.abs(diffMins)} min ago`;
      if (diffMins === 0) return "Starting now";
      if (diffMins < 60) return `Starts in ${diffMins} min`;
      return `Today at ${time}`;
    }
    if (isTomorrow) return `Tomorrow at ${time}`;
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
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

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSendMessage(trimmed);
    setInput("");
  }, [input, isLoading, onSendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleStartRecording = () => {
    onStartRecording(selectedMic || undefined);
  };

  const handleSuggestTopics = useCallback(() => {
    const message = isRecording
      ? "Based on what's been discussed so far, suggest some follow-up questions I could ask"
      : "What are some good questions I could ask about my meetings or schedule?";
    onSendMessage(message);
  }, [isRecording, onSendMessage]);

  const selectedMicLabel =
    audioDevices.find((d) => d.id === selectedMic)?.name || "Select Microphone";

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
              />
            )}
          </div>
        </div>

        {/* Bottom input */}
        <BottomInputBar
          input={input}
          setInput={setInput}
          isLoading={isLoading}
          isRecording={true}
          recordingTime={formatTime(recording?.elapsedSeconds || 0)}
          audioLevel={recording?.audioLevel || 0}
          onSend={handleSend}
          onKeyDown={handleKeyDown}
          onStopRecording={onStopRecording}
          placeholder="Ask about this meeting..."
          onSuggestTopics={handleSuggestTopics}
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

      {/* Bottom input bar - Granola style */}
      <BottomInputBar
        input={input}
        setInput={setInput}
        isLoading={isLoading}
        isRecording={false}
        onSend={handleSend}
        onKeyDown={handleKeyDown}
        onStartRecording={handleStartRecording}
        placeholder="Ask anything"
        // Mic dropdown
        showMicDropdown={showMicDropdown}
        setShowMicDropdown={setShowMicDropdown}
        micDropdownRef={micDropdownRef}
        audioDevices={audioDevices}
        selectedMic={selectedMic}
        selectedMicLabel={selectedMicLabel}
        onSelectMic={setSelectedMic}
        // Event info for left button
        nextEvent={selectedEvent}
        // Suggest topics
        onSuggestTopics={handleSuggestTopics}
      />
    </div>
  );
}

// Upcoming Events Section - List view and Detail view
function UpcomingEventsSection({
  selectedEvent,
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
}: {
  message: ChatMessage;
  onViewMeeting?: (meetingId: string) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications,
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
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
                onConnectIntegration={onOpenSettings}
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

// Bottom input bar - Granola style
function BottomInputBar({
  input,
  setInput,
  isLoading,
  isRecording,
  recordingTime,
  audioLevel,
  onSend,
  onKeyDown,
  onStartRecording,
  onStopRecording,
  placeholder,
  showMicDropdown,
  setShowMicDropdown,
  micDropdownRef,
  audioDevices,
  selectedMic,
  selectedMicLabel,
  onSelectMic,
  nextEvent,
  onSuggestTopics,
}: {
  input: string;
  setInput: (value: string) => void;
  isLoading: boolean;
  isRecording: boolean;
  recordingTime?: string;
  audioLevel?: number;
  onSend: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  placeholder: string;
  showMicDropdown?: boolean;
  setShowMicDropdown?: (show: boolean) => void;
  micDropdownRef?: React.RefObject<HTMLDivElement>;
  audioDevices?: AudioDevice[];
  selectedMic?: string | null;
  selectedMicLabel?: string;
  onSelectMic?: (deviceId: string) => void;
  nextEvent?: CalendarEvent | null;
  onSuggestTopics?: () => void;
}) {
  const formatEventTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = date.getTime() - now.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 0) return "Now";
    if (diffMins === 0) return "Now";
    if (diffMins < 60) return `${diffMins}m`;

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <div className="px-6 pb-6 pt-3">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-2">
          {/* Left: Recording/Mic button */}
          <div className="relative" ref={micDropdownRef}>
            {isRecording ? (
              // Recording indicator
              <button
                type="button"
                onClick={onStopRecording}
                className="flex items-center gap-2 h-10 px-4 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-md text-sm transition-colors"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                </span>
                <span className="text-white font-medium tabular-nums">
                  {recordingTime}
                </span>
                <AudioWaveformSmall level={audioLevel || 0} />
              </button>
            ) : (
              // Start recording / mic select button
              <button
                type="button"
                onClick={() => setShowMicDropdown?.(!showMicDropdown)}
                className="flex items-center gap-2 h-10 px-4 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-md text-sm transition-colors"
              >
                <Microphone
                  size={16}
                  weight="fill"
                  className="text-neutral-400"
                />
                <span className="text-neutral-300">
                  {nextEvent
                    ? `Starts ${formatEventTime(nextEvent.startTime)}`
                    : "Record"}
                </span>
                <CaretUp size={12} weight="bold" className="text-neutral-500" />
              </button>
            )}

            {/* Mic dropdown */}
            {showMicDropdown && !isRecording && (
              <div className="absolute bottom-full left-0 mb-2 w-64 bg-neutral-900 border border-neutral-800 rounded-lg shadow-xl overflow-hidden z-50">
                {/* Mic selection */}
                <div className="p-2 border-b border-neutral-800">
                  <p className="text-xs text-neutral-500 px-2 py-1">
                    Microphone
                  </p>
                  {audioDevices?.map((device) => (
                    <button
                      key={device.id}
                      type="button"
                      onClick={() => onSelectMic?.(device.id)}
                      className={cn(
                        "w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-left transition-colors",
                        selectedMic === device.id
                          ? "bg-neutral-800 text-white"
                          : "text-neutral-400 hover:bg-neutral-800 hover:text-white",
                      )}
                    >
                      <Microphone
                        size={14}
                        weight="fill"
                        className="shrink-0"
                      />
                      <span className="truncate">
                        {device.name || "Unknown"}
                      </span>
                      {selectedMic === device.id && (
                        <span className="ml-auto text-amber-400">✓</span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Start recording button */}
                <div className="p-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMicDropdown?.(false);
                      onStartRecording?.();
                    }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg text-white text-sm font-medium transition-colors"
                  >
                    <Play size={16} weight="fill" />
                    Start Recording
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Center: Input */}
          <div className="flex-1 flex items-center h-10 px-4 bg-neutral-900 border border-neutral-800 rounded-md">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              disabled={isLoading}
              className="flex-1 bg-transparent text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none disabled:opacity-50"
            />
            {input.trim() && (
              <button
                type="button"
                onClick={onSend}
                disabled={isLoading}
                className="flex items-center justify-center w-6 h-6 rounded-full bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-50 transition-colors ml-2"
              >
                {isLoading ? (
                  <SpinnerGap
                    size={12}
                    weight="bold"
                    className="animate-spin"
                  />
                ) : (
                  <svg
                    className="w-3 h-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M22 2L11 13" />
                    <path d="M22 2L15 22L11 13L2 9L22 2Z" />
                  </svg>
                )}
              </button>
            )}
          </div>

          {/* Right: Suggest topics */}
          <button
            type="button"
            onClick={onSuggestTopics}
            className="flex items-center gap-2 h-10 px-4 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-md text-sm text-neutral-300 transition-colors"
          >
            <Sparkle size={16} weight="fill" className="text-amber-400" />
            <span>Suggest topics</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// Small audio waveform for bottom bar
function AudioWaveformSmall({ level }: { level: number }) {
  const bars = [0.3, 0.5, 0.8, 0.6, 0.4];
  const clampedLevel = Math.min(1, Math.max(0, level));

  return (
    <div className="flex items-center gap-0.5 h-4">
      {bars.map((baseHeight, i) => {
        const height = baseHeight * (0.3 + clampedLevel * 0.7);
        return (
          <div
            key={i}
            className="w-0.5 bg-red-400 rounded-full transition-all duration-75"
            style={{ height: `${height * 100}%` }}
          />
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
