import { t } from "@renderer/lib/i18n";
import { useState } from "react";
import type { ConnectorActionPreviewArtifactData } from "@renderer/features/chat/components/types";
import {
  connectorActionLabel,
  connectorArgumentRows,
  connectorProviderName,
  connectorTitleArgument,
} from "@renderer/features/chat/lib/connector-action-display";
import { TaskExecutionProgress } from "./task-execution-progress";
import { ApprovalCard } from "./approval-card";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";
import { ChatCardLink } from "@renderer/features/chat/components/chat-card";

type ConfirmActionFn = (
  pendingId: string,
  confirmed: boolean,
  modifications?: Record<string, unknown>
) => Promise<{
  success: boolean;
  result?: Record<string, unknown>;
  error?: string;
}>;

interface ConnectorActionPreviewCardProps {
  data: ConnectorActionPreviewArtifactData;
  onConfirm: ConfirmActionFn;
}

/**
 * Confirm / Cancel through the shared confirm-action path. Never sends
 * modifications: the server runs the previewed arguments as they are.
 */
export function createConnectorActionHandlers({
  pendingId,
  providerName,
  onConfirm,
  setError,
}: {
  pendingId: string | undefined;
  providerName: string;
  onConfirm: ConfirmActionFn;
  setError: (message: string | null) => void;
}) {
  return {
    handleConfirm: async () => {
      if (!pendingId) return;
      setError(null);
      try {
        const res = await onConfirm(pendingId, true);
        if (!res.success) {
          setError(
            res.error ??
              t("Couldn't finish this in {provider}.", {
                provider: providerName,
              })
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : t("Unknown error"));
      }
    },
    handleCancel: async () => {
      if (!pendingId) return;
      try {
        await onConfirm(pendingId, false);
      } catch {
        setError(t("Couldn't cancel. Try again."));
      }
    },
  };
}

function resultError(result: Record<string, unknown> | null): string | null {
  if (!result) return null;
  if (typeof result.error === "string" && result.error.trim()) {
    return result.error.trim();
  }
  return result.success === false ? t("That didn't go through. Try again.") : null;
}

/** Title of the meeting action item the confirm also marks as filed, if any. */
export function linkedActionItemTitle(
  data: Pick<ConnectorActionPreviewArtifactData, "linkedActionItem">
): string | null {
  const title = data.linkedActionItem?.title;
  return typeof title === "string" && title.trim() ? title.trim() : null;
}

function resultUrl(result: Record<string, unknown> | null): string | null {
  const url = result?.url;
  return typeof url === "string" && url.startsWith("https://") ? url : null;
}

/**
 * Approval for a write through the user's connector (Linear today): which
 * app, what it will do, and the exact arguments it runs with. There are no
 * edit fields; the server runs the previewed arguments as they are.
 */
export function ConnectorActionPreviewCard({
  data,
  onConfirm,
}: ConnectorActionPreviewCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const providerName = connectorProviderName(data);
  const actionLabel = connectorActionLabel(data.toolName);
  const header: ActionHeaderInfo = {
    provider: data.provider,
    verb: actionLabel,
    target: providerName,
  };
  const titleArgument = connectorTitleArgument(data.arguments);
  const title = titleArgument?.value ?? actionLabel;
  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;

  const { handleConfirm, handleCancel } = createConnectorActionHandlers({
    pendingId: data.pendingId,
    providerName,
    onConfirm,
    setError: setLocalError,
  });

  if (data.error) {
    return (
      <ActionStateCard
        header={header}
        state="failed"
        title={title}
        message={data.error}
      />
    );
  }

  if (state === "executing") {
    return (
      <TaskExecutionProgress
        header={header}
        title={title}
        message={t("Working in {provider}…", { provider: providerName })}
      />
    );
  }

  if (state === "done") {
    const failure = resultError(result);
    if (failure) {
      return (
        <ActionStateCard
          header={header}
          state="failed"
          title={title}
          message={failure}
        />
      );
    }
    const url = resultUrl(result);
    return (
      <ActionStateCard
        header={header}
        state="succeeded"
        title={title}
        message={t("Done in {provider}.", { provider: providerName })}
        actions={
          url ? (
            <ChatCardLink href={url}>
              {t("Open in {provider}", { provider: providerName })}
            </ChatCardLink>
          ) : null
        }
      />
    );
  }

  if (state === "cancelled") {
    return (
      <ActionStateCard
        header={header}
        state="cancelled"
        title={title}
        message={t("Nothing was changed in {provider}.", {
          provider: providerName,
        })}
      />
    );
  }

  const rows = connectorArgumentRows(
    data.arguments,
    data.provider,
    new Set(titleArgument ? [titleArgument.name] : [])
  );
  const linkedTitle = linkedActionItemTitle(data);

  return (
    <ApprovalCard
      header={header}
      pendingId={data.pendingId}
      title={title}
      description={data.title?.trim() || undefined}
      error={error}
      approveLabel={t("Confirm")}
      approveDisabled={state !== "pending"}
      busy={state !== "pending"}
      onApprove={() => void handleConfirm()}
      onCancel={() => void handleCancel()}
    >
      {rows.length > 0 ? (
        <dl
          data-connector-arguments="true"
          className="mt-2.5 grid grid-cols-[minmax(4.5rem,auto)_1fr] gap-x-3 gap-y-1 text-small leading-5"
        >
          {rows.map((row) => (
            <div key={row.name} className="contents">
              <dt dir="auto" className="text-chat-faint">
                {row.label}
              </dt>
              <dd
                dir="auto"
                className={
                  row.long
                    ? "max-h-40 min-w-0 overflow-y-auto whitespace-pre-wrap break-words text-foreground"
                    : "min-w-0 break-words text-foreground"
                }
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {linkedTitle ? (
        <p dir="auto" className="mt-2 text-small leading-5 text-chat-faint">
          {t("Also marks the meeting action item “{title}” as filed.", {
            title: linkedTitle,
          })}
        </p>
      ) : null}
    </ApprovalCard>
  );
}
