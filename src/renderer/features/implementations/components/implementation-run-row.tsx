import { t } from "@renderer/lib/i18n";
import { useEffect, useState, type ReactNode } from "react";
import type {
  CodingAgentProvider,
  ImplementationRunStatus,
} from "@shared/types";
import {
  canReviewImplementationStatus,
  CODING_AGENT_SETUP,
  codingAgentLabel,
  implementationElapsedLabel,
  implementationFailureHint,
  implementationSlowMessage,
  implementationStatusLabel,
  isActiveImplementationStatus,
  isImplementationSlow,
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
  createdAt?: string;
  updatedAt?: string;
  onOpenPr?: () => void;
  onOpenAgent?: () => void;
  onCancel?: () => void;
  onFollowUp?: () => void;
  onRetry?: () => void;
  onAccept?: () => void;
  /** Resolves true when the request went through; the note is kept otherwise. */
  onRequestChanges?: (note?: string) => Promise<boolean>;
  onOpenSettings?: (target: CodingAgentProvider) => void;
  reviewMeta?: string | null;
  reviewError?: string | null;
  /** Why Accept isn't offered (GitHub review data unavailable). */
  acceptUnavailableReason?: string | null;
  busyCancel?: boolean;
  busyReview?: boolean;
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
  return t("Open in {app}", { app: codingAgentLabel(provider) });
}

/** Keeps "Started 4 min ago" and the slow-run note current between polls. */
function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [ticking]);
  return now;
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
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta leading-4"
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
      className="h-auto px-0 text-meta text-muted-foreground"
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
  createdAt,
  updatedAt,
  onOpenPr,
  onOpenAgent,
  onCancel,
  onFollowUp,
  onRetry,
  onAccept,
  onRequestChanges,
  onOpenSettings,
  reviewMeta,
  reviewError,
  acceptUnavailableReason,
  busyCancel,
  busyReview,
}: ImplementationRunRowProps) {
  const providerLabel = codingAgentLabel(provider);
  const isActive = isActiveImplementationStatus(status);
  const now = useNow(isActive);
  const openAgent = agentUrl && onOpenAgent ? onOpenAgent : undefined;
  const [changeNote, setChangeNote] = useState("");
  const [askingForNote, setAskingForNote] = useState(false);
  const reviewable = canReviewImplementationStatus(status);
  const showPrStatus = reviewable || status === "delivered";

  if (showPrStatus) {
    const submitRequestChanges = async () => {
      if (!onRequestChanges || busyReview) return;
      const sent = await onRequestChanges(changeNote.trim() || undefined);
      // On failure the panel shows the error; keep the note so it can be resent.
      if (!sent) return;
      setAskingForNote(false);
      setChangeNote("");
    };
    const closeNote = () => {
      setAskingForNote(false);
      setChangeNote("");
    };

    return (
      <RunRowShell>
        <span className="text-muted-foreground">
          {implementationStatusLabel(status)}
        </span>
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
          <RowAction onClick={onFollowUp}>{t("Follow up")}</RowAction>
        ) : null}
        {openAgent ? (
          <RowAction onClick={openAgent}>
            {agentActionLabel(provider)}
          </RowAction>
        ) : null}
        {reviewable && onAccept ? (
          <RowAction onClick={onAccept} disabled={busyReview}>
            {t("Accept")}
          </RowAction>
        ) : reviewable && acceptUnavailableReason ? (
          <span className="text-muted-foreground">
            {acceptUnavailableReason}
          </span>
        ) : null}
        {reviewable && onRequestChanges ? (
          askingForNote ? (
            <QuietInput
              aria-label={t("Change request note")}
              value={changeNote}
              onChange={setChangeNote}
              onEnter={() => void submitRequestChanges()}
              disabled={busyReview}
              placeholder={t("Note (optional)")}
              className="w-40"
            />
          ) : (
            <RowAction
              onClick={() => setAskingForNote(true)}
              disabled={busyReview}
            >
              {t("Request changes")}
            </RowAction>
          )
        ) : null}
        {reviewable && onRequestChanges && askingForNote ? (
          <>
            <RowAction
              onClick={() => void submitRequestChanges()}
              disabled={busyReview}
            >
              {busyReview ? t("Sending…") : t("Send")}
            </RowAction>
            <RowAction onClick={closeNote} disabled={busyReview}>
              {t("Cancel")}
            </RowAction>
          </>
        ) : null}
      </RunRowShell>
    );
  }

  if (status === "failed") {
    const hint = implementationFailureHint({
      provider,
      status,
      error: error ?? null,
    });
    return (
      <div className="space-y-1">
        <RunRowShell alert>
          <span className="text-destructive">
            {error?.trim() || t("Implementation failed.")}
          </span>
          {onRetry ? (
            <RowAction onClick={onRetry}>{t("Retry")}</RowAction>
          ) : null}
          {openAgent ? (
            <RowAction onClick={openAgent}>
              {agentActionLabel(provider)}
            </RowAction>
          ) : null}
        </RunRowShell>
        {hint ? (
          <p className="text-pretty text-meta leading-4 text-foreground/80">
            {hint.message}{" "}
            {hint.action === "agent" ? (
              <RowAction
                onClick={() => {
                  void window.collabute.shell.openExternal(
                    CODING_AGENT_SETUP[provider].accessUrl
                  );
                }}
              >
                {t("Manage repository access")}
              </RowAction>
            ) : hint.action === "integrations" && onOpenSettings ? (
              <RowAction onClick={() => onOpenSettings(provider)}>
                {t("Open Settings")}
              </RowAction>
            ) : null}
          </p>
        ) : null}
      </div>
    );
  }

  if (status === "cancelled") {
    return (
      <p role="status" className="text-meta leading-4 text-muted-foreground">
        {implementationStatusLabel(status)}
      </p>
    );
  }

  const timing = { createdAt: createdAt ?? "", updatedAt: updatedAt ?? "" };
  const elapsed = isActive ? implementationElapsedLabel(timing, now) : null;
  const slow = isActive && isImplementationSlow({ status, ...timing }, now);

  return (
    <div className="space-y-1">
      <RunRowShell live>
        <span className="text-muted-foreground">
          {providerLabel} · {repoFullName}
          <span className="text-caption">
            {" "}
            · {implementationStatusLabel(status)}
            {/* Ticks every minute; don't re-announce the whole row for it. */}
            {elapsed ? <span aria-live="off"> · {elapsed}</span> : null}
          </span>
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
          <RowAction onClick={openAgent}>
            {agentActionLabel(provider)}
          </RowAction>
        ) : null}
        {onCancel ? (
          <RowAction onClick={onCancel} disabled={busyCancel}>
            {busyCancel ? t("Stopping…") : t("Stop agent")}
          </RowAction>
        ) : null}
      </RunRowShell>
      {slow ? (
        // The row above already links to the agent session.
        <p className="text-pretty text-caption leading-4 text-muted-foreground">
          {implementationSlowMessage({ provider, status })}
        </p>
      ) : null}
    </div>
  );
}
