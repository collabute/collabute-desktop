import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import type { EmailPreviewArtifactData } from "../types";
import { cn } from "../../../lib/utils";
import { TaskExecutionProgress } from "./task-execution-progress";
import { EmailSuccessCard } from "./email-success-card";
import { EmailErrorCard } from "./email-error-card";
import { EmailCancelledCard } from "./email-cancelled-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { Card, CardContent } from "../../ui/card";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";

interface EmailPreviewCardProps {
  data: EmailPreviewArtifactData;
  autoSubmitNonce?: number;
  autoCancelNonce?: number;
  onStateChange?: (state: "pending" | "executing" | "done" | "cancelled") => void;
  onConfirm: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (integrationType: string) => void;
}

export function EmailPreviewCard({
  data,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  onStateChange,
  onConfirm,
  onConnectIntegration,
}: EmailPreviewCardProps) {
  const [state, setState] = useState<
    "pending" | "executing" | "done" | "cancelled"
  >("pending");
  const [error, setError] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<{
    subject: string;
    to: string[];
  } | null>(null);

  const email = data.email;
  const [editTo, setEditTo] = useState(email?.to?.join(", ") ?? "");
  const [editSubject, setEditSubject] = useState(email?.subject ?? "");
  const [editBody, setEditBody] = useState(email?.body ?? "");
  const [editCc, setEditCc] = useState(email?.cc?.join(", ") ?? "");
  const [editBcc, setEditBcc] = useState(email?.bcc?.join(", ") ?? "");

  const parseEmails = (s: string): string[] =>
    s
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter(Boolean);

  const handleConfirm = async () => {
    if (!data.pendingId) return;
    setState("executing");
    setError(null);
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
      if (res.success && res.result) {
        const r = res.result as Record<string, unknown>;
        if (r.type === "task_cancelled" || r.type === "calendar_cancelled") {
          setState("cancelled");
        } else if (
          r.type === "email_executed" &&
          (r.error as string | undefined)
        ) {
          setError((r.error as string) ?? "Failed");
          setState("pending");
        } else {
          setSentEmail({ subject: editSubject, to: toList });
          setState("done");
        }
      } else {
        setError(res.error ?? "Failed to send email");
        setState("pending");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setState("pending");
    }
  };

  const handleCancel = async () => {
    if (!data.pendingId) return;
    setState("executing");
    try {
      await onConfirm(data.pendingId, false);
      setState("cancelled");
    } catch {
      setState("pending");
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

  useEffect(() => {
    if (state !== "pending") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !(e.target as HTMLElement).closest("textarea")) {
        e.preventDefault();
        if (!editTo.trim() || !editSubject.trim() || !editBody.trim()) return;
        handleConfirmRef.current();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleCancelRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, editTo, editSubject, editBody]);

  if (data.error) {
    return <EmailErrorCard message={data.error} />;
  }

  if (data.notConnected) {
    return (
      <ConnectPromptCard
        integrationType="gmail"
        integrationName="Gmail"
        message={
          (data as unknown as { message?: string }).message ??
          "You don't have Gmail connected yet."
        }
        onConnect={
          onConnectIntegration ? () => onConnectIntegration("gmail") : undefined
        }
      />
    );
  }

  if (state === "executing") {
    return <TaskExecutionProgress message="Sending email..." />;
  }

  if (state === "done" && sentEmail) {
    return <EmailSuccessCard subject={sentEmail.subject} to={sentEmail.to} />;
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

          <div className="flex gap-2 pt-1">
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={
                !editTo.trim() || !editSubject.trim() || !editBody.trim()
              }
              className="flex-1"
            >
              <CheckIcon />
              Send
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              className="flex-1"
            >
              <XIcon />
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
