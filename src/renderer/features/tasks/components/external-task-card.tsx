import { AnimatePresence, motion } from "framer-motion";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  Link01Icon,
  SparklesIcon,
  SquareArrowUp01Icon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { cn } from "@renderer/lib/utils";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@renderer/components/ui/avatar";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { AutoAssignRow } from "./auto-assign-row";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { LINEAR_EVENTS } from "@renderer/lib/analytics/events";
import {
  useAutoAssignSuggestions,
  useAssignTask,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import { getProviderLogo } from "@renderer/features/tasks/lib/task-provider-display";
import type { AssigneeSuggestion, ExternalTask } from "@shared/types";
import {
  getSuggestionPriorityTone,
  SuggestionBadge,
  SuggestionSection,
} from "./suggestion-card-design";

const CARD_STATE_TRANSITION = {
  type: "spring",
  stiffness: 320,
  damping: 28,
  mass: 0.9,
} as const;

const LINEAR_RECONNECT_ERROR_CODE = "[LINEAR_RECONNECT_REQUIRED]";
const LINEAR_AGENT_INSTALL_ERROR_CODE = "[LINEAR_AGENT_INSTALL_REQUIRED]";
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";

interface ExternalTaskCardProps {
  task: ExternalTask;
  onClick?: () => void;
  onSettingsClick?: (
    tab?:
      | "profile"
      | "integrations"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
  ) => void;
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

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  return `${diffDays}d ago`;
}

function normalizeDescription(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function ExternalTaskCard({
  task,
  onClick,
  onSettingsClick,
}: ExternalTaskCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [assignedId, setAssignedId] = useState<string | null>(null);
  const [assignedName, setAssignedName] = useState<string | null>(null);
  const [aiAssigned, setAiAssigned] = useState(false);
  const [assignError, setAssignError] = useState<{
    message: string;
    canOpenIntegrations: boolean;
  } | null>(null);

  const {
    data: suggestions,
    isFetching,
    refetch,
  } = useAutoAssignSuggestions(task.id);
  const assignMutation = useAssignTask();

  const providerLogo = getProviderLogo(task.providerType);
  const description = normalizeDescription(task.description);
  const hasExpandedContent = Boolean(description);
  const showAutoAssignButton = !task.assigneeExternalId && !assignedId;
  const displayAssigneeName = assignedName ?? task.assigneeName;
  const displayAssigneeAvatar = task.assigneeAvatarUrl;
  const hasAssignee = Boolean(assignedId || task.assigneeExternalId);
  const badgeItems = [
    aiAssigned ? (
      <span key="key" className="relative inline-flex shrink-0 group/ai-tooltip">
        <SuggestionBadge tone="accent" className="font-mono tabular-nums">
          {task.externalKey}
        </SuggestionBadge>
        <span className="pointer-events-none absolute top-full left-1/2 z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded border border-border bg-popover px-2 py-1 text-[11px] font-medium text-popover-foreground opacity-0 shadow-lg transition-opacity group-hover/ai-tooltip:opacity-100">
          Assigned with AI
        </span>
      </span>
    ) : (
      <SuggestionBadge key="key" tone="muted" className="font-mono tabular-nums">
        {task.externalKey}
      </SuggestionBadge>
    ),
    task.priority !== "NONE" ? (
      <SuggestionBadge key="priority" tone={getSuggestionPriorityTone(task.priority)}>
        {task.priority}
      </SuggestionBadge>
    ) : null,
    task.projectName ? (
      <SuggestionBadge key="project" tone="muted">
        {task.projectName}
      </SuggestionBadge>
    ) : null,
  ].filter(Boolean);
  const hasBadgeMeta = badgeItems.length > 0;
  const summaryDisabled = !hasExpandedContent;
  const summaryDisabledClassName =
    "disabled:cursor-default disabled:opacity-100";

  const handleAutoAssign = async (event: React.MouseEvent) => {
    event.stopPropagation();
    setAssignError(null);
    setShowSuggestions(true);

    const result = await refetch();
    if (!result.error) return;

    const message =
      result.error instanceof Error
        ? result.error.message
        : "Auto-assign failed";

    if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
      trackEvent(LINEAR_EVENTS.AUTO_ASSIGN_RECONNECT_REQUIRED, {});
      setAssignError({
        message: "Linear access expired. Reconnect Linear to use auto-assign.",
        canOpenIntegrations: true,
      });
      return;
    }

    if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
      setAssignError({
        message: "Jira access expired. Reconnect Jira to use auto-assign.",
        canOpenIntegrations: true,
      });
      return;
    }

    if (message.includes(LINEAR_AGENT_INSTALL_ERROR_CODE)) {
      trackEvent(LINEAR_EVENTS.AUTO_ASSIGN_AGENT_INSTALL_REQUIRED, {});
      setAssignError({
        message: "Linear agent is required. Ask your admin to enable it.",
        canOpenIntegrations: true,
      });
      return;
    }

    setAssignError({ message, canOpenIntegrations: false });
  };

  const handleSelectAssignee = (suggestion: AssigneeSuggestion) => {
    setAssignedId(suggestion.memberExternalId);
    setAssignedName(suggestion.memberName);
    setAiAssigned(true);
    assignMutation.mutate({
      taskId: task.id,
      assigneeExternalId: suggestion.memberExternalId,
    });
  };

  const handleOpenExternal = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!task.externalUrl) return;
    await window.collabute.shell.openExternal(task.externalUrl);
  };

  const handleViewTask = (event: React.MouseEvent) => {
    event.stopPropagation();
    onClick?.();
  };

  return (
    <motion.div
      layout
      transition={CARD_STATE_TRANSITION}
      className="card-glass-hover relative overflow-hidden rounded-xl border border-border bg-card p-4"
    >
      <div className="min-w-0 space-y-2">
        <button
          type="button"
          disabled={summaryDisabled}
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={hasExpandedContent ? expanded : undefined}
          className={cn("w-full text-left", summaryDisabledClassName)}
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 flex-1 text-sm font-semibold tracking-tight text-foreground">
              {task.title}
            </h3>

            {hasBadgeMeta ? (
              <div className="flex max-w-[52%] shrink-0 flex-wrap items-center justify-end gap-1.5">
                {badgeItems}
              </div>
            ) : null}
          </div>

          {description ? (
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {description}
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
              "flex min-w-0 flex-wrap items-center gap-3 text-left text-[11px] text-muted-foreground",
              summaryDisabledClassName
            )}
          >
            {hasAssignee && displayAssigneeName ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Avatar size="xs" className="shrink-0">
                  {displayAssigneeAvatar ? (
                    <AvatarImage src={displayAssigneeAvatar} />
                  ) : null}
                  <AvatarFallback className="text-[9px]">
                    {getInitials(displayAssigneeName)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{displayAssigneeName}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-muted-foreground/80">
                {providerLogo ? (
                  <img
                    src={providerLogo}
                    alt={task.providerType}
                    className="h-3.5 w-3.5 shrink-0 object-contain opacity-70"
                  />
                ) : (
                  <HugeiconsIcon
                    icon={User02Icon}
                    size={12}
                    className="shrink-0"
                  />
                )}
                Unassigned
              </span>
            )}
            {task.dueDate ? (
              <span className="flex items-center gap-1">
                <HugeiconsIcon
                  icon={Calendar01Icon}
                  size={11}
                  className="text-muted-foreground"
                />
                {new Date(task.dueDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            ) : null}
            <span>Synced {formatRelativeTime(task.lastSyncedAt)}</span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {task.externalUrl ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleOpenExternal}
                className="h-7 px-2.5 text-muted-foreground hover:text-foreground"
              >
                <HugeiconsIcon icon={Link01Icon} size={12} />
                <span className="text-[11px]">Open</span>
              </Button>
            ) : null}
            {showAutoAssignButton ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleAutoAssign}
                disabled={isFetching}
                className="h-7 px-2.5 text-muted-foreground hover:text-foreground"
              >
                <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                <span className="text-[11px]">
                  {isFetching ? "Finding..." : "Auto Assign"}
                </span>
              </Button>
            ) : null}
            {onClick ? (
              <Button
                variant="default"
                size="sm"
                onClick={handleViewTask}
                className="ml-1 h-7 gap-1 rounded-md bg-accent px-3 text-accent-foreground hover:bg-accent/90"
              >
                <HugeiconsIcon icon={SquareArrowUp01Icon} size={12} />
                <span className="text-[11px]">View Task</span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && hasExpandedContent ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={CARD_STATE_TRANSITION}
            className="mt-4 border-t border-border pt-4"
          >
            <SuggestionSection title="Description">
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                {description}
              </p>
            </SuggestionSection>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {showSuggestions ? (
          <div
            className={cn(
              "overflow-hidden",
              expanded && hasExpandedContent ? "mt-4" : "mt-3 border-t border-border pt-4"
            )}
            onClick={(event) => event.stopPropagation()}
          >
            <AutoAssignRow
              suggestions={suggestions ?? []}
              isLoading={isFetching}
              assignedId={assignedId}
              assignedName={assignedName}
              isAssigning={assignMutation.isPending}
              onSelect={handleSelectAssignee}
            />
          </div>
        ) : null}
      </AnimatePresence>

      {assignError ? (
        <InlineNotice
          tone="error"
          className="mt-3"
          onClick={(event) => event.stopPropagation()}
        >
          <span>{assignError.message}</span>
          {assignError.canOpenIntegrations ? (
            <button
              type="button"
              className="ml-2 font-medium underline underline-offset-2 hover:no-underline"
              onClick={() => onSettingsClick?.("integrations")}
            >
              Open integrations
            </button>
          ) : null}
        </InlineNotice>
      ) : null}
    </motion.div>
  );
}
