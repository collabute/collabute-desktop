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
  accent:
    "border-[color-mix(in_srgb,var(--tone-lavender)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-lavender)_10%,transparent)] text-[var(--tone-lavender)]",
  bug: "border-[color-mix(in_srgb,var(--tone-rose)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-rose)_10%,transparent)] text-[var(--tone-rose)]",
  feature:
    "border-[color-mix(in_srgb,var(--tone-sky)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-sky)_10%,transparent)] text-[var(--tone-sky)]",
  muted: "border-border bg-muted/50 text-muted-foreground",
  "priority-high":
    "border-[color-mix(in_srgb,var(--tone-peach)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-peach)_10%,transparent)] text-[var(--tone-peach)]",
  "priority-low":
    "border-[color-mix(in_srgb,var(--tone-mint)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-mint)_10%,transparent)] text-[var(--tone-mint)]",
  "priority-medium":
    "border-[color-mix(in_srgb,var(--tone-sand)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-sand)_10%,transparent)] text-[var(--tone-sand)]",
  "priority-urgent": "border-destructive/35 bg-destructive/10 text-destructive",
  refactor:
    "border-[color-mix(in_srgb,var(--tone-lilac)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-lilac)_10%,transparent)] text-[var(--tone-lilac)]",
  success:
    "border-[color-mix(in_srgb,var(--tone-mint)_32%,transparent)] bg-[color-mix(in_srgb,var(--tone-mint)_10%,transparent)] text-[var(--tone-mint)]",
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

const TASK_STATUS_BADGE_TONES: Record<
  NormalizedTaskStatus,
  SuggestionBadgeTone
> = {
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
        "h-5 rounded-full border px-2 py-0 text-[10.5px] font-medium",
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
      <p className="text-eyebrow text-[10px]">{title}</p>
      {children}
    </section>
  );
}
