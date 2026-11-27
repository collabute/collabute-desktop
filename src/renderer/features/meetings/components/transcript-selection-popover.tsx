import { t } from "@renderer/lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Chat01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import type { DetectedAction } from "@shared/types";
import { useDetectSelectionAction } from "@renderer/hooks";
import { usesMacShortcuts } from "@renderer/lib/ui/shortcuts";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { cn } from "@renderer/lib/utils";
import { KIND_DISPLAY } from "@renderer/features/meetings/lib/meeting-action-display";
import type { MeetingActionFeedback } from "@renderer/features/meetings/lib/meeting-action-dispatch";

function detectedMessage(action: DetectedAction): string {
  const label = KIND_DISPLAY[action.proposal.kind]?.label ?? t("Smart action");
  return `${label} detected — ${action.proposal.title}`;
}

/**
 * Result of a selection detection, with a button to act on it right there
 * (the same dispatch as the Overview smart-actions list). The button shows
 * only while the action is still pending.
 */
export function DetectedActionNotice({
  action,
  onApprove,
  className,
}: {
  action: DetectedAction;
  onApprove: (action: DetectedAction) => void;
  className?: string;
}) {
  const display = KIND_DISPLAY[action.proposal.kind];
  const canAct = Boolean(display) && action.status === "PENDING";
  return (
    <InlineNotice tone="success" className={className}>
      <div className="flex items-center gap-3">
        <span dir="auto" className="min-w-0 flex-1">
          {detectedMessage(action)}
        </span>
        {canAct && display ? (
          <Button
            size="sm"
            variant="outline"
            className={cn("shrink-0 rounded-full", display.buttonClass)}
            onClick={() => onApprove(action)}
          >
            {display.isChat ? (
              <HugeiconsIcon icon={Chat01Icon} size={14} />
            ) : null}
            {display.verb}
          </Button>
        ) : null}
      </div>
    </InlineNotice>
  );
}

interface SelectionState {
  text: string;
  segmentId: string | null;
  top: number; // viewport coords (fixed positioning)
  left: number;
}

const MIN_SELECTION_LENGTH = 8;

/**
 * Watches text selections inside `containerRef` and offers a single
 * on-demand detection ("What can I do with this?"). The detection call
 * only fires on explicit activation (click or ⌘K) — never on selection.
 */
export function TranscriptSelectionPopover({
  containerRef,
  meetingId,
  onFeedback,
  onDetected,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  meetingId?: string | null;
  onFeedback?: (feedback: Exclude<MeetingActionFeedback, null>) => void;
  /** Takes over the success notice, e.g. to offer acting on the result. */
  onDetected?: (action: DetectedAction) => void;
}) {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const detect = useDetectSelectionAction(meetingId ?? null);
  const selectionRef = useRef<SelectionState | null>(null);
  selectionRef.current = selection;

  const clear = useCallback(() => setSelection(null), []);

  const activate = useCallback(() => {
    const current = selectionRef.current;
    if (!current) return;
    detect.mutate(
      { text: current.text, segmentId: current.segmentId },
      {
        onSuccess: (action) => {
          if (onDetected) {
            onDetected(action);
            return;
          }
          onFeedback?.({ tone: "success", message: detectedMessage(action) });
        },
        onError: (error) =>
          onFeedback?.({
            tone: "error",
            message:
              error instanceof Error ? error.message : t("Detection failed"),
          }),
      }
    );
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  }, [detect, onDetected, onFeedback]);

  // Capture selection on mouseup, scoped to the transcript container.
  useEffect(() => {
    const onMouseUp = () => {
      const container = containerRef.current;
      const sel = window.getSelection();
      if (!container || !sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelection(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < MIN_SELECTION_LENGTH) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      let node: Node | null = range.commonAncestorContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const blockEl =
        node instanceof Element
          ? node.closest("[data-transcript-block-id]")
          : null;
      const segmentId =
        blockEl?.getAttribute("data-transcript-block-id") ?? null;
      const rect = range.getBoundingClientRect();
      setSelection({
        text,
        segmentId,
        top: rect.bottom + 8,
        left: Math.max(12, rect.left),
      });
    };
    document.addEventListener("mouseup", onMouseUp);
    return () => document.removeEventListener("mouseup", onMouseUp);
  }, [containerRef]);

  // ⌘K / Ctrl+K activates; scroll or outside click dismisses.
  useEffect(() => {
    if (!selection) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        activate();
      } else if (e.key === "Escape") {
        clear();
      }
    };
    const onScroll = () => clear();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [selection, activate, clear]);

  if (!selection) return null;

  return (
    <button
      type="button"
      onClick={activate}
      // keep the active text selection while clicking the popover
      onMouseDown={(e) => e.preventDefault()}
      style={{ top: selection.top, left: selection.left }}
      className="animate-popover-in fixed z-50 inline-flex items-center gap-2 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-xl"
    >
      <HugeiconsIcon icon={SparklesIcon} size={14} className="text-accent" />
      <span className="text-xs font-medium text-foreground">
        {t("What can I do with this?")}
      </span>
      <kbd className="rounded border border-border bg-muted px-1.5 text-micro text-muted-foreground">
        {usesMacShortcuts() ? "⌘K" : "Ctrl+K"}
      </kbd>
    </button>
  );
}
