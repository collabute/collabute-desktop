import { useEffect, useMemo, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import type { ScheduleRun } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { RotateClockwiseIcon } from "@hugeicons/core-free-icons";
import {
  formatAbsoluteTime,
  formatRelativeTime,
} from "../lib/schedule-spec-format";

interface ScheduleRunHistoryProps {
  runs: ScheduleRun[];
  timezone: string;
  highlightRunId?: string | null;
  isLoading?: boolean;
}

const RUN_STATUS_PILL: Record<ScheduleRun["status"], string> = {
  pending: "bg-muted text-muted-foreground",
  running: "bg-[var(--tone-sand)]/15 text-[var(--tone-sand)]",
  completed: "bg-[var(--tone-mint)]/15 text-[var(--tone-mint)]",
  failed: "bg-[var(--tone-rose)]/15 text-[var(--tone-rose)]",
  partial: "bg-[var(--tone-sky)]/15 text-[var(--tone-sky)]",
};

function runDurationLabel(run: ScheduleRun): string | null {
  if (!run.startedAt || !run.completedAt) return null;
  const start = new Date(run.startedAt).getTime();
  const end = new Date(run.completedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const seconds = Math.round((end - start) / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.round(seconds / 60)}m`;
}

function reportText(run: ScheduleRun): string | null {
  const output = run.output;
  if (!output || typeof output !== "object") return null;
  if (typeof output.report === "string" && output.report.trim()) {
    return output.report;
  }
  return null;
}

export function ScheduleRunHistory({
  runs,
  timezone,
  highlightRunId,
  isLoading,
}: ScheduleRunHistoryProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    highlightRunId ?? null
  );
  const highlightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (highlightRunId) {
      setExpandedId(highlightRunId);
    }
  }, [highlightRunId]);

  useEffect(() => {
    if (highlightRunId && highlightRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [highlightRunId, runs]);

  const sorted = useMemo(
    () =>
      [...runs].sort(
        (a, b) =>
          new Date(b.scheduledFor).getTime() -
          new Date(a.scheduledFor).getTime()
      ),
    [runs]
  );

  if (isLoading && sorted.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4">Loading run history…</p>
    );
  }

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={RotateClockwiseIcon}
        title="No runs yet"
        description="Runs appear here after the schedule fires or you click Run now."
        variant="compact"
      />
    );
  }

  return (
    <div className="space-y-2">
      {sorted.map((run) => {
        const isExpanded = expandedId === run.id;
        const isHighlight = highlightRunId === run.id;
        const report = reportText(run);
        const duration = runDurationLabel(run);

        return (
          <div
            key={run.id}
            ref={isHighlight ? highlightRef : undefined}
            className={cn(
              "rounded-lg border border-border/60",
              isHighlight && "ring-1 ring-[var(--tone-sand)]/50"
            )}
          >
            <button
              type="button"
              onClick={() =>
                setExpandedId((current) => (current === run.id ? null : run.id))
              }
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
            >
              <span
                className={cn(
                  "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize",
                  RUN_STATUS_PILL[run.status]
                )}
              >
                {run.status}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] text-foreground">
                  {formatAbsoluteTime(run.scheduledFor, timezone)}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {formatRelativeTime(run.scheduledFor)}
                  {duration ? ` · ${duration}` : ""}
                </div>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {isExpanded ? "Hide" : "Details"}
              </span>
            </button>

            {isExpanded && (
              <div className="space-y-3 border-t border-border/60 px-3 py-3">
                {run.error && (
                  <p className="text-xs text-destructive whitespace-pre-wrap">
                    {run.error}
                  </p>
                )}
                {report ? (
                  <div className="prose prose-sm dark:prose-invert max-w-none text-[13px]">
                    <Streamdown>{report}</Streamdown>
                  </div>
                ) : !run.error ? (
                  <p className="text-xs text-muted-foreground">
                    {run.status === "running" || run.status === "pending"
                      ? "Run in progress…"
                      : "No report captured for this run."}
                  </p>
                ) : null}

                {Array.isArray(run.steps) && run.steps.length > 0 && (
                  <details className="text-[11px] text-muted-foreground">
                    <summary className="cursor-pointer select-none">
                      Tool steps ({run.steps.length})
                    </summary>
                    <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-muted/40 p-2 font-mono text-[10px]">
                      {JSON.stringify(run.steps, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
