/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *  Idle    Share + copy-link icon (always visible)
 *  Hover   expand to reveal Public + Gmail + Slack + Teams + team
 *          Public slides in (stagger 0ms)
 *          Gmail slides in (stagger 40ms)
 *          Slack slides in (stagger 80ms)
 *          Teams slides in (stagger 120ms)
 *  Spring  stiffness 400, damping 28 — snappy, natural
 * ───────────────────────────────────────────────────────── */

import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Share01Icon,
  Link02Icon,
  MentoringIcon,
  CheckmarkCircle01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { getSafeAvatarUrl } from "@renderer/lib/avatar-url";
import type {
  MeetingInternalShareEntry,
  SlackRecipientMatch,
  SlackShareToRecipientInput,
  TeamsRecipientMatch,
  TeamsShareToRecipientInput,
  TeamMember,
} from "@shared/types";

const ANIMATION = {
  expandSpring: { type: "spring" as const, stiffness: 400, damping: 28 },
  iconStagger: 0.04,
  iconSpring: { type: "spring" as const, stiffness: 500, damping: 25 },
};

interface MeetingShareCompactProps {
  recipients: SlackRecipientMatch[];
  recipientError?: string | null;
  showRecipientError?: boolean;
  emptyStateMessage?: string;
  organizationMembers?: TeamMember[];
  internalShares?: MeetingInternalShareEntry[];
  internalShareFeedback?: {
    tone: "success" | "error";
    message: string;
  } | null;
  onShareToSlack: (input: {
    recipientType: SlackShareToRecipientInput["recipientType"];
    recipientId: string;
    messageOverride?: string;
  }) => Promise<void>;
  teamsRecipients?: TeamsRecipientMatch[];
  teamsRecipientError?: string | null;
  onShareToTeams?: (input: {
    recipientType: TeamsShareToRecipientInput["recipientType"];
    recipientId: string;
    messageOverride?: string;
  }) => Promise<void>;
  onShareToEmail: (recipientEmail: string, actionItems: string[]) => void;
  onShareWithOrgMembers?: (recipientUserIds: string[]) => Promise<boolean>;
  onShareWithOrganization?: () => Promise<void>;
  onRevokeInternalShare?: (entry: MeetingInternalShareEntry) => Promise<void>;
  isInternalShareBusy?: boolean;
  onCopyShareLink?: (accessMode: "public" | "private") => Promise<void>;
  isLinkCopied?: boolean;
  defaultSlackMessage?: string;
  openSlackComposerNonce?: number;
}

export function MeetingShareCompact({
  recipients,
  recipientError,
  showRecipientError = false,
  emptyStateMessage = t("No participants found"),
  organizationMembers = [],
  internalShares = [],
  internalShareFeedback,
  onShareToSlack,
  teamsRecipients = [],
  teamsRecipientError,
  onShareToTeams,
  onShareToEmail,
  onShareWithOrgMembers,
  onShareWithOrganization,
  onRevokeInternalShare,
  isInternalShareBusy = false,
  onCopyShareLink,
  isLinkCopied,
  defaultSlackMessage,
  openSlackComposerNonce,
}: MeetingShareCompactProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [slackOpen, setSlackOpen] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [publicWarningOpen, setPublicWarningOpen] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [selectedRecipientEmail, setSelectedRecipientEmail] = useState<
    string | null
  >(recipients[0]?.participantEmail ?? null);
  const [emailInput, setEmailInput] = useState("");
  const [selectedTeamMemberIds, setSelectedTeamMemberIds] = useState<string[]>(
    []
  );
  const [isSharing, setIsSharing] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [selectedTeamsRecipientEmail, setSelectedTeamsRecipientEmail] =
    useState<string | null>(teamsRecipients[0]?.participantEmail ?? null);
  const [isSharingTeams, setIsSharingTeams] = useState(false);
  const [isSharedTeams, setIsSharedTeams] = useState(false);
  const [teamsShareError, setTeamsShareError] = useState<string | null>(null);
  const slackButtonRef = useRef<HTMLButtonElement>(null);
  const teamsButtonRef = useRef<HTMLButtonElement>(null);
  const emailButtonRef = useRef<HTMLButtonElement>(null);
  const teamButtonRef = useRef<HTMLButtonElement>(null);
  const slackPopoverRef = useRef<HTMLDivElement>(null);
  const teamsPopoverRef = useRef<HTMLDivElement>(null);
  const emailPopoverRef = useRef<HTMLDivElement>(null);
  const teamPopoverRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedRecipient = recipients.find(
    (r) => r.participantEmail === selectedRecipientEmail
  );
  const selectedTeamsRecipient = teamsRecipients.find(
    (r) => r.participantEmail === selectedTeamsRecipientEmail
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
    if (
      teamsRecipients.length > 0 &&
      !teamsRecipients.some(
        (r) => r.participantEmail === selectedTeamsRecipientEmail
      )
    ) {
      setSelectedTeamsRecipientEmail(teamsRecipients[0].participantEmail);
    }
  }, [teamsRecipients, selectedTeamsRecipientEmail]);

  useEffect(() => {
    if (!openSlackComposerNonce) return;
    setSlackOpen(true);
  }, [openSlackComposerNonce]);

  useEffect(() => {
    setSelectedTeamMemberIds((current) =>
      current.filter((userId) =>
        organizationMembers.some((member) => member.userId === userId)
      )
    );
  }, [organizationMembers]);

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
        teamsOpen &&
        teamsPopoverRef.current &&
        !teamsPopoverRef.current.contains(e.target as Node) &&
        teamsButtonRef.current &&
        !teamsButtonRef.current.contains(e.target as Node)
      ) {
        setTeamsOpen(false);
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
        teamOpen &&
        teamPopoverRef.current &&
        !teamPopoverRef.current.contains(e.target as Node) &&
        teamButtonRef.current &&
        !teamButtonRef.current.contains(e.target as Node)
      ) {
        setTeamOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [slackOpen, teamsOpen, emailOpen, teamOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSlackOpen(false);
        setTeamsOpen(false);
        setEmailOpen(false);
        setTeamOpen(false);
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

  const handleTeamsShare = useCallback(async () => {
    if (
      isSharingTeams ||
      isSharedTeams ||
      !onShareToTeams ||
      !selectedTeamsRecipient?.aadUserId
    ) {
      return;
    }
    setTeamsShareError(null);
    setIsSharingTeams(true);
    try {
      await onShareToTeams({
        recipientType: "user",
        recipientId: selectedTeamsRecipient.aadUserId,
        messageOverride: defaultSlackMessage,
      });
      setIsSharingTeams(false);
      setIsSharedTeams(true);
      setTeamsOpen(false);
    } catch (error) {
      setTeamsShareError(
        error instanceof Error ? error.message : t("Failed to send to Teams")
      );
      setIsSharingTeams(false);
    }
  }, [
    isSharingTeams,
    isSharedTeams,
    selectedTeamsRecipient,
    onShareToTeams,
    defaultSlackMessage,
  ]);

  const handleEmailShare = useCallback(() => {
    const trimmed = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return;

    onShareToEmail(trimmed, []);
    setEmailInput("");
    setEmailOpen(false);
  }, [emailInput, onShareToEmail]);

  const handleCopyLink = useCallback(async () => {
    if (!onCopyShareLink || isCreatingLink) return;
    setLinkError(null);
    setIsCreatingLink(true);
    try {
      await onCopyShareLink("private");
    } catch (error) {
      setLinkError(
        error instanceof Error ? error.message : t("Failed to copy share link")
      );
    } finally {
      setIsCreatingLink(false);
    }
  }, [onCopyShareLink, isCreatingLink]);

  const handleConfirmPublicLink = useCallback(async () => {
    if (!onCopyShareLink || isCreatingLink) return;
    setLinkError(null);
    setIsCreatingLink(true);
    try {
      await onCopyShareLink("public");
      setPublicWarningOpen(false);
    } catch (error) {
      setLinkError(
        error instanceof Error ? error.message : t("Failed to copy public link")
      );
    } finally {
      setIsCreatingLink(false);
    }
  }, [onCopyShareLink, isCreatingLink]);

  const handleToggleTeamMember = useCallback((userId: string) => {
    setSelectedTeamMemberIds((current) =>
      current.includes(userId)
        ? current.filter((value) => value !== userId)
        : [...current, userId]
    );
  }, []);

  const handleShareWithSelectedTeam = useCallback(async () => {
    if (!onShareWithOrgMembers || selectedTeamMemberIds.length === 0) return;
    const shared = await onShareWithOrgMembers(selectedTeamMemberIds);
    if (shared) setSelectedTeamMemberIds([]);
  }, [onShareWithOrgMembers, selectedTeamMemberIds]);

  const trimmedEmail = emailInput.trim();
  const isValidEmail =
    trimmedEmail.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  const showTeamShare =
    Boolean(onShareWithOrgMembers || onShareWithOrganization) ||
    internalShares.length > 0;
  const showTeamsButton = Boolean(onShareToTeams);
  const buttonCount =
    (onCopyShareLink ? 1 : 0) +
    1 +
    1 +
    (showTeamsButton ? 1 : 0) +
    (showTeamShare ? 1 : 0);
  const expandedWidth = 8 + buttonCount * 32 + Math.max(0, buttonCount - 1) * 2;
  const showExpanded =
    isHovered ||
    slackOpen ||
    teamsOpen ||
    emailOpen ||
    teamOpen ||
    publicWarningOpen;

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
        {onCopyShareLink ? (
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            disabled={isCreatingLink}
            className={cn(
              "inline-flex items-center gap-1.5 h-full px-3 text-sm font-medium shrink-0",
              "text-muted-foreground hover:text-foreground",
              "focus-visible:outline-none"
            )}
            aria-label={isLinkCopied ? t("Link copied") : t("Copy share link")}
          >
            <HugeiconsIcon
              icon={Share01Icon}
              weight="bold"
              className="w-4 h-4 shrink-0"
              aria-hidden
            />
            {t("Share")}
          </button>
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 h-full px-3 text-sm font-medium shrink-0",
              "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon
              icon={Share01Icon}
              weight="bold"
              className="w-4 h-4 shrink-0"
              aria-hidden
            />
            {t("Share")}
          </span>
        )}

        {onCopyShareLink && (
          <div className="flex items-center h-full border-s border-border/50 ps-0.5 pe-0.5">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              disabled={isCreatingLink}
              className={cn(
                "flex items-center justify-center size-7 shrink-0 rounded-lg",
                "hover:bg-muted/80 transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                "disabled:cursor-not-allowed",
                isLinkCopied && "text-[var(--tone-mint)]"
              )}
              aria-label={
                isLinkCopied ? t("Link copied") : t("Copy private share link")
              }
            >
              <AnimatePresence mode="wait" initial={false}>
                {isLinkCopied ? (
                  <motion.span
                    key="copied"
                    initial={{ scale: 0.4, opacity: 0, rotate: -25 }}
                    animate={{ scale: 1, opacity: 1, rotate: 0 }}
                    exit={{ scale: 0.4, opacity: 0, rotate: 25 }}
                    transition={{
                      type: "spring",
                      stiffness: 500,
                      damping: 22,
                    }}
                    className="flex items-center justify-center"
                  >
                    <HugeiconsIcon
                      icon={CheckmarkCircle01Icon}
                      weight="bold"
                      className="w-4 h-4"
                    />
                  </motion.span>
                ) : (
                  <motion.span
                    key="link"
                    initial={{ scale: 0.4, opacity: 0, rotate: 25 }}
                    animate={{ scale: 1, opacity: 1, rotate: 0 }}
                    exit={{ scale: 0.4, opacity: 0, rotate: -25 }}
                    transition={{
                      type: "spring",
                      stiffness: 500,
                      damping: 22,
                    }}
                    className="flex items-center justify-center"
                  >
                    <HugeiconsIcon
                      icon={Link02Icon}
                      weight="bold"
                      className="w-4 h-4"
                    />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        )}

        {/* Expanded: Public + Gmail + Slack + Teams + team */}
        <AnimatePresence initial={false}>
          {showExpanded && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: expandedWidth, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={ANIMATION.expandSpring}
              className="flex items-center h-full overflow-hidden"
            >
              <div
                className={cn(
                  "flex items-center gap-0.5 h-full pe-2",
                  onCopyShareLink ? "ps-0.5" : "ps-1 border-s border-border/50"
                )}
              >
                {onCopyShareLink && (
                  <motion.button
                    type="button"
                    onClick={() => setPublicWarningOpen(true)}
                    disabled={isCreatingLink}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      ...ANIMATION.iconSpring,
                      delay: ANIMATION.iconStagger,
                    }}
                    className={cn(
                      "flex h-7 shrink-0 items-center justify-center rounded-lg px-2 text-micro font-medium",
                      "text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                      "disabled:cursor-not-allowed"
                    )}
                    aria-label={t("Create a public share link")}
                  >
                    {t("Public")}
                  </motion.button>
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
                    aria-label={t("Share via Gmail")}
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
                    aria-label={t("Share via Slack")}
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

                {/* Microsoft Teams */}
                {showTeamsButton && (
                  <div className="relative">
                    <motion.button
                      ref={teamsButtonRef}
                      type="button"
                      onClick={() => setTeamsOpen((o) => !o)}
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        ...ANIMATION.iconSpring,
                        delay: ANIMATION.iconStagger * 3,
                      }}
                      className={cn(
                        "flex items-center justify-center size-7 shrink-0 rounded-lg",
                        "hover:bg-muted/80 transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                      )}
                      aria-label={t("Share via Microsoft Teams")}
                    >
                      <img
                        src="/teams-logo.png"
                        alt=""
                        className="w-4 h-4 object-contain"
                        aria-hidden
                      />
                    </motion.button>

                    {teamsOpen && (
                      <div
                        ref={teamsPopoverRef}
                        className="fixed z-50 w-72 bg-popover border border-border rounded-lg shadow-xl py-2 max-h-64 overflow-hidden flex flex-col"
                        style={{
                          top:
                            (teamsButtonRef.current?.getBoundingClientRect()
                              .bottom ?? 0) + 6,
                          left: Math.min(
                            teamsButtonRef.current?.getBoundingClientRect()
                              .left ?? 0,
                            window.innerWidth - 300
                          ),
                        }}
                      >
                        <div className="px-3 py-2 text-xs text-muted-foreground border-b border-border/60 mb-2">
                          {t("Share with")}
                        </div>
                        <div className="overflow-y-auto flex-1 px-2">
                          {teamsRecipientError && (
                            <p className="px-2 pb-2 text-xs text-destructive">
                              {teamsRecipientError}
                            </p>
                          )}
                          {teamsRecipients.length === 0 ? (
                            <p className="px-2 py-3 text-sm text-muted-foreground">
                              {emptyStateMessage}
                            </p>
                          ) : (
                            <div className="space-y-1">
                              {teamsRecipients.map((r) => (
                                <button
                                  key={r.participantEmail}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTeamsRecipientEmail(
                                      r.participantEmail
                                    );
                                    setTeamsShareError(null);
                                  }}
                                  className={cn(
                                    "w-full flex items-center gap-3 p-2.5 rounded-lg text-start transition-colors",
                                    r.participantEmail ===
                                      selectedTeamsRecipientEmail
                                      ? "bg-accent/10 border border-accent/30"
                                      : "hover:bg-muted/60 border border-transparent"
                                  )}
                                >
                                  {r.teamsAvatarUrl ? (
                                    <img
                                      src={r.teamsAvatarUrl}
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
                                      {r.teamsUserName || r.participantName}
                                    </p>
                                    <p className="text-xs text-muted-foreground truncate">
                                      {r.participantEmail}
                                    </p>
                                  </div>
                                  {r.aadUserId ? (
                                    <img
                                      src="/teams-logo.png"
                                      alt=""
                                      className="w-4 h-4 shrink-0 object-contain opacity-60"
                                      aria-hidden
                                    />
                                  ) : (
                                    <span className="text-micro text-muted-foreground shrink-0">
                                      {t("Not on Teams")}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="px-3 pt-2 border-t border-border/60">
                          {teamsShareError && (
                            <p className="mb-2 text-xs text-destructive">
                              {teamsShareError}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleTeamsShare()}
                            disabled={
                              isSharingTeams ||
                              isSharedTeams ||
                              !selectedTeamsRecipient?.aadUserId ||
                              teamsRecipients.length === 0
                            }
                            className={cn(
                              "w-full py-2 rounded-lg text-sm font-medium transition-colors",
                              "disabled:opacity-50 disabled:cursor-not-allowed",
                              isSharedTeams
                                ? "bg-[var(--tone-mint)]/20 text-[var(--tone-mint)]"
                                : "bg-accent/15 hover:bg-accent/25 text-accent"
                            )}
                          >
                            {isSharedTeams
                              ? t("Sent")
                              : isSharingTeams
                                ? t("Sending…")
                                : t("Send to Teams")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {showTeamShare && (
                  <div className="relative">
                    <motion.button
                      ref={teamButtonRef}
                      type="button"
                      onClick={() => setTeamOpen((open) => !open)}
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        ...ANIMATION.iconSpring,
                        delay:
                          ANIMATION.iconStagger * (showTeamsButton ? 4 : 3),
                      }}
                      className={cn(
                        "flex items-center justify-center size-7 shrink-0 rounded-lg",
                        "hover:bg-muted/80 transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                      )}
                      aria-label={t("Share with organization members")}
                    >
                      <HugeiconsIcon
                        icon={MentoringIcon}
                        weight="bold"
                        className="w-4 h-4"
                      />
                    </motion.button>

                    {teamOpen && (
                      <div
                        ref={teamPopoverRef}
                        className="fixed z-50 w-[340px] rounded-lg border border-border bg-popover p-2.5 shadow-xl"
                        style={{
                          top:
                            (teamButtonRef.current?.getBoundingClientRect()
                              .bottom ?? 0) + 6,
                          left: Math.min(
                            teamButtonRef.current?.getBoundingClientRect()
                              .left ?? 0,
                            window.innerWidth - 360
                          ),
                        }}
                      >
                        <div className="mb-3">
                          <p className="text-sm font-medium text-foreground">
                            {t("Share with team")}
                          </p>
                          <p className="text-micro text-muted-foreground">
                            {t(
                              "Share directly with teammates or expose it to the current organization snapshot."
                            )}
                          </p>
                        </div>
                        {internalShareFeedback ? (
                          <InlineNotice
                            tone={internalShareFeedback.tone}
                            className="mb-3"
                          >
                            {internalShareFeedback.message}
                          </InlineNotice>
                        ) : null}
                        {onShareWithOrgMembers && (
                          <div
                            className={cn(
                              internalShares.length > 0 ? "mb-3" : undefined
                            )}
                          >
                            <div className="mb-2">
                              <p className="text-xs font-medium text-foreground">
                                {t("Organization members")}
                              </p>
                            </div>

                            {organizationMembers.length > 0 ? (
                              <div>
                                <div className="max-h-44 space-y-1 overflow-y-auto pe-1">
                                  {organizationMembers.map((member) => {
                                    const safeMemberImage = getSafeAvatarUrl(
                                      member.image
                                    );
                                    const isSelected =
                                      selectedTeamMemberIds.includes(
                                        member.userId
                                      );
                                    const displayName =
                                      member.name?.trim() || member.email;
                                    const initials =
                                      displayName
                                        .split(/\s+/)
                                        .filter(Boolean)
                                        .slice(0, 2)
                                        .map(
                                          (part) => part[0]?.toUpperCase() ?? ""
                                        )
                                        .join("") || "?";

                                    return (
                                      <label
                                        key={member.userId}
                                        className="flex cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-border/50 px-2.5 py-1.5 text-start transition-colors hover:bg-muted/60"
                                      >
                                        <div className="flex min-w-0 items-center gap-3">
                                          {safeMemberImage ? (
                                            <img
                                              src={safeMemberImage}
                                              alt=""
                                              className="h-7 w-7 shrink-0 rounded-full object-cover"
                                              aria-hidden
                                            />
                                          ) : (
                                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-micro font-semibold text-foreground">
                                              {initials}
                                            </div>
                                          )}
                                          <div className="min-w-0">
                                            <p
                                              dir="auto"
                                              className="truncate text-meta font-medium leading-tight text-foreground"
                                            >
                                              {displayName}
                                            </p>
                                            <p className="truncate text-caption leading-tight text-muted-foreground">
                                              {member.email}
                                            </p>
                                          </div>
                                        </div>
                                        <span
                                          className={cn(
                                            "inline-flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors",
                                            isSelected
                                              ? "border-accent bg-accent text-accent-foreground"
                                              : "border-border bg-background text-transparent"
                                          )}
                                        >
                                          <HugeiconsIcon
                                            icon={CheckmarkCircle01Icon}
                                            className="h-2.5 w-2.5"
                                            weight="bold"
                                          />
                                        </span>
                                        <input
                                          type="checkbox"
                                          className="sr-only"
                                          checked={isSelected}
                                          onChange={() =>
                                            handleToggleTeamMember(
                                              member.userId
                                            )
                                          }
                                        />
                                      </label>
                                    );
                                  })}
                                </div>
                                <div className="mt-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleShareWithSelectedTeam()
                                    }
                                    disabled={
                                      isInternalShareBusy ||
                                      selectedTeamMemberIds.length === 0
                                    }
                                    className={cn(
                                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                                      isInternalShareBusy ||
                                        selectedTeamMemberIds.length === 0
                                        ? "cursor-not-allowed bg-muted text-muted-foreground/60"
                                        : "bg-foreground text-background hover:bg-foreground/90"
                                    )}
                                  >
                                    {t("Share")}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p className="rounded-lg border border-border/50 px-3 py-2 text-xs text-muted-foreground">
                                {t(
                                  "No additional organization members are available for sharing."
                                )}
                              </p>
                            )}
                          </div>
                        )}
                        {internalShares.length > 0 && (
                          <div className="border-t border-border/60 pt-3">
                            <p className="mb-2 text-xs font-medium text-foreground">
                              {t("Active shares")}
                            </p>
                            <div className="max-h-40 space-y-2 overflow-y-auto pe-1">
                              {internalShares.map((entry) => (
                                <TeamShareRow
                                  key={`${entry.scope}-${entry.id}`}
                                  entry={entry}
                                  onRevoke={onRevokeInternalShare}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      {linkError && !teamOpen ? (
        <div className="absolute end-0 top-full z-50 mt-2 w-72">
          <InlineNotice tone="error">{linkError}</InlineNotice>
        </div>
      ) : null}
      <Dialog open={publicWarningOpen} onOpenChange={setPublicWarningOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Create a public meeting link?")}</DialogTitle>
            <DialogDescription>
              {t(
                "Anyone with this link can view the meeting overview without signing in. The link expires in seven days and must not be posted publicly."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <button
              type="button"
              onClick={() => setPublicWarningOpen(false)}
              className="rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-muted"
            >
              {t("Cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmPublicLink()}
              disabled={isCreatingLink}
              className="rounded-md bg-destructive px-3 py-2 text-xs font-medium text-destructive-foreground disabled:opacity-50"
            >
              {isCreatingLink ? t("Creating…") : t("Create public link")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TeamShareRow({
  entry,
  onRevoke,
}: {
  entry: MeetingInternalShareEntry;
  onRevoke?: (entry: MeetingInternalShareEntry) => Promise<void>;
}) {
  const sharerName =
    entry.sharedBy.name?.trim() || entry.sharedBy.email || t("Someone");
  const title =
    entry.scope === "direct"
      ? entry.recipient.name?.trim() ||
        entry.recipient.email ||
        t("Direct share")
      : entry.recipientCount === 1
        ? t("1 member")
        : t("{count} members", { count: entry.recipientCount });
  const subtitle =
    entry.scope === "direct"
      ? t("Shared by {name}", { name: sharerName })
      : t("Org snapshot by {name}", { name: sharerName });

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border/50 px-3 py-2">
      <div className="min-w-0">
        <p dir="auto" className="truncate text-sm font-medium text-foreground">
          {title}
        </p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {entry.canRevoke && onRevoke && (
        <button
          type="button"
          onClick={() => void onRevoke(entry)}
          className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {t("Revoke")}
        </button>
      )}
    </div>
  );
}
