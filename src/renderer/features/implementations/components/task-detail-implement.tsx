import { t } from "@renderer/lib/i18n";
import type { ReactNode } from "react";
import { Button } from "@renderer/components/ui/button";
import type { ExternalTask } from "@shared/types";
import { formatImplementationReviewMeta } from "@shared/lib/implementation";
import { ConfirmStrip } from "./confirm-strip";
import { ImplementationRunRow } from "./implementation-run-row";
import {
  useImplementationPanel,
  type ImplementationPanel,
} from "../hooks/use-implementation-panel";

function ImplementSlotFrame({ children }: { children: ReactNode }) {
  return <div className="-mt-2 min-w-0">{children}</div>;
}

export function useTaskDetailImplementation(task: ExternalTask | undefined) {
  const isExternal =
    task?.providerType?.toUpperCase() === "LINEAR" ||
    task?.providerType?.toUpperCase() === "JIRA";

  return useImplementationPanel({
    taskId: task?.id ?? "",
    taskKey: task?.externalKey,
    enabled: Boolean(task && isExternal),
  });
}

export function TaskDetailImplementToolbarButton({
  panel,
  visible,
}: {
  panel: ImplementationPanel;
  visible: boolean;
}) {
  if (!visible || !panel.accessReady || !panel.canUse || panel.toolbarHidden) {
    return null;
  }

  if (panel.canFollowUp) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="text-muted-foreground"
        onClick={panel.followUpOnPr}
      >
        {t("Follow up")}
      </Button>
    );
  }

  if (!panel.canOfferImplementAgain) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className="text-muted-foreground"
      onClick={panel.openStrip}
    >
      {panel.latestRun ? t("Implement again") : t("Implement")}
    </Button>
  );
}

export function TaskDetailImplementSlot({
  panel,
  visible,
  onOpenSettings,
}: {
  panel: ImplementationPanel;
  visible: boolean;
  onOpenSettings?: () => void;
}) {
  if (!visible) {
    return null;
  }

  if (
    panel.canUse &&
    (panel.phase === "confirming" || panel.phase === "approving")
  ) {
    if (panel.isResolving) {
      return (
        <ImplementSlotFrame>
          <p className="text-pretty text-small font-medium leading-5 text-foreground">
            {panel.title}
          </p>
        </ImplementSlotFrame>
      );
    }

    return (
      <ImplementSlotFrame>
        <ConfirmStrip
          title={panel.title}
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
          onOpenSettings={onOpenSettings ? () => onOpenSettings() : undefined}
        />
      </ImplementSlotFrame>
    );
  }

  if (panel.showRunRow && panel.latestRun) {
    return (
      <ImplementSlotFrame>
        <ImplementationRunRow
          status={panel.latestRun.status}
          provider={panel.latestRun.provider}
          repoFullName={panel.latestRun.repoFullName}
          branch={panel.latestRun.branch}
          prUrl={panel.latestRun.prUrl}
          agentUrl={panel.latestRun.agentUrl}
          error={panel.latestRun.error}
          createdAt={panel.latestRun.createdAt}
          updatedAt={panel.latestRun.updatedAt}
          onOpenPr={
            panel.latestRun.prUrl
              ? () => {
                  void window.collabute.shell.openExternal(
                    panel.latestRun!.prUrl!
                  );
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
            panel.latestRun.status === "failed" && panel.canUse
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
          onOpenSettings={onOpenSettings ? () => onOpenSettings() : undefined}
          reviewError={panel.reviewError}
          acceptUnavailableReason={panel.acceptUnavailableReason}
          busyCancel={panel.busyCancel}
          busyReview={panel.busyReview}
        />
        {panel.error ? (
          <p
            role="alert"
            className="mt-1 text-caption leading-4 text-destructive"
          >
            {panel.error}
          </p>
        ) : null}
      </ImplementSlotFrame>
    );
  }

  return null;
}
