import { useEffect, useRef, useState, memo } from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";
import type { RecordingState, TranscriptSegment } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { FLOAT_EVENTS } from "../../lib/analytics/events";
import { useThrottledAudioLevel } from "../../hooks/use-throttled-audio-level";

interface RecordingIndicatorProps {
  recording: RecordingState | null;
  onStop: () => void;
}

interface DisplaySegment {
  id: string;
  speaker: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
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

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export const RecordingIndicator = memo(function RecordingIndicator({ recording, onStop }: RecordingIndicatorProps) {
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [segments, setSegments] = useState<DisplaySegment[]>([]);
  const [rawAudioLevel, setRawAudioLevel] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const isRecording = recording?.status === "recording";

  // Track float button displayed
  useEffect(() => {
    if (isRecording) {
      trackEvent(FLOAT_EVENTS.DISPLAYED, {
        meetingId: recording?.meetingId,
        contextType: "meeting",
      });
      trackEvent(FLOAT_EVENTS.STATE_CHANGED_RECORDING, {
        meetingId: recording?.meetingId,
      });
    }
  }, [isRecording, recording?.meetingId]);

  // Subscribe to audio level updates
  useEffect(() => {
    if (!isRecording) return;

    const unsubscribe = window.collabute.recording.onAudioLevel((level) => {
      setRawAudioLevel(level);
    });

    return () => unsubscribe();
  }, [isRecording]);

  // Throttle audio level updates to max 30fps
  const audioLevel = useThrottledAudioLevel(rawAudioLevel, 30);

  // Subscribe to transcript updates
  useEffect(() => {
    if (!isRecording) return;

    const unsubscribe = window.collabute.transcription.onUpdate(
      (segment: TranscriptSegment) => {
        setSegments((prev) => {
          const displaySegment: DisplaySegment = {
            id: segment.id,
            speaker: formatSpeaker(segment.speaker, segment.source),
            text: segment.text,
            timestamp: segment.startTime,
            isFinal: segment.isFinal,
          };

          if (!segment.isFinal) {
            const existingIndex = prev.findIndex((s) => s.id === segment.id);
            if (existingIndex !== -1) {
              const updated = [...prev];
              updated[existingIndex] = displaySegment;
              return updated;
            }
          }

          const existing = prev.find((s) => s.id === segment.id);
          if (existing) {
            return prev.map((s) => (s.id === segment.id ? displaySegment : s));
          }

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

  // Clear segments when recording starts
  useEffect(() => {
    if (recording?.status === "starting") {
      setSegments([]);
    }
  }, [recording?.status]);

  // Auto-scroll transcript
  useEffect(() => {
    if (contentRef.current && isOverlayOpen) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [segments, isOverlayOpen]);

  // Close overlay on escape
  useEffect(() => {
    if (!isOverlayOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOverlayOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOverlayOpen]);

  // Close on click outside
  useEffect(() => {
    if (!isOverlayOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (overlayRef.current && !overlayRef.current.contains(e.target as Node)) {
        setIsOverlayOpen(false);
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOverlayOpen]);

  // Close overlay when recording stops
  useEffect(() => {
    if (!isRecording) {
      setIsOverlayOpen(false);
    }
  }, [isRecording]);

  if (!isRecording) return null;

  return (
    <>
      {/* Floating indicator pill */}
      <div className="fixed bottom-24 right-6 z-50">
        <button
          onClick={() => {
            if (!isOverlayOpen) {
              trackEvent(FLOAT_EVENTS.CLICKED, {
                meetingId: recording?.meetingId,
                action: "open_overlay",
              });
            }
            setIsOverlayOpen(!isOverlayOpen);
          }}
          className={cn(
            "flex items-center gap-3 px-4 py-2.5 rounded-full",
            "bg-destructive/90 backdrop-blur-sm text-white",
            "shadow-lg shadow-destructive/25",
            "hover:bg-destructive transition-colors",
            "border border-destructive/50"
          )}
        >
          {/* Audio level bars */}
          <AudioLevelBars level={audioLevel} />

          {/* Recording indicator */}
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-white animate-pulse" />
            <span className="font-mono text-sm font-medium">
              {formatElapsed(recording?.elapsedSeconds ?? 0)}
            </span>
          </div>

          {/* Expand icon */}
          <svg
            className={cn(
              "w-4 h-4 transition-transform",
              isOverlayOpen && "rotate-180"
            )}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </button>

        {/* Stop button */}
        <button
          onClick={() => {
            trackEvent(FLOAT_EVENTS.CLICKED_STOP_RECORDING, {
              meetingId: recording?.meetingId,
            });
            onStop();
          }}
          className={cn(
            "absolute -right-2 -top-2",
            "w-6 h-6 rounded-full",
            "bg-white/90 text-destructive",
            "flex items-center justify-center",
            "shadow-md hover:bg-white transition-colors"
          )}
          title="Stop recording"
        >
          <div className="w-2.5 h-2.5 bg-destructive rounded-sm" />
        </button>
      </div>

      {/* Transcript overlay */}
      {isOverlayOpen && (
        <div
          ref={overlayRef}
          className={cn(
            "fixed bottom-40 right-6 z-50",
            "w-96 max-h-80",
            "bg-card/95 backdrop-blur-md",
            "border border-border rounded-xl",
            "shadow-2xl shadow-black/30",
            "animate-popover-in"
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
              <span className="text-sm font-medium text-foreground">
                Live Transcript
              </span>
              <span className="text-xs text-muted-foreground">
                {segments.length} segments
              </span>
            </div>
            <button
              onClick={() => setIsOverlayOpen(false)}
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content */}
          <div
            ref={contentRef}
            className="max-h-60 overflow-y-auto px-4 py-3"
          >
            {segments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <WaveformIcon className="w-8 h-8 mb-2 opacity-50" />
                <p className="text-sm">Waiting for speech...</p>
              </div>
            ) : (
              <div className="space-y-3">
                {segments.map((segment) => (
                  <TranscriptEntry key={segment.id} segment={segment} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}, (prevProps, nextProps) => {
  // Re-render when recording status, meetingId, elapsedSeconds, or onStop changes
  // Audio level updates are handled internally via state
  return (
    prevProps.recording?.status === nextProps.recording?.status &&
    prevProps.recording?.meetingId === nextProps.recording?.meetingId &&
    prevProps.recording?.elapsedSeconds === nextProps.recording?.elapsedSeconds &&
    prevProps.onStop === nextProps.onStop
  )
})

function AudioLevelBars({ level }: { level: number }) {
  const clampedLevel = Math.min(1, Math.max(0, level));

  return (
    <div className="flex h-4 items-end gap-0.5">
      {[0, 1, 2, 3].map((i) => {
        const baseHeight = 0.25;
        const maxAddition = 0.75;
        const offset = i * 0.15;
        const jitter = Math.sin(Date.now() / 80 + offset * 10) * 0.1;
        const height =
          baseHeight + clampedLevel * maxAddition * (0.6 + jitter + i * 0.1);

        return (
          <div
            key={i}
            className="w-1 rounded-full bg-white/90 transition-all duration-75"
            style={{
              height: `${height * 100}%`,
              minHeight: "3px",
            }}
          />
        );
      })}
    </div>
  );
}

function TranscriptEntry({ segment }: { segment: DisplaySegment }) {
  const isYou = segment.speaker === "You";

  return (
    <div className={cn("flex flex-col gap-0.5", !segment.isFinal && "opacity-70")}>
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
          <span className="text-xs italic text-muted-foreground">typing...</span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-foreground/90">{segment.text}</p>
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
