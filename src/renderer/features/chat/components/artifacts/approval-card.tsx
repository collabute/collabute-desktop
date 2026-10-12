import { getAppLanguage, t } from "@renderer/lib/i18n";
import type { ReactNode } from "react";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardDisclosure,
  ChatCardFooter,
  ChatCardNotice,
  ChatCardTitle,
  ConfirmHotkeyHint,
  StatusPill,
} from "@renderer/features/chat/components/chat-card";
import { ActionCardHeader, type ActionHeaderInfo } from "./action-card-states";
import { useConfirmationHotkeys } from "./use-confirmation-hotkeys";

const footerButtonClass = "h-[30px] px-3 text-small";

/**
 * The "needs approval" state every action card shares: who it acts on, what
 * it will do, an optional editor, and Cancel / Approve with Enter / Esc.
 * Spec: collabute-landing plans/chat-redesign/SPEC.md.
 */
export function ApprovalCard({
  header,
  pendingId,
  title,
  description,
  children,
  editor,
  editing = false,
  onToggleEdit,
  error,
  approveLabel,
  cancelLabel = t("Cancel"),
  approveDisabled = false,
  busy = false,
  tone = "default",
  hotkeys = true,
  onApprove,
  onCancel,
}: {
  header: ActionHeaderInfo;
  pendingId?: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  editor?: ReactNode;
  editing?: boolean;
  onToggleEdit?: () => void;
  error?: ReactNode;
  approveLabel: string;
  cancelLabel?: string;
  approveDisabled?: boolean;
  busy?: boolean;
  tone?: "default" | "destructive";
  hotkeys?: boolean;
  onApprove: () => void;
  onCancel: () => void;
}) {
  const hotkeysActive = useConfirmationHotkeys(
    hotkeys && !busy && !approveDisabled,
    onApprove,
    onCancel
  );
  // "to send email" reads well in English; other languages use a generic hint.
  const approveHint =
    getAppLanguage() === "en"
      ? `to ${approveLabel.charAt(0).toLowerCase()}${approveLabel.slice(1)}`
      : t("to approve");

  return (
    <ChatCard
      id={pendingId ? `agent-action-${pendingId}` : undefined}
      data-pending-action="true"
      state={busy ? "running" : "pending"}
    >
      <ActionCardHeader
        header={header}
        status={
          busy ? (
            <StatusPill tone="running">{t("Working")}</StatusPill>
          ) : (
            <StatusPill tone="pending">{t("Needs approval")}</StatusPill>
          )
        }
      />
      <ChatCardBody>
        <ChatCardTitle dir="auto">{title}</ChatCardTitle>
        {description ? (
          <ChatCardDescription dir="auto">{description}</ChatCardDescription>
        ) : null}
        {children}
        {editing ? editor : null}
        {editor && onToggleEdit ? (
          <ChatCardDisclosure open={editing} onToggle={onToggleEdit}>
            {editing ? t("Hide details") : t("Edit details")}
          </ChatCardDisclosure>
        ) : null}
        {error ? (
          <ChatCardNotice tone="danger" role="alert">
            {error}
          </ChatCardNotice>
        ) : null}
      </ChatCardBody>
      <ChatCardFooter
        hint={
          hotkeysActive ? (
            <ConfirmHotkeyHint approveLabel={approveHint} />
          ) : null
        }
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={cn(footerButtonClass, "text-muted-foreground")}
          disabled={busy}
          onClick={onCancel}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tone === "destructive" ? "destructive" : "default"}
          className={footerButtonClass}
          disabled={busy || approveDisabled}
          onClick={onApprove}
        >
          {approveLabel}
        </Button>
      </ChatCardFooter>
    </ChatCard>
  );
}
