import {
  Alert02Icon,
  CheckmarkCircle01Icon,
  Loading03Icon,
  MessageQuestionIcon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import type { AgentJob, AgentJobAction } from "@shared/agent-jobs";
import { ObveeShareButton } from "@renderer/features/chat/components/obvee-share-button";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { formatRelativeTime } from "@renderer/features/schedules/lib/schedule-display";

interface AgentJobRowProps {
  job: AgentJob;
  onAction: (action: AgentJobAction, jobId: string) => void;
  /** Flow home drops the time and keeps rows tighter. */
  compact?: boolean;
}

function statusIcon(job: AgentJob): {
  icon: IconSvgElement;
  className: string;
  spin?: boolean;
} {
  switch (job.status) {
    case "needs_you":
      return {
        icon: MessageQuestionIcon,
        className: "text-[var(--tone-sand)]",
      };
    case "queued":
    case "running":
      return { icon: Loading03Icon, className: "text-primary", spin: true };
    case "done":
      return {
        icon: CheckmarkCircle01Icon,
        className: "text-[var(--tone-mint)]",
      };
    case "failed":
      return { icon: Alert02Icon, className: "text-destructive" };
    case "cancelled":
      return { icon: Cancel01Icon, className: "text-muted-foreground" };
  }
}

function statusLine(job: AgentJob): string | null {
  if (job.status === "needs_you") return job.approval?.question ?? job.detail;
  if (job.status === "failed") return job.error ?? job.detail;
  if (job.status === "queued") return job.detail ?? t("Waiting to start");
  if (job.status === "cancelled") return t("Stopped");
  return job.detail ?? job.spokenSummary;
}

/** One of Flow's jobs with the buttons that fit its state. */
export function AgentJobRow({
  job,
  onAction,
  compact = false,
}: AgentJobRowProps) {
  const status = statusIcon(job);
  const line = statusLine(job);
  const running = job.status === "running" || job.status === "queued";
  const when = job.finishedAt ?? job.startedAt ?? job.createdAt;

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-xl transition-colors hover:bg-muted/50",
        compact ? "px-2.5 py-2" : "px-3 py-2.5"
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted/70",
          status.className
        )}
      >
        <HugeiconsIcon
          icon={status.icon}
          size={15}
          className={cn(status.spin && "motion-safe:animate-spin")}
        />
      </span>
      <button
        type="button"
        onClick={() => onAction("open", job.id)}
        className="min-w-0 flex-1 text-start"
        aria-label={t("Open {title}", { title: job.title })}
      >
        <div className="flex items-baseline gap-2">
          <span
            dir="auto"
            className="truncate text-meta font-medium text-foreground"
          >
            {job.title}
          </span>
          {!compact && (
            <span className="shrink-0 text-micro text-muted-foreground tabular-nums">
              {formatRelativeTime(when)}
            </span>
          )}
        </div>
        {line && (
          <p
            dir="auto"
            className={cn(
              "mt-0.5 text-small text-muted-foreground",
              compact ? "line-clamp-1" : "line-clamp-2"
            )}
          >
            {line}
          </p>
        )}
        {running && job.progress !== null && (
          <div className="mt-2 h-1 w-full max-w-60 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{
                width: `${Math.round(Math.min(1, Math.max(0, job.progress)) * 100)}%`,
              }}
            />
          </div>
        )}
      </button>
      <div className="flex shrink-0 items-center gap-1.5 self-center">
        {job.status === "needs_you" && (
          <>
            <Button size="sm" onClick={() => onAction("approve", job.id)}>
              {t("Approve")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction("deny", job.id)}
            >
              {t("Deny")}
            </Button>
          </>
        )}
        {running && job.watchable && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onAction("watch", job.id)}
          >
            {t("Watch")}
          </Button>
        )}
        {running && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onAction("cancel", job.id)}
          >
            {t("Stop")}
          </Button>
        )}
        {job.status === "done" && !compact && (
          <ObveeShareButton request={{ kind: "task", sourceId: job.id }} />
        )}
      </div>
    </div>
  );
}
