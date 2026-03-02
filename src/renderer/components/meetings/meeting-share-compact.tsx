/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *  Idle    single Share button (icon + text)
 *  Hover   expand to reveal Link + Gmail + Slack logo buttons
 *          Link slides in (stagger 0ms)
 *          Gmail slides in (stagger 40ms)
 *          Slack slides in (stagger 80ms)
 *  Spring  stiffness 400, damping 28 — snappy, natural
 * ───────────────────────────────────────────────────────── */

import { useState, useCallback, useEffect, useRef } from "react";
import {
  ShareNetworkIcon,
  LinkSimple,
  Check,
  Globe,
  Lock,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../../lib/utils";
import type {
  SlackRecipientMatch,
  SlackShareToRecipientInput,
} from "../../../shared/types";

const ANIMATION = {
  expandSpring: { type: "spring" as const, stiffness: 400, damping: 28 },
  iconStagger: 0.04,
  iconSpring: { type: "spring" as const, stiffness: 500, damping: 25 },
};

interface MeetingShareCompactProps {
  recipients: SlackRecipientMatch[];
  onShareToSlack: (input: {
    recipientType: SlackShareToRecipientInput["recipientType"];
    recipientId: string;
    messageOverride?: string;
  }) => Promise<void>;
  onShareToEmail: (recipientEmail: string, actionItems: string[]) => void;
  onCopyShareLink?: (accessMode: "public" | "private") => Promise<void>;
  isLinkCopied?: boolean;
  defaultSlackMessage?: string;
  openSlackComposerNonce?: number;
}

export function MeetingShareCompact({
  recipients,
  onShareToSlack,
  onShareToEmail,
  onCopyShareLink,
  isLinkCopied,
  defaultSlackMessage,
  openSlackComposerNonce,
}: MeetingShareCompactProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [slackOpen, setSlackOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkAccessMode, setLinkAccessMode] = useState<"public" | "private">(
    "public"
  );
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [selectedRecipientEmail, setSelectedRecipientEmail] = useState<
    string | null
  >(recipients[0]?.participantEmail ?? null);
  const [emailInput, setEmailInput] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const slackButtonRef = useRef<HTMLButtonElement>(null);
  const emailButtonRef = useRef<HTMLButtonElement>(null);
  const linkButtonRef = useRef<HTMLButtonElement>(null);
  const slackPopoverRef = useRef<HTMLDivElement>(null);
  const emailPopoverRef = useRef<HTMLDivElement>(null);
  const linkPopoverRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!openSlackComposerNonce) return;
    setSlackOpen(true);
  }, [openSlackComposerNonce]);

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
      if (
        linkOpen &&
        linkPopoverRef.current &&
        !linkPopoverRef.current.contains(e.target as Node) &&
        linkButtonRef.current &&
        !linkButtonRef.current.contains(e.target as Node)
      ) {
        setLinkOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [slackOpen, emailOpen, linkOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSlackOpen(false);
        setEmailOpen(false);
        setLinkOpen(false);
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
        error instanceof Error ? error.message : "Failed to send to Slack"
      );
      setIsSharing(false);
    }
  }, [isSharing, isShared, selectedRecipient, onShareToSlack, defaultSlackMessage]);

  const handleEmailShare = useCallback(() => {
    const trimmed = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return;

    onShareToEmail(trimmed, []);
    setEmailInput("");
    setEmailOpen(false);
  }, [emailInput, onShareToEmail]);

  const handleCopyLink = useCallback(async () => {
    if (!onCopyShareLink || isCreatingLink) return;
    setIsCreatingLink(true);
    try {
      await onCopyShareLink(linkAccessMode);
      setLinkOpen(false);
    } finally {
      setIsCreatingLink(false);
    }
  }, [onCopyShareLink, linkAccessMode, isCreatingLink]);

  const trimmedEmail = emailInput.trim();
  const isValidEmail =
    trimmedEmail.length > 0 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  const showExpanded = isHovered || slackOpen || emailOpen || linkOpen;

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative inline-flex items-center"
    >
      <motion.div
        layout
        transition={ANIMATION.expandSpring}
        className={cn(
          "inline-flex items-center h-7 rounded-lg overflow-hidden shrink-0",
          "bg-muted/60 hover:bg-muted",
          "transition-colors focus-within:ring-2 focus-within:ring-accent/50 focus-within:ring-offset-2 focus-within:ring-offset-background"
        )}
      >
        {/* Share label + icon — always visible, fixed height */}
        <span
          className={cn(
            "inline-flex items-center gap-1.5 h-full px-3 text-sm font-medium shrink-0",
            "text-muted-foreground hover:text-foreground"
          )}
        >
          <ShareNetworkIcon
            weight="bold"
            className="w-4 h-4 shrink-0"
            aria-hidden
          />
          Share
        </span>

        {/* Expanded: Link + Gmail + Slack logo buttons */}
        <AnimatePresence initial={false}>
          {showExpanded && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 112, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={ANIMATION.expandSpring}
              className="flex items-center h-full overflow-hidden"
            >
              <div className="flex items-center gap-0.5 h-full pl-1 pr-2 border-l border-border/50">
                {/* Copy Link */}
                {onCopyShareLink && (
                  <div className="relative">
                    <motion.button
                      ref={linkButtonRef}
                      type="button"
                      onClick={() => setLinkOpen((o) => !o)}
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        ...ANIMATION.iconSpring,
                        delay: ANIMATION.iconStagger * 0,
                      }}
                      className={cn(
                        "flex items-center justify-center size-7 shrink-0 rounded-lg",
                        "hover:bg-muted/80 transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                        isLinkCopied && "text-emerald-400"
                      )}
                      aria-label={
                        isLinkCopied ? "Link copied" : "Copy share link"
                      }
                    >
                      {isLinkCopied ? (
                        <Check weight="bold" className="w-4 h-4" />
                      ) : (
                        <LinkSimple weight="bold" className="w-4 h-4" />
                      )}
                    </motion.button>

                    {linkOpen && (
                      <div
                        ref={linkPopoverRef}
                        className="fixed z-50 w-64 bg-popover border border-border rounded-lg shadow-xl p-4"
                        style={{
                          top:
                            (linkButtonRef.current?.getBoundingClientRect()
                              .bottom ?? 0) + 6,
                          left: Math.min(
                            linkButtonRef.current?.getBoundingClientRect()
                              .left ?? 0,
                            window.innerWidth - 280
                          ),
                        }}
                      >
                        <p className="text-xs text-muted-foreground mb-3">
                          Who can view this link?
                        </p>

                        {/* Public option */}
                        <button
                          type="button"
                          onClick={() => setLinkAccessMode("public")}
                          className={cn(
                            "w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-colors mb-1",
                            linkAccessMode === "public"
                              ? "bg-accent/10 border border-accent/30"
                              : "hover:bg-muted/60 border border-transparent"
                          )}
                        >
                          <Globe
                            weight="bold"
                            className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">
                              Anyone with the link
                            </p>
                            <p className="text-xs text-muted-foreground">
                              No sign-in required
                            </p>
                          </div>
                        </button>

                        {/* Private option */}
                        <button
                          type="button"
                          onClick={() => setLinkAccessMode("private")}
                          className={cn(
                            "w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-colors mb-3",
                            linkAccessMode === "private"
                              ? "bg-accent/10 border border-accent/30"
                              : "hover:bg-muted/60 border border-transparent"
                          )}
                        >
                          <Lock
                            weight="bold"
                            className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">
                              Organization members
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Must sign in to view
                            </p>
                          </div>
                        </button>

                        {/* Copy button */}
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          disabled={isCreatingLink}
                          className={cn(
                            "w-full py-2 rounded-lg text-sm font-medium transition-colors",
                            "disabled:opacity-50 disabled:cursor-not-allowed",
                            isLinkCopied
                              ? "bg-emerald-500/20 text-emerald-400"
                              : "bg-accent/15 hover:bg-accent/25 text-accent"
                          )}
                        >
                          {isLinkCopied
                            ? "Copied!"
                            : isCreatingLink
                              ? "Creating link..."
                              : "Copy link"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Gmail */}
                <div className="relative">
                  <motion.button
                    ref={emailButtonRef}
                    type="button"
                    onClick={() => setEmailOpen((o) => !o)}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      ...ANIMATION.iconSpring,
                      delay: ANIMATION.iconStagger * 1,
                    }}
                    className={cn(
                      "flex items-center justify-center size-7 shrink-0 rounded-lg",
                      "hover:bg-muted/80 transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                    )}
                    aria-label="Share via Gmail"
                  >
                    <img
                      src="/gmail-logo.webp"
                      alt=""
                      className="w-4 h-4 object-contain"
                      aria-hidden
                    />
                  </motion.button>

                  {emailOpen && (
                    <div
                      ref={emailPopoverRef}
                      className="fixed z-50 w-72 bg-popover border border-border rounded-lg shadow-xl p-4"
                      style={{
                        top:
                          (emailButtonRef.current?.getBoundingClientRect()
                            .bottom ?? 0) + 6,
                        left: Math.min(
                          emailButtonRef.current?.getBoundingClientRect()
                            .left ?? 0,
                          window.innerWidth - 300
                        ),
                      }}
                    >
                      <label className="block text-xs text-muted-foreground mb-2">
                        Email address
                      </label>
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="email@example.com"
                        className={cn(
                          "w-full px-3 py-2 rounded-lg text-sm mb-3",
                          "bg-muted/40 border border-border",
                          "placeholder:text-muted-foreground/60",
                          "focus:outline-none focus:ring-2 focus:ring-accent/40"
                        )}
                        aria-label="Recipient email"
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
                        Send via Gmail
                      </button>
                    </div>
                  )}
                </div>

                {/* Slack */}
                <div className="relative">
                  <motion.button
                    ref={slackButtonRef}
                    type="button"
                    onClick={() => setSlackOpen((o) => !o)}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      ...ANIMATION.iconSpring,
                      delay: ANIMATION.iconStagger * 2,
                    }}
                    className={cn(
                      "flex items-center justify-center size-7 shrink-0 rounded-lg",
                      "hover:bg-muted/80 transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                    )}
                    aria-label="Share via Slack"
                  >
                    <img
                      src="/slack-logo.png"
                      alt=""
                      className="w-4 h-4 object-contain"
                      aria-hidden
                    />
                  </motion.button>

                  {slackOpen && (
                    <div
                      ref={slackPopoverRef}
                      className="fixed z-50 w-72 bg-popover border border-border rounded-lg shadow-xl py-2 max-h-64 overflow-hidden flex flex-col"
                      style={{
                        top:
                          (slackButtonRef.current?.getBoundingClientRect()
                            .bottom ?? 0) + 6,
                        left: Math.min(
                          slackButtonRef.current?.getBoundingClientRect()
                            .left ?? 0,
                          window.innerWidth - 300
                        ),
                      }}
                    >
                      <div className="px-3 py-2 text-xs text-muted-foreground border-b border-border/60 mb-2">
                        Share with
                      </div>
                      <div className="overflow-y-auto flex-1 px-2">
                        {recipients.length === 0 ? (
                          <p className="px-2 py-3 text-sm text-muted-foreground">
                            No participants found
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
                                  "w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-colors",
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
                                      {r.participantName
                                        .charAt(0)
                                        .toUpperCase()}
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
                                  <span className="text-[10px] text-muted-foreground shrink-0">
                                    Not on Slack
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="px-3 pt-2 border-t border-border/60">
                        {shareError && (
                          <p className="mb-2 text-xs text-destructive">
                            {shareError}
                          </p>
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
                              ? "bg-emerald-500/20 text-emerald-400"
                              : "bg-accent/15 hover:bg-accent/25 text-accent"
                          )}
                        >
                          {isShared
                            ? "Sent"
                            : isSharing
                              ? "Sending..."
                              : "Send to Slack"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
