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
  sendPostHogSupportMessage,
  type PostHogSupportMessage,
  type PostHogSupportTicket,
} from "@renderer/lib/posthog";
import { cn } from "@renderer/lib/utils";
import type { AuthUser } from "@shared/types";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Switch } from "@renderer/components/ui/switch";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  buildSupportMessage,
  formatSupportMessageTime,
  SUPPORT_ERROR_COPY,
  SUPPORT_TOPICS,
  type SupportChatState,
  type SupportSubmitState,
  type SupportTopic,
  type SupportView,
} from "../lib/support-form";

interface PostHogSupportPanelProps {
  user: AuthUser | null;
  surface: string;
}

export function PostHogSupportPanel({ surface, user }: PostHogSupportPanelProps) {
  const [topicId, setTopicId] = useState<SupportTopic>("bug");
  const [message, setMessage] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitState, setSubmitState] = useState<SupportSubmitState>("idle");
  const [view, setView] = useState<SupportView>("request");
  const [chatState, setChatState] = useState<SupportChatState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chatErrorMessage, setChatErrorMessage] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<PostHogSupportTicket[]>([]);
  const [chatMessages, setChatMessages] = useState<PostHogSupportMessage[]>([]);
  const [chatMessage, setChatMessage] = useState("");
  const [appVersion, setAppVersion] = useState<string | null>(null);

  const selectedTopic = useMemo(
    () =>
      SUPPORT_TOPICS.find((topic) => topic.id === topicId) ?? SUPPORT_TOPICS[0],
    [topicId]
  );
  const canSubmit = message.trim().length >= 8 && submitState !== "submitting";
  const canSendChatMessage =
    chatMessage.trim().length > 0 &&
    chatState !== "loading" &&
    chatState !== "sending";
  const followUpCopy = user?.email
    ? `Open Support chat to view replies or add updates. We'll also use ${user.email} for follow-up if needed.`
    : "Open Support chat to view replies or add updates.";

  useEffect(() => {
    let isMounted = true;

    void window.collabute.app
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
  }, [surface]);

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-1 rounded-lg border border-border bg-muted/20 p-1">
        {(
          [
            { id: "request", label: "New request" },
            { id: "chat", label: "Support chat" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              if (tab.id === "chat") {
                void handleOpenChat();
                return;
              }
              setView("request");
            }}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              view === tab.id
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {view === "chat" ? (
        <div className="flex flex-col gap-3">
          {chatErrorMessage && (
            <Card className="border-destructive/30 bg-destructive/5 py-0">
              <CardContent className="flex items-start gap-3 p-4 text-destructive">
                <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 h-4 w-4" />
                <p className="text-xs leading-5">{chatErrorMessage}</p>
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              View replies and add updates to your support conversation.
            </p>
            {tickets.length > 1 && (
              <select
                value={activeTicketId ?? ""}
                onChange={(event) => loadSupportChat(event.target.value)}
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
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

          <Card className="border-border py-0">
            <CardContent className="flex h-[360px] flex-col gap-3 overflow-y-auto p-4">
              {chatState === "loading" ? (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Loading support chat...
                </div>
              ) : chatMessages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-sm leading-5 text-muted-foreground">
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
                          "max-w-[82%] rounded-lg border px-3 py-2 text-sm leading-5",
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
            </CardContent>
          </Card>

          <Card className="border-border py-0">
            <CardContent className="flex gap-2 p-4">
              <Textarea
                value={chatMessage}
                onChange={(event) => setChatMessage(event.target.value)}
                placeholder="Add a reply..."
                className="min-h-[76px] resize-none text-sm leading-5"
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
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {submitState === "submitted" && (
            <Card className="border-success/30 bg-success/5 py-0">
              <CardContent className="flex items-start gap-3 p-4 text-success">
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  className="mt-0.5 h-4 w-4"
                />
                <div className="space-y-1 text-xs">
                  <p className="font-medium">Support request sent</p>
                  <p className="text-success/80">
                    {followUpCopy}
                    {ticketId ? ` Reference ID: ${ticketId}.` : ""}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {submitState === "error" && errorMessage && (
            <Card className="border-destructive/30 bg-destructive/5 py-0">
              <CardContent className="flex items-start gap-3 p-4 text-destructive">
                <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 h-4 w-4" />
                <p className="text-xs leading-5">{errorMessage}</p>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-col gap-3">
            <h3 className="text-label">Topic</h3>
            <Card className="border-border py-0">
              <CardContent className="grid grid-cols-2 gap-2 p-4">
                {SUPPORT_TOPICS.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setTopicId(topic.id)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors",
                      topicId === topic.id
                        ? "border-primary/40 bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-border hover:bg-muted/40 hover:text-foreground"
                    )}
                  >
                    <span className="block text-sm font-medium">
                      {topic.label}
                    </span>
                    <span className="mt-0.5 block text-xs leading-4">
                      {topic.description}
                    </span>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-label">Message</h3>
            <Card className="border-border py-0">
              <CardContent className="space-y-2 p-4">
                <label
                  htmlFor="support-message"
                  className="text-sm font-medium text-foreground"
                >
                  What happened?
                </label>
                <Textarea
                  id="support-message"
                  value={message}
                  onChange={handleMessageChange}
                  placeholder="Tell us what you were trying to do and what went wrong."
                  className="min-h-[120px] resize-none text-sm leading-5"
                  disabled={submitState === "submitting"}
                />
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-label">Diagnostics</h3>
            <Card className="border-border py-0">
              <CardContent className="flex items-center justify-between gap-4 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <HugeiconsIcon
                    icon={SparklesIcon}
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Include diagnostics
                    </p>
                    <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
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
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenChat}
              disabled={submitState === "submitting"}
            >
              <HugeiconsIcon icon={BubbleChatQuestionIcon} />
              Open chat
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={!canSubmit}>
              {submitState === "submitting" ? (
                <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
              ) : (
                <HugeiconsIcon icon={CustomerSupportIcon} />
              )}
              Send to support
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
