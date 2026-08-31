import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { EmailPreviewArtifactData, ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import { connectPromptFromProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { cn } from "@renderer/lib/utils";
import { TaskExecutionProgress } from "./task-execution-progress";
import { EmailSuccessCard } from "./email-success-card";
import { EmailErrorCard } from "./email-error-card";
import { EmailCancelledCard } from "./email-cancelled-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { useConfirmationHotkeys } from "./use-confirmation-hotkeys";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";

interface EmailPreviewCardProps {
  data: EmailPreviewArtifactData;
  autoSubmitNonce?: number;
  autoCancelNonce?: number;
  embeddedInTray?: boolean;
  onStateChange?: (
    state: "pending" | "executing" | "done" | "cancelled" | "failed"
  ) => void;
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
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  embeddedInTray = false,
  onStateChange,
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
        setLocalError(res.error ?? "Failed to send email");
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    try {
      await onConfirm(data.pendingId, false);
    } catch {
      setLocalError("Failed to cancel email action");
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  const handleCancelRef = useRef(handleCancel);
  handleConfirmRef.current = handleConfirm;
  handleCancelRef.current = handleCancel;
  useEffect(() => {
    onStateChange?.(state);
  }, [onStateChange, state]);

  useEffect(() => {
    if (!autoSubmitNonce || state !== "pending") return;
    void handleConfirmRef.current();
  }, [autoSubmitNonce, state]);

  useEffect(() => {
    if (!autoCancelNonce || state !== "pending") return;
    void handleCancelRef.current();
  }, [autoCancelNonce, state]);

  useConfirmationHotkeys(
    state === "pending",
    () => {
      if (!editTo.trim() || !editSubject.trim() || !editBody.trim()) return;
      handleConfirmRef.current();
    },
    () => handleCancelRef.current()
  );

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
    return <TaskExecutionProgress message="Sending email..." />;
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
    return <EmailCancelledCard />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="space-y-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                To
              </label>
              <Input
                value={editTo}
                onChange={(e) => setEditTo(e.target.value)}
                placeholder="email@example.com, other@example.com"
                className="h-7"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Subject
              </label>
              <Input
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                placeholder="Email subject"
                className="h-7"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Body
              </label>
              <textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                placeholder="Email body..."
                rows={4}
                className={cn(
                  "w-full px-2.5 py-1.5 text-xs rounded-[var(--radius)] border border-border bg-transparent",
                  "focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground resize-none"
                )}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                CC (optional)
              </label>
              <Input
                value={editCc}
                onChange={(e) => setEditCc(e.target.value)}
                placeholder="cc@example.com"
                className="h-7"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                BCC (optional)
              </label>
              <Input
                value={editBcc}
                onChange={(e) => setEditBcc(e.target.value)}
                placeholder="bcc@example.com"
                className="h-7"
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          {!embeddedInTray ? (
            <div className="flex gap-2 pt-1">
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={
                state !== "pending" ||
                !editTo.trim() ||
                !editSubject.trim() ||
                !editBody.trim()
              }
              className="flex-1"
            >
              <HugeiconsIcon icon={CheckmarkCircle01Icon} />
              Send
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              disabled={state !== "pending"}
              className="flex-1"
            >
              <HugeiconsIcon icon={Cancel01Icon} />
              Cancel
            </Button>
          </div>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}
