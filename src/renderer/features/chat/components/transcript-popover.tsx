import { useEffect, useRef, useState, memo } from "react";
import { cn } from "@renderer/lib/utils";
import type { TranscriptSegment } from "@shared/types";

interface TranscriptPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement>;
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

export const TranscriptPopover = memo(
  function TranscriptPopover({
    isOpen,
    onClose,
    anchorRef,
  }: TranscriptPopoverProps) {
    const [segments, setSegments] = useState<DisplaySegment[]>([]);
    const contentRef = useRef<HTMLDivElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);

    // Subscribe to transcript updates
    useEffect(() => {
      if (!isOpen) return;

      console.log("[TranscriptPopover] Subscribing to transcript updates");

      const unsubscribe = window.collabute.transcription.onUpdate(
        (segment: TranscriptSegment) => {
          console.log("[TranscriptPopover] Received segment:", {
            id: segment.id,
            text: segment.text.substring(0, 50),
            speaker: segment.speaker,
            isFinal: segment.isFinal,
          });
          setSegments((prev) => {
            const displaySegment: DisplaySegment = {
              id: segment.id,
              speaker:
                segment.speakerDisplayName?.trim() ||
                formatSpeaker(segment.speaker, segment.source),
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

            // For final results or new segments, add to list
            const existing = prev.find((s) => s.id === segment.id);
            if (existing) {
              return prev.map((s) =>
                s.id === segment.id ? displaySegment : s
              );
            }

            // Keep only last 50 segments to prevent memory issues
            const newSegments = [...prev, displaySegment];
            if (newSegments.length > 50) {
              return newSegments.slice(-50);
            }
            return newSegments;
          });
        }
      );

      return () => unsubscribe();
    }, [isOpen]);

    // Auto-scroll to bottom when new segments arrive
    useEffect(() => {
      if (contentRef.current) {
        contentRef.current.scrollTop = contentRef.current.scrollHeight;
      }
    }, [segments]);

    // Close on escape key
    useEffect(() => {
      if (!isOpen) return;

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          onClose();
        }
      };

      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    // Close on click outside
    useEffect(() => {
      if (!isOpen) return;

      const handleClickOutside = (e: MouseEvent) => {
        if (
          popoverRef.current &&
          !popoverRef.current.contains(e.target as Node) &&
          anchorRef.current &&
          !anchorRef.current.contains(e.target as Node)
        ) {
          onClose();
        }
      };

      // Delay to avoid immediate close on open click
      const timer = setTimeout(() => {
        document.addEventListener("mousedown", handleClickOutside);
      }, 100);

      return () => {
        clearTimeout(timer);
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }, [isOpen, onClose, anchorRef]);

    if (!isOpen) return null;

    return (
      <div
        ref={popoverRef}
        className={cn(
          "absolute bottom-full left-0 right-0 mb-2 mx-3",
          "max-h-80 overflow-hidden rounded-xl",
          "border border-border bg-popover backdrop-blur-sm",
          "shadow-xl shadow-black/20",
          "animate-popover-in"
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            <span className="text-sm font-medium text-foreground">
              Live Transcript
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Close transcript"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Content */}
        <div ref={contentRef} className="max-h-64 overflow-y-auto px-4 py-3">
          {segments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <WaveformIcon />
              <p className="mt-2 text-sm">Waiting for speech...</p>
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
    );
  },
  (prevProps, nextProps) => {
    // Only re-render if isOpen changes
    return (
      prevProps.isOpen === nextProps.isOpen &&
      prevProps.onClose === nextProps.onClose &&
      prevProps.anchorRef === nextProps.anchorRef
    );
  }
);

interface TranscriptEntryProps {
  segment: DisplaySegment;
}

function TranscriptEntry({ segment }: TranscriptEntryProps) {
  const isYou = segment.speaker === "You";

  return (
    <div
      className={cn("flex flex-col gap-0.5", !segment.isFinal && "opacity-70")}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "text-xs font-medium",
            isYou ? "text-accent" : "text-accent"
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
      <p className="text-sm leading-relaxed text-foreground">{segment.text}</p>
    </div>
  );
}

function CloseIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function WaveformIcon() {
  return (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M12 3v18M8 8v8M16 8v8M4 11v2M20 11v2" strokeLinecap="round" />
    </svg>
  );
}
