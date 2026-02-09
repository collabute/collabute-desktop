import { useEffect, useRef, useState } from "react";
import { CaretDownIcon, CaretUpIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import type { RecordingState, TranscriptSegment } from "../../../shared/types";

interface DisplaySegment {
  id: string;
  speaker: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
}

interface MeetingPanelProps {
  recording: RecordingState | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
}

function formatSpeaker(
  speaker: string,
  source: "system" | "microphone"
): string {
  // Microphone source is always "You"
  if (source === "microphone") return "You";

  // Handle various speaker label formats
  if (speaker === "me" || speaker === "0" || speaker === "speaker_0") {
    return "You";
  }

  // Handle "them-X" format (e.g., "them-0", "them-1")
  if (speaker.startsWith("them-")) {
    const num = parseInt(speaker.replace("them-", ""), 10);
    return `Speaker ${num + 1}`;
  }

  // Handle "speaker_X" format from Deepgram
  if (speaker.startsWith("speaker_")) {
    const num = parseInt(speaker.replace("speaker_", ""), 10);
    return num === 0 ? "You" : `Speaker ${num}`;
  }

  // Handle pure numeric format (Deepgram diarization)
  const numericSpeaker = parseInt(speaker, 10);
  if (!isNaN(numericSpeaker)) {
    return numericSpeaker === 0 ? "You" : `Speaker ${numericSpeaker}`;
  }

  // Handle "unknown" or any other format
  if (speaker === "unknown") return "Speaker";

  // Handle malformed speaker values that contain meeting ID and timestamp (e.g., "29504994:34")
  // These appear to be segment IDs incorrectly used as speaker labels
  if (speaker.includes(":") && /^\d+:\d+$/.test(speaker)) {
    return "Speaker";
  }

  return speaker || "Speaker";
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function MeetingPanel({
  recording,
  isExpanded,
  onToggleExpand,
  onClose,
}: MeetingPanelProps) {
  const [segments, setSegments] = useState<DisplaySegment[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);

  const isRecording = recording?.status === "recording";
  const meetingName = recording?.meetingName ?? "Meeting";

  // Subscribe to transcript updates
  useEffect(() => {
    if (!isRecording) {
      return;
    }

    console.log("[MeetingPanel] Subscribing to transcript updates");

    const unsubscribe = window.collabute.transcription.onUpdate(
      (segment: TranscriptSegment) => {
        console.log("[MeetingPanel] Received segment:", {
          id: segment.id,
          text: segment.text.substring(0, 50),
          speaker: segment.speaker,
          isFinal: segment.isFinal,
        });

        setSegments((prev) => {
          const displaySegment: DisplaySegment = {
            id: segment.id,
            speaker: formatSpeaker(segment.speaker, segment.source),
            text: segment.text,
            timestamp: segment.startTime,
            isFinal: segment.isFinal,
          };

          // For interim results, update existing segment with same id
          if (!segment.isFinal) {
            const existingIndex = prev.findIndex((s) => s.id === segment.id);
            if (existingIndex !== -1) {
              const updated = [...prev];
              updated[existingIndex] = displaySegment;
              return updated;
            }
          }

          // For final results or new segments, add/update in list
          const existing = prev.find((s) => s.id === segment.id);
          if (existing) {
            return prev.map((s) => (s.id === segment.id ? displaySegment : s));
          }

          // Keep only last 100 segments to prevent memory issues
          const newSegments = [...prev, displaySegment];
          if (newSegments.length > 100) {
            return newSegments.slice(-100);
          }
          return newSegments;
        });
      }
    );

    return () => unsubscribe();
  }, [isRecording]);

  // Clear segments when recording starts fresh
  useEffect(() => {
    if (recording?.status === "starting") {
      setSegments([]);
    }
  }, [recording?.status]);

  // Auto-scroll to bottom when new segments arrive
  useEffect(() => {
    if (contentRef.current && isExpanded) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [segments, isExpanded]);

  if (!isRecording) {
    return null;
  }

  return (
    <div className="max-w-3xl mx-auto mb-4 px-4">
      <div
        className={cn(
          "bg-card border border-border rounded-xl overflow-hidden transition-all duration-200",
          isExpanded ? "shadow-lg" : "shadow"
        )}
      >
        {/* Header - always visible */}
        <div
          className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-muted/50 transition-colors"
          onClick={onToggleExpand}
        >
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 animate-pulse rounded-full bg-destructive" />
              <span className="text-sm font-medium text-foreground">
                Live Transcript
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              {meetingName}
            </span>
            <span className="text-xs text-muted-foreground">
              {segments.length} segments
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              {isExpanded ? (
                <CaretDownIcon weight="fill" className="w-4 h-4" />
              ) : (
                <CaretUpIcon weight="fill" className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <XIcon weight="fill" className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content - collapsible */}
        {isExpanded && (
          <div
            ref={contentRef}
            className="max-h-64 overflow-y-auto border-t border-border px-4 py-3 scrollbar-thin"
          >
            {segments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <WaveformIcon className="w-8 h-8 mb-2 opacity-50" />
                <p className="text-sm">Waiting for speech...</p>
                <p className="text-xs mt-1 opacity-75">
                  Start speaking to see the transcript
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {segments.map((segment) => (
                  <TranscriptEntry key={segment.id} segment={segment} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface TranscriptEntryProps {
  segment: DisplaySegment;
}

function TranscriptEntry({ segment }: TranscriptEntryProps) {
  const isYou = segment.speaker === "You";

  return (
    <div
      className={cn(
        "flex flex-col gap-0.5",
        !segment.isFinal && "opacity-70"
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "text-xs font-medium",
            isYou ? "text-primary" : "text-amber-400"
          )}
        >
          {segment.speaker}
        </span>
        <span className="text-xs text-muted-foreground">
          {formatTimestamp(segment.timestamp)}
        </span>
        {!segment.isFinal && (
          <span className="text-xs italic text-muted-foreground">
            typing...
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-foreground/90">
        {segment.text}
      </p>
    </div>
  );
}

function WaveformIcon({ className }: { className?: string }) {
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
