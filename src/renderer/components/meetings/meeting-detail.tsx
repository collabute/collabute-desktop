import { useEffect, useState, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Clock,
  Users,
  Calendar,
  Loader2,
  FileText,
  MessageSquare,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { FolderTags, FolderPicker } from "../folders";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "../../hooks/use-folder-queries";
import { MeetingChat } from "./meeting-chat";
import type {
  MeetingDetail,
  MeetingTranscriptResponse,
  TranscriptSegmentResponse,
} from "../../../shared/types";

interface MeetingDetailViewProps {
  meetingId: string;
  onBack: () => void;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(dateStr: string | null): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDuration(startStr: string | null, endStr: string | null): string {
  if (!startStr || !endStr) return "";

  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffMs = end.getTime() - start.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 60) return `${diffMins} min`;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatSpeaker(speakerLabel: string | null): string {
  if (!speakerLabel) return "Speaker";
  
  // Handle "me" from real-time
  if (speakerLabel === "me") return "You";
  
  // Handle numeric formats
  if (speakerLabel === "0" || speakerLabel === "speaker_0") return "You";
  
  // Handle "them-X" format from real-time diarization
  if (speakerLabel.startsWith("them-")) {
    const num = parseInt(speakerLabel.replace("them-", ""), 10);
    return `Speaker ${num + 1}`;
  }
  
  // Handle "speaker_X" format from batch transcription
  if (speakerLabel.startsWith("speaker_")) {
    const num = parseInt(speakerLabel.replace("speaker_", ""), 10);
    return num === 0 ? "You" : `Speaker ${num}`;
  }
  
  // Handle "Speaker X" format from batch transcription
  if (speakerLabel.startsWith("Speaker ")) {
    return speakerLabel;
  }
  
  // Handle pure numeric format
  const num = parseInt(speakerLabel, 10);
  if (!isNaN(num)) {
    return num === 0 ? "You" : `Speaker ${num}`;
  }
  
  // Handle "unknown"
  if (speakerLabel === "unknown") return "Speaker";
  
  return speakerLabel;
}

export function MeetingDetailView({ meetingId, onBack }: MeetingDetailViewProps) {
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [transcript, setTranscript] =
    useState<MeetingTranscriptResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"transcript" | "summary">("summary");
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const folderButtonRef = useRef<HTMLButtonElement>(null);

  // TanStack Query hooks - no props needed
  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds("meeting", meetingId);
  const toggleFolder = useToggleItemFolder();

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

  const handleToggleFolder = (folderId: string, isSelected: boolean) => {
    toggleFolder.mutate({
      folderId,
      itemType: "meeting",
      itemId: meetingId,
      isSelected,
    });
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        <p className="mt-3 text-sm text-muted-foreground">Loading meeting...</p>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <p className="text-muted-foreground">Meeting not found</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 text-sm text-primary hover:underline"
        >
          Go back
        </button>
      </div>
    );
  }

  const duration = formatDuration(meeting.actualStart, meeting.actualEnd);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to meetings
        </button>

        <h1 className="text-xl font-semibold text-foreground">
          {meeting.title ?? "Untitled Meeting"}
        </h1>

        <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
          {meeting.actualStart && (
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              {formatDate(meeting.actualStart)} at{" "}
              {formatTime(meeting.actualStart)}
            </span>
          )}
          {duration && (
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {duration}
            </span>
          )}
          {meeting.participantCount > 0 && (
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4" />
              {meeting.participantCount}{" "}
              {meeting.participantCount === 1 ? "participant" : "participants"}
            </span>
          )}
        </div>

        {/* Folder Tags */}
        <div className="mt-3 relative">
          <FolderTags
            folders={folders}
            itemFolderIds={meetingFolderIds}
            onRemoveFromFolder={(folderId) => handleToggleFolder(folderId, false)}
            onAddToFolder={() => setShowFolderPicker(true)}
          />
          <FolderPicker
            folders={folders}
            selectedFolderIds={meetingFolderIds}
            onToggleFolder={handleToggleFolder}
            isOpen={showFolderPicker}
            onClose={() => setShowFolderPicker(false)}
            anchorRef={folderButtonRef}
          />
          {/* Hidden button for anchor positioning */}
          <button ref={folderButtonRef} className="hidden" />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border px-6">
        <button
          type="button"
          onClick={() => setActiveTab("summary")}
          className={cn(
            "px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px",
            activeTab === "summary"
              ? "text-primary border-primary"
              : "text-muted-foreground border-transparent hover:text-foreground"
          )}
        >
          <span className="flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Summary
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("transcript")}
          className={cn(
            "px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px",
            activeTab === "transcript"
              ? "text-primary border-primary"
              : "text-muted-foreground border-transparent hover:text-foreground"
          )}
        >
          <span className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            Transcript
          </span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">
          {activeTab === "summary" ? (
            <SummaryTab meeting={meeting} transcript={transcript} />
          ) : (
            <TranscriptTab transcript={transcript} />
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryTab({
  meeting,
  transcript,
}: {
  meeting: MeetingDetail;
  transcript: MeetingTranscriptResponse | null;
}) {
  const hasTranscript = transcript && transcript.fullText;

  if (meeting.status === "PROCESSING") {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground mb-3" />
        <p className="text-muted-foreground">
          Processing meeting transcription...
        </p>
        <p className="text-sm text-muted-foreground mt-1">
          Summary will be available once processing completes.
        </p>
      </div>
    );
  }

  if (meeting.status === "FAILED") {
    return (
      <div className="bg-destructive/10 text-destructive rounded-lg p-4">
        <p className="font-medium">Processing failed</p>
        <p className="text-sm mt-1 opacity-90">
          Unable to generate summary for this meeting.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Brief/Summary */}
      <section>
        <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
          Summary
        </h2>
        {meeting.brief ? (
          <div className="prose prose-invert prose-sm max-w-none">
            <p className="text-foreground leading-relaxed whitespace-pre-wrap">
              {meeting.brief}
            </p>
          </div>
        ) : hasTranscript ? (
          <p className="text-muted-foreground italic">
            Summary will be generated after meeting processing completes.
          </p>
        ) : (
          <p className="text-muted-foreground italic">
            No summary available for this meeting.
          </p>
        )}
      </section>

      {/* Stats */}
      {transcript && (transcript.wordCount || transcript.durationSeconds) && (
        <section>
          <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
            Stats
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {transcript.wordCount && (
              <div className="bg-card border border-border rounded-lg p-4">
                <p className="text-2xl font-semibold text-foreground">
                  {transcript.wordCount.toLocaleString()}
                </p>
                <p className="text-sm text-muted-foreground">Words</p>
              </div>
            )}
            {transcript.durationSeconds && (
              <div className="bg-card border border-border rounded-lg p-4">
                <p className="text-2xl font-semibold text-foreground">
                  {Math.ceil(transcript.durationSeconds / 60)}
                </p>
                <p className="text-sm text-muted-foreground">Minutes</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* AI Chat */}
      {hasTranscript && (
        <section>
          <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
            Ask AI
          </h2>
          <div className="bg-card border border-border rounded-lg p-4">
            <MeetingChat
              meetingId={meeting.id}
              context={meeting.brief || undefined}
            />
          </div>
        </section>
      )}

      {/* Participants */}
      {meeting.participants.length > 0 && (
        <section>
          <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
            Participants
          </h2>
          <div className="flex flex-wrap gap-2">
            {meeting.participants.map((p) => (
              <span
                key={p.id}
                className="px-3 py-1.5 bg-muted rounded-full text-sm text-foreground"
              >
                {p.displayName}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TranscriptTab({
  transcript,
}: {
  transcript: MeetingTranscriptResponse | null;
}) {
  if (!transcript || (!transcript.segments.length && !transcript.fullText)) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <MessageSquare className="w-12 h-12 text-muted-foreground opacity-50 mb-3" />
        <p className="text-muted-foreground">No transcript available</p>
      </div>
    );
  }

  // If we have segments, group them by speaker
  if (transcript.segments.length > 0) {
    const groupedSegments = groupBySpeaker(transcript.segments);
    return (
      <div className="space-y-4">
        {groupedSegments.map((group, index) => (
          <TranscriptGroup key={index} group={group} />
        ))}
      </div>
    );
  }

  // Otherwise display raw fullText (formatted with speaker labels)
  const lines = transcript.fullText.split("\n").filter((line) => line.trim());

  return (
    <div className="space-y-3">
      {lines.map((line, index) => {
        // Parse lines like "[15:00:38] You: Hey. What's up?"
        const match = line.match(/^\[([^\]]+)\]\s+(\w+):\s*(.*)$/);
        if (match) {
          const [, time, speaker, text] = match;
          return (
            <div key={index} className="flex gap-3">
              <span className="text-xs text-muted-foreground font-mono shrink-0 pt-0.5">
                {time}
              </span>
              <div>
                <span
                  className={cn(
                    "text-sm font-medium",
                    speaker === "You" ? "text-primary" : "text-foreground"
                  )}
                >
                  {speaker}
                </span>
                <p className="text-sm text-foreground/90">{text}</p>
              </div>
            </div>
          );
        }
        // Fallback for unparseable lines
        return (
          <p key={index} className="text-sm text-foreground/90">
            {line}
          </p>
        );
      })}
    </div>
  );
}

interface SegmentGroup {
  speaker: string;
  segments: TranscriptSegmentResponse[];
  startTime: number;
}

function groupBySpeaker(
  segments: TranscriptSegmentResponse[]
): SegmentGroup[] {
  const groups: SegmentGroup[] = [];
  let currentGroup: SegmentGroup | null = null;

  for (const segment of segments) {
    const speaker = formatSpeaker(segment.speakerLabel);

    if (!currentGroup || currentGroup.speaker !== speaker) {
      if (currentGroup) {
        groups.push(currentGroup);
      }
      currentGroup = {
        speaker,
        segments: [segment],
        startTime: segment.startTime,
      };
    } else {
      currentGroup.segments.push(segment);
    }
  }

  if (currentGroup) {
    groups.push(currentGroup);
  }

  return groups;
}

function TranscriptGroup({ group }: { group: SegmentGroup }) {
  const isYou = group.speaker === "You";
  const combinedText = group.segments.map((s) => s.text).join(" ");

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "text-xs font-medium",
            isYou ? "text-primary" : "text-blue-400"
          )}
        >
          {group.speaker}
        </span>
        <span className="text-xs text-muted-foreground">
          {formatTimestamp(group.startTime)}
        </span>
      </div>
      <p className="text-sm text-foreground/90 leading-relaxed">
        {combinedText}
      </p>
    </div>
  );
}
