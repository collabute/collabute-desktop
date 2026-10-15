import { t } from "@renderer/lib/i18n";
import type { ImplementationPreviewArtifactData } from "@renderer/features/chat/components/types";
import type { CodingAgentProvider } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { ConfirmStrip } from "@renderer/features/implementations/components/confirm-strip";
import { ImplementationRunRow } from "@renderer/features/implementations/components/implementation-run-row";
import { useImplementationPanel } from "@renderer/features/implementations/hooks/use-implementation-panel";
import { isActiveImplementationStatus } from "@renderer/features/implementations/hooks/use-implementation-queries";
import { formatImplementationReviewMeta } from "@shared/lib/implementation";
import { cn } from "@renderer/lib/utils";
import type { ReactNode } from "react";
import {
  ChatCard,
  ChatCardBody,
  ChatCardHeader,
  ChatCardNotice,
  ChatCardTitle,
  ServiceLogo,
  StatusPill,
  type ChatCardState,
  type ChatStatusTone,
} from "@renderer/features/chat/components/chat-card";

function ChatImplementNote({
  children,
  tone = "muted",
}: {
  children: string;
  tone?: "muted" | "error";
}) {
  return (
    <p
      className={cn(
        "text-small leading-5",
        tone === "error" ? "text-destructive" : "text-muted-foreground"
      )}
    >
      {children}
    </p>
  );
}

function runPill(status: string): {
  tone: ChatStatusTone;
  label: string;
  state: ChatCardState;
} {
  if (isActiveImplementationStatus(status as never)) {
    return { tone: "running", label: t("Working"), state: "running" };
  }
  if (status === "failed")
    return { tone: "danger", label: t("Failed"), state: "failed" };
  if (status === "cancelled")
    return { tone: "neutral", label: t("Stopped"), state: "cancelled" };
  if (status === "delivered")
    return { tone: "success", label: t("Done"), state: "done" };
  return { tone: "pending", label: t("Your review"), state: "pending" };
}

/** The coding-agent card in chat: same shell as every other action. */
function ImplementationShell({
  state = "idle",
  pill,
  children,
}: {
  state?: ChatCardState;
  pill?: { tone: ChatStatusTone; label: string } | null;
  children: ReactNode;
}) {
  return (
    <ChatCard state={state}>
      <ChatCardHeader
        logo={<ServiceLogo provider="github" />}
        verb={t("Implement")}
        target={t("Coding agent")}
        status={
          pill ? <StatusPill tone={pill.tone}>{pill.label}</StatusPill> : null
        }
      />
      <ChatCardBody>{children}</ChatCardBody>
    </ChatCard>
  );
}

export function ImplementationPreview({
  data,
  artifactError,
  onOpenSettings,
}: {
  data?: ImplementationPreviewArtifactData | null;
  artifactError?: string | null;
  onOpenSettings?: (target: "github" | CodingAgentProvider) => void;
}) {
  const taskId = data?.taskId ?? "";
  const prepareError = data?.error?.trim() || artifactError?.trim() || null;

  const panel = useImplementationPanel({
    taskId,
    taskKey: data?.taskKey,
    enabled: Boolean(taskId) && !prepareError,
    initiallyOpen: true,
    suggestedRepo: data?.suggestedRepo,
    suggestedProvider: data?.suggestedProvider,
    suggestedBranch: data?.suggestedBranch,
  });

  if (prepareError) {
    return (
      <ImplementationShell
        state="failed"
        pill={{ tone: "danger", label: t("Couldn’t prepare") }}
      >
        <ChatImplementNote tone="error">{prepareError}</ChatImplementNote>
      </ImplementationShell>
    );
  }

  if (!taskId) {
    return (
      <ImplementationShell
        state="failed"
        pill={{ tone: "danger", label: t("Missing task") }}
      >
        <ChatImplementNote>
          {t("Couldn’t prepare implementation.")}
        </ChatImplementNote>
      </ImplementationShell>
    );
  }

  const latestRun = panel.latestRun;
  const showRun =
    latestRun &&
    (panel.showRunRow ||
      panel.phase === "run" ||
      isActiveImplementationStatus(latestRun.status));

  if (showRun && latestRun) {
    const pill = runPill(latestRun.status);
    return (
      <ImplementationShell state={pill.state} pill={pill}>
        {data?.title ? (
          <ChatCardTitle dir="auto" className="mb-1.5">
            {data.title}
          </ChatCardTitle>
        ) : null}
        <ImplementationRunRow
          status={latestRun.status}
          provider={latestRun.provider}
          repoFullName={latestRun.repoFullName}
          branch={latestRun.branch}
          prUrl={latestRun.prUrl}
          agentUrl={latestRun.agentUrl}
          error={latestRun.error}
          createdAt={latestRun.createdAt}
          updatedAt={latestRun.updatedAt}
          onOpenPr={
            latestRun.prUrl
              ? () => {
                  void window.collabute.shell.openExternal(latestRun.prUrl!);
                }
              : undefined
          }
          onOpenAgent={
            panel.agentUrl
              ? () => {
                  void window.collabute.shell.openExternal(panel.agentUrl!);
                }
              : undefined
          }
          onCancel={panel.canCancel ? () => void panel.cancelRun() : undefined}
          onFollowUp={panel.canFollowUp ? panel.followUpOnPr : undefined}
          onRetry={
            latestRun.status === "failed" && panel.canUse
              ? panel.retryFailed
              : undefined
          }
          onAccept={
            panel.canAccept ? () => void panel.acceptReview() : undefined
          }
          onRequestChanges={
            panel.canRequestChanges
              ? (note) => panel.requestChanges(note)
              : undefined
          }
          reviewMeta={
            panel.canAccept && panel.review
              ? formatImplementationReviewMeta(panel.review)
              : null
          }
          onOpenSettings={onOpenSettings}
          reviewError={panel.reviewError}
          acceptUnavailableReason={panel.acceptUnavailableReason}
          busyCancel={panel.busyCancel}
          busyReview={panel.busyReview}
        />
        {panel.error ? (
          <ChatCardNotice tone="danger" role="alert">
            {panel.error}
          </ChatCardNotice>
        ) : null}
      </ImplementationShell>
    );
  }

  if (panel.phase === "run" && panel.provider && panel.repo) {
    return (
      <ImplementationShell
        state="running"
        pill={{ tone: "running", label: t("Working") }}
      >
        <ImplementationRunRow
          status="queued"
          provider={panel.provider}
          repoFullName={panel.repo}
        />
      </ImplementationShell>
    );
  }

  if (!panel.accessReady) {
    return null;
  }

  if (!panel.canUse) {
    return (
      <ImplementationShell pill={{ tone: "warning", label: t("No access") }}>
        <ChatImplementNote>
          {t("Implement isn’t enabled for your role.")}
        </ChatImplementNote>
      </ImplementationShell>
    );
  }

  if (panel.isResolving) {
    return (
      <ImplementationShell
        state="preparing"
        pill={{ tone: "neutral", label: t("Checking") }}
      >
        <ChatImplementNote>{panel.title}</ChatImplementNote>
      </ImplementationShell>
    );
  }

  if (panel.phase === "confirming" || panel.phase === "approving") {
    return (
      <ConfirmStrip
        title={panel.title}
        summary={data?.title}
        consequence={panel.consequence}
        repo={panel.repo}
        repoOptions={panel.repoOptions}
        repoRequired
        branch={panel.branch}
        branchOptions={panel.branchOptions}
        branchesLoading={panel.branchesLoading}
        branchesError={panel.branchesError}
        onChangeBranch={panel.setBranch}
        onRetryBranches={panel.retryBranches}
        onRetryConnections={panel.retryConnections}
        provider={panel.provider}
        providerOptions={panel.providerOptions}
        requestedProviderUnavailable={panel.requestedProviderUnavailable}
        primaryLabel={panel.primaryLabel}
        busy={panel.busy}
        fieldsLocked={panel.fieldsLocked}
        fixedContext={panel.fixedContext}
        context={panel.lastRunNote}
        note={panel.proposalNote}
        instructions={panel.followUpPrompt}
        onChangeInstructions={panel.setFollowUpPrompt}
        error={panel.error}
        missing={panel.missing}
        onChangeRepo={panel.setRepo}
        onChangeProvider={panel.setProvider}
        onConfirm={() => void panel.confirm()}
        onCancel={panel.cancelStrip}
        onOpenSettings={onOpenSettings}
      />
    );
  }

  return (
    <ImplementationShell
      state="cancelled"
      pill={{ tone: "neutral", label: t("Cancelled") }}
    >
      {data?.title ? (
        <ChatCardTitle dir="auto">{data.title}</ChatCardTitle>
      ) : null}
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <ChatImplementNote>{t("Cancelled")}</ChatImplementNote>
        {panel.canUse ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-small"
            onClick={panel.openStrip}
          >
            {panel.hasPendingApproval ? t("Approve") : t("Implement")}
          </Button>
        ) : null}
      </div>
      {panel.error ? (
        <ChatCardNotice tone="danger" role="alert">
          {panel.error}
        </ChatCardNotice>
      ) : null}
    </ImplementationShell>
  );
}
