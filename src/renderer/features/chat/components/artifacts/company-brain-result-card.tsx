import { t } from "@renderer/lib/i18n";
import { Brain02Icon } from "@hugeicons/core-free-icons";
import { ApprovalCard } from "./approval-card";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

interface CompanyBrainResultCardProps {
  data: Record<string, unknown>;
  onConfirm?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{ success: boolean; error?: string }>;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * Company brain changes: the approval, then the outcome, in one card.
 */
export function CompanyBrainResultCard({
  data,
  onConfirm,
}: CompanyBrainResultCardProps) {
  const state =
    typeof data.confirmationState === "string"
      ? data.confirmationState
      : undefined;
  const result = asRecord(data.confirmationResult);
  const continuation = asRecord(result?.continuation);
  const resultSource = asRecord(result?.source);
  const previewSource = asRecord(data.source) ?? asRecord(data.proposed);
  const sourceTitle =
    typeof resultSource?.title === "string"
      ? resultSource.title
      : typeof previewSource?.title === "string"
        ? previewSource.title
        : undefined;
  const action =
    result?.action === "correct" || result?.action === "remove"
      ? result.action
      : data.action === "correct" || data.action === "remove"
        ? data.action
        : "ingest";
  const pendingId =
    typeof data.pendingId === "string" ? data.pendingId : undefined;
  const header: ActionHeaderInfo = {
    icon: Brain02Icon,
    verb:
      action === "remove"
        ? t("Remove source")
        : action === "correct"
          ? t("Apply correction")
          : t("Add source"),
    target: t("Company brain"),
  };

  if ((state === undefined || state === "pending") && pendingId && onConfirm) {
    return (
      <ApprovalCard
        header={header}
        pendingId={pendingId}
        title={
          action === "remove"
            ? t("Remove source from the company brain?")
            : action === "correct"
              ? t("Apply this company brain correction?")
              : t("Add this source to the company brain?")
        }
        description={sourceTitle}
        approveLabel={header.verb}
        tone={
          action === "remove" || data.destructive === true
            ? "destructive"
            : "default"
        }
        onApprove={() => void onConfirm(pendingId, true)}
        onCancel={() => void onConfirm(pendingId, false)}
      />
    );
  }

  if (state === "executing") {
    return (
      <ActionStateCard
        header={header}
        state="executing"
        title={sourceTitle}
        message={t("Applying company brain change…")}
      />
    );
  }

  const cancelled = state === "cancelled";
  const failed = continuation?.state === "failed";
  const canonicalMessage =
    typeof continuation?.message === "string" &&
    continuation.message.trim().length > 0
      ? continuation.message.trim()
      : undefined;

  const heading = failed
    ? t("Company brain change failed")
    : cancelled
      ? t("Company brain change cancelled")
      : action === "remove"
        ? t("Removed from company brain")
        : action === "correct"
          ? t("Company brain source updated")
          : t("Saved to company brain");
  const detail = canonicalMessage
    ? canonicalMessage
    : cancelled
      ? t("No organization memory was changed.")
      : sourceTitle;

  if (failed) {
    return (
      <ActionStateCard
        header={header}
        state="failed"
        title={heading}
        message={detail ?? t("The change could not be applied.")}
      />
    );
  }

  return (
    <ActionStateCard
      header={header}
      state={cancelled ? "cancelled" : "succeeded"}
      title={sourceTitle && sourceTitle !== detail ? sourceTitle : undefined}
      message={heading}
      detail={detail}
    />
  );
}
