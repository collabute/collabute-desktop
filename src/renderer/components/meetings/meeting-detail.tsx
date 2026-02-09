import { useEffect, useState, useCallback, useRef, useMemo, memo } from "react";
import {
  SpinnerIcon,
  FileTextIcon,
  ArrowsCounterClockwiseIcon,
  ClockIcon,
  UsersIcon,
  CalendarIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { cn } from "../../lib/utils";
import { EnhancedChatInput } from "../chat/enhanced-input/enhanced-chat-input";
import { FolderPicker } from "../folders";
import { MessageResponse, Message, MessageContent } from "../chat/message";
import { StreamingIndicator } from "../chat/streaming-indicator";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ConnectionPill } from "../memory";
import { MeetingShareCard } from "./meeting-share-card";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
  useMeeting,
  useMeetingTranscript,
  useMeetingConnections,
  useSlackParticipantMatch,
} from "../../hooks";
import type {
  QAStreamEvent,
  MeetingTranscriptResponse,
  TranscriptSegment,
} from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import {
  SUMMARY_EVENTS,
  AI_PROCESSING_EVENTS,
} from "../../lib/analytics/events";
import {
  convertFilesToDataURLs,
  readFileAsText,
  shouldInlineAsText,
} from "../../lib/file-utils";
import {
  buildAttachmentContext,
  buildAttachmentMessage,
} from "../../lib/chat-attachments";
import {
  createSpeakerColorMap,
  formatSpeaker as formatSpeakerLabel,
} from "../../lib/speaker-colors";

interface MeetingDetailProps {
  meetingId: string;
  isLiveRecording?: boolean;
  userName?: string | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  error?: string;
}

export const MeetingDetail = memo(
  function MeetingDetail({
    meetingId,
    isLiveRecording = false,
    userName,
  }: MeetingDetailProps) {
    // Use cached meeting data with stale-while-revalidate
    const { data: meeting, isLoading: isMeetingLoading } =
      useMeeting(meetingId);
    const { data: transcript, isLoading: isTranscriptLoading } =
      useMeetingTranscript(meetingId);
    const { data: connections = [] } = useMeetingConnections(meetingId);
    const isLoading = isMeetingLoading || isTranscriptLoading;
    const shouldReduceMotion = useReducedMotion();

    // Get participant emails for Slack matching
    const participantEmails =
      meeting?.participants
        .map((p) => p.email)
        .filter((email): email is string => email !== null) ?? [];

    // Fetch Slack matches for participants
    const { data: slackMatches = [] } = useSlackParticipantMatch(
      meetingId,
      participantEmails,
      meeting?.status === "COMPLETED" && participantEmails.length > 0
    );

    // Local UI state
    const [showFolderPicker, setShowFolderPicker] = useState(false);
    const [activeTab, setActiveTab] = useState<"overview" | "transcript">(
      isLiveRecording ? "transcript" : "overview"
    );
    const [showShareCard, setShowShareCard] = useState(true);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [isRegenerating, setIsRegenerating] = useState(false);
    const [localBrief, setLocalBrief] = useState<string | null>(null);
    const [liveSegments, setLiveSegments] = useState<TranscriptSegment[]>([]);
    const folderButtonRef = useRef<HTMLButtonElement>(null);
    const currentAssistantIdRef = useRef<string | null>(null);
    const currentSessionIdRef = useRef<string | null>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const liveTranscriptScrollRef = useRef<HTMLDivElement>(null);

    // Folder hooks
    const { data: folders = [] } = useFolders();
    const { data: meetingFolderIds = [] } = useItemFolderIds(
      "meeting",
      meetingId
    );
    const toggleFolder = useToggleItemFolder();

    // Reset local state when meeting changes
    useEffect(() => {
      setLocalBrief(null);
      setActiveTab(isLiveRecording ? "transcript" : "overview");
      setLiveSegments([]);
    }, [meetingId, isLiveRecording]);

    // Subscribe to live transcript during active recording
    useEffect(() => {
      if (!isLiveRecording) {
        setLiveSegments([]);
        return;
      }

      const unsubscribe = window.collabute.transcription.onUpdate(
        (segment: TranscriptSegment) => {
          setLiveSegments((prev) => {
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
    }, [isLiveRecording]);

    // Auto-scroll live transcript (only when user is near bottom)
    useEffect(() => {
      if (!liveTranscriptScrollRef.current || !isLiveRecording) return;
      const el = liveTranscriptScrollRef.current;
      const isNearBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight < 150;
      if (isNearBottom) {
        requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        });
      }
    }, [liveSegments, isLiveRecording]);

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
      const unsubscribe = window.collabute.qa.onStream(
        (event: QAStreamEvent) => {
          // Filter by sessionId - only process events for our session
          const currentSessionId = currentSessionIdRef.current;
          if (
            event.sessionId &&
            currentSessionId &&
            event.sessionId !== currentSessionId
          ) {
            return;
          }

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
              currentSessionIdRef.current = null;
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
              currentSessionIdRef.current = null;
              break;
          }
        }
      );
      return () => unsubscribe();
    }, []);

    const handleSend = useCallback(
      async (message: string, attachments?: File[]) => {
        if (isChatLoading || !meeting) return;

        const trimmedMessage = message.trim();
        if (!trimmedMessage && (!attachments || attachments.length === 0)) {
          return;
        }

        const textFiles: File[] = [];
        const binaryFiles: File[] = [];

        if (attachments && attachments.length > 0) {
          for (const file of attachments) {
            if (shouldInlineAsText(file)) {
              textFiles.push(file);
            } else {
              binaryFiles.push(file);
            }
          }
        }

        const textFileContents: Array<{ name: string; content: string }> = [];
        if (textFiles.length > 0) {
          const readResults = await Promise.allSettled(
            textFiles.map(async (file) => {
              const content = await readFileAsText(file);
              return { name: file.name, content };
            })
          );

          for (const result of readResults) {
            if (result.status === "fulfilled") {
              textFileContents.push(result.value);
            } else {
              console.error(
                "[MeetingDetail] Failed to read text file:",
                result.reason
              );
            }
          }
        }

        const attachmentContext = buildAttachmentContext(textFileContents);
        const messageForApi = buildAttachmentMessage(
          trimmedMessage,
          attachmentContext,
          2000
        );

        if (!messageForApi.trim()) {
          return;
        }

        const userMessage: ChatMessage = {
          id: `user-${Date.now()}`,
          role: "user",
          content: trimmedMessage,
        };

        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: "",
          isStreaming: true,
        };

        currentAssistantIdRef.current = assistantMessage.id;
        currentSessionIdRef.current = crypto.randomUUID();
        setChatMessages((prev) => [...prev, userMessage, assistantMessage]);
        setIsChatLoading(true);

        const sessionId = currentSessionIdRef.current;

        // Scroll to bottom
        setTimeout(() => {
          contentRef.current?.scrollTo({
            top: contentRef.current.scrollHeight,
            behavior: "smooth",
          });
        }, 100);

        try {
          const fileParts =
            binaryFiles.length > 0
              ? await convertFilesToDataURLs(binaryFiles)
              : [];
          const request = {
            question: messageForApi,
            context: meeting.brief || undefined,
          };

          const result =
            fileParts.length > 0
              ? await window.collabute.qa.askQuestionWithFiles(
                  meetingId,
                  request,
                  fileParts,
                  sessionId
                )
              : await window.collabute.qa.askQuestion(
                  meetingId,
                  request,
                  sessionId
                );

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
            currentSessionIdRef.current = null;
          }
        } catch (err) {
          const errorMessage =
            err instanceof Error ? err.message : "Unknown error";
          setChatMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, isStreaming: false, error: errorMessage }
                : msg
            )
          );
          setIsChatLoading(false);
          currentAssistantIdRef.current = null;
          currentSessionIdRef.current = null;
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
        const result =
          await window.collabute.meetings.regenerateSummary(meetingId);
        if (result?.success) {
          trackEvent(SUMMARY_EVENTS.REGENERATED, {
            meetingId,
            meetingName: meeting?.title,
          });
          trackEvent(AI_PROCESSING_EVENTS.PROCESSING_COMPLETED, {
            meetingId,
            action: "regenerate_summary",
          });
          setLocalBrief(result.summary);
        }
      } catch (error) {
        console.error("[MeetingDetail] Error regenerating summary:", error);
        trackEvent(AI_PROCESSING_EVENTS.PROCESSING_FAILED, {
          meetingId,
          action: "regenerate_summary",
          errorType:
            error instanceof Error ? error.constructor.name : "Unknown",
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setIsRegenerating(false);
      }
    }, [meetingId, isRegenerating, meeting?.title]);

    // Use local brief override if available, otherwise use cached meeting brief
    const displayBrief = localBrief ?? meeting?.brief ?? null;

    // Share to Slack with recipient
    const handleShare = useCallback(
      async (recipientId: string) => {
        try {
          await window.collabute.meetingShare.shareToSlack(meetingId);
          trackEvent("Meeting_Shared", {
            meetingId,
            meetingName: meeting?.title,
            recipientId,
            method: "share_card",
          });
        } catch (error) {
          console.error("[MeetingDetail] Error sharing:", error);
          throw error;
        }
      },
      [meetingId, meeting?.title]
    );

    // Dismiss share card
    const handleShareDismiss = useCallback(() => {
      setShowShareCard(false);
      void window.collabute.meetingShare.dismiss(meetingId);
    }, [meetingId]);

    // Generate follow-up email using Gmail
    const handleGenerateEmail = useCallback(
      (recipientEmail: string, actionItems: string[]) => {
        if (!displayBrief) return;

        const emailSubject = encodeURIComponent(
          `Follow-up: ${meeting?.title || "Meeting"}`
        );

        // Build email body with summary and action items
        let emailBody = `Hi,\n\nFollowing up on our meeting.\n\n`;
        emailBody += `Summary:\n${displayBrief}\n\n`;

        if (actionItems.length > 0) {
          emailBody += `Your Action Items:\n`;
          actionItems.forEach((item) => {
            emailBody += `• ${item}\n`;
          });
          emailBody += `\n`;
        }

        emailBody += `Best regards`;

        // Gmail compose URL
        const gmailUrl = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(recipientEmail)}&su=${emailSubject}&body=${encodeURIComponent(emailBody)}`;

        // Open in OS browser using shell.openExternal
        void window.collabute.shell.openExternal(gmailUrl);

        trackEvent("Email_Generated", {
          meetingId,
          meetingName: meeting?.title,
          recipientEmail,
          actionItemCount: actionItems.length,
        });
      },
      [meetingId, meeting?.title, displayBrief]
    );

    if (isLoading && !isLiveRecording) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <SpinnerIcon
            className="w-6 h-6 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
            Loading…
          </p>
        </div>
      );
    }

    // Live recording: show skeleton shell while meeting data loads
    if (isLiveRecording && !meeting) {
      return (
        <MeetingDetailSkeleton
          liveSegments={liveSegments}
          selfName={userName?.split(" ")[0] ?? undefined}
        />
      );
    }

    if (!meeting) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <p className="text-muted-foreground">Meeting not found</p>
        </div>
      );
    }

    const hasTranscript = transcript && transcript.fullText;
    const meetingDate = meeting.actualStart
      ? new Date(meeting.actualStart)
      : null;
    const formattedDate = meetingDate
      ? new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        }).format(meetingDate)
      : null;
    const formattedTime = meetingDate
      ? new Intl.DateTimeFormat("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }).format(meetingDate)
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
        <div ref={contentRef} className="flex-1 overflow-y-auto">
          <div className="max-w-2xl mx-auto px-6 py-5">
            {/* Header section - compact and professional */}
            <header className="mb-6">
              {/* Title row with actions */}
              <div className="flex items-start justify-between gap-4">
                <h1
                  className="text-xl font-semibold text-foreground leading-tight flex-1 min-w-0"
                  style={{ textWrap: "balance" }}
                >
                  {meeting.title ?? "Untitled Meeting"}
                </h1>

                {/* Action buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    ref={folderButtonRef}
                    type="button"
                    onClick={() => setShowFolderPicker(true)}
                    aria-label="Add to folder"
                    aria-haspopup="listbox"
                    className={cn(
                      "inline-flex items-center justify-center",
                      "w-7 h-7 rounded-full",
                      "bg-muted/60 hover:bg-muted",
                      "transition-all duration-150",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                      meetingFolderIds.length > 0
                        ? "text-foreground"
                        : "text-accent hover:text-accent/90"
                    )}
                    style={
                      meetingFolderIds.length > 0
                        ? {
                            color:
                              folders.find((f) =>
                                meetingFolderIds.includes(f.id)
                              )?.color ?? undefined,
                          }
                        : undefined
                    }
                  >
                    {meetingFolderIds.length > 0 ? (
                      <FolderIcon className="w-3.5 h-3.5" />
                    ) : (
                      <FolderIconOutline className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Metadata - inline pills */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3 text-xs text-muted-foreground">
                {formattedDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarIcon
                      weight="fill"
                      className="w-3 h-3"
                      aria-hidden="true"
                    />
                    {formattedDate}
                    {formattedTime && (
                      <>
                        <span className="text-muted-foreground/70">·</span>
                        {formattedTime}
                      </>
                    )}
                  </span>
                )}

                {duration && (
                  <span className="inline-flex items-center gap-1.5">
                    <ClockIcon
                      weight="fill"
                      className="w-3 h-3"
                      aria-hidden="true"
                    />
                    {duration}
                  </span>
                )}

                {participantCount > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <UsersIcon
                      weight="fill"
                      className="w-3 h-3"
                      aria-hidden="true"
                    />
                    {participantCount}
                  </span>
                )}

                {meeting.qualityScore && (
                  <MeetingQualityIndicator score={meeting.qualityScore} />
                )}
              </div>
            </header>

            {/* Folder picker popover */}
            <FolderPicker
              folders={folders}
              selectedFolderIds={meetingFolderIds}
              onToggleFolder={handleToggleFolder}
              isOpen={showFolderPicker}
              onClose={() => setShowFolderPicker(false)}
              anchorRef={folderButtonRef}
            />

            {/* Tab bar */}
            <div
              className="flex border-b border-border/60 mb-5 -mx-6 px-6"
              role="tablist"
            >
              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px",
                  activeTab === "overview"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
                aria-selected={activeTab === "overview"}
                role="tab"
              >
                <SquaresFourIcon
                  weight="fill"
                  className="w-4 h-4"
                  aria-hidden="true"
                />
                Overview
              </button>
              {(hasTranscript || isLiveRecording) && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab !== "transcript") {
                      trackEvent("Transcript_Viewed", {
                        meetingId,
                        contextType: "meeting",
                      });
                    }
                    setActiveTab("transcript");
                  }}
                  className={cn(
                    "flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px",
                    activeTab === "transcript"
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                  aria-selected={activeTab === "transcript"}
                  role="tab"
                >
                  <FileTextIcon
                    weight="fill"
                    className="w-4 h-4"
                    aria-hidden="true"
                  />
                  Transcript
                </button>
              )}
            </div>

            {/* Main content - Tab panels */}
            <main className="space-y-5" role="tabpanel">
              {activeTab === "overview" && (
                <>
                  {meeting.status === "PROCESSING" ? (
                    <ProcessingState message="Generating brief…" />
                  ) : isRegenerating ? (
                    <ProcessingState message="Regenerating summary…" />
                  ) : displayBrief === "Summary generation failed." ? (
                    <FailedState onRetry={handleRegenerateSummary} />
                  ) : displayBrief ? (
                    <>
                      <article className="prose prose-invert prose-neutral prose-sm max-w-none prose-headings:font-medium prose-p:leading-relaxed prose-li:leading-relaxed">
                        <Streamdown
                          mode="static"
                          plugins={{ code }}
                          linkSafety={{ enabled: true }}
                        >
                          {displayBrief}
                        </Streamdown>
                      </article>

                      {connections.length > 0 && (
                        <div className="pt-2">
                          <ConnectionPill
                            connections={connections}
                            onNavigate={(_id, _type) => {}}
                          />
                        </div>
                      )}

                      <AnimatePresence>
                        {showShareCard &&
                          (slackMatches.length > 0 ||
                            participantEmails.length > 0) && (
                            <motion.div
                              initial={
                                shouldReduceMotion
                                  ? { opacity: 1 }
                                  : { opacity: 0, y: 8 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              exit={
                                shouldReduceMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, height: 0 }
                              }
                              transition={{ duration: 0.2 }}
                              className="pt-5"
                            >
                              <MeetingShareCard
                                meetingId={meetingId}
                                meetingTitle={
                                  meeting.title ?? "Untitled Meeting"
                                }
                                summary={displayBrief}
                                recipients={
                                  slackMatches.length > 0
                                    ? slackMatches
                                    : participantEmails.map((email) => ({
                                        participantEmail: email,
                                        participantName:
                                          meeting.participants.find(
                                            (p) => p.email === email
                                          )?.displayName ?? email.split("@")[0],
                                        slackUserId: null,
                                        slackUserName: null,
                                        slackAvatarUrl: null,
                                        matchConfidence: "none" as const,
                                      }))
                                }
                                onShare={handleShare}
                                onGenerateEmail={handleGenerateEmail}
                                onDismiss={handleShareDismiss}
                              />
                            </motion.div>
                          )}
                      </AnimatePresence>
                    </>
                  ) : hasTranscript ? (
                    <EmptyState message="Brief will be generated shortly…" />
                  ) : (
                    <EmptyState message="No brief available for this meeting." />
                  )}
                </>
              )}

              {activeTab === "transcript" && (
                <div className="relative overflow-hidden h-[calc(100vh-320px)]">
                  <div
                    ref={liveTranscriptScrollRef}
                    className="overflow-y-auto h-full"
                  >
                    {isLiveRecording ? (
                      <LiveTranscriptContent
                        segments={liveSegments}
                        selfName={userName?.split(" ")[0] ?? undefined}
                      />
                    ) : transcript ? (
                      <TranscriptContent transcript={transcript} />
                    ) : (
                      <EmptyState message="Transcript not available yet." />
                    )}
                  </div>
                  {/* Bottom fade gradient — keeps transcript visible but fades near chat input */}
                  {isLiveRecording && (
                    <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
                  )}
                </div>
              )}

              {/* Chat messages - visible for both tabs */}
              {chatMessages.length > 0 && (
                <section className="pt-4 border-t border-border/60">
                  <ChatMessagesList messages={chatMessages} />
                </section>
              )}
            </main>
          </div>
        </div>

        {/* Universal input - sticky at bottom */}
        <footer>
          <EnhancedChatInput
            className="mx-auto max-w-2xl"
            isLoading={isChatLoading}
            onSend={handleSend}
            contextType="meeting"
            meetingId={meetingId}
            showRecording={false}
            showAttachments={true}
            showCommands={true}
            showSuggestions={true}
            placeholder="Ask about this meeting..."
          />
        </footer>
      </div>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.meetingId === nextProps.meetingId &&
      prevProps.isLiveRecording === nextProps.isLiveRecording &&
      prevProps.userName === nextProps.userName
    );
  }
);

// Helper components
function ProcessingState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 py-8 justify-center">
      <SpinnerIcon
        className="w-5 h-5 animate-spin text-muted-foreground"
        aria-hidden="true"
      />
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {message}
      </p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="py-8 text-center">
      <p className="text-muted-foreground text-sm">{message}</p>
    </div>
  );
}

function FailedState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center py-8 gap-3">
      <p className="text-muted-foreground text-sm">
        Summary generation failed.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={cn(
          "inline-flex items-center gap-2 px-3 py-1.5 rounded-md",
          "text-sm text-foreground",
          "bg-muted hover:bg-muted/80",
          "transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
        )}
      >
        <ArrowsCounterClockwiseIcon
          weight="fill"
          className="w-3.5 h-3.5"
          aria-hidden="true"
        />
        Regenerate Summary
      </button>
    </div>
  );
}

/** Skeleton shell shown during live recording while meeting data loads */
function MeetingDetailSkeleton({
  liveSegments,
  selfName,
}: {
  liveSegments: TranscriptSegment[];
  selfName?: string;
}) {
  return (
    <div className="flex flex-col h-full bg-background">
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-6 py-5">
          {/* Header skeleton */}
          <header className="mb-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-6 w-3/4 bg-muted/60 rounded animate-pulse" />
              </div>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <div className="h-3.5 w-24 bg-muted/40 rounded animate-pulse" />
              <div className="h-3.5 w-16 bg-muted/40 rounded animate-pulse" />
            </div>
          </header>

          {/* Tab bar — transcript active */}
          <div className="flex border-b border-border/60 mb-5 -mx-6 px-6">
            <div className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px border-transparent text-muted-foreground">
              <SquaresFourIcon
                weight="fill"
                className="w-4 h-4"
                aria-hidden="true"
              />
              Overview
            </div>
            <div className="flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px border-primary text-foreground">
              <FileTextIcon
                weight="fill"
                className="w-4 h-4"
                aria-hidden="true"
              />
              Transcript
            </div>
          </div>

          {/* Transcript area with live content */}
          <main>
            <div className="relative overflow-hidden h-[calc(100vh-320px)]">
              <div className="overflow-y-auto h-full">
                <LiveTranscriptContent
                  segments={liveSegments}
                  selfName={selfName}
                />
              </div>
              <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
            </div>
          </main>
        </div>
      </div>

      {/* Placeholder input footer */}
      <footer>
        <div className="mx-auto max-w-2xl px-6 py-3">
          <div className="h-10 bg-muted/30 rounded-lg border border-border/40 animate-pulse" />
        </div>
      </footer>
    </div>
  );
}

function MeetingQualityIndicator({
  score,
}: {
  score: "productive" | "moderate" | "needs-attention";
}) {
  const config = {
    productive: {
      label: "Productive",
      color: "text-emerald-400",
      dot: "bg-emerald-400",
    },
    moderate: {
      label: "Moderate",
      color: "text-amber-400",
      dot: "bg-amber-400",
    },
    "needs-attention": {
      label: "Needs Attention",
      color: "text-red-400",
      dot: "bg-red-400",
    },
  }[score];

  return (
    <span className={cn("inline-flex items-center gap-1.5", config.color)}>
      <span
        className={cn("w-1.5 h-1.5 rounded-full", config.dot)}
        aria-hidden="true"
      />
      {config.label}
    </span>
  );
}

/** Formats seconds to MM:SS or H:MM:SS for longer meetings */
function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Parses [HH:MM:SS] or [MM:SS] from fullText and returns clean MM:SS */
function parseTimestamp(raw: string): string {
  const parts = raw.split(":").map((p) => parseInt(p, 10));
  if (parts.length === 3) {
    const [h, m, s] = parts;
    if (h > 0)
      return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }
  if (parts.length === 2) {
    const [m, s] = parts;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }
  return raw;
}

/** Saved transcript block for grouping consecutive same-speaker segments */
interface SavedSpeakerBlock {
  speaker: string;
  colorClass: string;
  startTime: number;
  texts: string[];
  firstSegId: string;
}

/** Groups consecutive saved-transcript segments by speaker */
function groupSavedSegments(
  segments: MeetingTranscriptResponse["segments"],
): SavedSpeakerBlock[] {
  const colorMapper = createSpeakerColorMap();
  const blocks: SavedSpeakerBlock[] = [];

  for (const seg of segments) {
    const speaker = seg.speakerLabel ?? "Speaker";
    const last = blocks.at(-1);

    if (last && last.speaker === speaker) {
      last.texts.push(seg.text);
    } else {
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        startTime: seg.startTime,
        texts: [seg.text],
        firstSegId: seg.id,
      });
    }
  }

  return blocks;
}

/** Groups consecutive fullText-parsed lines by speaker */
function groupParsedLines(
  lines: string[],
): SavedSpeakerBlock[] {
  const colorMapper = createSpeakerColorMap();
  const blocks: SavedSpeakerBlock[] = [];

  for (const line of lines) {
    const match = line.match(/^\[([^\]]+)\]\s+(\w+(?:\s+\d+)?):\s*(.*)$/);
    if (!match) continue;

    const [, rawTime, speaker, text] = match;
    const last = blocks.at(-1);
    const parsedTime = parseTimestamp(rawTime);

    if (last && last.speaker === speaker) {
      last.texts.push(text);
    } else {
      // Convert parsed MM:SS back to seconds for startTime
      const timeParts = parsedTime.split(":").map(Number);
      const seconds = timeParts.length === 3
        ? timeParts[0] * 3600 + timeParts[1] * 60 + timeParts[2]
        : timeParts[0] * 60 + timeParts[1];

      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        startTime: seconds,
        texts: [text],
        firstSegId: `line-${blocks.length}`,
      });
    }
  }

  return blocks;
}

function TranscriptContent({
  transcript,
}: {
  transcript: MeetingTranscriptResponse;
}) {
  const hasSegments = transcript.segments && transcript.segments.length > 0;

  const blocks = useMemo(() => {
    if (hasSegments) return groupSavedSegments(transcript.segments);
    const lines = transcript.fullText.split("\n").filter((l) => l.trim());
    return groupParsedLines(lines);
  }, [transcript, hasSegments]);

  return (
    <div className="space-y-4">
      {hasSegments && transcript.wordCount != null && transcript.durationSeconds != null && (
        <div className="flex gap-4 text-xs text-muted-foreground mb-4 pb-3 border-b border-border/40">
          <span>{transcript.wordCount} words</span>
          <span>{formatTimestamp(transcript.durationSeconds)}</span>
        </div>
      )}
      <div className="space-y-4">
        {blocks.map((block) => (
          <div key={block.firstSegId} className="flex gap-3">
            {/* Accent bar */}
            <div
              className={cn(
                "w-0.5 shrink-0 rounded-full mt-1",
                block.colorClass.replace("text-", "bg-"),
              )}
              style={{ minHeight: 20 }}
            />

            <div className="flex-1 min-w-0">
              {/* Speaker label + timestamp */}
              <div className="flex items-baseline justify-between gap-4 mb-1">
                <span className={cn("text-xs font-semibold", block.colorClass)}>
                  {block.speaker}
                </span>
                <span className="text-[11px] text-muted-foreground font-mono shrink-0 tabular-nums">
                  {formatTimestamp(block.startTime)}
                </span>
              </div>

              {/* Merged text */}
              <p className="text-sm text-foreground/85 leading-relaxed break-words">
                {block.texts.join(" ")}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Groups consecutive segments from the same speaker into blocks */
interface SpeakerBlock {
  speaker: string;
  colorClass: string;
  segments: Array<{
    id: string;
    text: string;
    isFinal: boolean;
    startTime: number;
  }>;
}

function groupConsecutiveSegments(
  segments: TranscriptSegment[],
  selfName?: string
): SpeakerBlock[] {
  const colorMapper = createSpeakerColorMap(selfName);
  const blocks: SpeakerBlock[] = [];

  for (const seg of segments) {
    const speaker = formatSpeakerLabel(seg.speaker, seg.source, selfName);
    const last = blocks.at(-1);

    if (last && last.speaker === speaker) {
      // Merge into current block
      last.segments.push({
        id: seg.id,
        text: seg.text,
        isFinal: seg.isFinal,
        startTime: seg.startTime,
      });
    } else {
      // New speaker block
      blocks.push({
        speaker,
        colorClass: colorMapper.getColor(speaker),
        segments: [
          {
            id: seg.id,
            text: seg.text,
            isFinal: seg.isFinal,
            startTime: seg.startTime,
          },
        ],
      });
    }
  }

  return blocks;
}

// Live transcript content component for active recordings
function LiveTranscriptContent({
  segments,
  selfName,
}: {
  segments: TranscriptSegment[];
  selfName?: string;
}) {
  const blocks = useMemo(
    () => groupConsecutiveSegments(segments, selfName),
    [segments, selfName]
  );

  if (segments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <div className="relative mb-4">
          <div className="h-12 w-12 rounded-full bg-muted/60 flex items-center justify-center">
            <LiveWaveformIcon className="w-6 h-6 text-muted-foreground/60" />
          </div>
          <div className="absolute inset-0 rounded-full border-2 border-muted-foreground/20 animate-ping" />
        </div>
        <p className="text-sm text-muted-foreground">Listening...</p>
      </div>
    );
  }

  const lastBlockIdx = blocks.length - 1;

  return (
    <div className="space-y-4">
      <AnimatePresence initial={false}>
        {blocks.map((block, blockIdx) => {
          const isLatestBlock = blockIdx === lastBlockIdx;
          const blockKey = block.segments[0].id;

          return (
            <motion.div
              key={blockKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex gap-3"
            >
              {/* Accent bar */}
              <div
                className={cn(
                  "w-0.5 shrink-0 rounded-full mt-1",
                  block.colorClass.replace("text-", "bg-")
                )}
                style={{ minHeight: 20 }}
              />

              <div className="flex-1 min-w-0">
                {/* Speaker label */}
                <span
                  className={cn(
                    "text-xs font-semibold inline-block mb-1",
                    block.colorClass
                  )}
                >
                  {block.speaker}
                </span>

                {/* Merged text body */}
                <p className="text-sm text-foreground/85 leading-relaxed break-words">
                  {block.segments.map((seg, segIdx) => {
                    const isLastSegInBlock =
                      isLatestBlock && segIdx === block.segments.length - 1;

                    if (isLastSegInBlock && !seg.isFinal) {
                      // Animate the latest partial segment word-by-word
                      return (
                        <AnimatedWords
                          key={seg.id}
                          text={seg.text}
                          className="text-foreground/50"
                        />
                      );
                    }

                    return (
                      <span
                        key={seg.id}
                        className={cn(!seg.isFinal && "text-foreground/50")}
                      >
                        {seg.text}
                        {segIdx < block.segments.length - 1 ? " " : ""}
                      </span>
                    );
                  })}
                </p>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/** Renders text with a staggered word-by-word fade-in */
function AnimatedWords({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(/(\s+)/);

  return (
    <span className={className}>
      {words.map((word, i) => (
        <motion.span
          key={`${i}-${word}`}
          initial={{ opacity: 0, filter: "blur(4px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{
            duration: 0.25,
            delay: i * 0.03,
            ease: "easeOut",
          }}
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

function LiveWaveformIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M12 3v18M8 8v8M16 8v8M4 11v2M20 11v2" strokeLinecap="round" />
    </svg>
  );
}

// Chat messages list component
function ChatMessagesList({ messages }: { messages: ChatMessage[] }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="space-y-12">
      {messages.map((msg, index) => (
        <motion.div
          key={msg.id}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: shouldReduceMotion ? 0 : 0.15,
            delay: index * 0.02,
            ease: [0.4, 0, 0.2, 1],
          }}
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

// Icons - filled (in folder) vs outline (not in folder)
function FolderIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
    </svg>
  );
}

function FolderIconOutline({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function _MailIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  );
}
