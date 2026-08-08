import type { ReactNode } from "react";
import type {
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { Badge } from "@renderer/components/ui/badge";

export type SuggestionBadgeTone =
  | "accent"
  | "bug"
  | "feature"
  | "muted"
  | "priority-high"
  | "priority-low"
  | "priority-medium"
  | "priority-urgent"
  | "refactor"
  | "success";

const BADGE_TONE_CLASSNAMES: Record<SuggestionBadgeTone, string> = {
  accent: "border-accent/30 bg-accent/5 text-accent",
  bug: "border-red-500/30 bg-red-500/5 text-red-400",
  feature: "border-blue-500/30 bg-blue-500/5 text-blue-400",
  muted: "border-border/70 bg-muted/35 text-muted-foreground",
  "priority-high": "border-orange-500/30 bg-orange-500/5 text-orange-400",
  "priority-low": "border-green-500/30 bg-green-500/5 text-green-400",
  "priority-medium": "border-amber-500/30 bg-amber-500/5 text-amber-400",
  "priority-urgent": "border-red-500/30 bg-red-500/5 text-red-400",
  refactor: "border-purple-500/30 bg-purple-500/5 text-purple-400",
  success: "border-emerald-500/30 bg-emerald-500/5 text-emerald-400",
};

export { BADGE_TONE_CLASSNAMES };

export function getSuggestionLabelTone(
  label: string | null | undefined
): SuggestionBadgeTone {
  const normalized = label?.toLowerCase();
  if (normalized === "bug") return "bug";
  if (normalized === "feature") return "feature";
  if (normalized === "refactor") return "refactor";
  return "muted";
}

export function getSuggestionPriorityTone(
  priority: string | null | undefined
): SuggestionBadgeTone {
  const normalized = priority?.toUpperCase();
  if (normalized === "URGENT") return "priority-urgent";
  if (normalized === "HIGH") return "priority-high";
  if (normalized === "MEDIUM") return "priority-medium";
  if (normalized === "LOW") return "priority-low";
  return "muted";
}

const TASK_STATUS_BADGE_TONES: Record<NormalizedTaskStatus, SuggestionBadgeTone> = {
  BACKLOG: "muted",
  TODO: "feature",
  IN_PROGRESS: "priority-medium",
  IN_REVIEW: "refactor",
  DONE: "success",
  CANCELLED: "bug",
};

export function getTaskStatusBadgeClassName(
  status: NormalizedTaskStatus
): string {
  return BADGE_TONE_CLASSNAMES[TASK_STATUS_BADGE_TONES[status]];
}

export function getTaskPriorityBadgeClassName(
  priority: NormalizedTaskPriority
): string {
  if (priority === "NONE") {
    return BADGE_TONE_CLASSNAMES.muted;
  }

  return BADGE_TONE_CLASSNAMES[getSuggestionPriorityTone(priority)];
}

export function SuggestionBadge({
  children,
  className,
  tone = "muted",
}: {
  children: ReactNode;
  className?: string;
  tone?: SuggestionBadgeTone;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-5 rounded border px-2 py-0 text-[10px] font-medium",
        BADGE_TONE_CLASSNAMES[tone],
        className
      )}
    >
      {formatBadgeContent(children)}
    </Badge>
  );
}

function formatBadgeContent(content: ReactNode): ReactNode {
  if (typeof content === "string") {
    return capitalizeBadgeText(content);
  }

  if (Array.isArray(content)) {
    return content.map((child, index) => (
      <span key={index} className="contents">
        {formatBadgeContent(child)}
      </span>
    ));
  }

  return content;
}

function capitalizeBadgeText(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return value;
  return normalized[0].toUpperCase() + normalized.slice(1);
}

export function SuggestionSection({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title: string;
}) {
  return (
    <section className={cn("space-y-1.5", className)}>
      <p className="text-[10px] font-medium uppercase tracking-[0.05em] text-muted-foreground/60">
        {title}
      </p>
      {children}
    </section>
  );
}
