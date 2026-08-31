import { HugeiconsIcon, SparkleIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon, CheckmarkCircle01Icon, CircleIcon, NineCircleIcon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { LinearTeamMember } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { CalendarEventPreviewCard } from "@renderer/features/chat/components/artifacts/calendar-event-preview-card";
import { SchedulePreviewCard } from "@renderer/features/chat/components/artifacts/schedule-preview-card";
import { BulkTaskPreviewCard } from "@renderer/features/chat/components/artifacts/bulk-task-preview-card";
import { ConnectPromptCard } from "@renderer/features/chat/components/artifacts/connect-prompt-card";
import { withChosenConnectProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { EmailPreviewCard } from "@renderer/features/chat/components/artifacts/email-preview-card";
import { NotionPagePreviewCard } from "@renderer/features/chat/components/artifacts/notion-page-preview-card";
import { TaskPreviewCard } from "@renderer/features/chat/components/artifacts/task-preview-card";
import { getToolIcon, getToolLabel } from "@renderer/features/chat/components/artifacts/types";
import type {
  BulkTaskPreviewArtifactData,
  BulkRetryRequest,
  CalendarEventPreviewArtifactData,
  SchedulePreviewArtifactData,
  ConnectIntegrationOptions,
  ConnectPromptArtifactData,
  EmailPreviewArtifactData,
  NotionPagePreviewArtifactData,
  TaskPreviewArtifactData,
} from "@renderer/features/chat/components/types";
import type {
  ChatAction,
  ChatActionOption,
  ChatReviewArtifactAction,
  ChatActionSubmission,
} from "./types";

type ReviewState = "pending" | "executing" | "done" | "cancelled" | "failed";

interface ChatActionTrayProps {
  action: ChatAction | null;
  disabled?: boolean;
  teamMembers?: LinearTeamMember[];
  onSubmit: (submission: ChatActionSubmission) => Promise<void>;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: ConnectIntegrationOptions
  ) => Promise<void> | void;
  onSkipConnect?: (
    data: ConnectPromptArtifactData,
    artifactId: string
  ) => Promise<void> | void;
  onRetryFailed?: (payload: BulkRetryRequest) => void;
}

function getInitialSelectedOptionId(action: ChatAction | null): string | null {
  if (!action || action.kind !== "single_select") {
    return null;
  }

  if (action.options.length === 1) {
    return action.options[0]?.id ?? null;
  }

  return null;
}

function isExpired(expiresAt?: string): boolean {
  if (!expiresAt) {
    return false;
  }

  const time = new Date(expiresAt).getTime();
  return Number.isFinite(time) && time < Date.now();
}

function buildOptionMeta(option: ChatActionOption): string | null {
  const metadata = option.metadata;
  if (!metadata) {
    return null;
  }

  const summary = [
    typeof metadata.team === "string" ? metadata.team : null,
    typeof metadata.environment === "string" ? metadata.environment : null,
    typeof metadata.owner === "string" ? metadata.owner : null,
  ].filter(Boolean);

  return summary.length > 0 ? summary.join(" • ") : null;
}

function renderReviewArtifact({
  action,
  autoSubmitNonce,
  autoCancelNonce,
  teamMembers,
  onConfirmAction,
  onConnectIntegration,
  onSkipConnect,
  onRetryFailed,
  onStateChange,
  embeddedInTray = false,
}: {
  action: ChatReviewArtifactAction;
  autoSubmitNonce: number;
  autoCancelNonce: number;
  teamMembers?: LinearTeamMember[];
  onConfirmAction?: ChatActionTrayProps["onConfirmAction"];
  onConnectIntegration?: ChatActionTrayProps["onConnectIntegration"];
  onSkipConnect?: ChatActionTrayProps["onSkipConnect"];
  onRetryFailed?: ChatActionTrayProps["onRetryFailed"];
  onStateChange: (state: ReviewState) => void;
  embeddedInTray?: boolean;
}) {
  if (!onConfirmAction) {
    return null;
  }

  if (action.artifact.type === "task_preview") {
    return (
      <TaskPreviewCard
        data={action.artifact.data as TaskPreviewArtifactData}
        teamMembers={teamMembers}
        autoSubmitNonce={autoSubmitNonce}
        autoCancelNonce={autoCancelNonce}
        embeddedInTray={embeddedInTray}
        onStateChange={onStateChange}
        onConfirm={onConfirmAction}
        onConnectIntegration={onConnectIntegration}
      />
    );
  }

  if (action.artifact.type === "bulk_task_preview") {
    return (
      <BulkTaskPreviewCard
        data={action.artifact.data as BulkTaskPreviewArtifactData}
        teamMembers={teamMembers}
        autoSubmitNonce={autoSubmitNonce}
        autoCancelNonce={autoCancelNonce}
        embeddedInTray={embeddedInTray}
        onStateChange={onStateChange}
        onConfirm={onConfirmAction}
        onConnectIntegration={onConnectIntegration}
        onRetryFailed={onRetryFailed}
      />
    );
  }

  if (action.artifact.type === "calendar_event_preview") {
    return (
      <CalendarEventPreviewCard
        data={action.artifact.data as CalendarEventPreviewArtifactData}
        autoSubmitNonce={autoSubmitNonce}
        autoCancelNonce={autoCancelNonce}
        embeddedInTray={embeddedInTray}
        onStateChange={onStateChange}
        onConfirm={onConfirmAction}
        onConnectIntegration={onConnectIntegration}
      />
    );
  }

  if (action.artifact.type === "schedule_preview") {
    return (
      <SchedulePreviewCard
        data={action.artifact.data as SchedulePreviewArtifactData}
        embeddedInTray={embeddedInTray}
        autoSubmitNonce={autoSubmitNonce}
        autoCancelNonce={autoCancelNonce}
        onStateChange={onStateChange}
        onConfirm={onConfirmAction}
      />
    );
  }

  if (action.artifact.type === "email_preview") {
    return (
      <EmailPreviewCard
        data={action.artifact.data as EmailPreviewArtifactData}
        autoSubmitNonce={autoSubmitNonce}
        autoCancelNonce={autoCancelNonce}
        embeddedInTray={embeddedInTray}
        onStateChange={onStateChange}
        onConfirm={onConfirmAction}
        onConnectIntegration={onConnectIntegration}
      />
    );
  }

  if (action.artifact.type === "notion_page_preview") {
    return (
      <NotionPagePreviewCard
        data={action.artifact.data as NotionPagePreviewArtifactData}
        autoSubmitNonce={autoSubmitNonce}
        autoCancelNonce={autoCancelNonce}
        embeddedInTray={embeddedInTray}
        onStateChange={onStateChange}
        onConfirm={onConfirmAction}
        onConnectIntegration={onConnectIntegration}
      />
    );
  }

  if (action.artifact.type === "connect_prompt") {
    const data = action.artifact.data as ConnectPromptArtifactData;
    return (
      <ConnectPromptCard
        integrationType={data.integrationType}
        integrationName={data.integrationName}
        message={data.message}
        reason={data.reason}
        requiredAction={data.requiredAction}
        resume={data.resume}
        availableProjects={data.availableProjects}
        hasPrecedingText={false}
        onConnect={
          onConnectIntegration
            ? (options) =>
                onConnectIntegration(
                  options?.provider ?? data.integrationType,
                  withChosenConnectProvider(data, options?.provider),
                  { ...options, artifactId: action.artifact.id }
                )
            : undefined
        }
        onSkip={
          onSkipConnect
            ? () => onSkipConnect(data, action.artifact.id)
            : undefined
        }
        toolName={action.artifact.toolName}
        scope={data.scope}
      />
    );
  }

  return null;
}

function DismissedActionBar({
  action,
  teamMembers,
  onConfirmAction,
  onConnectIntegration,
  onSkipConnect,
  onRetryFailed,
}: {
  action: ChatAction;
  teamMembers?: LinearTeamMember[];
  onConfirmAction?: ChatActionTrayProps["onConfirmAction"];
  onConnectIntegration?: ChatActionTrayProps["onConnectIntegration"];
  onSkipConnect?: ChatActionTrayProps["onSkipConnect"];
  onRetryFailed?: ChatActionTrayProps["onRetryFailed"];
}) {
  const [expanded, setExpanded] = useState(false);
  const toolPresentation = action.sourceTool
    ? getToolIcon(action.sourceTool)
    : { icon: SparkleIcon, className: "text-accent" };
  const DismissedIcon = toolPresentation.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="mb-3"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center gap-2 rounded-xl border border-border/60 bg-card/80 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
      >
        <DismissedIcon
          className={cn("h-3.5 w-3.5 shrink-0", toolPresentation.className)}
        />
        <HugeiconsIcon
          icon={CheckmarkCircle01Icon}
          className="h-3.5 w-3.5 shrink-0 text-emerald-400"
        />
        <span className="flex-1 truncate">{action.title}</span>
        <motion.div
          animate={{ rotate: expanded ? 90 : 0 }}
          transition={{ duration: 0.15 }}
          className="text-muted-foreground/60"
        >
          <HugeiconsIcon icon={ArrowRight01Icon} className="h-3.5 w-3.5 shrink-0" />
        </motion.div>
      </button>

      <AnimatePresence>
        {expanded && action.kind === "review_artifact" ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden pt-2"
          >
            <div className="max-h-[50vh] overflow-y-auto overscroll-contain">
              {renderReviewArtifact({
                action,
                autoSubmitNonce: 0,
                autoCancelNonce: 0,
                teamMembers,
                onConfirmAction,
                onConnectIntegration,
                onSkipConnect,
                onRetryFailed,
                onStateChange: () => {},
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

export function ChatActionTray({
  action,
  disabled = false,
  teamMembers,
  onSubmit,
  onConfirmAction,
  onConnectIntegration,
  onSkipConnect,
  onRetryFailed,
}: ChatActionTrayProps) {
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(
    getInitialSelectedOptionId(action)
  );
  const [submittingIntent, setSubmittingIntent] = useState<
    "primary" | "secondary" | null
  >(null);
  const [resolvedPendingId, setResolvedPendingId] = useState<string | null>(
    null
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewState, setReviewState] = useState<ReviewState>("pending");
  const [autoSubmitNonce, setAutoSubmitNonce] = useState(0);
  const [autoCancelNonce, setAutoCancelNonce] = useState(0);

  useEffect(() => {
    setSelectedOptionId(getInitialSelectedOptionId(action));
    setSubmittingIntent(null);
    setResolvedPendingId(null);
    setSubmitError(null);
    setReviewOpen(false);
    setReviewState("pending");
  }, [action?.pendingId]);

  const expired = useMemo(
    () => isExpired(action?.expiresAt),
    [action?.expiresAt]
  );

  if (!action) {
    return null;
  }

  if (resolvedPendingId === action.pendingId) {
    return (
      <DismissedActionBar
        action={action}
        teamMembers={teamMembers}
        onConfirmAction={onConfirmAction}
        onConnectIntegration={onConnectIntegration}
        onSkipConnect={onSkipConnect}
        onRetryFailed={onRetryFailed}
      />
    );
  }

  const toolPresentation = action.sourceTool
    ? getToolIcon(action.sourceTool)
    : { icon: SparkleIcon, className: "text-accent" };
  const ToolIcon = toolPresentation.icon;
  const interactionLabel = action.sourceTool
    ? getToolLabel(action.sourceTool)
    : "Assistant input";
  const busy =
    disabled ||
    submittingIntent !== null ||
    expired ||
    (action.kind === "review_artifact" && reviewState === "executing");
  const reviewResolved =
    action.kind === "review_artifact" &&
    (reviewState === "done" || reviewState === "cancelled");

  const handleSingleSelectSubmit = async () => {
    if (action.kind !== "single_select" || !selectedOptionId || busy) {
      return;
    }

    const selectedOption = action.options.find(
      (option) => option.id === selectedOptionId
    );

    setSubmittingIntent("primary");
    setSubmitError(null);

    try {
      await onSubmit({
        kind: "single_select",
        pendingId: action.pendingId,
        optionId: selectedOptionId,
        optionLabel: selectedOption?.label,
      });
      setResolvedPendingId(action.pendingId);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to apply your selection. Please retry."
      );
    } finally {
      setSubmittingIntent(null);
    }
  };

  const handleConfirm = async (confirmed: boolean) => {
    if (action.kind !== "confirm" || busy) {
      return;
    }

    setSubmittingIntent(confirmed ? "primary" : "secondary");
    setSubmitError(null);

    try {
      await onSubmit({
        kind: "confirm",
        pendingId: action.pendingId,
        confirmed,
      });
      setResolvedPendingId(action.pendingId);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to submit your response. Please retry."
      );
    } finally {
      setSubmittingIntent(null);
    }
  };

  const handleConnect = async () => {
    if (action.kind !== "connect" || busy) {
      return;
    }

    setSubmittingIntent("primary");
    setSubmitError(null);

    try {
      await onSubmit({
        kind: "connect",
        integrationType: action.integrationType,
        data: action.data,
      });
      setResolvedPendingId(action.pendingId);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to open the integration flow. Please retry."
      );
    } finally {
      setSubmittingIntent(null);
    }
  };

  const statusText = expired
    ? "This request expired. Ask the assistant again."
    : submitError
      ? submitError
      : action.kind === "single_select"
        ? action.required
          ? "Choose one option to continue."
          : "Choose an option or keep chatting."
        : action.kind === "connect"
          ? ""
          : action.kind === "confirm"
            ? ""
            : "";

  if (action.kind === "review_artifact") {
    return (
      <AnimatePresence initial={false}>
        <motion.div
          key={action.pendingId}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="mb-3 overflow-hidden rounded-xl border border-border/70 bg-card"
        >
          <div className="px-4 pt-4">
            {action.badge ? (
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {action.badge}
              </p>
            ) : null}
            <h3 className="text-[15px] font-semibold leading-snug text-foreground">
              {action.title}
            </h3>
            {action.description ? (
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                {action.description}
              </p>
            ) : null}
          </div>

          {reviewOpen ? (
            <div className="mt-3 max-h-[50vh] overflow-y-auto overscroll-contain border-t border-border/60 px-3 py-3">
              {renderReviewArtifact({
                action,
                autoSubmitNonce,
                autoCancelNonce,
                teamMembers,
                onConfirmAction,
                onConnectIntegration,
                onSkipConnect,
                onRetryFailed,
                onStateChange: setReviewState,
                embeddedInTray: true,
              })}
            </div>
          ) : null}

          {expired ? (
            <p className="px-4 pt-2 text-[12px] text-amber-300">
              This request expired. Ask the assistant again.
            </p>
          ) : submitError ? (
            <p className="px-4 pt-2 text-[12px] text-red-400">{submitError}</p>
          ) : null}

          {reviewResolved ? (
            <div className="flex justify-end px-4 pb-4 pt-3">
              <Button
                size="sm"
                variant="ghost"
                className="h-9 rounded-lg px-3"
                onClick={() => setResolvedPendingId(action.pendingId)}
              >
                Done
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 px-4 pb-4 pt-3">
              <Button
                size="sm"
                variant="outline"
                className="h-9 w-full rounded-lg px-2 text-xs sm:text-sm"
                disabled={busy}
                onClick={() => {
                  setReviewOpen(true);
                  setAutoCancelNonce((value) => value + 1);
                }}
              >
                {action.cancelLabel ?? "Cancel"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-9 w-full rounded-lg px-2 text-xs sm:text-sm"
                disabled={busy}
                onClick={() => setReviewOpen((open) => !open)}
              >
                {reviewOpen
                  ? "Hide details"
                  : (action.reviewLabel ?? "Review details")}
              </Button>
              <Button
                size="sm"
                className="h-9 w-full rounded-lg px-2 text-xs sm:text-sm"
                disabled={busy}
                onClick={() => {
                  setReviewOpen(true);
                  setAutoSubmitNonce((value) => value + 1);
                }}
              >
                {action.approveLabel ?? "Approve"}
              </Button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={action.pendingId}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 6 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="mb-3 overflow-hidden rounded-2xl border border-border bg-card shadow-sm backdrop-blur"
      >
        <div className="border-b border-border/60 px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-accent/25 bg-accent/10">
                <ToolIcon
                  className={cn("h-4 w-4", toolPresentation.className)}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {reviewResolved
                      ? "Action resolved"
                      : "Assistant needs input"}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                      "border-border/70 bg-background/70 text-foreground/80"
                    )}
                  >
                    {action.kind === "single_select"
                      ? `${action.options.length} option${action.options.length === 1 ? "" : "s"}`
                      : action.kind === "connect"
                        ? "Connection"
                        : "Confirmation"}
                  </span>
                  {action.required ? (
                    <span className="inline-flex items-center rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                      Required
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">
                  {interactionLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {expired ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-300">
                  <HugeiconsIcon icon={NineCircleIcon} className="h-3.5 w-3.5" />
                  Expired
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="space-y-4 px-3 py-3">
          <div className="space-y-1">
            <h3 className="text-[15px] font-semibold leading-5 text-foreground">
              {action.title}
            </h3>
            {action.description ? (
              <p className="max-w-2xl text-[13px] leading-5 text-muted-foreground">
                {action.description}
              </p>
            ) : null}
          </div>

          {action.kind === "single_select" ? (
            <div
              role="radiogroup"
              aria-label={action.title}
              className="grid max-h-56 gap-2 overflow-y-auto pr-1"
            >
              {action.options.map((option) => {
                const meta = buildOptionMeta(option);
                const selected = option.id === selectedOptionId;

                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSelectedOptionId(option.id)}
                    disabled={busy}
                    className={cn(
                      "group rounded-xl border px-3 py-3 text-left transition-all",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                      selected
                        ? "border-accent/60 bg-accent/10 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.16)]"
                        : "border-border/80 bg-background/70 hover:border-border hover:bg-muted/40",
                      busy && "cursor-not-allowed opacity-70"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 transition-colors",
                          selected ? "text-accent" : "text-muted-foreground"
                        )}
                      >
                        {selected ? (
                          <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-4 w-4" weight="fill" />
                        ) : (
                          <HugeiconsIcon icon={CircleIcon} className="h-4 w-4" />
                        )}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-5 text-foreground">
                          {option.label}
                        </span>
                        {option.description ? (
                          <span className="mt-1 block text-[12px] leading-5 text-muted-foreground">
                            {option.description}
                          </span>
                        ) : null}
                        {meta ? (
                          <span className="mt-2 inline-flex items-center rounded-full border border-border/70 bg-background/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {meta}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}


          <div className="flex flex-col gap-3 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
            {statusText ? (
              <p
                className={cn(
                  "text-[12px] leading-5",
                  submitError
                    ? "text-red-400"
                    : expired
                      ? "text-amber-300"
                      : "text-muted-foreground"
                )}
              >
                {statusText}
              </p>
            ) : (
              <span aria-hidden="true" />
            )}

            {action.kind === "single_select" ? (
              <Button
                size="sm"
                className="h-9 rounded-xl px-3 text-sm"
                disabled={!selectedOptionId || busy}
                onClick={handleSingleSelectSubmit}
              >
                <HugeiconsIcon icon={ArrowRight01Icon} className="h-4 w-4" />
                {submittingIntent === "primary"
                  ? "Continuing..."
                  : (action.submitLabel ?? "Continue")}
              </Button>
            ) : null}

            {action.kind === "confirm" ? (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-xl px-3 text-sm"
                  disabled={busy}
                  onClick={() => handleConfirm(false)}
                >
                  {submittingIntent === "secondary"
                    ? "Working..."
                    : (action.cancelLabel ?? "Cancel")}
                </Button>
                <Button
                  size="sm"
                  variant={
                    action.tone === "warning" ? "destructive" : "default"
                  }
                  className="h-9 rounded-xl px-3 text-sm"
                  disabled={busy}
                  onClick={() => handleConfirm(true)}
                >
                  {submittingIntent === "primary"
                    ? "Working..."
                    : (action.confirmLabel ?? "Confirm")}
                </Button>
              </div>
            ) : null}

            {action.kind === "connect" ? (
              <Button
                size="sm"
                className="h-9 rounded-xl px-3 text-sm"
                disabled={busy}
                onClick={handleConnect}
              >
                {submittingIntent === "primary"
                  ? "Opening..."
                  : (action.actionLabel ?? `Connect ${action.integrationName}`)}
              </Button>
            ) : null}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
