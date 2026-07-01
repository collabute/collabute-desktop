import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  AlertCircleIcon,
  BubbleChatQuestionIcon,
  CheckmarkCircle01Icon,
  CustomerSupportIcon,
  LinerIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import { HELP_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  fetchPostHogSupportMessages,
  fetchPostHogSupportTickets,
  getDistinctId,
  getSessionId,
  getSessionReplayUrl,
  sendPostHogSupportMessage,
  type PostHogSupportMessage,
  type PostHogSupportTicket,
  type PostHogSupportResult,
} from "@renderer/lib/posthog";
import { cn } from "@renderer/lib/utils";
import type { AuthUser } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { Switch } from "@renderer/components/ui/switch";
import { Textarea } from "@renderer/components/ui/textarea";

type SupportTopic = "bug" | "question" | "billing" | "feature";
type SupportSubmitState = "idle" | "submitting" | "submitted" | "error";
type SupportView = "request" | "chat";
type SupportChatState = "idle" | "loading" | "ready" | "sending" | "error";

const SUPPORT_TOPICS: Array<{
  id: SupportTopic;
  label: string;
  description: string;
}> = [
  {
    id: "bug",
    label: "Bug",
    description: "Something is not working",
  },
  {
    id: "question",
    label: "Question",
    description: "Product or workflow help",
  },
  {
    id: "billing",
    label: "Billing",
    description: "Plan, invoice, or seats",
  },
  {
    id: "feature",
    label: "Request",
    description: "Suggest an improvement",
  },
];

const SUPPORT_ERROR_COPY: Record<
  Extract<PostHogSupportResult, { ok: false }>["reason"],
  string
> = {
  not_initialized:
    "PostHog is not configured for this build, so support chat cannot start here.",
  not_available:
    "PostHog Support is not enabled for Collabute yet. Enable Support and the in-app widget in PostHog, then try again.",
  send_failed:
    "We could not submit this request to PostHog Support. Please try again.",
};

interface PostHogSupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AuthUser | null;
  surface: string;
}

function getBrowserPlatform(): string {
  return window.navigator.platform || "Unknown";
}

function getBrowserUserAgent(): string {
  return window.navigator.userAgent || "Unknown";
}

function formatDiagnosticLine(label: string, value: string | null | undefined) {
  return `- ${label}: ${value?.trim() || "Unknown"}`;
}

function formatSupportMessageTime(createdAt: string) {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function buildSupportMessage({
  appVersion,
  includeDiagnostics,
  message,
  surface,
  topic,
  user,
}: {
  appVersion: string | null;
  includeDiagnostics: boolean;
  message: string;
  surface: string;
  topic: (typeof SUPPORT_TOPICS)[number];
  user: AuthUser | null;
}) {
  const trimmedMessage = message.trim();
  const lines = [
    `Support topic: ${topic.label}`,
    "",
    trimmedMessage,
  ];

  if (!includeDiagnostics) {
    return lines.join("\n");
  }

  const replayUrl = getSessionReplayUrl(true, 30);

  return [
    ...lines,
    "",
    "Diagnostics",
    formatDiagnosticLine("User ID", user?.id),
    formatDiagnosticLine("Email", user?.email),
    formatDiagnosticLine("Name", user?.name),
    formatDiagnosticLine("Organization ID", user?.organizationId),
    formatDiagnosticLine("Organization", user?.organizationName),
    formatDiagnosticLine("App surface", surface),
    formatDiagnosticLine("App version", appVersion),
    formatDiagnosticLine("PostHog session ID", getSessionId()),
    formatDiagnosticLine("PostHog distinct ID", getDistinctId()),
    formatDiagnosticLine("Session replay", replayUrl),
    formatDiagnosticLine("Platform", getBrowserPlatform()),
    formatDiagnosticLine("User agent", getBrowserUserAgent()),
  ].join("\n");
}

export function PostHogSupportDialog({
  open,
  onOpenChange,
  surface,
  user,
}: PostHogSupportDialogProps) {
  const [topicId, setTopicId] = useState<SupportTopic>("bug");
  const [message, setMessage] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitState, setSubmitState] =
    useState<SupportSubmitState>("idle");
  const [view, setView] = useState<SupportView>("request");
  const [chatState, setChatState] = useState<SupportChatState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chatErrorMessage, setChatErrorMessage] = useState<string | null>(
    null
  );
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<PostHogSupportTicket[]>([]);
  const [chatMessages, setChatMessages] = useState<PostHogSupportMessage[]>(
    []
  );
  const [chatMessage, setChatMessage] = useState("");
  const [appVersion, setAppVersion] = useState<string | null>(null);

  const selectedTopic = useMemo(
    () =>
      SUPPORT_TOPICS.find((topic) => topic.id === topicId) ??
      SUPPORT_TOPICS[0],
    [topicId]
  );
  const canSubmit = message.trim().length >= 8 && submitState !== "submitting";
  const canSendChatMessage =
    chatMessage.trim().length > 0 &&
    chatState !== "loading" &&
    chatState !== "sending";
  const followUpCopy = user?.email
    ? `Use View support chat below to view replies or add updates. We'll also use ${user.email} for follow-up if needed.`
    : "Use View support chat below to view replies or add updates.";

  useEffect(() => {
    if (!open) {
      return;
    }

    let isMounted = true;
    window.collabute.app
      .getVersion()
      .then((version) => {
        if (isMounted) {
          setAppVersion(version);
        }
      })
      .catch(() => {
        if (isMounted) {
          setAppVersion(null);
        }
      });

    trackEvent(HELP_EVENTS.HELP_OPENED, {
      feature: "support",
      surface,
    });

    return () => {
      isMounted = false;
    };
  }, [open, surface]);

  useEffect(() => {
    if (open) {
      return;
    }

    setSubmitState("idle");
    setView("request");
    setChatState("idle");
    setErrorMessage(null);
    setChatErrorMessage(null);
    setTicketId(null);
    setActiveTicketId(null);
    setTickets([]);
    setChatMessages([]);
    setChatMessage("");
  }, [open]);

  const handleSubmit = async () => {
    if (!canSubmit) {
      return;
    }

    setSubmitState("submitting");
    setErrorMessage(null);

    const supportMessage = buildSupportMessage({
      appVersion,
      includeDiagnostics,
      message,
      surface,
      topic: selectedTopic,
      user,
    });

    const result = await sendPostHogSupportMessage(supportMessage, {
      email: user?.email,
      name: user?.name ?? undefined,
    });

    if (!result.ok) {
      setSubmitState("error");
      setErrorMessage(SUPPORT_ERROR_COPY[result.reason]);
      return;
    }

    const eventName =
      topicId === "bug"
        ? HELP_EVENTS.HELP_REPORTED_BUG
        : topicId === "feature"
          ? HELP_EVENTS.HELP_REQUESTED_FEATURE
          : HELP_EVENTS.HELP_CONTACT_SUPPORT;

    trackEvent(eventName, {
      feature: "support",
      includeDiagnostics,
      surface,
      supportTopic: topicId,
      ticketId: result.ticketId ?? undefined,
    });

    setSubmitState("submitted");
    setTicketId(result.ticketId);
    setActiveTicketId(result.ticketId);
    setMessage("");
  };

  const handleMessageChange = (
    event: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    if (submitState === "submitted") {
      setSubmitState("idle");
      setTicketId(null);
    }

    setMessage(event.target.value);
  };

  const loadSupportChat = async (preferredTicketId?: string | null) => {
    setView("chat");
    setChatState("loading");
    setChatErrorMessage(null);

    const ticketsResult = await fetchPostHogSupportTickets();
    if (!ticketsResult.ok) {
      setChatState("error");
      setChatErrorMessage(
        "We could not load your support conversations. Please try again."
      );
      return;
    }

    setTickets(ticketsResult.tickets);

    const nextTicketId = preferredTicketId ?? ticketsResult.tickets[0]?.id;
    setActiveTicketId(nextTicketId ?? null);

    if (!nextTicketId) {
      setChatMessages([]);
      setChatState("ready");
      return;
    }

    const messagesResult = await fetchPostHogSupportMessages(nextTicketId);
    if (!messagesResult.ok) {
      setChatState("error");
      setChatErrorMessage(
        "We could not load this support conversation. Please try again."
      );
      return;
    }

    setChatMessages(messagesResult.messages);
    setChatState("ready");
  };

  const handleOpenChat = async () => {
    await loadSupportChat(activeTicketId ?? ticketId);

    trackEvent(HELP_EVENTS.HELP_CONTACT_SUPPORT, {
      feature: "support",
      surface,
      trigger: "open_chat",
      ticketId: activeTicketId ?? ticketId ?? undefined,
    });
  };

  const handleSendChatMessage = async () => {
    if (!canSendChatMessage) {
      return;
    }

    setChatState("sending");
    setChatErrorMessage(null);

    const result = await sendPostHogSupportMessage(
      chatMessage,
      {
        email: user?.email,
        name: user?.name ?? undefined,
      },
      { newTicket: !activeTicketId }
    );

    if (!result.ok) {
      setChatState("error");
      setChatErrorMessage(SUPPORT_ERROR_COPY[result.reason]);
      return;
    }

    const nextTicketId = result.ticketId ?? activeTicketId;
    setChatMessage("");
    setActiveTicketId(nextTicketId);
    setTicketId(nextTicketId);

    if (nextTicketId) {
      await loadSupportChat(nextTicketId);
    } else {
      setChatState("ready");
    }
  };

  const renderSupportChat = () => (
    <div className="space-y-4 px-5 py-4">
      {chatErrorMessage && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-destructive">
          <HugeiconsIcon
            icon={AlertCircleIcon}
            className="mt-0.5 h-4 w-4"
          />
          <p className="text-[13px] leading-5">{chatErrorMessage}</p>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-foreground">
            Support chat
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            View replies and add updates to your support conversation.
          </p>
        </div>
        {tickets.length > 1 && (
          <select
            value={activeTicketId ?? ""}
            onChange={(event) => loadSupportChat(event.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2 text-[12px]"
            disabled={chatState === "loading" || chatState === "sending"}
            aria-label="Support conversation"
          >
            {tickets.map((ticket, index) => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.lastMessage || `Conversation ${index + 1}`}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex h-[300px] flex-col gap-3 overflow-y-auto rounded-lg border border-border/80 bg-muted/15 p-3">
        {chatState === "loading" ? (
          <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">
            Loading support chat...
          </div>
        ) : chatMessages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-[13px] leading-5 text-muted-foreground">
            No messages yet. Send an update below to start a support chat.
          </div>
        ) : (
          chatMessages.map((supportMessage) => {
            const isCustomer = supportMessage.authorType === "customer";

            return (
              <div
                key={supportMessage.id}
                className={cn(
                  "flex",
                  isCustomer ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[82%] rounded-lg border px-3 py-2 text-[13px] leading-5",
                    isCustomer
                      ? "border-primary/20 bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground"
                  )}
                >
                  {!isCustomer && (
                    <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                      {supportMessage.authorName || "Collabute support"}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap">
                    {supportMessage.content}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-[11px]",
                      isCustomer
                        ? "text-primary-foreground/70"
                        : "text-muted-foreground"
                    )}
                  >
                    {formatSupportMessageTime(supportMessage.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex gap-2">
        <Textarea
          value={chatMessage}
          onChange={(event) => setChatMessage(event.target.value)}
          placeholder="Add a reply..."
          className="min-h-[76px] resize-none bg-background/80 text-[13px] leading-5"
          disabled={chatState === "loading" || chatState === "sending"}
        />
        <Button
          type="button"
          className="self-end"
          onClick={handleSendChatMessage}
          disabled={!canSendChatMessage}
        >
          {chatState === "sending" ? (
            <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
          ) : (
            <HugeiconsIcon icon={CustomerSupportIcon} />
          )}
          Send
        </Button>
      </div>
    </div>
  );

  const renderSupportRequest = () => (
    <div className="space-y-4 px-5 py-4">
      {submitState === "submitted" && (
        <div className="flex items-start gap-3 rounded-lg border border-success/20 bg-success/10 p-3 text-success">
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            className="mt-0.5 h-4 w-4"
          />
          <div className="space-y-1 text-[13px]">
            <p className="font-medium">Support request sent</p>
            <p className="text-success/80">
              {followUpCopy}
              {ticketId ? ` Reference ID: ${ticketId}.` : ""}
            </p>
          </div>
        </div>
      )}

      {submitState === "error" && errorMessage && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-destructive">
          <HugeiconsIcon
            icon={AlertCircleIcon}
            className="mt-0.5 h-4 w-4"
          />
          <p className="text-[13px] leading-5">{errorMessage}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {SUPPORT_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            onClick={() => setTopicId(topic.id)}
            className={cn(
              "rounded-lg border p-3 text-left transition-colors",
              topicId === topic.id
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-border/80 bg-background/60 text-muted-foreground hover:border-border hover:bg-muted/40 hover:text-foreground"
            )}
          >
            <span className="block text-[13px] font-medium">
              {topic.label}
            </span>
            <span className="mt-0.5 block text-[12px] leading-4">
              {topic.description}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <label
          htmlFor="posthog-support-message"
          className="text-[13px] font-medium text-foreground"
        >
          What happened?
        </label>
        <Textarea
          id="posthog-support-message"
          value={message}
          onChange={handleMessageChange}
          placeholder="Tell us what you were trying to do and what went wrong."
          className="min-h-[120px] resize-none bg-background/80 text-[13px] leading-5"
          disabled={submitState === "submitting"}
        />
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border/80 bg-muted/20 p-3">
        <div className="flex min-w-0 items-start gap-3">
          <HugeiconsIcon
            icon={SparklesIcon}
            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
          />
          <div>
            <p className="text-[13px] font-medium text-foreground">
              Include diagnostics
            </p>
            <p className="mt-0.5 text-[12px] leading-4 text-muted-foreground">
              Adds app version, current area, session ID, and replay link.
            </p>
          </div>
        </div>
        <Switch
          checked={includeDiagnostics}
          onCheckedChange={setIncludeDiagnostics}
          disabled={submitState === "submitting"}
          aria-label="Include diagnostics"
        />
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px] overflow-hidden border-border/80 p-0 shadow-2xl">
        <div className="border-b border-border/70 bg-muted/25 px-5 pb-4 pt-5">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                <HugeiconsIcon icon={CustomerSupportIcon} size={19} />
              </div>
              <div>
                <DialogTitle className="text-base">
                  Contact Collabute support
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px]">
                  Send a support request with the context our team needs.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        {view === "chat" ? renderSupportChat() : renderSupportRequest()}

        <DialogFooter className="border-t border-border/70 bg-muted/20 px-5 py-4">
          {view === "chat" ? (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setView("request")}
              >
                Back
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                <HugeiconsIcon icon={CheckmarkCircle01Icon} />
                Done
              </Button>
            </>
          ) : submitState === "submitted" ? (
            <>
              <Button type="button" variant="ghost" onClick={handleOpenChat}>
                <HugeiconsIcon icon={BubbleChatQuestionIcon} />
                View support chat
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                <HugeiconsIcon icon={CheckmarkCircle01Icon} />
                Done
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={handleOpenChat}
                disabled={submitState === "submitting"}
              >
                <HugeiconsIcon icon={BubbleChatQuestionIcon} />
                Open chat
              </Button>
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit}
              >
                {submitState === "submitting" ? (
                  <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
                ) : (
                  <HugeiconsIcon icon={CustomerSupportIcon} />
                )}
                Send to support
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
