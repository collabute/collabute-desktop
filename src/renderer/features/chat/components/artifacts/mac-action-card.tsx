import { t } from "@renderer/lib/i18n";
import { useState } from "react";
import { PREVIEW_MAX, visibleText } from "@shared/visible-text";
import type { MacActionArtifactData } from "@renderer/features/chat/components/types";
import { ApprovalCard } from "./approval-card";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

type ConfirmActionFn = (
  pendingId: string,
  confirmed: boolean
) => Promise<{ success: boolean; error?: string }>;

/**
 * The text a held Mac action would type, paste or run, whole. It came from
 * the screen or the model: shown as plain text, never followed.
 */
export function macActionPreview(data: MacActionArtifactData): string | null {
  const preview = data.preview ?? data.untrustedPreview;
  // Control and Unicode direction characters show as escapes: nothing hidden or reordered.
  return typeof preview === "string" && preview.trim()
    ? visibleText(preview, { cap: PREVIEW_MAX })
    : null;
}

/**
 * A Mac action Flow held for the user's OK in typed chat: what it does and,
 * quoted as plain text, what it would type or run. Approve / Decline go
 * through /api/chat/confirm-action.
 */
export function MacActionCard({
  data,
  onConfirm,
}: {
  data: MacActionArtifactData;
  onConfirm: ConfirmActionFn;
}) {
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<
    "pending" | "executing" | "done" | "cancelled"
  >("pending");
  const state =
    data.confirmationState && data.confirmationState !== "pending"
      ? data.confirmationState
      : local;
  const header: ActionHeaderInfo = { provider: null, verb: t("On your Mac") };
  const title = data.title?.trim() || t("Needs approval");
  const preview = macActionPreview(data);

  const decide = async (confirmed: boolean) => {
    if (!data.pendingId) return;
    setError(null);
    setLocal("executing");
    try {
      const res = await onConfirm(data.pendingId, confirmed);
      if (!res.success) {
        setLocal("pending");
        setError(res.error ?? t("That didn't go through. Try again."));
        return;
      }
      setLocal(confirmed ? "done" : "cancelled");
    } catch {
      setLocal("pending");
      setError(t("That didn't go through. Try again."));
    }
  };

  if (state === "done" || state === "cancelled") {
    return (
      <ActionStateCard
        header={header}
        state={state === "done" ? "succeeded" : "cancelled"}
        title={title}
        message={
          state === "done"
            ? t("Done on your Mac.")
            : t("Nothing was done on your Mac.")
        }
      />
    );
  }

  return (
    <ApprovalCard
      header={header}
      pendingId={data.pendingId}
      title={title}
      error={data.confirmationError ?? error}
      approveLabel={t("Approve")}
      cancelLabel={t("Decline")}
      approveDisabled={state !== "pending" || !data.pendingId}
      busy={state === "executing"}
      onApprove={() => void decide(true)}
      onCancel={() => void decide(false)}
    >
      {preview ? (
        <blockquote
          data-mac-action-preview="true"
          dir="auto"
          className="mt-2.5 max-h-48 overflow-y-auto whitespace-pre-wrap break-words border-l-2 border-chat-border pl-3 font-mono text-small leading-5 text-foreground"
        >
          {`“${preview}”`}
        </blockquote>
      ) : null}
    </ApprovalCard>
  );
}
