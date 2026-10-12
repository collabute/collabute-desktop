import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  NoteIcon,
  Tag01Icon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@renderer/components/ui/avatar";
import { Badge } from "@renderer/components/ui/badge";
import { cn } from "@renderer/lib/utils";
import { formatLinearDate } from "@renderer/features/tasks/lib/linear-task-review";

type ChipTone =
  | "neutral"
  | "accent"
  | "warning"
  | "success"
  | "danger"
  | "muted";

const CHIP_TONE_CLASSNAMES: Record<ChipTone, string> = {
  neutral: "border-border bg-chat-inset text-muted-foreground",
  accent: "border-accent/30 bg-accent/10 text-accent",
  warning: "border-transparent bg-warning/13 text-warning",
  success: "border-transparent bg-success/13 text-success",
  danger: "border-transparent bg-destructive/13 text-destructive",
  muted: "border-border bg-chat-raised text-chat-faint",
};

const PRIORITY_LABELS: Record<string, string> = {
  URGENT: t("Urgent"),
  HIGH: t("High"),
  MEDIUM: t("Medium"),
  LOW: t("Low"),
  NONE: t("No priority"),
};

const STATUS_LABELS: Record<string, string> = {
  BACKLOG: t("Backlog"),
  TODO: t("To do"),
  IN_PROGRESS: t("In progress"),
  IN_REVIEW: t("In review"),
  DONE: t("Done"),
  CANCELLED: t("Cancelled"),
};

/** Display label for a normalized priority (URGENT, HIGH, …). */
export function priorityLabel(priority: string): string {
  return PRIORITY_LABELS[priority] ?? priority;
}

export function LinearReviewCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[14px] border border-border bg-card shadow-chat",
        className
      )}
    >
      {children}
    </div>
  );
}

export function LinearReviewHeader({
  eyebrow,
  title,
  description,
  trailing,
}: {
  eyebrow?: string;
  title: string;
  description?: string | null;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3.5">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-caption font-medium uppercase tracking-[0.14em] text-muted-foreground/80">
            {eyebrow}
          </p>
        ) : null}
        <p dir="auto" className="mt-1 text-sm font-semibold text-foreground">
          {title}
        </p>
        {description ? (
          <p
            dir="auto"
            className="mt-1 text-xs leading-5 text-muted-foreground"
          >
            {description}
          </p>
        ) : null}
      </div>
      {trailing ? (
        <div className="flex shrink-0 items-center gap-2">{trailing}</div>
      ) : null}
    </div>
  );
}

export function LinearMetaChip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: ChipTone;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-6 rounded-lg border px-2 py-0 text-xs font-normal",
        CHIP_TONE_CLASSNAMES[tone],
        className
      )}
    >
      {children}
    </Badge>
  );
}

export function PriorityChip({
  priority,
  className,
}: {
  priority?: string | null;
  className?: string;
}) {
  const normalized = priority?.trim().toUpperCase() || "NONE";
  const tone: ChipTone =
    normalized === "URGENT"
      ? "danger"
      : normalized === "HIGH"
        ? "warning"
        : normalized === "MEDIUM"
          ? "accent"
          : normalized === "LOW"
            ? "neutral"
            : "muted";

  return (
    <LinearMetaChip tone={tone} className={cn("uppercase", className)}>
      <HugeiconsIcon icon={Tag01Icon} size={12} />
      {PRIORITY_LABELS[normalized] ?? normalized}
    </LinearMetaChip>
  );
}

export function DueDateChip({
  dueDate,
  className,
}: {
  dueDate?: string | null;
  className?: string;
}) {
  const formatted = formatLinearDate(dueDate);
  if (!formatted) return null;

  return (
    <LinearMetaChip className={className}>
      <HugeiconsIcon icon={Calendar01Icon} size={12} />
      {formatted}
    </LinearMetaChip>
  );
}

export function StatusChip({
  status,
  className,
}: {
  status?: string | null;
  className?: string;
}) {
  if (!status) return null;

  const normalized = status.trim().toUpperCase();
  const tone: ChipTone =
    normalized === "DONE"
      ? "success"
      : normalized === "CANCELLED"
        ? "danger"
        : normalized === "IN_PROGRESS" || normalized === "IN_REVIEW"
          ? "accent"
          : "neutral";

  return (
    <LinearMetaChip tone={tone} className={cn("uppercase", className)}>
      {STATUS_LABELS[normalized] ?? normalized.replaceAll("_", " ")}
    </LinearMetaChip>
  );
}

export function DescriptionChip({
  hasDescription,
}: {
  hasDescription: boolean;
}) {
  if (!hasDescription) return null;

  return (
    <LinearMetaChip tone="muted">
      <HugeiconsIcon icon={NoteIcon} size={12} />
      {t("Description")}
    </LinearMetaChip>
  );
}

export function WarningChip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <LinearMetaChip tone="warning" className={className}>
      {children}
    </LinearMetaChip>
  );
}

export function AssigneeChip({
  name,
  email,
  avatarUrl,
  className,
}: {
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  className?: string;
}) {
  const assignee = name?.trim() || email?.trim() || "";
  const assigned = assignee !== "";
  const label = assigned ? assignee : t("Unassigned");

  return (
    <LinearMetaChip
      tone={assigned ? "neutral" : "muted"}
      className={cn("max-w-[180px] justify-start", className)}
    >
      {assigned ? (
        <Avatar className="size-3.5">
          {avatarUrl ? <AvatarImage src={avatarUrl} /> : null}
          <AvatarFallback className="text-[9px]">
            {getInitials(label)}
          </AvatarFallback>
        </Avatar>
      ) : (
        <HugeiconsIcon icon={User02Icon} size={12} />
      )}
      <span dir="auto" className="truncate">
        {label}
      </span>
    </LinearMetaChip>
  );
}

function getInitials(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
