import type { ImplementationPreviewArtifactData } from "@renderer/features/chat/components/types";
import { Button } from "@renderer/components/ui/button";
import { ConfirmStrip } from "@renderer/features/implementations/components/confirm-strip";
import { ImplementationRunRow } from "@renderer/features/implementations/components/implementation-run-row";
import { useImplementationPanel } from "@renderer/features/implementations/hooks/use-implementation-panel";
import { isTerminalImplementationStatus } from "@renderer/features/implementations/hooks/use-implementation-queries";
import { cn } from "@renderer/lib/utils";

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
        "border-t border-border/50 pt-3 text-[12px] leading-4",
        tone === "error" ? "text-destructive" : "text-muted-foreground"
      )}
    >
      {children}
    </p>
  );
}

export function ImplementationPreview({
  data,
  artifactError,
  onOpenSettings,
}: {
  data?: ImplementationPreviewArtifactData | null;
  artifactError?: string | null;
  onOpenSettings?: (target: "github" | "cursor" | "tembo") => void;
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
    return <ChatImplementNote tone="error">{prepareError}</ChatImplementNote>;
  }

  if (!taskId) {
    return (
      <ChatImplementNote>Couldn't prepare implementation.</ChatImplementNote>
    );
  }

  const latestRun = panel.latestRun;
  const showRun =
    latestRun &&
    (panel.showRunRow ||
      panel.phase === "run" ||
      !isTerminalImplementationStatus(latestRun.status));

  if (showRun && latestRun) {
    return (
      <ImplementationRunRow
        status={latestRun.status}
        provider={latestRun.provider}
        repoFullName={latestRun.repoFullName}
        branch={latestRun.branch}
        prUrl={latestRun.prUrl}
        error={latestRun.error}
        onOpenPr={
          latestRun.prUrl
            ? () => {
                void window.collabute.shell.openExternal(latestRun.prUrl!);
              }
            : undefined
        }
        onRetry={
          latestRun.status === "failed" && panel.canUse
            ? panel.retryFailed
            : undefined
        }
      />
    );
  }

  if (panel.phase === "run" && panel.provider && panel.repo) {
    return (
      <ImplementationRunRow
        status="queued"
        provider={panel.provider}
        repoFullName={panel.repo}
      />
    );
  }

  if (!panel.accessReady) {
    return null;
  }

  if (!panel.canUse) {
    return (
      <ChatImplementNote>
        Implement isn't enabled for your role.
      </ChatImplementNote>
    );
  }

  if (panel.isResolving) {
    return <ChatImplementNote>{panel.title}</ChatImplementNote>;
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
        provider={panel.provider}
        providerOptions={panel.providerOptions}
        primaryLabel={panel.primaryLabel}
        busy={panel.busy}
        fieldsLocked={panel.fieldsLocked}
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
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <ChatImplementNote>Cancelled</ChatImplementNote>
      {panel.canUse ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-auto px-0 text-[12px] text-foreground"
          onClick={panel.openStrip}
        >
          {panel.hasPendingApproval ? "Approve" : "Implement"}
        </Button>
      ) : null}
    </div>
  );
}
