import { useEffect, useState, useCallback, useRef } from "react";
import { ArrowLeft, Loader2, FileText, RefreshCw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../../lib/utils";
import { UniversalInput } from "../ui/universal-input";
import { FolderPicker } from "../folders";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "../../hooks/use-folder-queries";
import type {
  MeetingDetail,
  MeetingTranscriptResponse,
  QAStreamEvent,
} from "../../../shared/types";

interface MeetingDetailMinimalProps {
  meetingId: string;
  onBack: () => void;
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
  onBack,
}: MeetingDetailMinimalProps) {
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [transcript, setTranscript] = useState<MeetingTranscriptResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const folderButtonRef = useRef<HTMLButtonElement>(null);
  const currentAssistantIdRef = useRef<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Folder hooks
  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds("meeting", meetingId);
  const toggleFolder = useToggleItemFolder();

  // Fetch meeting data
  const fetchMeetingData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [meetingData, transcriptData] = await Promise.all([
        window.collabute.meetings.getDetail(meetingId),
        window.collabute.meetings.getTranscript(meetingId),
      ]);
      setMeeting(meetingData);
      setTranscript(transcriptData);
    } catch (error) {
      console.error("[MeetingDetail] Error fetching data:", error);
    } finally {
      setIsLoading(false);
    }
  }, [meetingId]);

  useEffect(() => {
    fetchMeetingData();
  }, [fetchMeetingData]);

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
    try {
      const result = await window.collabute.meetings.regenerateSummary(meetingId);
      if (result?.success) {
        // Update the meeting state with new summary
        setMeeting((prev) => prev ? { ...prev, brief: result.summary } : prev);
      }
    } catch (error) {
      console.error("[MeetingDetail] Error regenerating summary:", error);
    } finally {
      setIsRegenerating(false);
    }
  }, [meetingId, isRegenerating]);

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
        <button
          type="button"
          onClick={onBack}
          className="mt-4 text-sm text-blue-400 hover:underline"
        >
          Go back
        </button>
      </div>
    );
  }

  const hasTranscript = transcript && transcript.fullText;
  const meetingDate = meeting.actualStart
    ? new Date(meeting.actualStart).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  // Get participant names
  const participantNames = meeting.participants
    .map((p) => p.displayName)
    .slice(0, 2)
    .join(", ");

  return (
    <div className="flex flex-col h-full bg-neutral-950">
      {/* Drag region */}
      <div className="h-8 drag-region shrink-0" />

      {/* Back button - minimal */}
      <div className="px-6">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable content */}
      <div ref={contentRef} className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-2xl mx-auto">
          {/* Title */}
          <h1 className="text-2xl font-semibold text-white mb-4">
            {meeting.title ?? "Untitled Meeting"}
          </h1>

          {/* Metadata pills */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {meetingDate && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-sm text-neutral-400">
                <CalendarIcon className="w-3.5 h-3.5" />
                {meetingDate}
              </span>
            )}
            {participantNames && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-sm text-neutral-400">
                <UsersIcon className="w-3.5 h-3.5" />
                {participantNames}
              </span>
            )}
            <button
              ref={folderButtonRef}
              type="button"
              onClick={() => setShowFolderPicker(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-sm text-neutral-400 hover:text-neutral-200 hover:border-neutral-700 transition-colors"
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

          {/* Divider */}
          <div className="h-px bg-neutral-800 mb-6" />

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
          ) : meeting.brief === "Summary generation failed." ? (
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
          ) : meeting.brief ? (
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
                      className="text-blue-400 hover:underline"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {meeting.brief}
              </ReactMarkdown>
            </div>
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
              onClick={() => setShowTranscript(!showTranscript)}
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
            <div className="space-y-4 mb-6">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex",
                    msg.role === "user" ? "justify-end" : "justify-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                      msg.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-neutral-900 text-neutral-200"
                    )}
                  >
                    {msg.content || (msg.isStreaming && <StreamingDots />)}
                    {msg.error && (
                      <span className="text-red-400 text-xs block mt-1">
                        {msg.error}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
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
                    speaker === "You" ? "text-blue-400" : "text-emerald-400"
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

// Streaming dots
function StreamingDots() {
  return (
    <span className="flex items-center gap-1">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      <span
        className="h-1.5 w-1.5 animate-pulse rounded-full bg-current"
        style={{ animationDelay: "0.2s" }}
      />
      <span
        className="h-1.5 w-1.5 animate-pulse rounded-full bg-current"
        style={{ animationDelay: "0.4s" }}
      />
    </span>
  );
}

// Icons
function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function UsersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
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
