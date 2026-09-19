import { useState, type ReactNode } from "react";
import type { CodingAgentProvider, ImplementationRunStatus } from "@shared/types";
import {
  canReviewImplementationStatus,
  isActiveImplementationStatus,
} from "@shared/lib/implementation";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import { QuietInput } from "./quiet-field";

export type ImplementationRunRowProps = {
  status: ImplementationRunStatus;
  provider: CodingAgentProvider;
  repoFullName: string;
  branch?: string | null;
  prUrl?: string | null;
  agentUrl?: string | null;
  error?: string | null;
  onOpenPr?: () => void;
  onOpenAgent?: () => void;
  onCancel?: () => void;
  onFollowUp?: () => void;
  onRetry?: () => void;
  onAccept?: () => void;
  onRequestChanges?: (note?: string) => void;
  reviewMeta?: string | null;
  reviewError?: string | null;
  busyCancel?: boolean;
  busyReview?: boolean;
};

const PROVIDER_LABEL: Record<CodingAgentProvider, string> = {
  cursor: "Cursor",
  tembo: "Tembo",
};

const STATUS_COPY: Record<ImplementationRunStatus, string> = {
  queued: "Queued",
  running: "Running",
  awaiting_pr: "Waiting for PR",
  pr_ready: "Ready to review",
  in_review: "Ready to review",
  changes_requested: "Changes requested",
  delivered: "Accepted",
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

function agentActionLabel(provider: CodingAgentProvider): string {
  return provider === "tembo" ? "Open in Tembo" : "Open in Cursor";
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

function RowAction({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className="h-auto px-0 text-[12px] text-muted-foreground"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

export function ImplementationRunRow({
  status,
  provider,
  repoFullName,
  prUrl,
  agentUrl,
  error,
  onOpenPr,
  onOpenAgent,
  onCancel,
  onFollowUp,
  onRetry,
  onAccept,
  onRequestChanges,
  reviewMeta,
  reviewError,
  busyCancel,
  busyReview,
}: ImplementationRunRowProps) {
  const providerLabel = PROVIDER_LABEL[provider];
  const isActive = isActiveImplementationStatus(status);
  const openAgent = agentUrl && onOpenAgent ? onOpenAgent : undefined;
  const [changeNote, setChangeNote] = useState("");
  const [askingForNote, setAskingForNote] = useState(false);
  const reviewable = canReviewImplementationStatus(status);
  const showPrStatus =
    reviewable || status === "changes_requested" || status === "delivered";

  if (showPrStatus) {
    const submitRequestChanges = () => {
      onRequestChanges?.(changeNote.trim() || undefined);
      setAskingForNote(false);
      setChangeNote("");
    };

    return (
      <RunRowShell>
        <span className="text-muted-foreground">{STATUS_COPY[status]}</span>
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
        {reviewMeta ? (
          <span className="text-muted-foreground">{reviewMeta}</span>
        ) : null}
        {reviewError ? (
          <span role="alert" className="text-destructive">
            {reviewError}
          </span>
        ) : null}
        {onFollowUp ? (
          <RowAction onClick={onFollowUp}>Follow up</RowAction>
        ) : null}
        {openAgent ? (
          <RowAction onClick={openAgent}>{agentActionLabel(provider)}</RowAction>
        ) : null}
        {reviewable && onAccept ? (
          <RowAction onClick={onAccept} disabled={busyReview}>
            Accept
          </RowAction>
        ) : null}
        {reviewable && onRequestChanges ? (
          askingForNote ? (
            <QuietInput
              aria-label="Change request note"
              value={changeNote}
              onChange={setChangeNote}
              onEnter={submitRequestChanges}
              disabled={busyReview}
              placeholder="Note (optional)"
              className="w-40"
            />
          ) : (
            <RowAction
              onClick={() => setAskingForNote(true)}
              disabled={busyReview}
            >
              Request changes
            </RowAction>
          )
        ) : null}
        {reviewable && onRequestChanges && askingForNote ? (
          <RowAction onClick={submitRequestChanges} disabled={busyReview}>
            Send
          </RowAction>
        ) : null}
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
          <RowAction onClick={onRetry}>Retry</RowAction>
        ) : null}
        {openAgent ? (
          <RowAction onClick={openAgent}>{agentActionLabel(provider)}</RowAction>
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
      {openAgent ? (
        <RowAction onClick={openAgent}>{agentActionLabel(provider)}</RowAction>
      ) : null}
      {onCancel ? (
        <RowAction onClick={onCancel} disabled={busyCancel}>
          Cancel
        </RowAction>
      ) : null}
    </RunRowShell>
  );
}
