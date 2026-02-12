import { useState } from "react";
import {
  ArrowSquareOutIcon,
  SparkleIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { AnimatePresence } from "framer-motion";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "../ui/avatar";
import { AutoAssignRow } from "./auto-assign-row";
import {
  useAutoAssignSuggestions,
  useAssignTask,
} from "../../hooks/use-external-task-queries";
import type { ExternalTask, AssigneeSuggestion } from "../../../shared/types";

interface ExternalTaskCardProps {
  task: ExternalTask;
  onClick?: () => void;
}

const STATUS_STYLES: Record<string, { label: string; class: string }> = {
  BACKLOG: { label: "Backlog", class: "bg-muted/60 text-muted-foreground" },
  TODO: { label: "To Do", class: "bg-blue-500/10 text-blue-400" },
  IN_PROGRESS: { label: "In Progress", class: "bg-amber-500/10 text-amber-400" },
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
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function ExternalTaskCard({ task, onClick }: ExternalTaskCardProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [assignedId, setAssignedId] = useState<string | null>(null);
  const [assignedName, setAssignedName] = useState<string | null>(null);
  const [aiAssigned, setAiAssigned] = useState(false);

  const statusStyle = STATUS_STYLES[task.status] || STATUS_STYLES.BACKLOG;
  const priorityStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.NONE;

  const { data: suggestions, isFetching, refetch } = useAutoAssignSuggestions(task.id);
  const assignMutation = useAssignTask();

  // Show auto-assign button only when task is unassigned and not yet assigned via this UI
  const showAutoAssignButton = !task.assigneeExternalId && !assignedId;

  // Resolve display assignee: local AI-assigned state takes priority over backend data
  const displayAssigneeName = assignedName ?? task.assigneeName;
  const displayAssigneeAvatar = task.assigneeAvatarUrl;
  const hasAssignee = Boolean(assignedId || task.assigneeExternalId);

  const handleAutoAssign = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowSuggestions(true);
    refetch();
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

  const handleOpenExternal = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(task.externalUrl, "_blank");
  };

  return (
    <div
      className={cn(
        "border border-border rounded-lg bg-card overflow-hidden transition-all",
        "hover:border-ring/30",
        onClick && "cursor-pointer"
      )}
      onClick={onClick}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-mono text-primary">
                {task.externalKey}
              </span>
              <Badge variant="outline" className={cn("text-[10px]", statusStyle.class)}>
                {statusStyle.label}
              </Badge>
              {task.priority !== "NONE" && (
                <span className={cn("text-[10px]", priorityStyle.class)}>
                  {priorityStyle.label}
                </span>
              )}
              {aiAssigned && (
                <Badge variant="outline" className="text-[10px] gap-1 text-primary bg-primary/10 border-primary/20">
                  <SparkleIcon size={10} weight="fill" />
                  AI Assigned
                </Badge>
              )}
            </div>

            <h3 className="font-medium text-sm text-foreground line-clamp-2">
              {task.title}
            </h3>

            {task.description && (
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                {task.description}
              </p>
            )}

            <div className="flex items-center gap-3 mt-3 text-[11px] text-muted-foreground">
              {/* Assignee display */}
              {hasAssignee && displayAssigneeName && (
                <span className="flex items-center gap-1.5">
                  {displayAssigneeAvatar ? (
                    <Avatar size="xs">
                      <AvatarImage src={displayAssigneeAvatar} />
                      <AvatarFallback>{getInitials(displayAssigneeName)}</AvatarFallback>
                    </Avatar>
                  ) : (
                    <UserIcon size={12} className="text-muted-foreground" />
                  )}
                  <span className="truncate max-w-[120px]">{displayAssigneeName}</span>
                </span>
              )}
              {task.dueDate && (
                <span>
                  Due {new Date(task.dueDate).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              )}
              <span>Synced {formatRelativeTime(task.lastSyncedAt)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {showAutoAssignButton && (
              <button
                type="button"
                onClick={handleAutoAssign}
                disabled={isFetching}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors",
                  "text-muted-foreground hover:text-primary hover:bg-primary/10",
                  "border border-transparent hover:border-primary/20",
                  isFetching && "animate-pulse",
                )}
                title="Auto-assign with AI"
              >
                <SparkleIcon size={14} weight="fill" />
                Auto Assign
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenExternal}
              className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
              title={`Open in ${task.providerType}`}
            >
              <ArrowSquareOutIcon size={16} />
            </button>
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
