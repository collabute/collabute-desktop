import { motion } from "framer-motion";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  Link01Icon,
  SparklesIcon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  formatTaskRelativeTime as formatRelativeTime,
  getTaskPriorityLabel,
} from "@renderer/features/tasks/lib/task-labels";
import { AVATAR_TINT_INK, avatarTint } from "@renderer/lib/ui/avatar-tint";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@renderer/components/ui/avatar";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { AutoAssignRow } from "./auto-assign-row";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { LINEAR_EVENTS } from "@renderer/lib/analytics/events";
import {
  useAutoAssignSuggestions,
  useAssignTask,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import {
  getProviderLogo,
  isNativeCollabuteProvider,
  getTaskActivityTimestamp,
} from "@renderer/features/tasks/lib/task-provider-display";
import type { AssigneeSuggestion, ExternalTask } from "@shared/types";
import {
  getSuggestionPriorityTone,
  SuggestionBadge,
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

function normalizeDescription(
  value: string | null | undefined
): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function ExternalTaskCard({
  task,
  onClick,
  onSettingsClick,
}: ExternalTaskCardProps) {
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
  const showAutoAssignButton = !task.assigneeExternalId && !assignedId;
  const displayAssigneeName = assignedName ?? task.assigneeName;
  const displayAssigneeAvatar = task.assigneeAvatarUrl;
  const hasAssignee = Boolean(assignedId || task.assigneeExternalId);
  const badgeItems = [
    aiAssigned ? (
      <span
        key="key"
        className="relative inline-flex shrink-0 group/ai-tooltip"
      >
        <SuggestionBadge tone="accent" className="font-mono tabular-nums">
          <span>{task.externalKey}</span>
        </SuggestionBadge>
        <span className="pointer-events-none absolute top-full left-1/2 z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded border border-border bg-popover px-2 py-1 text-caption font-medium text-popover-foreground opacity-0 shadow-lg transition-opacity group-hover/ai-tooltip:opacity-100">
          {t("Assigned with AI")}
        </span>
      </span>
    ) : (
      <SuggestionBadge
        key="key"
        tone="muted"
        className="font-mono tabular-nums"
      >
        <span>{task.externalKey}</span>
      </SuggestionBadge>
    ),
    task.priority !== "NONE" ? (
      <SuggestionBadge
        key="priority"
        tone={getSuggestionPriorityTone(task.priority)}
      >
        {getTaskPriorityLabel(task.priority)}
      </SuggestionBadge>
    ) : null,
    task.projectName ? (
      <SuggestionBadge key="project" tone="muted">
        <bdi>{task.projectName}</bdi>
      </SuggestionBadge>
    ) : null,
  ].filter(Boolean);
  const hasBadgeMeta = badgeItems.length > 0;
  const isNativeTask = isNativeCollabuteProvider(task.providerType);
  const activityTimestamp = getTaskActivityTimestamp(task);

  const handleCardClick = () => {
    onClick?.();
  };

  const handleCardKeyDown = (event: React.KeyboardEvent) => {
    if (!onClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleCardClick();
    }
  };

  const handleAutoAssign = async (event: React.MouseEvent) => {
    event.stopPropagation();
    setAssignError(null);
    setShowSuggestions(true);

    const result = await refetch();
    if (!result.error) return;

    const message =
      result.error instanceof Error
        ? result.error.message
        : t("Auto-assign failed");

    if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
      trackEvent(LINEAR_EVENTS.AUTO_ASSIGN_RECONNECT_REQUIRED, {});
      setAssignError({
        message: t(
          "Linear access expired. Reconnect Linear to use auto-assign."
        ),
        canOpenIntegrations: true,
      });
      return;
    }

    if (message.includes(JIRA_RECONNECT_ERROR_CODE)) {
      setAssignError({
        message: t("Jira access expired. Reconnect Jira to use auto-assign."),
        canOpenIntegrations: true,
      });
      return;
    }

    if (message.includes(LINEAR_AGENT_INSTALL_ERROR_CODE)) {
      trackEvent(LINEAR_EVENTS.AUTO_ASSIGN_AGENT_INSTALL_REQUIRED, {});
      setAssignError({
        message: t("Linear agent is required. Ask your admin to enable it."),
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

  return (
    <motion.div
      layout
      transition={CARD_STATE_TRANSITION}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick ? handleCardClick : undefined}
      onKeyDown={onClick ? handleCardKeyDown : undefined}
      className={cn(
        "group relative border-b border-border px-[18px] py-3 outline-none transition-colors duration-[var(--motion-fast)] last:border-b-0 hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]",
        onClick && "cursor-pointer"
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="w-full text-start">
          <div className="flex items-start justify-between gap-3">
            <h3
              dir="auto"
              className="min-w-0 flex-1 text-[14px] font-medium leading-5 tracking-[-0.005em] text-foreground"
            >
              {task.title}
            </h3>

            {hasBadgeMeta ? (
              <div className="flex max-w-[52%] shrink-0 flex-wrap items-center justify-end gap-1.5">
                {badgeItems}
              </div>
            ) : null}
          </div>

          {description ? (
            <p
              dir="auto"
              className="mt-1 line-clamp-1 text-[12.5px] leading-5 text-muted-foreground"
            >
              {description}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3 text-start text-xs text-muted-foreground">
            {hasAssignee && displayAssigneeName ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Avatar size="xs" className="size-5 shrink-0">
                  {displayAssigneeAvatar ? (
                    <AvatarImage src={displayAssigneeAvatar} />
                  ) : null}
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
                <span dir="auto" className="truncate">
                  {displayAssigneeName}
                </span>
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
                {t("Unassigned")}
              </span>
            )}
            {task.dueDate ? (
              <span className="flex items-center gap-1">
                <HugeiconsIcon
                  icon={Calendar01Icon}
                  size={11}
                  className="text-muted-foreground"
                />
                {t("Due {date}", {
                  date: new Date(task.dueDate).toLocaleDateString(
                    getIntlLocale(),
                    { month: "short", day: "numeric" }
                  ),
                })}
              </span>
            ) : null}
            {activityTimestamp ? (
              <span>
                {isNativeTask
                  ? t("Updated {time}", {
                      time: formatRelativeTime(activityTimestamp),
                    })
                  : t("Synced {time}", {
                      time: formatRelativeTime(activityTimestamp),
                    })}
              </span>
            ) : null}
          </div>

          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {task.externalUrl && !isNativeTask ? (
              <button
                type="button"
                onClick={handleOpenExternal}
                className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
              >
                <HugeiconsIcon icon={Link01Icon} size={12} />
                {t("Open")}
              </button>
            ) : null}
            {showAutoAssignButton ? (
              <button
                type="button"
                onClick={handleAutoAssign}
                disabled={isFetching}
                className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-lavender transition-colors hover:bg-accent/10 disabled:opacity-60"
              >
                <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                {isFetching ? t("Finding someone…") : t("Auto assign")}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {showSuggestions ? (
        <div
          className="mt-3 overflow-hidden border-t border-border pt-4"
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
              className="ms-2 font-medium underline underline-offset-2 hover:no-underline"
              onClick={() => onSettingsClick?.("integrations")}
            >
              {t("Open connectors")}
            </button>
          ) : null}
        </InlineNotice>
      ) : null}
    </motion.div>
  );
}
