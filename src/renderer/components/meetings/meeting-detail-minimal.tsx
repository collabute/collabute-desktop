import { useEffect, useState, useCallback, useRef } from "react";
import { Loader2, FileText, RefreshCw, Clock, Users, Calendar } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../../lib/utils";
import { UniversalInput } from "../ui/universal-input";
import { FolderPicker } from "../folders";
import { MessageResponse, Message, MessageContent } from "../chat/message";
import { StreamingIndicator } from "../chat/streaming-indicator";
import { motion, useReducedMotion } from "framer-motion";
import { ConnectionPill } from "../memory";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
  useMeeting,
  useMeetingTranscript,
  useMeetingConnections,
} from "../../hooks";
import type { QAStreamEvent, MeetingTranscriptResponse } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { trackMeetingAction } from "../../lib/analytics/helpers";
import { SUMMARY_EVENTS, AI_PROCESSING_EVENTS } from "../../lib/analytics/events";

interface MeetingDetailMinimalProps {
  meetingId: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  error?: string;
}

export function MeetingDetailMinimal({
  meetingId,
}: MeetingDetailMinimalProps) {
  // Use cached meeting data with stale-while-revalidate
  const { data: meeting, isLoading: isMeetingLoading } = useMeeting(meetingId);
  const { data: transcript, isLoading: isTranscriptLoading } = useMeetingTranscript(meetingId);
  const { data: connections = [] } = useMeetingConnections(meetingId);
  const isLoading = isMeetingLoading || isTranscriptLoading;

  // Local UI state
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [localBrief, setLocalBrief] = useState<string | null>(null);
  const folderButtonRef = useRef<HTMLButtonElement>(null);
  const currentAssistantIdRef = useRef<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Folder hooks
  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds("meeting", meetingId);
  const toggleFolder = useToggleItemFolder();

  // Reset local brief when meeting changes
  useEffect(() => {
    setLocalBrief(null);
  }, [meetingId]);

  // Track summary viewed when meeting loads
  useEffect(() => {
    if (meeting && meeting.status === "COMPLETED") {
      trackEvent(SUMMARY_EVENTS.VIEWED, {
        meetingId,
        meetingName: meeting.title,
        contextType: "meeting",
      });
    }
  }, [meeting, meetingId]);

  // Subscribe to Q&A stream
  useEffect(() => {
    const unsubscribe = window.collabute.qa.onStream((event: QAStreamEvent) => {
      const assistantId = currentAssistantIdRef.current;
      if (!assistantId) return;

      switch (event.type) {
        case "chunk":
          if (event.content) {
            setChatMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, content: msg.content + event.content }
                  : msg
              )
            );
          }
          break;
        case "done":
          setChatMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId ? { ...msg, isStreaming: false } : msg
            )
          );
          setIsChatLoading(false);
          currentAssistantIdRef.current = null;
          break;
        case "error":
          setChatMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, isStreaming: false, error: event.error }
                : msg
            )
          );
          setIsChatLoading(false);
          currentAssistantIdRef.current = null;
          break;
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSend = useCallback(
    async (message: string) => {
      if (isChatLoading || !meeting) return;

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: message,
      };

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: "",
        isStreaming: true,
      };

      currentAssistantIdRef.current = assistantMessage.id;
      setChatMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsChatLoading(true);

      // Scroll to bottom
      setTimeout(() => {
        contentRef.current?.scrollTo({
          top: contentRef.current.scrollHeight,
          behavior: "smooth",
        });
      }, 100);

      try {
        const result = await window.collabute.qa.askQuestion(meetingId, {
          question: message,
          context: meeting.brief || undefined,
        });

        if (!result.success) {
          setChatMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: result.error }
                : msg
            )
          );
          setIsChatLoading(false);
          currentAssistantIdRef.current = null;
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Unknown error";
        setChatMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, isStreaming: false, error: errorMessage }
              : msg
          )
        );
        setIsChatLoading(false);
        currentAssistantIdRef.current = null;
      }
    },
    [isChatLoading, meeting, meetingId]
  );

  const handleToggleFolder = (folderId: string, isSelected: boolean) => {
    toggleFolder.mutate({
      folderId,
      itemType: "meeting",
      itemId: meetingId,
      isSelected,
    });
  };

  const handleRegenerateSummary = useCallback(async () => {
    if (isRegenerating) return;

    setIsRegenerating(true);
    trackEvent(AI_PROCESSING_EVENTS.PROCESSING_STARTED, {
      meetingId,
      action: "regenerate_summary",
    });
    try {
      const result = await window.collabute.meetings.regenerateSummary(meetingId);
      if (result?.success) {
        trackEvent(SUMMARY_EVENTS.REGENERATED, {
          meetingId,
          meetingName: meeting?.title,
        });
        trackEvent(AI_PROCESSING_EVENTS.PROCESSING_COMPLETED, {
          meetingId,
          action: "regenerate_summary",
        });
        // Store regenerated brief in local state (will be overwritten when cache refreshes)
        setLocalBrief(result.summary);
      }
    } catch (error) {
      console.error("[MeetingDetail] Error regenerating summary:", error);
      trackEvent(AI_PROCESSING_EVENTS.PROCESSING_FAILED, {
        meetingId,
        action: "regenerate_summary",
        errorType: error instanceof Error ? error.constructor.name : "Unknown",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsRegenerating(false);
    }
  }, [meetingId, isRegenerating, meeting?.title]);

  // Use local brief override if available, otherwise use cached meeting brief
  const displayBrief = localBrief ?? meeting?.brief ?? null;

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-neutral-500" />
        <p className="mt-3 text-sm text-neutral-500">Loading meeting...</p>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <p className="text-neutral-500">Meeting not found</p>
      </div>
    );
  }

  const hasTranscript = transcript && transcript.fullText;
  const meetingDate = meeting.actualStart ? new Date(meeting.actualStart) : null;
  const formattedDate = meetingDate
    ? meetingDate.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      })
    : null;
  const formattedTime = meetingDate
    ? meetingDate.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : null;

  // Calculate duration
  const getDuration = () => {
    if (!meeting.actualStart || !meeting.actualEnd) return null;
    const start = new Date(meeting.actualStart);
    const end = new Date(meeting.actualEnd);
    const diffMs = end.getTime() - start.getTime();
    const diffMins = Math.round(diffMs / 60000);
    if (diffMins < 60) return `${diffMins}m`;
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const duration = getDuration();
  const participantCount = meeting.participants.length;

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Scrollable content */}
      <div ref={contentRef} className="flex-1 overflow-y-auto px-6 pt-4">
        <div className="max-w-2xl mx-auto pb-6">
          {/* Title */}
          <h1 className="text-2xl font-semibold text-white mb-4">
            {meeting.title ?? "Untitled Meeting"}
          </h1>

          {/* Metadata Row - Clean pills */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {formattedDate && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 text-sm text-neutral-400">
                <Calendar className="w-3.5 h-3.5" />
                {formattedDate}
                {formattedTime && <span className="text-neutral-600">·</span>}
                {formattedTime}
              </div>
            )}

            {duration && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 text-sm text-neutral-400">
                <Clock className="w-3.5 h-3.5" />
                {duration}
              </div>
            )}

            {participantCount > 0 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 text-sm text-neutral-400">
                <Users className="w-3.5 h-3.5" />
                {participantCount} participant{participantCount !== 1 ? "s" : ""}
              </div>
            )}

            {meeting.qualityScore && (
              <MeetingQualityBadge score={meeting.qualityScore} />
            )}

            <button
              ref={folderButtonRef}
              type="button"
              onClick={() => setShowFolderPicker(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 text-sm text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              Add to folder
            </button>
            <FolderPicker
              folders={folders}
              selectedFolderIds={meetingFolderIds}
              onToggleFolder={handleToggleFolder}
              isOpen={showFolderPicker}
              onClose={() => setShowFolderPicker(false)}
              anchorRef={folderButtonRef}
            />
          </div>

          {/* Brief content - rendered as markdown */}
          {meeting.status === "PROCESSING" ? (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-neutral-500 mb-3" />
              <p className="text-neutral-500 text-sm">Generating brief...</p>
            </div>
          ) : isRegenerating ? (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-neutral-500 mb-3" />
              <p className="text-neutral-500 text-sm">Regenerating summary...</p>
            </div>
          ) : displayBrief === "Summary generation failed." ? (
            <div className="flex flex-col items-center py-8 mb-6">
              <p className="text-neutral-500 text-sm mb-4">Summary generation failed.</p>
              <button
                type="button"
                onClick={handleRegenerateSummary}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-sm transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Regenerate Summary
              </button>
            </div>
          ) : displayBrief ? (
            <>
              <div className="prose prose-invert prose-neutral max-w-none mb-6">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ children }) => (
                      <h1 className="text-xl font-semibold text-white mt-6 mb-3 first:mt-0">
                        {children}
                      </h1>
                    ),
                    h2: ({ children }) => (
                      <h2 className="text-lg font-medium text-white mt-5 mb-2">
                        {children}
                      </h2>
                    ),
                    h3: ({ children }) => (
                      <h3 className="text-base font-medium text-white mt-4 mb-2">
                        {children}
                      </h3>
                    ),
                    p: ({ children }) => (
                      <p className="text-neutral-300 leading-relaxed mb-3">
                        {children}
                      </p>
                    ),
                    ul: ({ children }) => (
                      <ul className="list-none space-y-1.5 mb-4">{children}</ul>
                    ),
                    ol: ({ children }) => (
                      <ol className="list-decimal list-inside space-y-1.5 mb-4 text-neutral-300">
                        {children}
                      </ol>
                    ),
                    li: ({ children }) => (
                      <li className="text-neutral-300 flex items-start gap-2">
                        <span className="text-neutral-600 mt-1.5">•</span>
                        <span>{children}</span>
                      </li>
                    ),
                    strong: ({ children }) => (
                      <strong className="font-medium text-white">{children}</strong>
                    ),
                    a: ({ href, children }) => (
                      <a
                        href={href}
                        className="text-amber-400 hover:underline"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {children}
                      </a>
                    ),
                  }}
                >
                  {displayBrief}
                </ReactMarkdown>
              </div>
              {connections.length > 0 && (
                <div className="mt-3">
                  <ConnectionPill
                    connections={connections}
                    onNavigate={(_id, _type) => {
                      // Navigation will be wired later
                    }}
                  />
                </div>
              )}
            </>
          ) : hasTranscript ? (
            <p className="text-neutral-500 text-sm mb-6">
              Brief will be generated shortly...
            </p>
          ) : (
            <p className="text-neutral-500 text-sm mb-6">
              No brief available for this meeting.
            </p>
          )}

          {/* Divider */}
          {hasTranscript && <div className="h-px bg-neutral-800 mb-4" />}

          {/* Transcript link */}
          {hasTranscript && (
            <button
              type="button"
              onClick={() => {
                if (!showTranscript) {
                  trackEvent("Transcript_Viewed", {
                    meetingId,
                    contextType: "meeting",
                  });
                }
                setShowTranscript(!showTranscript);
              }}
              className="inline-flex items-center gap-2 text-sm text-neutral-500 hover:text-neutral-300 transition-colors mb-6"
            >
              <FileText className="w-4 h-4" />
              {showTranscript ? "Hide transcript" : "View transcript"}
            </button>
          )}

          {/* Inline transcript (expandable) */}
          {showTranscript && transcript && (
            <div className="bg-neutral-900 rounded-lg p-4 mb-6 max-h-80 overflow-y-auto">
              <TranscriptContent transcript={transcript} />
            </div>
          )}

          {/* Chat messages */}
          {chatMessages.length > 0 && (
            <ChatMessagesList messages={chatMessages} />
          )}
        </div>
      </div>

      {/* Universal input - sticky at bottom */}
      <div className="px-6 pb-6 pt-2">
        <div className="max-w-2xl mx-auto">
          <UniversalInput
            context="meeting"
            isLoading={isChatLoading}
            onSend={handleSend}
            quickAction={
              hasTranscript
                ? {
                    label: "Email",
                    icon: <MailIcon className="w-4 h-4" />,
                    onClick: () => {
                      // TODO: Generate follow-up email
                      console.log("Generate email");
                    },
                  }
                : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}

// Transcript content component
function TranscriptContent({
  transcript,
}: {
  transcript: MeetingTranscriptResponse;
}) {
  const lines = transcript.fullText.split("\n").filter((line) => line.trim());

  return (
    <div className="space-y-2">
      {lines.map((line, index) => {
        const match = line.match(/^\[([^\]]+)\]\s+(\w+):\s*(.*)$/);
        if (match) {
          const [, time, speaker, text] = match;
          return (
            <div key={index} className="flex gap-3">
              <span className="text-xs text-neutral-600 font-mono shrink-0 pt-0.5">
                {time}
              </span>
              <div>
                <span
                  className={cn(
                    "text-xs font-medium",
                    speaker === "You" ? "text-amber-400" : "text-emerald-400"
                  )}
                >
                  {speaker}
                </span>
                <p className="text-sm text-neutral-300">{text}</p>
              </div>
            </div>
          );
        }
        return (
          <p key={index} className="text-sm text-neutral-300">
            {line}
          </p>
        );
      })}
    </div>
  );
}

// Chat messages list component
function ChatMessagesList({ messages }: { messages: ChatMessage[] }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="space-y-4 mb-6">
      {messages.map((msg, index) => (
        <motion.div
          key={msg.id}
          initial={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 0, y: 10, scale: 0.98 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            duration: shouldReduceMotion ? 0 : 0.2,
            delay: index * 0.03,
            ease: [0.4, 0, 0.2, 1],
          }}
          layout
          className={cn(
            "flex",
            msg.role === "user" ? "justify-end" : "justify-start"
          )}
        >
          {msg.role === "user" ? (
            <Message from="user">
              <MessageContent from="user">
                <span className="text-sm whitespace-pre-wrap">
                  {msg.content}
                </span>
              </MessageContent>
            </Message>
          ) : (
            <Message from="assistant">
              <MessageContent from="assistant" isStreaming={msg.isStreaming}>
                {msg.content ? (
                  <MessageResponse isStreaming={msg.isStreaming}>
                    {msg.content}
                  </MessageResponse>
                ) : msg.isStreaming ? (
                  <StreamingIndicator />
                ) : null}
                {msg.error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 text-red-400 text-xs mt-2"
                  >
                    <span>{msg.error}</span>
                  </motion.div>
                )}
              </MessageContent>
            </Message>
          )}
        </motion.div>
      ))}
    </div>
  );
}

// Icons
function MeetingQualityBadge({
  score,
}: {
  score: "productive" | "moderate" | "needs-attention";
}) {
  const config = {
    productive: {
      label: "Productive",
      bg: "bg-emerald-950",
      text: "text-emerald-400",
      dot: "bg-emerald-400",
    },
    moderate: {
      label: "Moderate",
      bg: "bg-amber-950",
      text: "text-amber-400",
      dot: "bg-amber-400",
    },
    "needs-attention": {
      label: "Needs Attention",
      bg: "bg-red-950",
      text: "text-red-400",
      dot: "bg-red-400",
    },
  }[score];

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm",
        config.bg,
        config.text,
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full", config.dot)} />
      {config.label}
    </div>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function MailIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  );
}
