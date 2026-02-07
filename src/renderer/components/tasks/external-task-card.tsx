import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import type { ExternalTask } from "../../../shared/types";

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
  const statusStyle = STATUS_STYLES[task.status] || STATUS_STYLES.BACKLOG;
  const priorityStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.NONE;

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
            </div>

            <h3 className="font-medium text-sm text-foreground line-clamp-2">
              {task.title}
            </h3>

            {task.description && (
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                {task.description}
              </p>
            )}

            <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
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

          {/* Open in Linear */}
          <button
            type="button"
            onClick={handleOpenExternal}
            className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors shrink-0"
            title={`Open in ${task.providerType}`}
          >
            <ArrowSquareOutIcon size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
