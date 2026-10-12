import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import {
  AlertCircleIcon,
  Clock01Icon,
  InboxIcon,
  LinerIcon,
} from "@hugeicons/core-free-icons";
import type { ScheduleRun } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import {
  formatRelativeTime,
  type RoutineStatusKind,
} from "@renderer/features/schedules/lib/schedule-display";
import { t } from "@renderer/lib/i18n";

interface RoutineStatusCardProps {
  kind: RoutineStatusKind;
  run: ScheduleRun | null;
  timing: string;
  runNowPending: boolean;
  onRunNow: () => void;
  /** Removes a stuck run; only offered for the `stuck` state. */
  onDismiss?: () => void;
  dismissPending?: boolean;
}

interface StatusContent {
  icon: IconSvgElement;
  spinning?: boolean;
  tone: "neutral" | "warning" | "error";
  title: string;
  description: string;
  action?: string;
  dismissable?: boolean;
}

function resolveContent(
  kind: RoutineStatusKind,
  run: ScheduleRun | null,
  timing: string
): StatusContent {
  switch (kind) {
    case "queuing":
      return {
        icon: LinerIcon,
        spinning: true,
        tone: "neutral",
        title: t("Queuing a run"),
        description: t("Hang on a second."),
      };
    case "preparing":
      return {
        icon: LinerIcon,
        spinning: true,
        tone: "neutral",
        title: t("Preparing your brief"),
        description: t(
          "Usually takes a minute or two. It will appear here and in your Inbox."
        ),
      };
    case "stuck": {
      const since = formatRelativeTime(run?.startedAt ?? run?.createdAt);
      const started = Boolean(run?.startedAt);
      return {
        icon: Clock01Icon,
        tone: "warning",
        title: started
          ? t("This run is taking longer than usual")
          : t("This run hasn't started"),
        description: started
          ? t(
              "Started {time}. The service may be delayed. You can try again, or dismiss this run.",
              { time: since }
            )
          : t(
              "Queued {time}. The service may be delayed. You can try again, or dismiss this run.",
              { time: since }
            ),
        action: t("Run again"),
        dismissable: true,
      };
    }
    case "failed":
      return {
        icon: AlertCircleIcon,
        tone: "error",
        title: t("Last run failed"),
        description:
          run?.error?.trim() ||
          t("Something went wrong while preparing this brief."),
        action: t("Run again"),
      };
    case "empty":
      return {
        icon: InboxIcon,
        tone: "neutral",
        title: t("No briefs yet"),
        description: t(
          "Run it now for a first brief, or wait for the schedule ({timing}).",
          { timing: timing.toLowerCase() }
        ),
        action: t("Run now"),
      };
  }
}

const TONE_CLASSES: Record<StatusContent["tone"], string> = {
  neutral: "border-border/60 bg-muted/10 text-foreground",
  warning: "border-warning/30 bg-warning/5 text-foreground",
  error: "border-destructive/25 bg-destructive/5 text-foreground",
};

const ICON_TONE_CLASSES: Record<StatusContent["tone"], string> = {
  neutral: "text-muted-foreground",
  warning: "text-warning",
  error: "text-destructive",
};

export function RoutineStatusCard({
  kind,
  run,
  timing,
  runNowPending,
  onRunNow,
  onDismiss,
  dismissPending = false,
}: RoutineStatusCardProps) {
  const content = resolveContent(kind, run, timing);
  const busy = runNowPending || dismissPending;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-start gap-3 rounded-xl border px-5 py-4",
        TONE_CLASSES[content.tone]
      )}
    >
      <HugeiconsIcon
        icon={content.icon}
        size={18}
        className={cn(
          "mt-0.5 shrink-0",
          ICON_TONE_CLASSES[content.tone],
          content.spinning && "animate-spin"
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium">{content.title}</p>
        <p className="text-sm text-muted-foreground">{content.description}</p>
      </div>
      {content.action ? (
        <div className="flex shrink-0 items-center gap-1">
          {content.dismissable && onDismiss ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={onDismiss}
            >
              {t("Dismiss")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onRunNow}
          >
            {content.action}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
