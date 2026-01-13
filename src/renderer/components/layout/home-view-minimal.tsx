import { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic,
  Square,
  Loader2,
  Calendar,
  Users,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ExternalLink,
  FolderPlus,
  Play,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../../lib/utils";
import type {
  AuthUser,
  RecordingState,
  TranscriptSegment,
  SpeakerLabel,
  CalendarEvent,
  AudioDevice,
} from "../../../shared/types";
import type { ChatMessage } from "../chat/types";
import { ArtifactRenderer } from "../chat/artifacts";
import { RecentMeetingCard, type RecentMeetingData } from "../chat/recent-meeting-card";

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
}: HomeViewMinimalProps) {
  const [liveTranscript, setLiveTranscript] = useState<TranscriptSegment[]>([]);
  const [showTranscript, setShowTranscript] = useState(false);
  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [selectedMic, setSelectedMic] = useState<string | null>(null);
  const [showMicDropdown, setShowMicDropdown] = useState(false);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const micDropdownRef = useRef<HTMLDivElement>(null);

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

  // Load upcoming calendar events
  useEffect(() => {
    async function loadEvents() {
      try {
        const events = await window.collabute.calendar.getEvents(24);
        setUpcomingEvents(events);
        // Auto-select the next upcoming event
        if (events.length > 0 && !selectedEvent) {
          setSelectedEvent(events[0]);
        }
      } catch (error) {
        console.error("Failed to load calendar events:", error);
      }
    }
    loadEvents();
    // Refresh every 5 minutes
    const interval = setInterval(loadEvents, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [selectedEvent]);

  // Close mic dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (micDropdownRef.current && !micDropdownRef.current.contains(event.target as Node)) {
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
    return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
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
      }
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
      <div className="flex flex-col h-full bg-neutral-950">
        <div className="h-8 drag-region shrink-0" />
        <div className="flex-1 flex flex-col items-center justify-center">
          <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-4" />
          <p className="text-neutral-400">Starting recording...</p>
        </div>
      </div>
    );
  }

  // Recording state
  if (isRecording) {
    return (
      <div className="flex flex-col h-full bg-neutral-950">
        {/* Drag region */}
        <div className="h-8 drag-region shrink-0" />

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
              <span className="text-neutral-500 text-sm">{recording.meetingName}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTranscript(!showTranscript)}
              className={cn(
                "px-3 py-1.5 text-xs rounded-full transition-colors",
                showTranscript
                  ? "bg-blue-600 text-white"
                  : "bg-neutral-800 text-neutral-400 hover:text-white"
              )}
            >
              {showTranscript ? "Chat" : "Transcript"}
            </button>
            <button
              type="button"
              onClick={onStopRecording}
              className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs rounded-full transition-colors"
            >
              <Square className="w-3 h-3 fill-white" />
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
    <div className="flex flex-col h-full bg-neutral-950">
      {/* Drag region */}
      <div className="h-8 drag-region shrink-0" />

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
              isRecording={false}
            />
          ) : selectedEvent && !lastCompletedMeeting ? (
            // Show selected upcoming event (only if no recent meeting card)
            <UpcomingEventCard
              event={selectedEvent}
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

// Upcoming Event Card - like Granola's meeting detail
function UpcomingEventCard({
  event,
  allEvents,
  onSelectEvent,
  onStartRecording,
}: {
  event: CalendarEvent;
  allEvents: CalendarEvent[];
  onSelectEvent: (event: CalendarEvent) => void;
  onStartRecording: () => void;
}) {
  const [showEventPicker, setShowEventPicker] = useState(false);

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = date.toDateString() === tomorrow.toDateString();

    if (isToday) return "Today";
    if (isTomorrow) return "Tomorrow";
    return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  };

  return (
    <div className="space-y-6">
      {/* Event title */}
      <h1 className="text-2xl font-semibold text-white">{event.title}</h1>

      {/* Metadata pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowEventPicker(!showEventPicker)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 rounded-full text-sm text-neutral-300 transition-colors"
        >
          <Calendar className="w-3.5 h-3.5" />
          {formatDate(event.startTime)}
          <ChevronDown className="w-3 h-3 text-neutral-500" />
        </button>

        {event.attendees.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 rounded-full text-sm text-neutral-300">
            <Users className="w-3.5 h-3.5" />
            {event.attendees.length} attendee{event.attendees.length !== 1 ? "s" : ""}
          </div>
        )}

        <button
          type="button"
          className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 rounded-full text-sm text-neutral-300 transition-colors"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          Add to folder
        </button>

        {event.meetingUrl && (
          <a
            href={event.meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 rounded-full text-sm text-blue-400 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Join meeting
          </a>
        )}
      </div>

      {/* Event picker dropdown */}
      {showEventPicker && allEvents.length > 1 && (
        <div className="bg-neutral-900 rounded-lg border border-neutral-800 overflow-hidden">
          {allEvents.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => {
                onSelectEvent(e);
                setShowEventPicker(false);
              }}
              className={cn(
                "w-full flex items-center justify-between px-4 py-3 text-left hover:bg-neutral-800 transition-colors",
                e.id === event.id && "bg-neutral-800"
              )}
            >
              <div>
                <p className="text-sm font-medium text-white">{e.title}</p>
                <p className="text-xs text-neutral-500">
                  {formatDate(e.startTime)} at {formatTime(e.startTime)}
                </p>
              </div>
              {e.id === event.id && (
                <div className="w-2 h-2 rounded-full bg-blue-500" />
              )}
            </button>
          ))}
        </div>
      )}

      {/* Notes area placeholder */}
      <div className="min-h-[200px]">
        <p className="text-neutral-500 text-sm">Write notes...</p>
      </div>

      {/* Quick start recording button */}
      <button
        type="button"
        onClick={onStartRecording}
        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-white text-sm font-medium transition-colors"
      >
        <Play className="w-4 h-4" />
        Start Recording
      </button>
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
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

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
            className="px-3 py-1.5 text-sm text-neutral-400 bg-neutral-900 rounded-full hover:bg-neutral-800 hover:text-white transition-colors"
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
  isRecording = false,
}: {
  messages: ChatMessage[];
  onSuggestionClick: (question: string) => void;
  onViewMeeting?: (meetingId: string) => void;
  isRecording?: boolean;
}) {
  if (messages.length === 0) {
    return <ChatEmptyState onSuggestionClick={onSuggestionClick} isRecording={isRecording} />;
  }

  return (
    <div className="space-y-4">
      {messages.map((message) => (
        <ChatBubble key={message.id} message={message} onViewMeeting={onViewMeeting} />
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
      <div className="w-12 h-12 rounded-full bg-blue-600/20 flex items-center justify-center mb-4">
        {isRecording ? (
          <Mic className="w-6 h-6 text-blue-400" />
        ) : (
          <Sparkles className="w-6 h-6 text-blue-400" />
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
            className="px-3 py-1.5 text-sm text-neutral-400 bg-neutral-900 rounded-full hover:bg-neutral-800 hover:text-white transition-colors"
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
              segment.speaker === "me" ? "text-blue-400" : "text-emerald-400"
            )}
          >
            {formatSpeaker(segment.speaker)}
          </span>
          <p
            className={cn(
              "text-sm",
              segment.isFinal ? "text-neutral-200" : "text-neutral-500"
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
  onViewMeeting 
}: { 
  message: ChatMessage; 
  onViewMeeting?: (meetingId: string) => void;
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
        <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-blue-600 text-white">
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
              <ArtifactRenderer artifact={artifact} onViewMeeting={onViewMeeting} />
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Text content */}
        {(message.content || message.isStreaming) && (
          <div className="bg-neutral-900 rounded-2xl px-4 py-3 text-neutral-200">
            {message.content ? (
              <div className="prose prose-sm prose-invert max-w-none">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p: ({ children }) => (
                      <p className="text-sm text-neutral-200 mb-2 last:mb-0">{children}</p>
                    ),
                    ul: ({ children }) => (
                      <ul className="list-disc list-inside text-sm space-y-1 mb-2">{children}</ul>
                    ),
                    ol: ({ children }) => (
                      <ol className="list-decimal list-inside text-sm space-y-1 mb-2">{children}</ol>
                    ),
                    li: ({ children }) => <li className="text-neutral-200">{children}</li>,
                    strong: ({ children }) => (
                      <strong className="font-semibold text-white">{children}</strong>
                    ),
                    code: ({ children }) => (
                      <code className="bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-blue-300">
                        {children}
                      </code>
                    ),
                  }}
                >
                  {message.content}
                </ReactMarkdown>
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
                className="flex items-center gap-2 h-10 px-4 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-full text-sm transition-colors"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                </span>
                <span className="text-white font-medium tabular-nums">{recordingTime}</span>
                <AudioWaveformSmall level={audioLevel || 0} />
              </button>
            ) : (
              // Start recording / mic select button
              <button
                type="button"
                onClick={() => setShowMicDropdown?.(!showMicDropdown)}
                className="flex items-center gap-2 h-10 px-4 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-full text-sm transition-colors"
              >
                <Mic className="w-4 h-4 text-neutral-400" />
                <span className="text-neutral-300">
                  {nextEvent ? `Starts ${formatEventTime(nextEvent.startTime)}` : "Record"}
                </span>
                <ChevronUp className="w-3 h-3 text-neutral-500" />
              </button>
            )}

            {/* Mic dropdown */}
            {showMicDropdown && !isRecording && (
              <div className="absolute bottom-full left-0 mb-2 w-64 bg-neutral-900 border border-neutral-800 rounded-lg shadow-xl overflow-hidden z-50">
                {/* Mic selection */}
                <div className="p-2 border-b border-neutral-800">
                  <p className="text-xs text-neutral-500 px-2 py-1">Microphone</p>
                  {audioDevices?.map((device) => (
                    <button
                      key={device.id}
                      type="button"
                      onClick={() => onSelectMic?.(device.id)}
                      className={cn(
                        "w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-left transition-colors",
                        selectedMic === device.id
                          ? "bg-neutral-800 text-white"
                          : "text-neutral-400 hover:bg-neutral-800 hover:text-white"
                      )}
                    >
                      <Mic className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{device.name || "Unknown"}</span>
                      {selectedMic === device.id && (
                        <span className="ml-auto text-blue-400">✓</span>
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
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-white text-sm font-medium transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    Start Recording
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Center: Input */}
          <div className="flex-1 flex items-center h-10 px-4 bg-neutral-900 border border-neutral-800 rounded-full">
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
                className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 transition-colors ml-2"
              >
                {isLoading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
            className="flex items-center gap-2 h-10 px-4 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-full text-sm text-neutral-300 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-blue-400" />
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
            className="w-1.5 bg-blue-500 rounded-full transition-all duration-75"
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
      <span className="h-2 w-2 animate-pulse rounded-full bg-neutral-500" style={{ animationDelay: "0.2s" }} />
      <span className="h-2 w-2 animate-pulse rounded-full bg-neutral-500" style={{ animationDelay: "0.4s" }} />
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
