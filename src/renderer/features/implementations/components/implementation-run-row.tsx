import type { ReactNode } from "react";
import type { CodingAgentProvider, ImplementationRunStatus } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";

export type ImplementationRunRowProps = {
  status: ImplementationRunStatus;
  provider: CodingAgentProvider;
  repoFullName: string;
  branch?: string | null;
  prUrl?: string | null;
  error?: string | null;
  onOpenPr?: () => void;
  onRetry?: () => void;
};

const PROVIDER_LABEL: Record<CodingAgentProvider, string> = {
  cursor: "Cursor",
  tembo: "Tembo",
};

const STATUS_COPY: Record<ImplementationRunStatus, string> = {
  queued: "Queued",
  running: "Running",
  awaiting_pr: "Waiting for PR",
  pr_ready: "PR ready",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function formatPrLinkLabel(
  repoFullName: string,
  prUrl?: string | null
): string {
  if (!prUrl) return repoFullName;
  const match = prUrl.match(/\/pull\/(\d+)/);
  return match ? `${repoFullName}#${match[1]}` : repoFullName;
}

function RunRowShell({
  children,
  live,
  alert,
}: {
  children: ReactNode;
  live?: boolean;
  alert?: boolean;
}) {
  return (
    <div
      role={alert ? "alert" : "status"}
      aria-live={live ? "polite" : undefined}
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-4"
    >
      {children}
    </div>
  );
}

export function ImplementationRunRow({
  status,
  provider,
  repoFullName,
  prUrl,
  error,
  onOpenPr,
  onRetry,
}: ImplementationRunRowProps) {
  const providerLabel = PROVIDER_LABEL[provider];
  const isActive =
    status === "queued" || status === "running" || status === "awaiting_pr";

  if (status === "pr_ready") {
    return (
      <RunRowShell>
        <span className="text-muted-foreground">PR ready</span>
        {prUrl ? (
          <button
            type="button"
            className="font-medium text-primary underline-offset-2 [@media(hover:hover)]:hover:underline"
            onClick={onOpenPr}
          >
            {formatPrLinkLabel(repoFullName, prUrl)}
          </button>
        ) : (
          <span className="text-foreground">{repoFullName}</span>
        )}
      </RunRowShell>
    );
  }

  if (status === "failed") {
    return (
      <RunRowShell alert>
        <span className="text-destructive">
          {error?.trim() || "Implementation failed."}
        </span>
        {onRetry ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-auto px-0 text-[12px] text-muted-foreground"
            onClick={onRetry}
          >
            Retry
          </Button>
        ) : null}
      </RunRowShell>
    );
  }

  if (status === "cancelled") {
    return (
      <p
        role="status"
        className="text-[12px] leading-4 text-muted-foreground"
      >
        Cancelled
      </p>
    );
  }

  return (
    <RunRowShell live>
      <span className="text-muted-foreground">
        {providerLabel} · {repoFullName}
        <span className="text-[11px]"> · {STATUS_COPY[status]}</span>
      </span>
      {isActive ? (
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            "motion-reduce:bg-muted-foreground/50 motion-reduce:animate-none",
            "motion-safe:streaming-indicator-dot"
          )}
        />
      ) : null}
    </RunRowShell>
  );
}
