import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  AlertCircleIcon,
  CustomerSupportIcon,
  LinerIcon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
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
import { Textarea } from "@renderer/components/ui/textarea";
import {
  formatSupportMessageTime,
  SUPPORT_ERROR_COPY,
  type SupportChatState,
} from "../lib/support-form";

interface SupportRequestsPanelProps {
  user: AuthUser | null;
  surface: string;
}

export function SupportRequestsPanel({
  surface,
  user,
}: SupportRequestsPanelProps) {
  const [chatState, setChatState] = useState<SupportChatState>("loading");
  const [chatErrorMessage, setChatErrorMessage] = useState<string | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<PostHogSupportTicket[]>([]);
  const [chatMessages, setChatMessages] = useState<PostHogSupportMessage[]>([]);
  const [chatMessage, setChatMessage] = useState("");

  const canSendChatMessage =
    chatMessage.trim().length > 0 &&
    chatState !== "loading" &&
    chatState !== "sending";

  const loadSupportChat = useCallback(
    async (preferredTicketId?: string | null) => {
      setChatState("loading");
      setChatErrorMessage(null);

      const ticketsResult = await fetchPostHogSupportTickets();
      if (!ticketsResult.ok) {
        setChatState("error");
        setChatErrorMessage(
          t("We could not load your support requests. Please try again.")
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
          t("We could not load this support request. Please try again.")
        );
        return;
      }

      setChatMessages(messagesResult.messages);
      setChatState("ready");
    },
    []
  );

  useEffect(() => {
    trackEvent(HELP_EVENTS.HELP_CONTACT_SUPPORT, {
      feature: "support",
      surface,
      trigger: "open_requests",
    });
    void loadSupportChat();
  }, [loadSupportChat, surface]);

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

    if (nextTicketId) {
      await loadSupportChat(nextTicketId);
      return;
    }

    setChatState("ready");
  };

  return (
    <Card className="border-border py-0">
      <CardContent className="flex flex-col gap-5 p-4">
        {chatErrorMessage && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 h-4 w-4" />
            <p className="text-xs leading-5">{chatErrorMessage}</p>
          </div>
        )}

        {tickets.length > 1 && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{t("Request")}</p>
            <select
              value={activeTicketId ?? ""}
              onChange={(event) => loadSupportChat(event.target.value)}
              className="h-8 max-w-[240px] rounded-md border border-border bg-background px-2 text-xs"
              disabled={chatState === "loading" || chatState === "sending"}
              aria-label={t("Support request")}
            >
              {tickets.map((ticket, index) => (
                <option key={ticket.id} value={ticket.id}>
                  {ticket.lastMessage || `Request ${index + 1}`}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex h-[360px] flex-col gap-3 overflow-y-auto rounded-lg border border-border bg-muted/10 p-3">
          {chatState === "loading" ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              {t("Loading your requests...")}
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-sm leading-5 text-muted-foreground">
              {t("No support requests yet. Send one from the Support page.")}
            </div>
          ) : chatMessages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-sm leading-5 text-muted-foreground">
              {t("No messages in this request yet. Add an update below.")}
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
                      <p className="mb-1 text-caption font-medium text-muted-foreground">
                        {supportMessage.authorName || t("Collabute support")}
                      </p>
                    )}
                    <p dir="auto" className="whitespace-pre-wrap">
                      {supportMessage.content}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-caption",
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

        <div className="flex gap-2 border-t border-border pt-4">
          <Textarea
            value={chatMessage}
            onChange={(event) => setChatMessage(event.target.value)}
            placeholder={t("Add an update to your request...")}
            className="min-h-[76px] resize-none text-sm leading-5"
            disabled={
              chatState === "loading" ||
              chatState === "sending" ||
              tickets.length === 0
            }
          />
          <Button
            type="button"
            className="self-end"
            onClick={handleSendChatMessage}
            disabled={!canSendChatMessage || tickets.length === 0}
          >
            {chatState === "sending" ? (
              <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
            ) : (
              <HugeiconsIcon icon={CustomerSupportIcon} />
            )}
            {t("Send")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
