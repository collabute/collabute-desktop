import { useState, useEffect } from "react";
import {
  CheckCircleIcon,
  XCircleIcon,
  ArrowSquareOutIcon,
  SparkleIcon,
  ArrowsClockwiseIcon,
  UserIcon,
  CalendarIcon,
  BugIcon,
  WrenchIcon,
  PlusIcon,
  LinkIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import type { TaskSuggestion, InferredLabel } from "../../../shared/types";
import { ConfidenceBreakdown } from "./confidence-breakdown";
import { DuplicateWarning } from "./duplicate-warning";
import { MemoryTraceText } from "../memory";
import { trackTicketAction } from "../../lib/analytics/helpers";

interface SuggestionCardProps {
  suggestion: TaskSuggestion;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onTransformToUpdate?: (suggestionId: string, targetExternalTaskId: string) => void;
  isApproving?: boolean;
  isRejecting?: boolean;
  isTransforming?: boolean;
}

const LABEL_ICONS: Record<string, React.ReactNode> = {
  bug: <BugIcon size={10} weight="fill" />,
  feature: <PlusIcon size={10} weight="bold" />,
  refactor: <WrenchIcon size={10} />,
};

const LABEL_COLORS: Record<string, string> = {
  bug: "text-red-400 bg-red-400/10",
  feature: "text-blue-400 bg-blue-400/10",
  refactor: "text-purple-400 bg-purple-400/10",
  default: "text-muted-foreground bg-muted/60",
};

function getLabelStyle(label: InferredLabel): string {
  const color = LABEL_COLORS[label.value?.toLowerCase()] || LABEL_COLORS.default;
  return color;
}

const PRIORITY_COLORS: Record<string, string> = {
  URGENT: "text-red-400 bg-red-400/10",
  HIGH: "text-orange-400 bg-orange-400/10",
  MEDIUM: "text-amber-400 bg-amber-400/10",
  LOW: "text-green-400 bg-green-400/10",
  NONE: "text-muted-foreground bg-muted/60",
};

const TYPE_LABELS: Record<string, string> = {
  CREATE_TASK: "New Task",
  UPDATE_TASK: "Update Task",
  CHANGE_STATUS: "Status Change",
  CHANGE_PRIORITY: "Priority Change",
  UPDATE_DUE_DATE: "Due Date",
  ASSIGN_TASK: "Assignment",
  ADD_COMMENT: "Comment",
  LINK_TASKS: "Link Tasks",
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

export function SuggestionCard({
  suggestion,
  onApprove,
  onReject,
  onTransformToUpdate,
  isApproving,
  isRejecting,
  isTransforming,
}: SuggestionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [dismissedDuplicate, setDismissedDuplicate] = useState(false);
  const isLoading = isApproving || isRejecting || isTransforming;

  // Track suggestion viewed
  useEffect(() => {
    trackTicketAction("SUGGESTION_VIEWED", {
      suggestionId: suggestion.id,
      meetingId: suggestion.sourceMeetingId ?? undefined,
      integrationType: suggestion.providerType?.toLowerCase() ?? undefined,
    });
  }, [suggestion.id, suggestion.sourceMeetingId, suggestion.providerType]);
  const priorityClass = suggestion.suggestedPriority
    ? PRIORITY_COLORS[suggestion.suggestedPriority]
    : PRIORITY_COLORS.NONE;

  const showDuplicateWarning =
    suggestion.duplicateIndicator?.likelyDuplicate &&
    !dismissedDuplicate &&
    onTransformToUpdate;

  return (
    <div
      className={cn(
        "border border-border rounded-lg bg-card overflow-hidden transition-all",
        "hover:border-ring/30"
      )}
    >
      {/* Main content */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left p-4"
      >
        <div className="flex items-start gap-3">
          {/* Icon */}
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <SparkleIcon size={16} weight="fill" className="text-primary" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="secondary" className="text-[10px]">
                {TYPE_LABELS[suggestion.type] || suggestion.type}
              </Badge>
              {suggestion.inferredLabels?.map((label, i) => (
                <Badge
                  key={i}
                  variant="outline"
                  className={cn("text-[10px] gap-1", getLabelStyle(label))}
                >
                  {LABEL_ICONS[label.value?.toLowerCase()]}
                  {label.value}
                </Badge>
              ))}
              {suggestion.suggestedPriority && (
                <Badge
                  variant="outline"
                  className={cn("text-[10px]", priorityClass)}
                >
                  {suggestion.suggestedPriority}
                </Badge>
              )}
              {suggestion.suggestedAssigneeLinearId && (
                <Badge
                  variant="outline"
                  className="text-[10px] gap-1 text-primary bg-primary/10 border-primary/20"
                >
                  <SparkleIcon size={10} weight="fill" />
                  Auto Assign
                </Badge>
              )}
              <ConfidenceBreakdown
                confidence={suggestion.confidence}
                factors={suggestion.confidenceFactors}
              />
            </div>

            <h3 className="font-medium text-sm text-foreground mt-2">
              {suggestion.suggestedTitle || suggestion.title}
            </h3>

            {suggestion.suggestedDescription && (
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                {suggestion.suggestedDescription}
              </p>
            )}

            {/* Suggested assignee and due date */}
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              {suggestion.suggestedAssigneeName && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <UserIcon size={11} className="text-muted-foreground" />
                  {suggestion.suggestedAssigneeName}
                  {suggestion.suggestedAssigneeLinearId && (
                    <span className="inline-flex items-center gap-0.5 ml-1 px-1.5 py-0 rounded text-[9px] font-medium text-primary bg-primary/10">
                      <SparkleIcon size={8} weight="fill" />
                      Auto Assign
                    </span>
                  )}
                </span>
              )}
              {suggestion.suggestedDueDate && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <CalendarIcon size={11} className="text-muted-foreground" />
                  {suggestion.rawDueDateExpression && (
                    <span className="text-muted-foreground">
                      {suggestion.rawDueDateExpression} →{" "}
                    </span>
                  )}
                  {new Date(suggestion.suggestedDueDate).toLocaleDateString(
                    "en-US",
                    { month: "short", day: "numeric" }
                  )}
                </span>
              )}
              <span className="text-[11px] text-muted-foreground">
                {formatRelativeTime(suggestion.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="px-4 pb-3 pt-0 border-t border-border">
          {suggestion.sourceContext && (
            <div className="mt-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                Context from meeting
              </p>
              <div className="text-xs text-foreground bg-muted/60 rounded p-2 italic">
                "<MemoryTraceText
                  text={suggestion.sourceContext}
                  traces={[]}
                  className="inline"
                />"
              </div>
            </div>
          )}

          {suggestion.proposedChanges && suggestion.proposedChanges.length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                Proposed changes
              </p>
              <div className="space-y-1">
                {suggestion.proposedChanges.map((change, i) => (
                  <div
                    key={i}
                    className="text-xs flex items-center gap-2 text-muted-foreground"
                  >
                    <span className="font-medium">{change.field}:</span>
                    <span className="line-through text-muted-foreground">
                      {String(change.oldValue || "—")}
                    </span>
                    <span className="text-foreground">→</span>
                    <span className="text-primary">
                      {String(change.newValue || "—")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {suggestion.relatedExternalTaskKeys &&
            suggestion.relatedExternalTaskKeys.length > 0 && (
              <div className="mt-3">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                  Related issues
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  {suggestion.relatedExternalTaskKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Open Linear issue in browser - assumes Linear URL format
                        window.open(
                          `https://linear.app/issue/${key}`,
                          "_blank"
                        );
                      }}
                      className={cn(
                        "text-[11px] px-2 py-0.5 rounded",
                        "bg-muted text-foreground",
                        "hover:bg-muted/80 hover:text-foreground",
                        "flex items-center gap-1 transition-colors"
                      )}
                    >
                      <LinkIcon size={10} />
                      {key}
                      <ArrowSquareOutIcon size={10} className="opacity-50" />
                    </button>
                  ))}
                </div>
              </div>
            )}

          {suggestion.providerType && (
            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <ArrowSquareOutIcon size={12} />
              Will create in {suggestion.providerType}
            </div>
          )}
        </div>
      )}

      {/* Duplicate Warning */}
      {showDuplicateWarning && suggestion.duplicateIndicator && (
        <DuplicateWarning
          indicator={suggestion.duplicateIndicator}
          onUpdateExisting={() => {
            if (
              onTransformToUpdate &&
              suggestion.duplicateIndicator?.matchingIssueKey
            ) {
              // Extract external task ID from the duplicate indicator
              // The backend should provide this, but for now we use the key
              onTransformToUpdate(
                suggestion.id,
                suggestion.duplicateIndicator.matchingIssueKey
              );
            }
          }}
          onCreateAnyway={() => setDismissedDuplicate(true)}
          isTransforming={isTransforming}
        />
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 p-3 border-t border-border bg-muted/60">
        <Button
          variant="default"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            trackTicketAction("SUGGESTION_ACCEPTED", {
              suggestionId: suggestion.id,
              meetingId: suggestion.sourceMeetingId ?? undefined,
              integrationType: suggestion.providerType?.toLowerCase() ?? undefined,
            });
            onApprove(suggestion.id);
          }}
          disabled={isLoading}
          className="flex-1 gap-1.5"
        >
          {isApproving ? (
            <ArrowsClockwiseIcon size={14} className="animate-spin" />
          ) : (
            <CheckCircleIcon size={14} weight="fill" />
          )}
          Approve
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            trackTicketAction("SUGGESTION_REJECTED", {
              suggestionId: suggestion.id,
              meetingId: suggestion.sourceMeetingId ?? undefined,
              integrationType: suggestion.providerType?.toLowerCase() ?? undefined,
            });
            onReject(suggestion.id);
          }}
          disabled={isLoading}
          className="flex-1 gap-1.5 hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
        >
          {isRejecting ? (
            <ArrowsClockwiseIcon size={14} className="animate-spin" />
          ) : (
            <XCircleIcon size={14} />
          )}
          Reject
        </Button>
      </div>
    </div>
  );
}
