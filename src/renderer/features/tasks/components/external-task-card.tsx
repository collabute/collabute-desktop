import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { SparklesIcon, User02Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import {
  Avatar,
  AvatarImage,
  AvatarFallback,
} from "@renderer/components/ui/avatar";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { AutoAssignRow } from "./auto-assign-row";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { LINEAR_EVENTS } from "@renderer/lib/analytics/events";
import {
  useAutoAssignSuggestions,
  useAssignTask,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import type { ExternalTask, AssigneeSuggestion } from "@shared/types";

/* ─────────────────────────────────────────────────────────
 * TASK CARD LAYOUT – single horizontal row, full width
 *
 * [Key] [Title ~30%] [Priority] [Assignee] [Due] [Assign]
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  rowPadding: "px-3 py-2.5",
  grid: "grid w-full items-center gap-x-4 [grid-template-columns:72px_minmax(0,30%)_minmax(60px,1fr)_minmax(120px,1.5fr)_minmax(72px,1fr)]",
} as const;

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

const LINEAR_RECONNECT_ERROR_CODE = "[LINEAR_RECONNECT_REQUIRED]";
const LINEAR_AGENT_INSTALL_ERROR_CODE = "[LINEAR_AGENT_INSTALL_REQUIRED]";
const JIRA_RECONNECT_ERROR_CODE = "[JIRA_RECONNECT_REQUIRED]";

const PRIORITY_STYLES: Record<string, { label: string; class: string }> = {
  URGENT: { label: "Urgent", class: "text-red-400" },
  HIGH: { label: "High", class: "text-orange-400" },
  MEDIUM: { label: "Medium", class: "text-amber-400" },
  LOW: { label: "Low", class: "text-green-400" },
  NONE: { label: "None", class: "text-muted-foreground" },
};

/** Extract initials from a name (e.g., "John Doe" -> "JD") */
function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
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

  const priorityStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.NONE;

  const {
    data: suggestions,
    isFetching,
    refetch,
  } = useAutoAssignSuggestions(task.id);
  const assignMutation = useAssignTask();

  // Show auto-assign button only when task is unassigned and not yet assigned via this UI
  const showAutoAssignButton = !task.assigneeExternalId && !assignedId;

  // Resolve display assignee: local AI-assigned state takes priority over backend data
  const displayAssigneeName = assignedName ?? task.assigneeName;
  const displayAssigneeAvatar = task.assigneeAvatarUrl;
  const hasAssignee = Boolean(assignedId || task.assigneeExternalId);

  const handleAutoAssign = async (e: React.MouseEvent) => {
    e.stopPropagation();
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

  return (
    <div
      className={cn(
        "rounded-lg bg-transparent card-glass-hover",
        onClick && "cursor-pointer"
      )}
      onClick={onClick}
    >
      <div className={LAYOUT.rowPadding}>
        {/* Fixed-column row (stable layout regardless of title length) */}
        <div className={LAYOUT.grid}>
          <div className="flex items-center h-6 min-w-0">
            {aiAssigned ? (
              <span className="relative inline-flex shrink-0 group/ai-tooltip">
                <span className="ai-assigned-key-gradient inline-flex items-center h-5 rounded-md px-1 text-xs font-mono text-blue-50 tabular-nums whitespace-nowrap">
                  {task.externalKey}
                </span>
                <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 px-2 py-1 text-[11px] font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/ai-tooltip:opacity-100 pointer-events-none transition-opacity z-50">
                  Suggested by AI
                </span>
              </span>
            ) : (
              <span className="text-xs font-mono text-primary tabular-nums whitespace-nowrap truncate">
                {task.externalKey}
              </span>
            )}
          </div>

          <h3 className="flex items-center h-6 min-w-0 font-medium text-sm text-foreground">
            <span className="truncate">{task.title}</span>
          </h3>

          <span
            className={cn(
              "inline-flex items-center h-6 text-xs whitespace-nowrap",
              task.priority === "NONE"
                ? "text-muted-foreground/70"
                : priorityStyle.class
            )}
          >
            {task.priority === "NONE" ? "—" : priorityStyle.label}
          </span>

          <div className="flex items-center h-6 gap-1.5 min-w-0 text-xs text-muted-foreground">
            {hasAssignee && displayAssigneeName ? (
              <>
                {displayAssigneeAvatar ? (
                  <Avatar size="xs" className="shrink-0">
                    <AvatarImage src={displayAssigneeAvatar} />
                    <AvatarFallback className="text-[9px]">
                      {getInitials(displayAssigneeName)}
                    </AvatarFallback>
                  </Avatar>
                ) : (
                  <HugeiconsIcon
                    icon={User02Icon}
                    size={12}
                    className="shrink-0 text-muted-foreground"
                  />
                )}
                <span className="truncate">{displayAssigneeName}</span>
              </>
            ) : showAutoAssignButton ? (
              <button
                type="button"
                onClick={handleAutoAssign}
                disabled={isFetching}
                className={cn(
                  "flex items-center h-6 gap-1 rounded-md text-xs font-medium transition-colors",
                  "text-muted-foreground hover:text-primary hover:bg-primary/10",
                  isFetching && "animate-pulse"
                )}
                title="Auto-assign with AI"
              >
                <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                Assign
              </button>
            ) : (
              <span className="text-muted-foreground/70">Unassigned</span>
            )}
          </div>

          <span className="inline-flex items-center h-6 text-xs text-muted-foreground whitespace-nowrap">
            {task.dueDate
              ? `Due ${new Date(task.dueDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}`
              : "—"}
          </span>
        </div>

        {/* Auto-assign suggestions row */}
        <AnimatePresence>
          {showSuggestions && (
            <AutoAssignRow
              suggestions={suggestions ?? []}
              isLoading={isFetching}
              assignedId={assignedId}
              assignedName={assignedName}
              isAssigning={assignMutation.isPending}
              onSelect={handleSelectAssignee}
            />
          )}
        </AnimatePresence>
        {assignError ? (
          <InlineNotice
            tone="error"
            className="mt-2"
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
      </div>
    </div>
  );
}
