import { t } from "@renderer/lib/i18n";
import { HelpCircleIcon } from "@hugeicons/core-free-icons";
import { useMemo, useRef, useState } from "react";
import type { DisambiguationPromptArtifactData } from "@renderer/features/chat/components/types";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardFooter,
  ChatCardRows,
  ChatCardTitle,
  ChatSpinner,
  StatusPill,
} from "@renderer/features/chat/components/chat-card";
import { ActionCardHeader } from "./action-card-states";

interface DisambiguationPromptCardProps {
  data: DisambiguationPromptArtifactData;
  onSelect?: (pendingId: string, optionId: string) => Promise<void>;
}

/** A choice the agent needs before it can continue: pick a row to answer. */
export function DisambiguationPromptCard({
  data,
  onSelect,
}: DisambiguationPromptCardProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const expired = useMemo(() => {
    const expiresAt = new Date(data.expiresAt).getTime();
    return Number.isFinite(expiresAt) && expiresAt < Date.now();
  }, [data.expiresAt]);

  const choose = async (optionId: string) => {
    if (!onSelect || expired || inFlightRef.current) return;
    inFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSelect(data.pendingId, optionId);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : t("Failed to apply selection. Please retry.")
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <ChatCard
      id={`agent-action-${data.pendingId}`}
      data-pending-action={!expired ? "true" : undefined}
      state={expired ? "expired" : submitting ? "running" : "pending"}
    >
      <ActionCardHeader
        header={{ icon: HelpCircleIcon, verb: t("Choose one") }}
        status={
          expired ? (
            <StatusPill tone="warning">{t("Expired")}</StatusPill>
          ) : submitting ? (
            <StatusPill tone="running">{t("Working")}</StatusPill>
          ) : (
            <StatusPill tone="pending">{t("Needs a choice")}</StatusPill>
          )
        }
      />
      <ChatCardBody>
        <ChatCardTitle dir="auto">{data.title}</ChatCardTitle>
        {data.description ? (
          <ChatCardDescription dir="auto">
            {data.description}
          </ChatCardDescription>
        ) : null}
        <ChatCardRows className="mb-[-14px]">
          {data.options.map((option) => (
            <li
              key={option.id}
              className="border-b border-border last:border-b-0"
            >
              <button
                type="button"
                onClick={() => void choose(option.id)}
                disabled={expired || submitting || !onSelect}
                className="group/option flex w-full items-center gap-3 px-3.5 py-2.5 text-start outline-none [transition:background-color_150ms_ease] hover:bg-chat-inset focus-visible:bg-chat-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span dir="auto" className="min-w-0 flex-1">
                  <span className="block text-small font-medium leading-5 text-foreground">
                    {option.label}
                  </span>
                  {option.description ? (
                    <span className="block text-xs leading-4 text-chat-faint">
                      {option.description}
                    </span>
                  ) : null}
                </span>
                <span
                  aria-hidden="true"
                  className="text-chat-faint opacity-0 [transition:opacity_150ms_ease] group-hover/option:opacity-100 group-focus-visible/option:opacity-100"
                >
                  ↵
                </span>
              </button>
            </li>
          ))}
        </ChatCardRows>
      </ChatCardBody>
      {expired || submitError || submitting ? (
        <ChatCardFooter
          hint={
            expired ? (
              <p role="alert" className="text-small leading-5 text-warning">
                {t(
                  "This question expired. Ask again if you still need to continue."
                )}
              </p>
            ) : submitError ? (
              <p role="alert" className="text-small leading-5 text-destructive">
                {t("{error} Choose an option to try again.", {
                  error: submitError,
                })}
              </p>
            ) : (
              <p
                role="status"
                className="flex items-center gap-2 text-small leading-5 text-muted-foreground"
              >
                <ChatSpinner />
                {t("Applying your selection…")}
              </p>
            )
          }
        />
      ) : null}
    </ChatCard>
  );
}
