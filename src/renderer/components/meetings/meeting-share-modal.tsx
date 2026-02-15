import { useState, useEffect, useCallback } from "react";
import { XIcon, PaperPlaneTiltIcon, CheckCircleIcon, ListChecksIcon } from "@phosphor-icons/react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import type { MeetingShareReadyPayload } from "../../../shared/types";

interface MeetingShareModalProps {
  payload: MeetingShareReadyPayload | null;
  onClose: () => void;
}

export function MeetingShareModal({ payload, onClose }: MeetingShareModalProps) {
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState(false);

  // Reset state when payload changes
  useEffect(() => {
    if (payload) {
      setIsSending(false);
      setSent(false);
    }
  }, [payload]);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && payload) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [payload, onClose]);

  const handleShare = useCallback(async () => {
    if (!payload) return;
    setIsSending(true);
    try {
      await window.collabute.meetingShare.shareToSlack(payload.meetingId);
      setSent(true);
      setTimeout(onClose, 1500);
    } catch {
      setIsSending(false);
    }
  }, [payload, onClose]);

  const handleDismiss = useCallback(() => {
    if (!payload) return;
    void window.collabute.meetingShare.dismiss(payload.meetingId);
    onClose();
  }, [payload, onClose]);

  if (!payload) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={handleDismiss}
      />

      <div className="relative z-10 w-full max-w-md mx-4 bg-background border border-border rounded-lg shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <PaperPlaneTiltIcon className="w-4 h-4 text-primary" weight="fill" />
            <h2 className="text-sm font-semibold text-foreground">
              Share Meeting Summary
            </h2>
          </div>
          <button
            onClick={handleDismiss}
            className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
          <p className="text-xs text-muted-foreground">
            {payload.title} just finished. Share the summary to Slack?
          </p>

          {/* Preview of formatted message */}
          <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-foreground whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
            {payload.formattedMessage}
          </div>

          {/* Decisions */}
          {payload.decisions.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <CheckCircleIcon className="w-3.5 h-3.5 text-green-500" weight="fill" />
                <span className="text-xs font-medium text-muted-foreground">
                  {payload.decisions.length} Decision{payload.decisions.length !== 1 ? "s" : ""}
                </span>
              </div>
              <ul className="space-y-0.5 pl-5">
                {payload.decisions.slice(0, 5).map((d, i) => (
                  <li key={i} className="text-xs text-muted-foreground list-disc">
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Action Items */}
          {payload.actionItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <ListChecksIcon className="w-3.5 h-3.5 text-blue-500" weight="fill" />
                <span className="text-xs font-medium text-muted-foreground">
                  {payload.actionItems.length} Action Item{payload.actionItems.length !== 1 ? "s" : ""}
                </span>
              </div>
              <ul className="space-y-0.5 pl-5">
                {payload.actionItems.slice(0, 5).map((a, i) => (
                  <li key={i} className="text-xs text-muted-foreground list-disc">
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Quality badge */}
          {payload.qualityScore && (
            <div className="pt-1">
              <QualityBadgeInline score={payload.qualityScore} />
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-border">
          <Button
            variant="outline"
            onClick={handleDismiss}
            disabled={isSending}
          >
            Dismiss
          </Button>
          <Button
            onClick={handleShare}
            disabled={isSending || sent}
          >
            {sent ? "Sent!" : isSending ? "Sending..." : "Share to Slack"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function QualityBadgeInline({ score }: { score: "productive" | "moderate" | "needs-attention" }) {
  const config = {
    productive: { label: "Productive", variant: "default" as const },
    moderate: { label: "Moderate", variant: "secondary" as const },
    "needs-attention": { label: "Needs Attention", variant: "outline" as const },
  }[score];

  return <Badge variant={config.variant}>{config.label}</Badge>;
}
