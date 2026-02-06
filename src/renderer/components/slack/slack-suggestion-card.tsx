import { useState } from "react";
import {
  ChatTextIcon,
  CheckCircleIcon,
  XCircleIcon,
  PencilSimpleIcon,
  ArrowsClockwiseIcon,
  UserIcon,
  HashIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import type { SlackSuggestion } from "../../../shared/types";
import {
  useSendSlackSuggestion,
  useSkipSlackSuggestion,
} from "../../hooks/use-slack-queries";

interface SlackSuggestionCardProps {
  suggestion: SlackSuggestion;
  onEdit?: (suggestion: SlackSuggestion) => void;
}

const CONTEXT_LABELS: Record<string, string> = {
  meeting: "Meeting Summary",
  task: "Task Update",
  action_item: "Action Item",
  chat: "Chat Response",
  blocker: "Blocker Alert",
};

const TRIGGER_LABELS: Record<string, string> = {
  "meeting.ended": "Meeting ended",
  "task.created": "Task created",
  "task.assigned": "Task assigned",
  "action_items.extracted": "Action items ready",
  "blocker.identified": "Blocker identified",
  "chat.response": "Chat response",
};

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  return `${diffDays}d ago`;
}

export function SlackSuggestionCard({
  suggestion,
  onEdit,
}: SlackSuggestionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const sendSuggestion = useSendSlackSuggestion();
  const skipSuggestion = useSkipSlackSuggestion();

  const isLoading = sendSuggestion.isPending || skipSuggestion.isPending;
  const isSent = suggestion.status === "sent";
  const isSkipped = suggestion.status === "skipped";
  const isExpired = suggestion.status === "expired";
  const isActioned = isSent || isSkipped || isExpired;

  const RecipientIcon = suggestion.recipientType === "channel" ? HashIcon : UserIcon;

  return (
    <div
      className={cn(
        "border border-border rounded-lg bg-card overflow-hidden transition-all",
        "hover:border-border",
        isActioned && "opacity-60"
      )}
    >
      {/* Main content */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left p-4"
        disabled={isActioned}
      >
        <div className="flex items-start gap-3">
          {/* Slack icon */}
          <div className="w-8 h-8 rounded-lg bg-[#4A154B]/10 flex items-center justify-center shrink-0">
            <ChatTextIcon size={16} weight="fill" className="text-[#4A154B]" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="secondary" className="text-[10px] bg-[#4A154B]/10 text-[#4A154B]">
                Slack
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {CONTEXT_LABELS[suggestion.contextType] || suggestion.contextType}
              </Badge>
              {isActioned && (
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px]",
                    isSent && "text-green-400 bg-green-400/10",
                    isSkipped && "text-muted-foreground bg-muted/60",
                    isExpired && "text-amber-400 bg-amber-400/10"
                  )}
                >
                  {isSent ? "Sent" : isSkipped ? "Skipped" : "Expired"}
                </Badge>
              )}
            </div>

            <h3 className="font-medium text-sm text-foreground mt-2">
              Share with {suggestion.recipientType === "channel" ? "#" : "@"}
              {suggestion.recipientName}?
            </h3>

            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
              {suggestion.message}
            </p>

            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <RecipientIcon size={11} className="text-muted-foreground" />
                {suggestion.recipientName}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {formatRelativeTime(suggestion.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </button>

      {/* Expanded details */}
      {expanded && !isActioned && (
        <div className="px-4 pb-3 pt-0 border-t border-border">
          <div className="mt-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
              Message preview
            </p>
            <p className="text-xs text-foreground bg-muted/60 rounded p-2">
              {suggestion.message}
            </p>
          </div>

          {suggestion.aiReasoning && (
            <div className="mt-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                Why this suggestion
              </p>
              <p className="text-xs text-muted-foreground italic">
                {suggestion.aiReasoning}
              </p>
            </div>
          )}

          <div className="mt-3 text-[11px] text-muted-foreground">
            Triggered by: {TRIGGER_LABELS[suggestion.trigger] || suggestion.trigger}
          </div>
        </div>
      )}

      {/* Actions - only show for pending suggestions */}
      {!isActioned && (
        <div className="flex items-center gap-2 p-3 border-t border-border bg-muted/40">
          <Button
            variant="default"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              sendSuggestion.mutate(suggestion.id);
            }}
            disabled={isLoading}
            className="flex-1 gap-1.5"
          >
            {sendSuggestion.isPending ? (
              <ArrowsClockwiseIcon size={14} className="animate-spin" />
            ) : (
              <CheckCircleIcon size={14} weight="fill" />
            )}
            Send
          </Button>
          {onEdit && (
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(suggestion);
              }}
              disabled={isLoading}
              className="gap-1.5"
            >
              <PencilSimpleIcon size={14} />
              Edit
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              skipSuggestion.mutate(suggestion.id);
            }}
            disabled={isLoading}
            className="gap-1.5 hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
          >
            {skipSuggestion.isPending ? (
              <ArrowsClockwiseIcon size={14} className="animate-spin" />
            ) : (
              <XCircleIcon size={14} />
            )}
            Skip
          </Button>
        </div>
      )}
    </div>
  );
}
