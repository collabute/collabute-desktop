import type { ReactNode } from "react";
import { cn } from "@renderer/lib/utils";
import type {
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "@shared/types";
import {
  getTaskPriorityBadgeClassName,
  getTaskStatusBadgeClassName,
} from "./suggestion-card-design";

export const TASK_DETAIL_LAYOUT = {
  page: "mx-auto w-full max-w-3xl px-6 pt-8",
  pageBottomPadding: "pb-10",
  pageBottomPaddingWithAiBar: "pb-28",
  headerBlock: "space-y-6 border-b border-border/60 pb-8",
  bodyBlock: "space-y-10 pt-8",
  propertyList: "space-y-4",
  propertyLabelColumn: "grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)]",
  sectionGap: "space-y-3",
} as const;

export function TaskDetailPageContent({
  children,
  className,
  withAiBar = false,
}: {
  children: ReactNode;
  className?: string;
  withAiBar?: boolean;
}) {
  return (
    <div
      className={cn(
        TASK_DETAIL_LAYOUT.page,
        withAiBar
          ? TASK_DETAIL_LAYOUT.pageBottomPaddingWithAiBar
          : TASK_DETAIL_LAYOUT.pageBottomPadding,
        className
      )}
    >
      {children}
    </div>
  );
}

export function TaskDetailBreadcrumbs({
  items,
}: {
  items: Array<{
    label: string;
    muted?: boolean;
    mono?: boolean;
    onClick?: () => void;
  }>;
}) {
  return (
    <nav
      aria-label="Task location"
      className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] leading-none text-muted-foreground"
    >
      {items.map((item, index) => (
        <span
          key={`${item.label}-${index}`}
          className="inline-flex min-w-0 items-center gap-1.5"
        >
          {index > 0 ? (
            <span aria-hidden className="text-muted-foreground/40">
              /
            </span>
          ) : null}
          {item.onClick ? (
            <button
              type="button"
              onClick={item.onClick}
              className={cn(
                "truncate rounded px-1 py-0.5 transition-colors hover:bg-muted/50 hover:text-foreground",
                item.mono && "font-mono tabular-nums",
                item.muted ? "text-muted-foreground/80" : "text-muted-foreground"
              )}
            >
              {item.label}
            </button>
          ) : (
            <span
              className={cn(
                "truncate",
                item.mono && "font-mono tabular-nums",
                item.muted ? "text-muted-foreground/80" : "text-muted-foreground"
              )}
            >
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function TaskDetailPropertyRow({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid items-center gap-x-6 gap-y-2",
        TASK_DETAIL_LAYOUT.propertyLabelColumn,
        className
      )}
    >
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function TaskDetailPropertiesList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(TASK_DETAIL_LAYOUT.propertyList, className)}>
      {children}
    </div>
  );
}

export function TaskDetailSection({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(TASK_DETAIL_LAYOUT.sectionGap, className)}>
      <h2 className="text-sm font-medium text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function TaskDetailAccentBlock({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl bg-muted/15 px-5 py-4",
        "ring-1 ring-inset ring-border/60",
        "border-l-[3px] border-l-accent/80",
        className
      )}
    >
      {children}
    </div>
  );
}

export function TaskDetailToolbar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-1",
        className
      )}
    >
      {children}
    </div>
  );
}

const STATUS_TONE_CLASSNAMES: Record<NormalizedTaskStatus, string> = {
  BACKLOG: getTaskStatusBadgeClassName("BACKLOG"),
  TODO: getTaskStatusBadgeClassName("TODO"),
  IN_PROGRESS: getTaskStatusBadgeClassName("IN_PROGRESS"),
  IN_REVIEW: getTaskStatusBadgeClassName("IN_REVIEW"),
  DONE: getTaskStatusBadgeClassName("DONE"),
  CANCELLED: getTaskStatusBadgeClassName("CANCELLED"),
};

const PRIORITY_TONE_CLASSNAMES: Record<NormalizedTaskPriority, string> = {
  NONE: getTaskPriorityBadgeClassName("NONE"),
  LOW: getTaskPriorityBadgeClassName("LOW"),
  MEDIUM: getTaskPriorityBadgeClassName("MEDIUM"),
  HIGH: getTaskPriorityBadgeClassName("HIGH"),
  URGENT: getTaskPriorityBadgeClassName("URGENT"),
};

export function getTaskStatusToneClassName(
  status: NormalizedTaskStatus
): string {
  return STATUS_TONE_CLASSNAMES[status];
}

export function getTaskPriorityToneClassName(
  priority: NormalizedTaskPriority
): string {
  return PRIORITY_TONE_CLASSNAMES[priority];
}

/** Soft pill aligned with SuggestionBadge tokens */
export const taskDetailTonePillTriggerClassName =
  "inline-flex h-8 w-auto items-center gap-1.5 rounded-full border px-3 text-xs font-medium shadow-none transition-colors hover:opacity-90 focus-visible:ring-1 focus-visible:ring-ring/40 data-[state=open]:opacity-90 [&>svg:last-child]:ml-0.5 [&>svg:last-child]:h-3.5 [&>svg:last-child]:w-3.5 [&>svg:last-child]:opacity-40";

/** Bordered chip for assignee / date — matches reference mock */
export const taskDetailOutlineBadgeTriggerClassName =
  "inline-flex h-9 w-auto max-w-full items-center gap-2 rounded-lg border border-border/80 bg-background px-2.5 text-sm font-normal text-foreground shadow-none transition-colors hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";

export const taskDetailAssigneeTriggerClassName =
  "inline-flex h-9 w-auto max-w-[240px] items-center gap-2 rounded-lg border border-border/80 bg-background px-2.5 text-left text-sm font-normal text-foreground shadow-none transition-colors hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";

export const taskDetailDateTriggerClassName = cn(
  taskDetailOutlineBadgeTriggerClassName,
  "!h-9 !w-auto max-w-[280px] justify-start !px-2.5 !py-0",
  "[&>svg]:h-4 [&>svg]:w-4 [&>svg]:text-blue-500/80"
);

export type TaskChecklistItem = {
  text: string;
  checked: boolean;
};

const CHECKLIST_LINE_PATTERN = /^(\s*-\s+\[)([ xX])(\]\s+)(.+)$/;

export function parseTaskChecklistItems(
  description: string | null | undefined
): TaskChecklistItem[] {
  if (!description?.trim()) return [];

  return description
    .split("\n")
    .map((line) => CHECKLIST_LINE_PATTERN.exec(line))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => ({
      checked: match[2].toLowerCase() === "x",
      text: match[4].trim(),
    }));
}

export function stripChecklistLines(description: string): string {
  return description
    .split("\n")
    .filter((line) => !CHECKLIST_LINE_PATTERN.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function mergeProseWithChecklistLines(
  prose: string,
  fullDescription: string
): string {
  const checklistLines = fullDescription
    .split("\n")
    .filter((line) => CHECKLIST_LINE_PATTERN.test(line));

  const trimmedProse = prose.trim();
  if (checklistLines.length === 0) return trimmedProse;
  if (!trimmedProse) return checklistLines.join("\n");
  return `${trimmedProse}\n\n${checklistLines.join("\n")}`;
}

export function toggleTaskChecklistItem(
  description: string,
  itemIndex: number
): string {
  let currentIndex = 0;

  return description
    .split("\n")
    .map((line) => {
      const match = CHECKLIST_LINE_PATTERN.exec(line);
      if (!match) return line;

      if (currentIndex === itemIndex) {
        currentIndex += 1;
        const nextCheck = match[2].toLowerCase() === "x" ? " " : "x";
        return `${match[1]}${nextCheck}${match[3]}${match[4]}`;
      }

      currentIndex += 1;
      return line;
    })
    .join("\n");
}

export function TaskDetailChecklistCard({
  items,
  onToggleItem,
}: {
  items: TaskChecklistItem[];
  onToggleItem: (index: number) => void;
}) {
  if (items.length === 0) return null;

  const completedCount = items.filter((item) => item.checked).length;
  const progressPercent = Math.round((completedCount / items.length) * 100);

  return (
    <TaskDetailSection title="Checklist">
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ring-1 ring-border/40">
        <div className="flex items-center justify-between gap-4 border-b border-border/70 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Tasks</p>
            <p className="text-xs text-muted-foreground">
              {completedCount} of {items.length} complete
            </p>
          </div>
          <div className="flex w-[132px] shrink-0 flex-col items-end gap-2">
            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
              {progressPercent}%
            </span>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <ul className="divide-y divide-border/60">
          {items.map((item, index) => (
            <li
              key={`${item.text}-${index}`}
              className="flex items-start gap-3 px-4 py-3.5"
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() => onToggleItem(index)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-accent"
                aria-label={`Mark "${item.text}" as ${item.checked ? "incomplete" : "complete"}`}
              />
              <p
                className={cn(
                  "min-w-0 flex-1 text-sm leading-6 text-foreground",
                  item.checked && "text-muted-foreground line-through"
                )}
              >
                {item.text}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </TaskDetailSection>
  );
}
