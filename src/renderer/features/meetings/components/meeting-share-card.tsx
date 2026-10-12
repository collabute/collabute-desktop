import { useState, useCallback, useEffect, memo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import type {
  SlackRecipientMatch,
  SlackShareToRecipientInput,
} from "@shared/types";

interface MeetingShareCardProps {
  meetingId: string;
  meetingTitle: string;
  summary: string;
  recipients: SlackRecipientMatch[];
  recipientError?: string | null;
  showRecipientError?: boolean;
  emptyStateMessage?: string;
  actionItems?: { title: string; assigneeEmail?: string }[];
  onShare: (input: {
    recipientType: SlackShareToRecipientInput["recipientType"];
    recipientId: string;
    messageOverride?: string;
  }) => Promise<void>;
  onGenerateEmail: (recipientEmail: string, actionItems: string[]) => void;
  onDismiss: () => void;
  className?: string;
  defaultSlackMessage?: string;
}

/**
 * Full-width share card for meeting summary.
 * Shows recipients matched from calendar participants to Slack users.
 */
export const MeetingShareCard = memo(function MeetingShareCard({
  meetingId: _meetingId,
  meetingTitle,
  summary: _summary,
  recipients,
  recipientError,
  showRecipientError = false,
  emptyStateMessage = t(
    "No participants found. Enter an email to send the summary:"
  ),
  actionItems = [],
  onShare,
  onGenerateEmail,
  onDismiss,
  className,
  defaultSlackMessage,
}: MeetingShareCardProps) {
  const [selectedRecipientEmail, setSelectedRecipientEmail] = useState<
    string | null
  >(recipients[0]?.participantEmail ?? null);
  const [manualEmail, setManualEmail] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const selectedRecipient = recipients.find(
    (r) => r.participantEmail === selectedRecipientEmail
  );

  useEffect(() => {
    if (
      recipients.length > 0 &&
      !recipients.some((r) => r.participantEmail === selectedRecipientEmail)
    ) {
      setSelectedRecipientEmail(recipients[0].participantEmail);
    }
  }, [recipients, selectedRecipientEmail]);

  const trimmedManual = manualEmail.trim();
  const isValidManualEmail =
    trimmedManual.length > 0 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedManual);
  const emailToUse =
    selectedRecipient?.participantEmail ??
    (recipients.length === 0 && isValidManualEmail ? trimmedManual : null);
  const canEmail = !!emailToUse;

  const handleShare = useCallback(async () => {
    if (isSharing || isShared || !selectedRecipient?.slackUserId) return;
    setShareError(null);
    setIsSharing(true);
    try {
      await onShare({
        recipientType: "user",
        recipientId: selectedRecipient.slackUserId,
        messageOverride: defaultSlackMessage,
      });
      setIsSharing(false);
      setIsShared(true);
      setTimeout(onDismiss, 2000);
    } catch (error) {
      setShareError(
        error instanceof Error ? error.message : t("Failed to send to Slack")
      );
      setIsSharing(false);
    }
  }, [
    isSharing,
    isShared,
    selectedRecipient,
    onShare,
    onDismiss,
    defaultSlackMessage,
  ]);

  const handleGenerateEmail = useCallback(() => {
    if (!emailToUse) return;

    const recipientActionItems = selectedRecipient
      ? actionItems
          .filter(
            (item) => item.assigneeEmail === selectedRecipient.participantEmail
          )
          .map((item) => item.title)
      : [];

    onGenerateEmail(emailToUse, recipientActionItems);
  }, [emailToUse, selectedRecipient, actionItems, onGenerateEmail]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    },
    [onDismiss]
  );

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full rounded-xl",
        "border border-border/80",
        "bg-card",
        "backdrop-blur-sm overflow-hidden",
        className
      )}
    >
      {/* Accent line */}
      <div
        className="h-px"
        style={{
          background:
            "linear-gradient(to right, transparent, color-mix(in srgb, var(--accent) 30%, transparent), transparent)",
        }}
      />

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-muted/60 shrink-0 overflow-hidden">
            <img
              src="/slack-logo.png"
              alt=""
              className="w-4 h-4 object-contain"
              aria-hidden="true"
            />
          </div>
          <div>
            <h3 className="text-sm font-medium text-foreground">
              {t("Share to Slack")}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("Send meeting summary to a team member")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          aria-label={t("Dismiss")}
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="p-5 space-y-4">
        {/* Meeting Title */}
        <div className="flex items-start gap-3">
          <div className="flex items-center justify-center w-5 h-5 rounded bg-muted/60 mt-0.5 shrink-0">
            <MeetingIcon className="w-3 h-3 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground mb-0.5">
              {t("Meeting")}
            </p>
            <p
              dir="auto"
              className="text-sm font-medium text-foreground truncate"
            >
              {meetingTitle}
            </p>
          </div>
        </div>

        {/* Recipient Selection */}
        <div>
          <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
            <UserIcon className="w-3 h-3" />
            {t("Share with")}
          </p>

          {showRecipientError && recipientError && (
            <p className="mb-2 text-xs text-destructive">{recipientError}</p>
          )}

          {recipients.length === 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {emptyStateMessage}
              </p>
              <input
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="email@example.com"
                dir="ltr"
                className={cn(
                  "w-full px-3 py-2 rounded-lg text-sm",
                  "bg-muted/40 border border-border/60",
                  "placeholder:text-muted-foreground/60",
                  "focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent/40"
                )}
                aria-label={t("Recipient email address")}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              {recipients.map((recipient) => (
                <button
                  key={recipient.participantEmail}
                  type="button"
                  onClick={() => {
                    setSelectedRecipientEmail(recipient.participantEmail);
                    setShareError(null);
                  }}
                  className={cn(
                    "w-full flex items-center gap-3 p-2.5 rounded-lg",
                    "transition-all duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                    recipient.participantEmail === selectedRecipientEmail
                      ? "bg-accent/10 border border-accent/30"
                      : "bg-muted/40 border border-border/60 hover:bg-muted/60 hover:border-border"
                  )}
                >
                  {/* Avatar */}
                  <div className="relative">
                    {recipient.slackAvatarUrl ? (
                      <img
                        src={recipient.slackAvatarUrl}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                        <span className="text-xs font-medium text-foreground">
                          {recipient.participantName.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    {/* Match indicator */}
                    {recipient.slackUserId && (
                      <div
                        className={cn(
                          "absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full border-2 border-border",
                          recipient.matchConfidence === "high" &&
                            "bg-[var(--tone-mint)]",
                          recipient.matchConfidence === "medium" &&
                            "bg-[var(--tone-sand)]",
                          recipient.matchConfidence === "low" &&
                            "bg-[var(--tone-peach)]"
                        )}
                      />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0 text-start">
                    <p
                      className={cn(
                        "text-sm font-medium truncate",
                        recipient.participantEmail === selectedRecipientEmail
                          ? "text-accent"
                          : "text-foreground"
                      )}
                    >
                      {recipient.slackUserName || recipient.participantName}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {recipient.participantEmail}
                    </p>
                  </div>

                  {/* Status */}
                  {recipient.slackUserId ? (
                    <img
                      src="/slack-logo.png"
                      alt=""
                      className="w-4 h-4 shrink-0 object-contain"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="text-micro text-muted-foreground shrink-0">
                      {showRecipientError
                        ? t("Match unavailable")
                        : t("Not on Slack")}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="px-5 py-4 border-t border-border/60 bg-muted/30">
        {shareError && (
          <p className="w-full text-xs text-destructive mb-2">{shareError}</p>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateEmail}
            disabled={!canEmail}
            className={cn(
              "flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg",
              "text-xs font-medium",
              "bg-muted/60 hover:bg-muted",
              "text-foreground hover:text-foreground",
              "border border-border/60 hover:border-border",
              "transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:opacity-50 disabled:cursor-not-allowed"
            )}
          >
            <MailIcon className="w-4 h-4" />
            {t("Email Instead")}
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={isSharing || isShared || !selectedRecipient?.slackUserId}
            className={cn(
              "flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg",
              "text-xs font-medium",
              "transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              "disabled:cursor-not-allowed",
              isShared
                ? "bg-[var(--tone-mint)]/20 text-[var(--tone-mint)] border border-[var(--tone-mint)]/30"
                : "bg-accent/15 hover:bg-accent/25 text-accent border border-accent/30 hover:border-accent/50 disabled:opacity-50"
            )}
          >
            {isShared ? (
              <>
                <CheckIcon className="w-4 h-4" />
                {t("Sent")}
              </>
            ) : isSharing ? (
              <>
                <LoadingSpinner className="w-4 h-4" />
                {t("Sending…")}
              </>
            ) : (
              <>
                <SendIcon className="w-4 h-4" />
                {t("Send to Slack")}
              </>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
});

// Icons
function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function MeetingIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function MailIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function LoadingSpinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn("animate-spin", className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
