import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  CheckmarkCircle01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  BlockerEscalationPrepareResponse,
  ProactiveBlockerSourceMeeting,
  ProactiveProjectTaskContent,
} from "@shared/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  LinearReviewCard,
  LinearReviewHeader,
  PriorityChip,
} from "@renderer/features/chat/components/artifacts/linear-review-primitives";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { useBlockerEscalation } from "@renderer/features/tasks/hooks/use-blocker-escalation";
import { getBlockerEscalationProviderLabel } from "@renderer/features/tasks/lib/blocker-escalation-utils";

export interface BlockerEscalationTarget {
  blockerId: string;
  blockerTitle: string;
  projectId: string;
  provider: ProactiveProjectTaskContent["provider"];
  sourceMeeting?: ProactiveBlockerSourceMeeting;
}

interface BlockerEscalationPanelProps {
  open: boolean;
  target: BlockerEscalationTarget | null;
  onOpenChange: (open: boolean) => void;
  onConnectIntegration?: () => void;
}

type PanelStep = "ticket" | "slack" | "complete";

const normalizePreviewDescription = (description?: string | null) =>
  (description ?? "")
    .replace(/\s+(#{2,6}\s+)/g, "\n\n$1")
    .replace(/\s+(- \[[ xX]\]\s+)/g, "\n$1")
    .trim();

function TicketDescription({ description }: { description?: string | null }) {
  const normalized = normalizePreviewDescription(description);
  if (!normalized) return null;

  return (
    <div className="border-t border-border/60 px-4 py-3">
      <div
        dir="auto"
        className="max-w-none text-xs leading-5 text-muted-foreground"
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h2: ({ children }) => (
              <h2 className="mb-1 mt-3 text-sm font-semibold text-foreground first:mt-0">
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 className="mb-1 mt-3 text-sm font-semibold text-foreground first:mt-0">
                {children}
              </h3>
            ),
            p: ({ children }) => <p className="my-1">{children}</p>,
            strong: ({ children }) => (
              <strong className="font-semibold text-foreground">
                {children}
              </strong>
            ),
            ul: ({ children }) => (
              <ul className="my-1 space-y-0.5 ps-4">{children}</ul>
            ),
            li: ({ children }) => <li className="list-disc">{children}</li>,
          }}
        >
          {normalized}
        </ReactMarkdown>
      </div>
    </div>
  );
}

export function BlockerEscalationPanel({
  open,
  target,
  onOpenChange,
  onConnectIntegration,
}: BlockerEscalationPanelProps) {
  const escalation = useBlockerEscalation();
  const [step, setStep] = useState<PanelStep>("ticket");
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [slackMessage, setSlackMessage] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [completionMessage, setCompletionMessage] = useState("");

  const prepareResponse = escalation.prepareResponse;
  const providerLabel = target
    ? getBlockerEscalationProviderLabel(target.provider)
    : t("ticket");

  useEffect(() => {
    if (!open || !target) return;

    setStep("ticket");
    setIsEditing(false);
    setSlackMessage("");
    setActionError(null);
    setCompletionMessage("");
    escalation.reset();

    void escalation
      .prepare({
        blockerId: target.blockerId,
        projectId: target.projectId,
        provider: target.provider,
      })
      .catch(() => {
        // Error state handled in hook
      });
  }, [open, target?.blockerId, target?.projectId, target?.provider]);

  useEffect(() => {
    if (!prepareResponse) return;
    setEditTitle(prepareResponse.taskPreview.task.title);
    setEditDescription(prepareResponse.taskPreview.task.description ?? "");
  }, [prepareResponse]);

  useEffect(() => {
    if (escalation.slackDraft?.message) {
      setSlackMessage(escalation.slackDraft.message);
    }
  }, [escalation.slackDraft?.message]);

  const meetingContext = useMemo(() => {
    return (
      prepareResponse?.meetingContext ??
      (target?.sourceMeeting
        ? {
            id: target.sourceMeeting.id,
            title: target.sourceMeeting.title,
            dateLabel: target.sourceMeeting.dateLabel,
            snippets: [],
          }
        : undefined)
    );
  }, [prepareResponse?.meetingContext, target?.sourceMeeting]);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      escalation.reset();
      setStep("ticket");
      setIsEditing(false);
      setActionError(null);
      setCompletionMessage("");
    }
    onOpenChange(nextOpen);
  };

  const handleConfirmTicket = async () => {
    if (!prepareResponse) return;
    setActionError(null);

    if (prepareResponse.integrations.taskProvider === "missing") {
      onConnectIntegration?.();
      return;
    }

    if (
      prepareResponse.taskPreview.error ||
      !prepareResponse.taskPreview.pendingId
    ) {
      setActionError(
        prepareResponse.taskPreview.error ?? t("Ticket preview unavailable")
      );
      return;
    }

    if (target?.provider === "linear") {
      try {
        const linearStatus = await window.collabute.linear.getStatus();
        if (!linearStatus.connected) {
          setActionError(
            t(
              "Linear is not connected. Reconnect Linear in Settings > Connectors."
            )
          );
          onConnectIntegration?.();
          return;
        }
        if (!linearStatus.teamId) {
          setActionError(
            t(
              "No default Linear team is selected. Choose a default team in Settings > Connectors."
            )
          );
          onConnectIntegration?.();
          return;
        }
      } catch {
        // Let the ticket creation request surface the API error if status is unavailable.
      }
    }

    try {
      const modifications = isEditing
        ? {
            title: editTitle.trim(),
            description: editDescription.trim(),
          }
        : undefined;
      const { ticket } = await escalation.confirmTicket(modifications);

      if (prepareResponse.integrations.slack === "missing") {
        setCompletionMessage(t("{item} created", { item: providerLabel }));
        setStep("complete");
        return;
      }

      try {
        await escalation.loadSlackDraft(ticket);
        setStep("slack");
      } catch {
        setCompletionMessage(
          t("{item} created. Slack draft could not be prepared.", {
            item: providerLabel,
          })
        );
        setStep("complete");
      }
    } catch (confirmError) {
      setActionError(
        confirmError instanceof Error
          ? confirmError.message
          : t("Failed to create ticket")
      );
    }
  };

  const handleSendSlack = async () => {
    setActionError(null);
    try {
      await escalation.sendSlack(slackMessage);
      setCompletionMessage(
        t("{item} created and Slack message sent", { item: providerLabel })
      );
      setStep("complete");
    } catch (sendError) {
      setActionError(
        sendError instanceof Error
          ? sendError.message
          : t("Failed to send Slack message")
      );
    }
  };

  const handleSkipSlack = () => {
    escalation.skipSlack();
    setCompletionMessage(t("{item} created", { item: providerLabel }));
    setStep("complete");
  };

  const renderCompleteStep = () => {
    const ticket = escalation.createdTicket;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
          <HugeiconsIcon icon={CheckmarkCircle01Icon} size={24} />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {completionMessage}
          </h3>
          {ticket?.key ? (
            <p className="mt-1 text-xs text-muted-foreground">{ticket.key}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {ticket?.url ? (
            <Button
              variant="outline"
              onClick={() =>
                void window.collabute.shell.openExternal(ticket.url!)
              }
            >
              {t("Open ticket")}
            </Button>
          ) : null}
          <Button onClick={() => handleClose(false)}>{t("Done")}</Button>
        </div>
      </div>
    );
  };

  const renderTicketStep = (response: BlockerEscalationPrepareResponse) => {
    const missingTaskProvider =
      response.integrations.taskProvider === "missing";

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <LinearReviewCard className="rounded-lg shadow-none">
          <LinearReviewHeader
            eyebrow={t("Step 1 of 2 · Create {item}", { item: providerLabel })}
            title={
              isEditing ? t("Review and edit") : response.taskPreview.task.title
            }
            trailing={
              !isEditing ? (
                <PriorityChip priority={response.taskPreview.task.priority} />
              ) : null
            }
          />
          {isEditing ? null : (
            <TicketDescription
              description={response.taskPreview.task.description}
            />
          )}
          <div className="space-y-3 px-4 py-4">
            {isEditing ? (
              <>
                <Input
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  placeholder={t("Ticket title")}
                />
                <Textarea
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  rows={6}
                  placeholder={t("Ticket description")}
                />
              </>
            ) : null}

            {meetingContext ? (
              <div className="border-t border-border/60 pt-3">
                <div className="flex items-center gap-2 text-caption font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  <HugeiconsIcon icon={Calendar01Icon} size={12} />
                  {t("Meeting context")}
                </div>
                <p
                  dir="auto"
                  className="mt-1 text-sm font-semibold text-foreground"
                >
                  {meetingContext.title}
                  {meetingContext.dateLabel
                    ? ` · ${meetingContext.dateLabel}`
                    : ""}
                </p>
                {meetingContext.snippets.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
                    {meetingContext.snippets.map((snippet: string) => (
                      <li key={snippet} dir="auto" className="line-clamp-2">
                        {snippet}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {missingTaskProvider ? (
              <p className="text-xs text-muted-foreground">
                {t("Connect {provider} to create a ticket from this blocker.", {
                  provider: target?.provider === "jira" ? "Jira" : "Linear",
                })}
              </p>
            ) : null}

            {response.taskPreview.error ? (
              <p className="text-xs text-destructive">
                {response.taskPreview.error}
              </p>
            ) : null}
          </div>
        </LinearReviewCard>

        <div className="space-y-2 border-t border-border/60 pt-4">
          {!missingTaskProvider ? (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setIsEditing((current) => !current)}
            >
              {isEditing ? t("Hide editor") : t("Edit fields")}
            </button>
          ) : null}
          <Button
            className="w-full"
            disabled={escalation.isConfirming || escalation.isPreparing}
            onClick={() => {
              void handleConfirmTicket();
            }}
          >
            {missingTaskProvider
              ? t("Connect {provider}", {
                  provider: target?.provider === "jira" ? "Jira" : "Linear",
                })
              : escalation.isConfirming
                ? t("Creating…")
                : t("Create {item}", { item: providerLabel.toLowerCase() })}
          </Button>
        </div>
      </div>
    );
  };

  const renderSlackStep = () => {
    const ticket = escalation.createdTicket;
    const draft = escalation.slackDraft;

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {ticket ? (
          <div className="rounded-xl border border-[var(--tone-mint)]/30 bg-[var(--tone-mint)]/10 px-3 py-2.5 text-sm text-[var(--tone-mint)]">
            <div className="flex items-center gap-2 font-medium">
              <HugeiconsIcon icon={CheckmarkCircle01Icon} size={16} />
              {t("{item} created", { item: ticket.key })}
            </div>
            {ticket.url ? (
              <button
                type="button"
                className="mt-1 text-xs underline underline-offset-2"
                onClick={() =>
                  void window.collabute.shell.openExternal(ticket.url!)
                }
              >
                {t("Open ticket")}
              </button>
            ) : null}
          </div>
        ) : null}

        <div>
          <p className="text-caption font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t("Step 2 of 2 · Notify team on Slack")}
          </p>
          <h3 className="mt-1 text-sm font-semibold text-foreground">
            {t("Review Slack message")}
          </h3>
          {draft ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("To")}{" "}
              <bdi className="font-medium text-foreground">
                {draft.recipientType === "channel"
                  ? `#${draft.recipientName}`
                  : draft.recipientName}
              </bdi>
            </p>
          ) : null}
        </div>

        <Textarea
          value={slackMessage}
          onChange={(event) => setSlackMessage(event.target.value)}
          rows={8}
          disabled={escalation.isLoadingSlackDraft}
          placeholder={t("Draft Slack message")}
        />

        {draft?.whySuggested ? (
          <p dir="auto" className="text-xs text-muted-foreground">
            {draft.whySuggested}
          </p>
        ) : null}

        <div className="mt-auto space-y-2 border-t border-border/60 pt-4">
          <Button
            className="w-full"
            disabled={
              escalation.isSendingSlack ||
              escalation.isLoadingSlackDraft ||
              !slackMessage.trim()
            }
            onClick={() => {
              void handleSendSlack();
            }}
          >
            {escalation.isSendingSlack ? t("Sending…") : t("Send to Slack")}
          </Button>
          <Button variant="ghost" className="w-full" onClick={handleSkipSlack}>
            {t("Skip for now")}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={cn(
          "fixed inset-y-0 right-0 left-auto rtl:right-auto rtl:left-0 top-0 h-full w-[480px] max-w-[90vw] translate-x-0 translate-y-0 rounded-none border-s border-border p-0 shadow-xl",
          "flex max-h-full flex-col"
        )}
      >
        <DialogHeader className="border-b border-border/60 px-5 py-4 text-start">
          <DialogTitle>{t("Escalate blocker")}</DialogTitle>
          <DialogDescription dir="auto">
            {target?.blockerTitle ?? t("Create a ticket and notify the team.")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4">
          {actionError ? (
            <InlineNotice tone="error" className="mb-4">
              {actionError}
            </InlineNotice>
          ) : null}
          {escalation.isPreparing ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <SpinnerGapIcon className="h-6 w-6 animate-spin" />
              {t("Preparing ticket draft…")}
            </div>
          ) : escalation.error && !prepareResponse ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {escalation.error}
            </div>
          ) : step === "ticket" && prepareResponse ? (
            renderTicketStep(prepareResponse)
          ) : step === "slack" ? (
            renderSlackStep()
          ) : step === "complete" ? (
            renderCompleteStep()
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
