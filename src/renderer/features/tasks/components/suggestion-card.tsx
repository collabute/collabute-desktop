import { getIntlLocale, t } from "@renderer/lib/i18n";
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
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import type {
  InferredLabel,
  LinearTeamMember,
  SuggestionModifications,
  SuggestionModifyResponse,
  TaskSuggestion,
} from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { AVATAR_TINT_INK, avatarTint } from "@renderer/lib/ui/avatar-tint";
import { trackTicketAction } from "@renderer/lib/analytics/helpers";
import {
  getProviderLogo as getProviderLogoFromType,
  getTaskProviderDisplay,
} from "@renderer/features/tasks/lib/task-provider-display";
import { Avatar, AvatarFallback } from "@renderer/components/ui/avatar";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { MemoryTraceText } from "@renderer/features/memory/components";
import { DuplicateWarning } from "./duplicate-warning";
import { SuggestionEditorPanel } from "./suggestion-editor-panel";
import {
  getSuggestionLabelTone,
  getSuggestionPriorityTone,
  SuggestionBadge,
  SuggestionSection,
} from "./suggestion-card-design";
import {
  getUpdatedSuggestionFields,
  hasSuggestionExpandedContent,
  type SuggestionUpdatedField,
} from "./suggestion-modify-state";

interface SuggestionCardProps {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  onApprove: (id: string, modifications?: SuggestionModifications) => void;
  onModify: (id: string, prompt: string) => Promise<SuggestionModifyResponse>;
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
  onViewSource?: () => void;
}

const LABEL_ICONS: Record<string, React.ReactNode> = {
  bug: <HugeiconsIcon icon={Bug01Icon} size={10} weight="fill" />,
  feature: <HugeiconsIcon icon={Plug01Icon} size={10} weight="bold" />,
  refactor: <HugeiconsIcon icon={Wrench01Icon} size={10} />,
};

const PLACEHOLDER_TEXT_VALUES = new Set(["<unknown>", "unknown", "n/a"]);

const UPDATE_RESET_MS = 1800;
const CARD_STATE_TRANSITION = {
  type: "spring",
  stiffness: 320,
  damping: 28,
  mass: 0.9,
} as const;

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

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return t("Just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays === 1) return t("Yesterday");
  return t("{count}d ago", { count: diffDays });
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
  onViewSource,
}: SuggestionCardProps) {
  const [displaySuggestion, setDisplaySuggestion] = useState(suggestion);
  const [expanded, setExpanded] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [dismissedDuplicate, setDismissedDuplicate] = useState(false);
  const [isLocallyUpdating, setIsLocallyUpdating] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [modifyError, setModifyError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modifyClarification, setModifyClarification] = useState<string | null>(
    null
  );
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
  const coloredLabels = displayLabels.filter(
    (label) => getSuggestionLabelTone(label.value) !== "muted"
  );
  const neutralLabels = displayLabels.filter(
    (label) => getSuggestionLabelTone(label.value) === "muted"
  );
  const displayAssigneeName = normalizeDisplayText(
    currentSuggestion.suggestedAssigneeName
  );
  const hasBadgeMeta = Boolean(
    displayLabels.length > 0 ||
    currentSuggestion.suggestedPriority ||
    currentSuggestion.suggestedAssigneeLinearId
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
    setActionError(null);
    trackTicketAction("SUGGESTION_ACCEPTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
      hasModifications: !!modifications,
    });

    void Promise.resolve(onApprove(currentSuggestion.id, modifications)).catch(
      (error) => {
        setActionError(
          error instanceof Error ? error.message : t("Failed to create task")
        );
      }
    );
  };

  const handleReject = () => {
    setActionError(null);
    trackTicketAction("SUGGESTION_REJECTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });

    void Promise.resolve(onReject(currentSuggestion.id)).catch((error) => {
      setActionError(
        error instanceof Error
          ? error.message
          : t("Failed to reject suggestion")
      );
    });
  };

  const handleModify = async (prompt: string) => {
    setAiPrompt(prompt);
    setModifyError(null);
    setModifyClarification(null);
    setShowEditor(false);
    setIsLocallyUpdating(true);

    trackTicketAction("SUGGESTION_MODIFIED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });

    try {
      const result = await onModify(currentSuggestion.id, prompt);
      if (result.clarification) {
        setShowEditor(true);
        setModifyClarification(result.clarification.message);
        return;
      }

      const updatedSuggestion = result.suggestion;
      if (!updatedSuggestion) {
        throw new Error(t("Updated suggestion payload missing"));
      }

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
        error instanceof Error
          ? error.message
          : t("Failed to update suggestion")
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
        "relative overflow-hidden rounded-[16px] border border-border bg-card p-4 transition-colors duration-[var(--motion-fast)] hover:border-foreground/20",
        isUpdating &&
          "pointer-events-none cursor-progress border-accent/40 shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_12%,transparent)]"
      )}
    >
      <div className="min-w-0 space-y-2">
        <button
          type="button"
          disabled={summaryDisabled}
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={hasExpandedContent ? expanded : undefined}
          className={cn("w-full text-start", summaryDisabledClassName)}
        >
          <div className="flex items-start justify-between gap-3">
            <h3
              dir="auto"
              className={cn(
                "min-w-0 flex-1 text-[14px] font-medium leading-5 tracking-[-0.005em] text-foreground",
                fieldHighlightClass("title", updatedFieldSet, "px-1 -mx-1")
              )}
            >
              {currentSuggestion.suggestedTitle || currentSuggestion.title}
            </h3>

            {hasBadgeMeta ? (
              <div className="flex max-w-[52%] shrink-0 flex-wrap items-center justify-end gap-1.5">
                {coloredLabels.map((label, index) => (
                  <SuggestionBadge
                    key={`${label.value}-${index}`}
                    tone={getSuggestionLabelTone(label.value)}
                  >
                    {LABEL_ICONS[label.value?.toLowerCase()]}
                    {label.value}
                  </SuggestionBadge>
                ))}
                {currentSuggestion.suggestedPriority ? (
                  <SuggestionBadge
                    tone={getSuggestionPriorityTone(
                      currentSuggestion.suggestedPriority
                    )}
                    className={fieldHighlightClass("priority", updatedFieldSet)}
                  >
                    {currentSuggestion.suggestedPriority}
                  </SuggestionBadge>
                ) : null}
                {currentSuggestion.suggestedAssigneeLinearId ? (
                  <SuggestionBadge
                    tone="accent"
                    className={fieldHighlightClass("assignee", updatedFieldSet)}
                  >
                    <HugeiconsIcon
                      icon={SparklesIcon}
                      size={10}
                      weight="fill"
                    />
                    {t("Auto assign")}
                  </SuggestionBadge>
                ) : null}
                {neutralLabels.map((label, index) => (
                  <SuggestionBadge
                    key={`${label.value}-${index}`}
                    tone={getSuggestionLabelTone(label.value)}
                  >
                    {LABEL_ICONS[label.value?.toLowerCase()]}
                    {label.value}
                  </SuggestionBadge>
                ))}
              </div>
            ) : null}
          </div>

          {currentSuggestion.suggestedDescription ? (
            <p
              className={cn(
                "mt-1.5 line-clamp-2 text-[12.5px] leading-5 text-muted-foreground",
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={summaryDisabled}
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={hasExpandedContent ? expanded : undefined}
            className={cn(
              "flex min-w-0 flex-wrap items-center gap-3 text-start text-xs text-muted-foreground",
              summaryDisabledClassName
            )}
          >
            {displayAssigneeName ? (
              <span
                className={cn(
                  "flex min-w-0 items-center gap-1.5",
                  fieldHighlightClass("assignee", updatedFieldSet, "px-1 -mx-1")
                )}
              >
                <Avatar size="xs" className="size-5 shrink-0">
                  <AvatarFallback
                    className="text-[8.5px] font-semibold"
                    style={{
                      backgroundColor: avatarTint(displayAssigneeName),
                      color: AVATAR_TINT_INK,
                    }}
                  >
                    {getInitials(displayAssigneeName)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{displayAssigneeName}</span>
              </span>
            ) : providerLogo ? (
              <img
                src={providerLogo}
                alt={currentSuggestion.providerType ?? "Provider"}
                className="h-3.5 w-3.5 shrink-0 object-contain opacity-70"
              />
            ) : null}
            {currentSuggestion.suggestedDueDate ? (
              <span
                className={cn(
                  "flex items-center gap-1",
                  fieldHighlightClass("dueDate", updatedFieldSet, "px-1 -mx-1")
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
                ).toLocaleDateString(getIntlLocale(), {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            ) : null}
            {currentSuggestion.lastModifiedAt ? (
              <span
                className={cn(
                  "rounded-full bg-accent/10 px-2 py-0.5 text-[10.5px] font-medium text-lavender",
                  fieldHighlightClass("revision", updatedFieldSet)
                )}
              >
                Updated {formatRelativeTime(revisionTimestamp)}
              </span>
            ) : null}
            <span>{formatRelativeTime(currentSuggestion.createdAt)}</span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {isSuccess ? (
              <span
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-medium",
                  "bg-success/12 text-success"
                )}
              >
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  size={12}
                  weight="fill"
                />
                {isApproved ? t("Created") : t("Dismissed")}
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
                  className="h-7 rounded-full px-2.5 text-muted-foreground hover:text-foreground"
                >
                  <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                  <span className="text-[11.5px]">{t("Edit")}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleReject();
                  }}
                  disabled={isLoading}
                  className="h-7 rounded-full px-2.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
                  <span className="text-[11.5px]">{t("Dismiss")}</span>
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleApprove();
                  }}
                  disabled={isLoading}
                  className="ms-1 h-7 gap-1.5 rounded-full bg-accent px-3.5 text-accent-foreground hover:bg-accent/90"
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
                  <span className="text-[11.5px]">{t("Approve")}</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {actionError ? (
        <InlineNotice tone="error" className="mt-3">
          {actionError}
        </InlineNotice>
      ) : null}

      <AnimatePresence initial={false} mode="wait">
        {showEditor ? (
          <motion.div
            key="editor"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={CARD_STATE_TRANSITION}
            className="mt-4 border-t border-border pt-4"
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
              aiClarification={modifyClarification}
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
            className="mt-4 rounded-[12px] border border-accent/25 bg-accent/[0.06] px-3 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-lavender">
                <HugeiconsIcon
                  icon={LinerIcon}
                  size={14}
                  className="animate-spin"
                />
                {t("Updating suggestion…")}
              </div>
              <span className="text-caption text-muted-foreground">
                {t("Applying your prompt")}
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
              className="mt-3 h-px origin-left rtl:origin-right bg-gradient-to-r from-transparent via-accent to-transparent"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {expanded && hasExpandedContent ? (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          {currentSuggestion.lastModifiedAt ? (
            <div
              className={cn(
                "rounded-[12px] border border-accent/25 bg-accent/[0.06] px-3 py-2",
                fieldHighlightClass("revision", updatedFieldSet)
              )}
            >
              <div className="flex items-center gap-2 text-caption font-medium text-lavender">
                <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                {t("Updated from your prompt")}
                <span className="text-muted-foreground">
                  {formatRelativeTime(revisionTimestamp)}
                </span>
              </div>
              {revisionPrompt ? (
                <p dir="auto" className="mt-1 text-xs text-muted-foreground">
                  “{revisionPrompt}”
                </p>
              ) : null}
            </div>
          ) : null}

          {currentSuggestion.sourceContext ? (
            <SuggestionSection title={t("Context from meeting")}>
              {onViewSource &&
              (currentSuggestion.sourceStartTime != null ||
                currentSuggestion.sourceSegmentId) ? (
                <button
                  type="button"
                  onClick={onViewSource}
                  className="w-full border-s-2 border-border ps-3 text-start text-xs italic leading-relaxed text-muted-foreground transition-colors hover:border-accent hover:text-foreground"
                >
                  "
                  <MemoryTraceText
                    text={currentSuggestion.sourceContext}
                    traces={[]}
                    className="inline"
                  />
                  "
                  <span className="mt-1 block text-micro font-medium not-italic text-accent">
                    {t("View in transcript")}
                  </span>
                </button>
              ) : (
                <div className="border-s-2 border-border ps-3 text-xs italic leading-relaxed text-muted-foreground">
                  "
                  <MemoryTraceText
                    text={currentSuggestion.sourceContext}
                    traces={[]}
                    className="inline"
                  />
                  "
                </div>
              )}
            </SuggestionSection>
          ) : null}

          {currentSuggestion.proposedChanges &&
          currentSuggestion.proposedChanges.length > 0 ? (
            <SuggestionSection title={t("Proposed changes")}>
              <div className="space-y-1.5">
                {currentSuggestion.proposedChanges.map((change, index) => (
                  <div
                    key={index}
                    className="flex flex-wrap items-center gap-2 text-xs"
                  >
                    <span className="w-20 shrink-0 text-muted-foreground">
                      {change.field}
                    </span>
                    <span className="text-muted-foreground line-through">
                      {String(change.oldValue || "—")}
                    </span>
                    <span className="inline-block text-foreground rtl:-scale-x-100">
                      →
                    </span>
                    <span className="font-medium text-foreground">
                      {String(change.newValue || "—")}
                    </span>
                  </div>
                ))}
              </div>
            </SuggestionSection>
          ) : null}

          {currentSuggestion.relatedExternalTaskKeys &&
          currentSuggestion.relatedExternalTaskKeys.length > 0 ? (
            <SuggestionSection title={t("Related items")}>
              <div className="flex flex-wrap items-center gap-2">
                {currentSuggestion.relatedExternalTaskKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      const baseUrl =
                        currentSuggestion.providerType?.toUpperCase() ===
                        "LINEAR"
                          ? `https://linear.app/issue/${key}`
                          : undefined;
                      if (baseUrl) window.open(baseUrl, "_blank");
                    }}
                    className={cn(
                      "flex items-center gap-1 rounded border border-border/70 bg-muted/35 px-2 py-1 text-caption text-muted-foreground transition-colors",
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
            </SuggestionSection>
          ) : null}

          {currentSuggestion.providerType ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={SquareArrowUp01Icon} size={12} />
              Will create in{" "}
              {getTaskProviderDisplay(currentSuggestion.providerType).name}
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
