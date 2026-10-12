import { t } from "@renderer/lib/i18n";
import { useState, useRef } from "react";
import type {
  EmailPreviewArtifactData,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import { connectPromptFromProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { TaskExecutionProgress } from "./task-execution-progress";
import { EMAIL_HEADER, EmailSuccessCard } from "./email-success-card";
import { EmailErrorCard } from "./email-error-card";
import { EmailCancelledCard } from "./email-cancelled-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { ApprovalCard } from "./approval-card";
import {
  ChatField,
  ChatFieldGrid,
  chatInputClass,
  chatTextareaClass,
} from "@renderer/features/chat/components/chat-card";
import { Input } from "@renderer/components/ui/input";

interface EmailPreviewCardProps {
  data: EmailPreviewArtifactData;
  onConfirm: (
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
    options?: { projectId?: string }
  ) => Promise<void> | void;
  onSkipConnect?: (data: ConnectPromptArtifactData) => Promise<void> | void;
}

export function EmailPreviewCard({
  data,
  onConfirm,
  onConnectIntegration,
  onSkipConnect,
}: EmailPreviewCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const email = data.email;
  const [editTo, setEditTo] = useState(email?.to?.join(", ") ?? "");
  const [editSubject, setEditSubject] = useState(email?.subject ?? "");
  const [editBody, setEditBody] = useState(email?.body ?? "");
  const [editCc, setEditCc] = useState(email?.cc?.join(", ") ?? "");
  const [editBcc, setEditBcc] = useState(email?.bcc?.join(", ") ?? "");
  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;

  const parseEmails = (s: string): string[] =>
    s
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter(Boolean);

  const handleConfirm = async () => {
    if (!data.pendingId) return;
    setLocalError(null);
    try {
      const toList = parseEmails(editTo);
      const ccList = parseEmails(editCc);
      const bccList = parseEmails(editBcc);

      const modifications: Record<string, unknown> = {
        to: toList,
        subject: editSubject,
        body: editBody,
        cc: ccList.length > 0 ? ccList : undefined,
        bcc: bccList.length > 0 ? bccList : undefined,
      };

      const res = await onConfirm(data.pendingId, true, modifications);
      if (!res.success) {
        setLocalError(res.error ?? t("Failed to send email"));
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("Unknown error"));
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    try {
      await onConfirm(data.pendingId, false);
    } catch {
      setLocalError(t("Failed to cancel email action"));
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  const handleCancelRef = useRef(handleCancel);
  handleConfirmRef.current = handleConfirm;
  handleCancelRef.current = handleCancel;

  const [editing, setEditing] = useState(false);

  if (data.error) {
    return <EmailErrorCard message={data.error} />;
  }

  if (data.notConnected) {
    const connectData = connectPromptFromProvider(
      "gmail",
      "Gmail",
      (data as unknown as { message?: string }).message ??
        "I can help with that, but Gmail isn't connected yet. Connect it and I'll continue."
    );
    return (
      <ConnectPromptCard
        integrationType="gmail"
        integrationName="Gmail"
        toolName="prepareCreateEmail"
        hasPrecedingText={false}
        message={connectData.message}
        onConnect={
          onConnectIntegration
            ? (options) => onConnectIntegration("gmail", connectData, options)
            : undefined
        }
        onSkip={onSkipConnect ? () => onSkipConnect(connectData) : undefined}
      />
    );
  }

  if (state === "executing") {
    return (
      <TaskExecutionProgress
        header={EMAIL_HEADER}
        title={editSubject || undefined}
        message={t("Sending email…")}
      />
    );
  }

  if (state === "done") {
    const sentEmail = result?.email as
      | { subject?: string; to?: string[] }
      | undefined;
    return (
      <EmailSuccessCard
        subject={sentEmail?.subject ?? editSubject}
        to={Array.isArray(sentEmail?.to) ? sentEmail.to : parseEmails(editTo)}
      />
    );
  }

  if (state === "cancelled") {
    return <EmailCancelledCard title={editSubject || undefined} />;
  }

  const recipients = parseEmails(editTo);

  return (
    <ApprovalCard
      header={EMAIL_HEADER}
      pendingId={data.pendingId}
      title={editSubject.trim() || t("No subject")}
      description={
        recipients.length > 0
          ? recipients.length > 3
            ? t("To {recipients} +{count}", {
                recipients: recipients.slice(0, 3).join(", "),
                count: recipients.length - 3,
              })
            : t("To {recipients}", { recipients: recipients.join(", ") })
          : t("Add at least one recipient")
      }
      editing={editing}
      onToggleEdit={() => setEditing((current) => !current)}
      error={error}
      approveLabel={t("Send email")}
      approveDisabled={
        state !== "pending" ||
        !editTo.trim() ||
        !editSubject.trim() ||
        !editBody.trim()
      }
      busy={state !== "pending"}
      onApprove={() => void handleConfirm()}
      onCancel={() => void handleCancel()}
      editor={
        <ChatFieldGrid>
          <ChatField label={t("To")} full>
            <Input
              value={editTo}
              onChange={(e) => setEditTo(e.target.value)}
              placeholder="email@example.com, other@example.com"
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("Subject")} full>
            <Input
              value={editSubject}
              onChange={(e) => setEditSubject(e.target.value)}
              placeholder={t("Email subject")}
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label={t("Body")} full>
            <textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              placeholder={t("Email body…")}
              rows={5}
              className={chatTextareaClass}
            />
          </ChatField>
          <ChatField label="CC">
            <Input
              value={editCc}
              onChange={(e) => setEditCc(e.target.value)}
              placeholder="cc@example.com"
              className={chatInputClass}
            />
          </ChatField>
          <ChatField label="BCC">
            <Input
              value={editBcc}
              onChange={(e) => setEditBcc(e.target.value)}
              placeholder="bcc@example.com"
              className={chatInputClass}
            />
          </ChatField>
        </ChatFieldGrid>
      }
    >
      {!editing && editBody.trim() ? (
        <p
          dir="auto"
          className="mt-2 line-clamp-4 whitespace-pre-line text-small leading-5 text-muted-foreground"
        >
          {editBody.trim()}
        </p>
      ) : null}
    </ApprovalCard>
  );
}
