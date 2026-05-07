import { AnimatePresence, motion } from "framer-motion";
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
import { useEffect, useRef, useState } from "react";
import type {
  InferredLabel,
  LinearTeamMember,
  SuggestionModifications,
  TaskSuggestion,
} from "../../../shared/types";
import { cn } from "../../lib/utils";
import { trackTicketAction } from "../../lib/analytics/helpers";
import { getProviderLogo as getProviderLogoFromType } from "../../lib/task-provider-display";
import { toast } from "../../lib/toast";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { MemoryTraceText } from "../memory";
import { ConfidenceBreakdown } from "./confidence-breakdown";
import { DuplicateWarning } from "./duplicate-warning";
import { SuggestionEditorPanel } from "./suggestion-editor-panel";
import {
  getUpdatedSuggestionFields,
  hasSuggestionExpandedContent,
  type SuggestionUpdatedField,
} from "./suggestion-modify-state";

interface SuggestionCardProps {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  onApprove: (id: string, modifications?: SuggestionModifications) => void;
  onModify: (id: string, prompt: string) => Promise<TaskSuggestion>;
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

const PRIORITY_COLORS: Record<string, string> = {
  URGENT: "text-red-400 bg-red-400/10",
  HIGH: "text-orange-400 bg-orange-400/10",
  MEDIUM: "text-amber-400 bg-amber-400/10",
  LOW: "text-green-400 bg-green-400/10",
  NONE: "text-muted-foreground bg-muted/60",
};

const PLACEHOLDER_TEXT_VALUES = new Set(["<unknown>", "unknown", "n/a"]);

const UPDATE_RESET_MS = 1800;
const CARD_STATE_TRANSITION = {
  type: "spring",
  stiffness: 320,
  damping: 28,
  mass: 0.9,
} as const;

function getLabelStyle(label: InferredLabel): string {
  return LABEL_COLORS[label.value?.toLowerCase()] || LABEL_COLORS.default;
}

function normalizeDisplayText(
  value: string | null | undefined
): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (PLACEHOLDER_TEXT_VALUES.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

function getProviderLogo(
  providerType: string | null | undefined
): string | null {
  return getProviderLogoFromType(providerType);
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

function fieldHighlightClass(
  field: SuggestionUpdatedField,
  updatedFields: Set<SuggestionUpdatedField>,
  baseClassName = ""
): string {
  return cn(
    baseClassName,
    updatedFields.has(field) &&
      "rounded-md bg-primary/10 text-primary ring-1 ring-primary/20 transition-colors"
  );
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
  const [displaySuggestion, setDisplaySuggestion] = useState(suggestion);
  const [expanded, setExpanded] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [dismissedDuplicate, setDismissedDuplicate] = useState(false);
  const [isLocallyUpdating, setIsLocallyUpdating] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [modifyError, setModifyError] = useState<string | null>(null);
  const [updatedFields, setUpdatedFields] = useState<SuggestionUpdatedField[]>(
    []
  );
  const updateResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDisplaySuggestion(suggestion);
  }, [suggestion]);

  useEffect(
    () => () => {
      if (updateResetTimerRef.current !== null) {
        window.clearTimeout(updateResetTimerRef.current);
      }
    },
    []
  );

  const currentSuggestion = displaySuggestion;
  const updatedFieldSet = new Set(updatedFields);
  const isUpdating = isLocallyUpdating || Boolean(isModifying);
  const isLoading = Boolean(
    isApproving || isRejecting || isTransforming || isUpdating
  );
  const isSuccess = Boolean(isApproved || isRejected);
  const hasExpandedContent = hasSuggestionExpandedContent(currentSuggestion);

  useEffect(() => {
    trackTicketAction("SUGGESTION_VIEWED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });
  }, [
    currentSuggestion.id,
    currentSuggestion.providerType,
    currentSuggestion.sourceMeetingId,
  ]);

  const providerLogo = getProviderLogo(currentSuggestion.providerType);
  const priorityClass = currentSuggestion.suggestedPriority
    ? PRIORITY_COLORS[currentSuggestion.suggestedPriority]
    : PRIORITY_COLORS.NONE;
  const showDuplicateWarning =
    currentSuggestion.duplicateIndicator?.likelyDuplicate &&
    !dismissedDuplicate &&
    onTransformToUpdate;
  const displayLabels =
    currentSuggestion.inferredLabels
      ?.map((label) => {
        const normalizedValue = normalizeDisplayText(label.value);
        if (!normalizedValue) return null;
        return { ...label, value: normalizedValue };
      })
      .filter((label): label is InferredLabel => Boolean(label)) ?? [];
  const displayAssigneeName = normalizeDisplayText(
    currentSuggestion.suggestedAssigneeName
  );
  const revisionPrompt = normalizeDisplayText(
    currentSuggestion.lastModificationPrompt
  );
  const revisionTimestamp =
    currentSuggestion.lastModifiedAt || currentSuggestion.createdAt;

  const clearUpdatedFieldsLater = () => {
    if (updateResetTimerRef.current !== null) {
      window.clearTimeout(updateResetTimerRef.current);
    }

    updateResetTimerRef.current = window.setTimeout(() => {
      setUpdatedFields([]);
      updateResetTimerRef.current = null;
    }, UPDATE_RESET_MS);
  };

  const handleApprove = (modifications?: SuggestionModifications) => {
    trackTicketAction("SUGGESTION_ACCEPTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
      hasModifications: !!modifications,
    });

    void Promise.resolve(onApprove(currentSuggestion.id, modifications)).catch(
      (error) => {
        toast.error(
          error instanceof Error ? error.message : "Failed to create task"
        );
      }
    );
  };

  const handleReject = () => {
    trackTicketAction("SUGGESTION_REJECTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });

    void Promise.resolve(onReject(currentSuggestion.id)).catch((error) => {
      toast.error(
        error instanceof Error ? error.message : "Failed to reject suggestion"
      );
    });
  };

  const handleModify = async (prompt: string) => {
    setAiPrompt(prompt);
    setModifyError(null);
    setShowEditor(false);
    setIsLocallyUpdating(true);

    trackTicketAction("SUGGESTION_MODIFIED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });

    try {
      const updatedSuggestion = await onModify(currentSuggestion.id, prompt);
      const nextSuggestion: TaskSuggestion = {
        ...updatedSuggestion,
        lastModifiedAt:
          updatedSuggestion.lastModifiedAt || new Date().toISOString(),
        lastModificationPrompt:
          updatedSuggestion.lastModificationPrompt || prompt,
      };
      const changedFields = getUpdatedSuggestionFields(
        currentSuggestion,
        nextSuggestion
      );

      setDisplaySuggestion(nextSuggestion);
      setUpdatedFields(changedFields);
      setAiPrompt("");
      clearUpdatedFieldsLater();
    } catch (error) {
      setShowEditor(true);
      setModifyError(
        error instanceof Error ? error.message : "Failed to update suggestion"
      );
    } finally {
      setIsLocallyUpdating(false);
    }
  };

  useEffect(() => {
    if (!hasExpandedContent && expanded) {
      setExpanded(false);
    }
  }, [expanded, hasExpandedContent]);

  const summaryDisabled = isLoading || !hasExpandedContent;
  const summaryDisabledClassName = isLoading
    ? "disabled:cursor-not-allowed disabled:opacity-90"
    : "disabled:cursor-default disabled:opacity-100";

  return (
    <motion.div
      layout
      aria-busy={isUpdating ? true : undefined}
      animate={{
        scale: isUpdating ? 0.995 : 1,
      }}
      transition={CARD_STATE_TRANSITION}
      className={cn(
        "relative overflow-hidden rounded-lg border border-border bg-card card-glass-hover",
        isUpdating &&
          "pointer-events-none cursor-progress border-primary/30 shadow-[0_0_0_1px_rgba(59,130,246,0.12)]"
      )}
    >
      <div className="p-4">
        <div className="min-w-0">
          <button
            type="button"
            disabled={summaryDisabled}
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={hasExpandedContent ? expanded : undefined}
            className={cn("w-full text-left", summaryDisabledClassName)}
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10">
                <HugeiconsIcon
                  icon={SparklesIcon}
                  size={12}
                  weight="fill"
                  className="text-primary"
                />
              </div>
              {providerLogo ? (
                <img
                  src={providerLogo}
                  alt={currentSuggestion.providerType ?? "Provider"}
                  className="h-5 w-5 shrink-0 object-contain"
                />
              ) : null}
              {displayLabels.map((label, index) => (
                <Badge
                  key={`${label.value}-${index}`}
                  variant="outline"
                  className={cn("gap-1 text-[10px]", getLabelStyle(label))}
                >
                  {LABEL_ICONS[label.value?.toLowerCase()]}
                  {label.value}
                </Badge>
              ))}
              {currentSuggestion.suggestedPriority ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px]",
                    priorityClass,
                    fieldHighlightClass("priority", updatedFieldSet)
                  )}
                >
                  {currentSuggestion.suggestedPriority}
                </Badge>
              ) : null}
              {currentSuggestion.suggestedAssigneeLinearId ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "gap-1 border-primary/20 bg-primary/10 text-[10px] text-primary",
                    fieldHighlightClass("assignee", updatedFieldSet)
                  )}
                >
                  <HugeiconsIcon icon={SparklesIcon} size={10} weight="fill" />
                  Auto Assign
                </Badge>
              ) : null}
              <ConfidenceBreakdown
                confidence={currentSuggestion.confidence}
                factors={currentSuggestion.confidenceFactors}
              />
            </div>

            <h3
              className={cn(
                "mt-2 font-medium text-sm text-foreground",
                fieldHighlightClass("title", updatedFieldSet, "px-1 -mx-1")
              )}
            >
              {currentSuggestion.suggestedTitle || currentSuggestion.title}
            </h3>

            {currentSuggestion.suggestedDescription ? (
              <p
                className={cn(
                  "mt-1 line-clamp-2 text-xs text-muted-foreground",
                  fieldHighlightClass(
                    "description",
                    updatedFieldSet,
                    "px-1 -mx-1"
                  )
                )}
              >
                {currentSuggestion.suggestedDescription}
              </p>
            ) : null}
          </button>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={summaryDisabled}
              onClick={() => setExpanded((current) => !current)}
              aria-expanded={hasExpandedContent ? expanded : undefined}
              className={cn(
                "flex min-w-0 flex-wrap items-center gap-3 text-left",
                summaryDisabledClassName
              )}
            >
              {displayAssigneeName ? (
                <span
                  className={cn(
                    "flex items-center gap-1 text-[11px] text-muted-foreground",
                    fieldHighlightClass(
                      "assignee",
                      updatedFieldSet,
                      "px-1 -mx-1"
                    )
                  )}
                >
                  <HugeiconsIcon
                    icon={User02Icon}
                    size={11}
                    className="text-muted-foreground"
                  />
                  {displayAssigneeName}
                </span>
              ) : null}
              {currentSuggestion.suggestedDueDate ? (
                <span
                  className={cn(
                    "flex items-center gap-1 text-[11px] text-muted-foreground",
                    fieldHighlightClass(
                      "dueDate",
                      updatedFieldSet,
                      "px-1 -mx-1"
                    )
                  )}
                >
                  <HugeiconsIcon
                    icon={Calendar01Icon}
                    size={11}
                    className="text-muted-foreground"
                  />
                  {currentSuggestion.rawDueDateExpression ? (
                    <span className="text-muted-foreground">
                      {currentSuggestion.rawDueDateExpression} →
                    </span>
                  ) : null}
                  {new Date(
                    currentSuggestion.suggestedDueDate
                  ).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              ) : null}
              {currentSuggestion.lastModifiedAt ? (
                <span
                  className={cn(
                    "rounded-full border border-primary/20 bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary",
                    fieldHighlightClass("revision", updatedFieldSet)
                  )}
                >
                  Updated {formatRelativeTime(revisionTimestamp)}
                </span>
              ) : null}
              <span className="text-[11px] text-muted-foreground">
                {formatRelativeTime(currentSuggestion.createdAt)}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              {isSuccess ? (
                <span
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium",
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
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      setModifyError(null);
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
                    onClick={(event) => {
                      event.stopPropagation();
                      handleReject();
                    }}
                    disabled={isLoading}
                    className="h-7 px-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
                    <span className="text-[11px]">Dismiss</span>
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleApprove();
                    }}
                    disabled={isLoading}
                    className="h-7 gap-1 px-2.5"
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

      <AnimatePresence initial={false} mode="wait">
        {showEditor ? (
          <motion.div
            key="editor"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={CARD_STATE_TRANSITION}
            className="border-t border-border px-4 pb-4"
          >
            <SuggestionEditorPanel
              suggestion={currentSuggestion}
              teamMembers={teamMembers}
              aiPrompt={aiPrompt}
              onAiPromptChange={(value) => {
                setAiPrompt(value);
                if (modifyError) {
                  setModifyError(null);
                }
              }}
              aiError={modifyError}
              isAiSubmitting={isUpdating}
              onModify={handleModify}
              onManualApprove={async (modifications) => {
                handleApprove(modifications);
                setShowEditor(false);
              }}
              onClose={() => {
                setModifyError(null);
                setShowEditor(false);
              }}
            />
          </motion.div>
        ) : isUpdating ? (
          <motion.div
            key="updating"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={CARD_STATE_TRANSITION}
            className="border-t border-primary/20 bg-primary/5 px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <HugeiconsIcon
                  icon={LinerIcon}
                  size={14}
                  className="animate-spin"
                />
                Updating suggestion…
              </div>
              <span className="text-[11px] text-muted-foreground">
                Applying your prompt
              </span>
            </div>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{
                duration: 0.9,
                ease: "easeInOut",
                repeat: Infinity,
              }}
              className="mt-3 h-px origin-left bg-gradient-to-r from-primary/20 via-primary to-primary/20"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {expanded && hasExpandedContent ? (
        <div className="border-t border-border px-4 pb-3 pt-0">
          {currentSuggestion.lastModifiedAt ? (
            <div
              className={cn(
                "mt-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2",
                fieldHighlightClass("revision", updatedFieldSet)
              )}
            >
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

          {currentSuggestion.sourceContext ? (
            <div className="mt-3">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                Context from meeting
              </p>
              <div className="rounded bg-muted/60 p-2 text-xs italic text-foreground">
                "
                <MemoryTraceText
                  text={currentSuggestion.sourceContext}
                  traces={[]}
                  className="inline"
                />
                "
              </div>
            </div>
          ) : null}

          {currentSuggestion.proposedChanges &&
          currentSuggestion.proposedChanges.length > 0 ? (
            <div className="mt-3">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                Proposed changes
              </p>
              <div className="space-y-1">
                {currentSuggestion.proposedChanges.map((change, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <span className="font-medium">{change.field}:</span>
                    <span className="text-muted-foreground line-through">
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
          ) : null}

          {currentSuggestion.relatedExternalTaskKeys &&
          currentSuggestion.relatedExternalTaskKeys.length > 0 ? (
            <div className="mt-3">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                Related issues
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {currentSuggestion.relatedExternalTaskKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      const baseUrl =
                        currentSuggestion.providerType?.toUpperCase() === "LINEAR"
                          ? `https://linear.app/issue/${key}`
                          : undefined;
                      if (baseUrl) window.open(baseUrl, "_blank");
                    }}
                    className={cn(
                      "flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[11px] text-foreground transition-colors",
                      "hover:bg-muted/80 hover:text-foreground"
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
          ) : null}

          {currentSuggestion.providerType ? (
            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={SquareArrowUp01Icon} size={12} />
              Will create in {currentSuggestion.providerType}
            </div>
          ) : null}
        </div>
      ) : null}

      {showDuplicateWarning && currentSuggestion.duplicateIndicator ? (
        <DuplicateWarning
          indicator={currentSuggestion.duplicateIndicator}
          onUpdateExisting={() => {
            if (
              onTransformToUpdate &&
              currentSuggestion.duplicateIndicator?.matchingIssueKey
            ) {
              onTransformToUpdate(
                currentSuggestion.id,
                currentSuggestion.duplicateIndicator.matchingIssueKey
              );
            }
          }}
          onCreateAnyway={() => setDismissedDuplicate(true)}
          isTransforming={isTransforming}
        />
      ) : null}
    </motion.div>
  );
}
