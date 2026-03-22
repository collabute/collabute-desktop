import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { SparklesIcon, User02Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "../ui/avatar";
import { AutoAssignRow } from "./auto-assign-row";
import { toast } from "../../lib/toast";
import { trackEvent } from "../../lib/analytics/tracker";
import { LINEAR_EVENTS } from "../../lib/analytics/events";
import {
  useAutoAssignSuggestions,
  useAssignTask,
} from "../../hooks/use-external-task-queries";
import type { ExternalTask, AssigneeSuggestion } from "../../../shared/types";

/* ─────────────────────────────────────────────────────────
 * TASK CARD LAYOUT – single horizontal row, full width
 *
 * [Key] [Title........] [Status] [Priority] [Assignee] [Due] [Assign]
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  rowPadding: "px-3 py-2.5",
  grid: "grid w-full items-center gap-x-1.5 [grid-template-columns:72px_minmax(0,1fr)_90px_50px_148px_80px_86px]",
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

const STATUS_STYLES: Record<string, { label: string; class: string }> = {
  BACKLOG: { label: "Backlog", class: "bg-muted/60 text-muted-foreground" },
  TODO: { label: "To Do", class: "bg-blue-500/10 text-blue-400" },
  IN_PROGRESS: {
    label: "In Progress",
    class: "bg-amber-500/10 text-amber-400",
  },
  IN_REVIEW: { label: "In Review", class: "bg-purple-500/10 text-purple-400" },
  DONE: { label: "Done", class: "bg-green-500/10 text-green-400" },
  CANCELLED: { label: "Cancelled", class: "bg-red-500/10 text-red-400" },
};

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

  const statusStyle = STATUS_STYLES[task.status] || STATUS_STYLES.BACKLOG;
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
    setShowSuggestions(true);
    const result = await refetch();
    if (!result.error) return;

    const message =
      result.error instanceof Error
        ? result.error.message
        : "Auto-assign failed";

    if (message.includes(LINEAR_RECONNECT_ERROR_CODE)) {
      trackEvent(LINEAR_EVENTS.AUTO_ASSIGN_RECONNECT_REQUIRED, {});
      toast.error("Linear access expired. Reconnect Linear in Integrations.");
      onSettingsClick?.("integrations");
      return;
    }

    if (message.includes(LINEAR_AGENT_INSTALL_ERROR_CODE)) {
      trackEvent(LINEAR_EVENTS.AUTO_ASSIGN_AGENT_INSTALL_REQUIRED, {});
      toast.error("Linear agent is required. Ask your admin to enable it.");
      onSettingsClick?.("integrations");
      return;
    }

    toast.error(message);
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
        "rounded-lg bg-transparent transition-colors duration-150",
        "hover:bg-muted",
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
                <span className="ai-assigned-key-gradient inline-flex items-center h-5 rounded-md px-1 text-[11px] font-mono text-blue-50 tabular-nums whitespace-nowrap">
                  {task.externalKey}
                </span>
                <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/ai-tooltip:opacity-100 pointer-events-none transition-opacity z-50">
                  Suggested by AI
                </span>
              </span>
            ) : (
              <span className="text-[11px] font-mono text-primary tabular-nums whitespace-nowrap truncate">
                {task.externalKey}
              </span>
            )}
          </div>

          <h3 className="flex items-center h-6 min-w-0 font-medium text-[12px] text-foreground">
            <span className="truncate">{task.title}</span>
          </h3>

          <div className="flex items-center h-6 min-w-0">
            <Badge
              variant="outline"
              className={cn("text-[10px] px-1.5 py-0", statusStyle.class)}
            >
              {statusStyle.label}
            </Badge>
          </div>

          <span
            className={cn(
              "inline-flex items-center h-6 text-[10px] whitespace-nowrap",
              task.priority === "NONE"
                ? "text-muted-foreground/70"
                : priorityStyle.class
            )}
          >
            {task.priority === "NONE" ? "—" : priorityStyle.label}
          </span>

          <div className="flex items-center h-6 gap-1.5 min-w-0 text-[11px] text-muted-foreground">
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
                  <HugeiconsIcon icon={User02Icon} size={12} className="shrink-0 text-muted-foreground" />
                )}
                <span className="truncate">{displayAssigneeName}</span>
              </>
            ) : (
              <span className="text-muted-foreground/70">Unassigned</span>
            )}
          </div>

          <span className="inline-flex items-center h-6 text-[11px] text-muted-foreground whitespace-nowrap">
            {task.dueDate
              ? `Due ${new Date(task.dueDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}`
              : "—"}
          </span>

          <div className="flex items-center h-6 min-w-0">
            {showAutoAssignButton ? (
              <button
                type="button"
                onClick={handleAutoAssign}
                disabled={isFetching}
                className={cn(
                  "flex items-center h-6 gap-1 px-2 rounded-md text-[10px] font-medium transition-colors",
                  "text-muted-foreground hover:text-primary hover:bg-primary/10",
                  isFetching && "animate-pulse"
                )}
                title="Auto-assign with AI"
              >
                <HugeiconsIcon icon={SparklesIcon} size={12} weight="fill" />
                Assign
              </button>
            ) : (
              <span className="text-[10px] text-muted-foreground/70">
                Assigned
              </span>
            )}
          </div>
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
      </div>
    </div>
  );
}
