import { useState, useCallback, useEffect, useRef } from "react";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import type {
  SlackRecipientMatch,
  SlackShareToRecipientInput,
} from "@shared/types";

interface MeetingShareButtonsProps {
  recipients: SlackRecipientMatch[];
  recipientError?: string | null;
  showRecipientError?: boolean;
  emptyStateMessage?: string;
  onShareToSlack: (input: {
    recipientType: SlackShareToRecipientInput["recipientType"];
    recipientId: string;
    messageOverride?: string;
  }) => Promise<void>;
  onShareToEmail: (recipientEmail: string, actionItems: string[]) => void;
  defaultSlackMessage?: string;
}

export function MeetingShareButtons({
  recipients,
  recipientError,
  showRecipientError = false,
  emptyStateMessage = t("No participants found"),
  onShareToSlack,
  onShareToEmail,
  defaultSlackMessage,
}: MeetingShareButtonsProps) {
  const [slackOpen, setSlackOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [selectedRecipientEmail, setSelectedRecipientEmail] = useState<
    string | null
  >(recipients[0]?.participantEmail ?? null);
  const [emailInput, setEmailInput] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const slackButtonRef = useRef<HTMLButtonElement>(null);
  const emailButtonRef = useRef<HTMLButtonElement>(null);
  const slackPopoverRef = useRef<HTMLDivElement>(null);
  const emailPopoverRef = useRef<HTMLDivElement>(null);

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

  // Close popovers on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        slackOpen &&
        slackPopoverRef.current &&
        !slackPopoverRef.current.contains(e.target as Node) &&
        slackButtonRef.current &&
        !slackButtonRef.current.contains(e.target as Node)
      ) {
        setSlackOpen(false);
      }
      if (
        emailOpen &&
        emailPopoverRef.current &&
        !emailPopoverRef.current.contains(e.target as Node) &&
        emailButtonRef.current &&
        !emailButtonRef.current.contains(e.target as Node)
      ) {
        setEmailOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [slackOpen, emailOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSlackOpen(false);
        setEmailOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const handleSlackShare = useCallback(async () => {
    if (isSharing || isShared || !selectedRecipient?.slackUserId) return;
    setShareError(null);
    setIsSharing(true);
    try {
      await onShareToSlack({
        recipientType: "user",
        recipientId: selectedRecipient.slackUserId,
        messageOverride: defaultSlackMessage,
      });
      setIsSharing(false);
      setIsShared(true);
      setSlackOpen(false);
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
    onShareToSlack,
    defaultSlackMessage,
  ]);

  const handleEmailShare = useCallback(() => {
    const trimmed = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return;

    onShareToEmail(trimmed, []);
    setEmailInput("");
    setEmailOpen(false);
  }, [emailInput, onShareToEmail]);

  const trimmedEmail = emailInput.trim();
  const isValidEmail =
    trimmedEmail.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  return (
    <div className="flex items-center gap-2">
      {/* Share with Slack */}
      <div className="relative">
        <button
          ref={slackButtonRef}
          type="button"
          onClick={() => setSlackOpen((o) => !o)}
          className={cn(
            "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium",
            "bg-muted/60 hover:bg-muted border border-border/60 hover:border-border",
            "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          )}
        >
          <img
            src="/slack-logo.png"
            alt=""
            className="w-4 h-4 object-contain"
            aria-hidden
          />
          {t("Share with Slack")}
        </button>

        {slackOpen && (
          <div
            ref={slackPopoverRef}
            className="fixed z-50 w-72 bg-popover border border-border rounded-lg shadow-xl py-2 max-h-64 overflow-hidden flex flex-col"
            style={{
              top:
                (slackButtonRef.current?.getBoundingClientRect().bottom ?? 0) +
                4,
              left: Math.min(
                slackButtonRef.current?.getBoundingClientRect().left ?? 0,
                window.innerWidth - 300
              ),
            }}
          >
            <div className="px-3 py-2 text-xs text-muted-foreground border-b border-border/60 mb-2">
              {t("Share with")}
            </div>
            <div className="overflow-y-auto flex-1 px-2">
              {showRecipientError && recipientError && (
                <p className="px-2 pb-2 text-xs text-destructive">
                  {recipientError}
                </p>
              )}
              {recipients.length === 0 ? (
                <p className="px-2 py-3 text-sm text-muted-foreground">
                  {emptyStateMessage}
                </p>
              ) : (
                <div className="space-y-1">
                  {recipients.map((r) => (
                    <button
                      key={r.participantEmail}
                      type="button"
                      onClick={() => {
                        setSelectedRecipientEmail(r.participantEmail);
                        setShareError(null);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 p-2.5 rounded-lg text-start transition-colors",
                        r.participantEmail === selectedRecipientEmail
                          ? "bg-accent/10 border border-accent/30"
                          : "hover:bg-muted/60 border border-transparent"
                      )}
                    >
                      {r.slackAvatarUrl ? (
                        <img
                          src={r.slackAvatarUrl}
                          alt=""
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                          <span className="text-xs font-medium text-foreground">
                            {r.participantName.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {r.slackUserName || r.participantName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {r.participantEmail}
                        </p>
                      </div>
                      {r.slackUserId ? (
                        <img
                          src="/slack-logo.png"
                          alt=""
                          className="w-4 h-4 shrink-0 object-contain opacity-60"
                          aria-hidden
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
            <div className="px-3 pt-2 border-t border-border/60">
              {shareError && (
                <p className="mb-2 text-xs text-destructive">{shareError}</p>
              )}
              <button
                type="button"
                onClick={handleSlackShare}
                disabled={
                  isSharing ||
                  isShared ||
                  !selectedRecipient?.slackUserId ||
                  recipients.length === 0
                }
                className={cn(
                  "w-full py-2 rounded-lg text-sm font-medium transition-colors",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                  isShared
                    ? "bg-[var(--tone-mint)]/20 text-[var(--tone-mint)]"
                    : "bg-accent/15 hover:bg-accent/25 text-accent"
                )}
              >
                {isShared
                  ? t("Sent")
                  : isSharing
                    ? t("Sending…")
                    : t("Send to Slack")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Share with Email */}
      <div className="relative">
        <button
          ref={emailButtonRef}
          type="button"
          onClick={() => setEmailOpen((o) => !o)}
          className={cn(
            "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium",
            "bg-muted/60 hover:bg-muted border border-border/60 hover:border-border",
            "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          )}
        >
          <img
            src="/gmail-logo.webp"
            alt=""
            className="w-4 h-4 object-contain"
            aria-hidden
          />
          {t("Share with Email")}
        </button>

        {emailOpen && (
          <div
            ref={emailPopoverRef}
            className="fixed z-50 w-72 bg-popover border border-border rounded-lg shadow-xl p-4"
            style={{
              top:
                (emailButtonRef.current?.getBoundingClientRect().bottom ?? 0) +
                4,
              left: Math.min(
                emailButtonRef.current?.getBoundingClientRect().left ?? 0,
                window.innerWidth - 300
              ),
            }}
          >
            <label className="block text-xs text-muted-foreground mb-2">
              {t("Email address")}
            </label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="email@example.com"
              dir="ltr"
              className={cn(
                "w-full px-3 py-2 rounded-lg text-sm mb-3",
                "bg-muted/40 border border-border",
                "placeholder:text-muted-foreground/60",
                "focus:outline-none focus:ring-2 focus:ring-accent/40"
              )}
              aria-label={t("Recipient email")}
              autoFocus
            />
            <button
              type="button"
              onClick={handleEmailShare}
              disabled={!isValidEmail}
              className={cn(
                "w-full py-2 rounded-lg text-sm font-medium",
                "bg-accent/15 hover:bg-accent/25 text-accent",
                "disabled:opacity-50 disabled:cursor-not-allowed"
              )}
            >
              {t("Draft email")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
