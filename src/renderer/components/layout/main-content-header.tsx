import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { RecordIcon, StopIcon } from "@hugeicons/core-free-icons";
import { cn } from "../../lib/utils";
import { BackButton } from "../ui/back-button";
import { MemoryPopover } from "../memory";
import { formatRecordingDuration } from "../../lib/recording-format";
import type { RecordingState } from "../../../shared/types";

interface MainContentHeaderProps {
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  /** Page title shown on the left (sidebar-sized icon + text) */
  pageTitle?: string;
  pageIcon?: React.ReactNode;
  onBack?: () => void;
}

function LiveWaveform() {
  return (
    <span className="flex items-end gap-0.5 h-3">
      {["0ms", "120ms", "240ms"].map((delay, index) => (
        <span
          key={`wave-${index}`}
          className="w-0.5 bg-muted-foreground/80 rounded-full animate-pulse"
          style={{
            height: `${6 + index * 3}px`,
            animationDelay: delay,
          }}
        />
      ))}
    </span>
  );
}

export function MainContentHeader({
  recording,
  onStartRecording,
  onStopRecording,
  pageTitle,
  pageIcon,
  onBack,
}: MainContentHeaderProps) {
  const isRecording = recording?.status === "recording";
  const recordingDuration = formatRecordingDuration(
    recording?.elapsedSeconds ?? 0
  );

  return (
    <header className="sidebar-glass h-11 shrink-0 flex items-center">
      {/* Left - page title + icon (or drag region) */}
      <div className="flex-1 flex items-center h-full drag-region px-2 gap-2 min-w-0">
        {onBack && (
          <div className="shrink-0 no-drag">
            <BackButton onClick={onBack} size="xs" aria-label="Back" />
          </div>
        )}
        {(pageTitle ?? pageIcon) && (
          <div className="ml-[6px] flex items-center gap-2 min-w-0 no-drag">
            {pageIcon && (
              <span className="shrink-0 text-muted-foreground [&>svg]:w-4 [&>svg]:h-4">
                {pageIcon}
              </span>
            )}
            {pageTitle && (
              <span className="text-sm font-medium text-foreground truncate">
                {pageTitle}
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="flex items-center gap-2 pr-3 no-drag relative"
        style={{ overflow: "visible" }}
      >
        <MemoryPopover />

        {isRecording && onStopRecording && (
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-muted/70 text-xs text-muted-foreground relative">
            <LiveWaveform />
            <span className="tabular-nums text-foreground/90">
              {recordingDuration}
            </span>
            <div className="relative group/tooltip" style={{ zIndex: 1000 }}>
              <button
                type="button"
                onClick={onStopRecording}
                title="Stop recording"
                aria-label="Stop recording"
                className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <HugeiconsIcon icon={StopIcon} size={12} />
              </button>
              <span
                className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity"
                style={{ zIndex: 1001 }}
              >
                Stop recording
              </span>
            </div>
          </div>
        )}

        {!isRecording && onStartRecording && (
          <button
            type="button"
            onClick={() => onStartRecording()}
            data-tour="capture-first-meeting"
            title="Start a new meeting"
            aria-label="Start a new meeting"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
              "bg-white text-primary-foreground hover:bg-white/90"
            )}
          >
            <HugeiconsIcon icon={RecordIcon} size={14} className="text-recording" />
            <span>Record</span>
          </button>
        )}
      </div>
    </header>
  );
}
