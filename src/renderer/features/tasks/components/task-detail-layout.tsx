import type { ReactNode } from "react";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import type {
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "@shared/types";

export const TASK_DETAIL_LAYOUT = {
  page: "mx-auto w-full max-w-3xl px-6 pt-8",
  pageBottomPadding: "pb-10",
  pageBottomPaddingWithAiBar: "pb-28",
  headerBlock: "space-y-6 border-b border-border/60 pb-8",
  bodyBlock: "space-y-10 pt-8",
  propertyList: "space-y-4",
  propertyLabelColumn:
    "grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)]",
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

export function TaskDetailPropertyRow({
  label,
  children,
  className,
  compact = false,
}: {
  compact?: boolean;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid items-center",
        compact
          ? "min-h-9 grid-cols-[64px_minmax(0,1fr)] gap-x-2 gap-y-1"
          : cn("gap-x-6 gap-y-2", TASK_DETAIL_LAYOUT.propertyLabelColumn),
        className
      )}
    >
      <span
        className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm")}
      >
        {label}
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
      </div>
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
      <h2 className="text-eyebrow">{title}</h2>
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
        "rounded-[14px] bg-card px-5 py-4",
        "ring-1 ring-inset ring-border",
        "border-s-2 border-s-lavender",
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

const STATUS_ICON_TONES: Record<NormalizedTaskStatus, string> = {
  BACKLOG: "[&>svg:first-child]:text-muted-foreground",
  TODO: "[&>svg:first-child]:text-[var(--tone-sky)]",
  IN_PROGRESS: "[&>svg:first-child]:text-[var(--tone-sand)]",
  IN_REVIEW: "[&>svg:first-child]:text-[var(--tone-lilac)]",
  DONE: "[&>svg:first-child]:text-[var(--tone-mint)]",
  CANCELLED: "[&>svg:first-child]:text-[var(--tone-rose)]",
};

export function getTaskStatusToneClassName(
  status: NormalizedTaskStatus
): string {
  return cn("text-foreground", STATUS_ICON_TONES[status]);
}

export function getTaskPriorityToneClassName(
  priority: NormalizedTaskPriority
): string {
  return priority === "URGENT"
    ? "text-destructive"
    : priority === "HIGH"
      ? "text-[var(--tone-peach)]"
      : "text-foreground";
}

/** Quiet controls gain a surface on hover, focus, and open. */
export const taskDetailTonePillTriggerClassName =
  "!h-8 !min-w-0 !w-full justify-start gap-1.5 !rounded-lg !border-transparent !bg-transparent px-2 text-small font-normal shadow-none transition-colors hover:!bg-muted/60 focus-visible:!bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:!bg-muted/60 [&>svg:last-child]:ms-auto [&>svg:last-child]:h-3 [&>svg:last-child]:w-3 [&>svg:last-child]:opacity-40";

export const taskDetailAssigneeTriggerClassName =
  "inline-flex h-8 min-w-0 w-full items-center gap-1.5 rounded-lg border border-transparent bg-transparent px-2 text-start text-small font-normal text-foreground shadow-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export const taskDetailDateTriggerClassName =
  "!h-8 !min-w-0 !w-full justify-start !rounded-lg !border-transparent !bg-transparent !px-2 !py-0 !text-small !font-normal shadow-none hover:!bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-muted-foreground";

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
    <TaskDetailSection title={t("Checklist")}>
      <div>
        <div className="mb-3 flex items-center gap-3">
          <span className="shrink-0 text-xs text-muted-foreground">
            {t("{completed} of {total} complete", {
              completed: completedCount,
              total: items.length,
            })}
          </span>
          <div
            role="progressbar"
            aria-label={t("Checklist completion")}
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1 w-24 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-success transition-[width] duration-180"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
        <ul className="space-y-1">
          {items.map((item, index) => (
            <li
              key={`${item.text}-${index}`}
              className="flex items-start gap-3 rounded-lg px-1 py-2 hover:bg-muted/30"
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() => onToggleItem(index)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-accent"
                aria-label={
                  item.checked
                    ? t("Mark “{item}” as incomplete", { item: item.text })
                    : t("Mark “{item}” as complete", { item: item.text })
                }
              />
              <p
                dir="auto"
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
