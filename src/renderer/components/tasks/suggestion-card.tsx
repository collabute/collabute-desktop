import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Bug01Icon,
  Calendar01Icon,
  CheckmarkCircle01Icon,
  CircleIcon,
  LinerIcon,
  Link01Icon,
  Plug01Icon,
  RotateClockwiseIcon,
  SparklesIcon,
  SquareArrowUp01Icon,
  User02Icon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect } from "react";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import type {
  TaskSuggestion,
  InferredLabel,
  LinearTeamMember,
  SuggestionModifications,
} from "../../../shared/types";
import { ConfidenceBreakdown } from "./confidence-breakdown";
import { DuplicateWarning } from "./duplicate-warning";
import { MemoryTraceText } from "../memory";
import { trackTicketAction } from "../../lib/analytics/helpers";
import { toast } from "../../lib/toast";
import { SuggestionEditorPanel } from "./suggestion-editor-panel";

interface SuggestionCardProps {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  onApprove: (id: string, modifications?: SuggestionModifications) => void;
  onModify: (id: string, prompt: string) => Promise<void>;
  onReject: (id: string) => void;
  onTransformToUpdate?: (
    suggestionId: string,
    targetExternalTaskId: string
  ) => void;
  isApproving?: boolean;
  isModifying?: boolean;
  isRejecting?: boolean;
  isApproved?: boolean;
  isRejected?: boolean;
  isTransforming?: boolean;
}

const LABEL_ICONS: Record<string, React.ReactNode> = {
  bug: <HugeiconsIcon icon={Bug01Icon} size={10} weight="fill" />,
  feature: <HugeiconsIcon icon={Plug01Icon} size={10} weight="bold" />,
  refactor: <HugeiconsIcon icon={Wrench01Icon} size={10} />,
};

const LABEL_COLORS: Record<string, string> = {
  bug: "text-red-400 bg-red-400/10",
  feature: "text-blue-400 bg-blue-400/10",
  refactor: "text-purple-400 bg-purple-400/10",
  default: "text-muted-foreground bg-muted/60",
};

function getLabelStyle(label: InferredLabel): string {
  const color =
    LABEL_COLORS[label.value?.toLowerCase()] || LABEL_COLORS.default;
  return color;
}

const PRIORITY_COLORS: Record<string, string> = {
  URGENT: "text-red-400 bg-red-400/10",
  HIGH: "text-orange-400 bg-orange-400/10",
  MEDIUM: "text-amber-400 bg-amber-400/10",
  LOW: "text-green-400 bg-green-400/10",
  NONE: "text-muted-foreground bg-muted/60",
};

const PLACEHOLDER_TEXT_VALUES = new Set(["<unknown>", "unknown", "n/a"]);

function normalizeDisplayText(
  value: string | null | undefined
): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (PLACEHOLDER_TEXT_VALUES.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

// const TYPE_LABELS: Record<string, string> = {
//   CREATE_TASK: "New Task",
//   UPDATE_TASK: "Update Task",
//   CHANGE_STATUS: "Status Change",
//   CHANGE_PRIORITY: "Priority Change",
//   UPDATE_DUE_DATE: "Due Date",
//   ASSIGN_TASK: "Assignment",
//   ADD_COMMENT: "Comment",
//   LINK_TASKS: "Link Tasks",
// };

/** Provider logo paths - extend as new providers are added */
const PROVIDER_LOGOS: Record<string, string> = {
  LINEAR: "/linear-icon.png",
  // JIRA, ASANA, MONDAY: add paths when assets are available
};

function getProviderLogo(
  providerType: string | null | undefined
): string | null {
  if (!providerType) return null;
  return PROVIDER_LOGOS[providerType.toUpperCase()] ?? null;
}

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
  teamMembers,
  onApprove,
  onModify,
  onReject,
  onTransformToUpdate,
  isApproving,
  isModifying,
  isRejecting,
  isApproved,
  isRejected,
  isTransforming,
}: SuggestionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [dismissedDuplicate, setDismissedDuplicate] = useState(false);
  const isLoading = isApproving || isRejecting || isTransforming || isModifying;
  const isSuccess = isApproved || isRejected;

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

  const providerLogo = getProviderLogo(suggestion.providerType);
  const displayLabels =
    suggestion.inferredLabels
      ?.map((label) => {
        const normalizedValue = normalizeDisplayText(label.value);
        if (!normalizedValue) return null;
        return { ...label, value: normalizedValue };
      })
      .filter((label): label is InferredLabel => Boolean(label)) ?? [];
  const displayAssigneeName = normalizeDisplayText(
    suggestion.suggestedAssigneeName
  );
  const revisionPrompt = normalizeDisplayText(
    suggestion.lastModificationPrompt
  );
  const revisionTimestamp = suggestion.lastModifiedAt || suggestion.createdAt;

  return (
    <div
      className={cn(
        "border border-border rounded-lg bg-card overflow-hidden transition-all",
        "hover:border-ring/30"
      )}
    >
      {/* Main content */}
      <div className="p-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="w-full text-left"
          >
            <div className="flex items-center gap-2 flex-wrap">
              {/* AI sparkle replaces "New Task" label */}
              <div className="w-6 h-6 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                <HugeiconsIcon
                  icon={SparklesIcon}
                  size={12}
                  weight="fill"
                  className="text-primary"
                />
              </div>
              {providerLogo && (
                <img
                  src={providerLogo}
                  alt={suggestion.providerType ?? "Provider"}
                  className="w-5 h-5 object-contain shrink-0"
                />
              )}
              {displayLabels.map((label, i) => (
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
                  <HugeiconsIcon icon={SparklesIcon} size={10} weight="fill" />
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
          </button>

          {/* Metadata and actions - same row */}
          <div className="flex items-center justify-between gap-3 mt-2 flex-wrap">
            <button
              type="button"
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-3 flex-wrap text-left min-w-0"
            >
              {displayAssigneeName && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <HugeiconsIcon
                    icon={User02Icon}
                    size={11}
                    className="text-muted-foreground"
                  />
                  {displayAssigneeName}
                  {suggestion.suggestedAssigneeLinearId && (
                    <span className="inline-flex items-center gap-0.5 ml-1 px-1.5 py-0 rounded text-[9px] font-medium text-primary bg-primary/10">
                      <HugeiconsIcon
                        icon={SparklesIcon}
                        size={8}
                        weight="fill"
                      />
                      Auto Assign
                    </span>
                  )}
                </span>
              )}
              {suggestion.suggestedDueDate && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <HugeiconsIcon
                    icon={Calendar01Icon}
                    size={11}
                    className="text-muted-foreground"
                  />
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
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              {isSuccess ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-medium",
                    "bg-emerald-500 text-white"
                  )}
                >
                  <HugeiconsIcon
                    icon={CheckmarkCircle01Icon}
                    size={12}
                    weight="fill"
                  />
                  {isApproved ? "Created" : "Dismissed"}
                </span>
              ) : (
                <>
                  {isModifying ? (
                    <span className="inline-flex h-7 items-center gap-1 rounded-md bg-primary/10 px-2.5 text-[11px] font-medium text-primary">
                      <HugeiconsIcon
                        icon={LinerIcon}
                        size={12}
                        className="animate-spin"
                      />
                      Updating suggestion...
                    </span>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowEditor((current) => !current);
                    }}
                    disabled={isLoading}
                    className="h-7 px-2 text-muted-foreground hover:text-foreground"
                  >
                    <HugeiconsIcon
                      icon={SparklesIcon}
                      size={12}
                      weight="fill"
                    />
                    <span className="text-[11px]">Edit</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      trackTicketAction("SUGGESTION_REJECTED", {
                        suggestionId: suggestion.id,
                        meetingId: suggestion.sourceMeetingId ?? undefined,
                        integrationType:
                          suggestion.providerType?.toLowerCase() ?? undefined,
                      });
                      void Promise.resolve(onReject(suggestion.id)).catch(
                        (error) => {
                          toast.error(
                            error instanceof Error
                              ? error.message
                              : "Failed to reject suggestion"
                          );
                        }
                      );
                    }}
                    disabled={isLoading}
                    className="h-7 px-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  >
                    {isRejecting ? (
                      <HugeiconsIcon
                        icon={RotateClockwiseIcon}
                        size={12}
                        className="animate-spin"
                      />
                    ) : (
                      <HugeiconsIcon icon={CircleIcon} size={12} />
                    )}
                    <span className="text-[11px]">Reject</span>
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      trackTicketAction("SUGGESTION_ACCEPTED", {
                        suggestionId: suggestion.id,
                        meetingId: suggestion.sourceMeetingId ?? undefined,
                        integrationType:
                          suggestion.providerType?.toLowerCase() ?? undefined,
                      });
                      void Promise.resolve(onApprove(suggestion.id)).catch(
                        (error) => {
                          toast.error(
                            error instanceof Error
                              ? error.message
                              : "Failed to create task"
                          );
                        }
                      );
                    }}
                    disabled={isLoading}
                    className="h-7 px-2.5 gap-1"
                  >
                    {isApproving ? (
                      <HugeiconsIcon
                        icon={RotateClockwiseIcon}
                        size={12}
                        className="animate-spin"
                      />
                    ) : (
                      <HugeiconsIcon
                        icon={CheckmarkCircle01Icon}
                        size={12}
                        weight="fill"
                      />
                    )}
                    <span className="text-[11px]">Approve</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {showEditor ? (
        <div className="border-t border-border px-4 pb-4">
          <SuggestionEditorPanel
            suggestion={suggestion}
            teamMembers={teamMembers}
            onModify={async (prompt) => {
              trackTicketAction("SUGGESTION_MODIFIED", {
                suggestionId: suggestion.id,
                meetingId: suggestion.sourceMeetingId ?? undefined,
                integrationType:
                  suggestion.providerType?.toLowerCase() ?? undefined,
              });
              await onModify(suggestion.id, prompt);
            }}
            onManualApprove={async (modifications) => {
              trackTicketAction("SUGGESTION_ACCEPTED", {
                suggestionId: suggestion.id,
                meetingId: suggestion.sourceMeetingId ?? undefined,
                integrationType:
                  suggestion.providerType?.toLowerCase() ?? undefined,
                hasModifications: !!modifications,
              });
              onApprove(suggestion.id, modifications);
            }}
            onClose={() => setShowEditor(false)}
          />
        </div>
      ) : null}

      {/* Expanded details */}
      {expanded && (
        <div className="px-4 pb-3 pt-0 border-t border-border">
          {suggestion.lastModifiedAt ? (
            <div className="mt-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2">
              <div className="flex items-center gap-2 text-[11px] font-medium text-primary">
                <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                Updated from your prompt
                <span className="text-muted-foreground">
                  {formatRelativeTime(revisionTimestamp)}
                </span>
              </div>
              {revisionPrompt ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  “{revisionPrompt}”
                </p>
              ) : null}
            </div>
          ) : null}

          {suggestion.sourceContext && (
            <div className="mt-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                Context from meeting
              </p>
              <div className="text-xs text-foreground bg-muted/60 rounded p-2 italic">
                "
                <MemoryTraceText
                  text={suggestion.sourceContext}
                  traces={[]}
                  className="inline"
                />
                "
              </div>
            </div>
          )}

          {suggestion.proposedChanges &&
            suggestion.proposedChanges.length > 0 && (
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
                      <HugeiconsIcon icon={Link01Icon} size={10} />
                      {key}
                      <HugeiconsIcon
                        icon={SquareArrowUp01Icon}
                        size={10}
                        className="opacity-50"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

          {suggestion.providerType && (
            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={SquareArrowUp01Icon} size={12} />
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
    </div>
  );
}
