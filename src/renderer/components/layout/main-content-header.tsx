import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { KeyboardIcon, StopIcon } from "@hugeicons/core-free-icons";
import { BackButton } from "@renderer/components/ui/back-button";
import { RecordingElapsedTime } from "@renderer/features/recording/components/recording-elapsed-time";
import type { RecordingState } from "@shared/types";
import { t } from "@renderer/lib/i18n";

interface MainContentHeaderProps {
  recording?: RecordingState | null;
  onStopRecording?: () => void;
  /** Page title shown at the start (sidebar-sized icon + text) */
  pageTitle?: string;
  pageIcon?: React.ReactNode;
  onBack?: () => void;
  onOpenShortcuts?: () => void;
  /** Page-specific controls, before the shortcuts button. */
  actions?: React.ReactNode;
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
  onStopRecording,
  pageTitle,
  pageIcon,
  onBack,
  onOpenShortcuts,
  actions,
}: MainContentHeaderProps) {
  // A paused meeting is still being recorded: offer Stop, not a new start.
  const isRecording =
    recording?.status === "recording" || recording?.status === "paused";

  return (
    // In RTL the sidebar sits on the right, so this header's left edge is the
    // window's left edge, where the macOS traffic lights are drawn
    // (titleBarStyle hiddenInset). The padding is physical on purpose: the
    // traffic lights never move with the reading direction.
    <header className="sidebar-glass h-11 shrink-0 flex items-center rtl:pl-[80px]">
      {/* Start - page title + icon (or drag region) */}
      <div className="flex-1 flex items-center h-full drag-region px-2 gap-2 min-w-0">
        {onBack && (
          <div className="shrink-0 no-drag">
            <BackButton onClick={onBack} size="xs" aria-label={t("Back")} />
          </div>
        )}
        {(pageTitle ?? pageIcon) && (
          <div className="ms-[6px] flex items-center gap-2 min-w-0 no-drag">
            {pageIcon && (
              <span className="shrink-0 text-muted-foreground [&>svg]:w-4 [&>svg]:h-4">
                {pageIcon}
              </span>
            )}
            {pageTitle && (
              <span
                className="text-sm font-medium text-foreground truncate"
                dir="auto"
              >
                {pageTitle}
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="flex items-center gap-2 pe-3 no-drag relative"
        style={{ overflow: "visible" }}
      >
        {actions}
        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            title={t("Keyboard shortcuts")}
            aria-label={t("Keyboard shortcuts")}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <HugeiconsIcon icon={KeyboardIcon} size={16} />
          </button>
        )}
        {isRecording && onStopRecording && (
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-muted/70 text-xs text-muted-foreground relative">
            <LiveWaveform />
            <span className="tabular-nums text-foreground/90">
              <RecordingElapsedTime
                fallbackSeconds={recording?.elapsedSeconds ?? 0}
              />
            </span>
            <div className="relative group/tooltip" style={{ zIndex: 1000 }}>
              <button
                type="button"
                onClick={onStopRecording}
                title={t("Stop recording")}
                aria-label={t("Stop recording")}
                className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <HugeiconsIcon icon={StopIcon} size={12} />
              </button>
              <span
                className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-micro font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity"
                style={{ zIndex: 1001 }}
              >
                {t("Stop recording")}
              </span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
