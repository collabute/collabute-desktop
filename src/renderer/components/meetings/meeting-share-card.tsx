import { useState, useCallback, useRef, useEffect, memo } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";
import type { SlackRecipientMatch } from "../../../shared/types";

interface MeetingShareCardProps {
  meetingId: string;
  meetingTitle: string;
  summary: string;
  recipients: SlackRecipientMatch[];
  actionItems?: { title: string; assigneeEmail?: string }[];
  onShare: (recipientId: string) => Promise<void>;
  onGenerateEmail: (recipientEmail: string, actionItems: string[]) => void;
  onDismiss: () => void;
  className?: string;
}

/**
 * Full-width share card for meeting summary.
 * Shows recipients matched from calendar participants to Slack users.
 */
export const MeetingShareCard = memo(function MeetingShareCard({
  meetingId,
  meetingTitle,
  summary,
  recipients,
  actionItems = [],
  onShare,
  onGenerateEmail,
  onDismiss,
  className,
}: MeetingShareCardProps) {
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(
    recipients.find(r => r.slackUserId)?.slackUserId ?? null
  );
  const [isSharing, setIsSharing] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [isHoveringSummary, setIsHoveringSummary] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const handleSummaryMouseEnter = useCallback(() => {
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHoveringSummary(true);
    }, 200);
  }, []);

  const handleSummaryMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    // Delay hiding to allow moving to popover
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHoveringSummary(false);
    }, 150);
  }, []);

  const handleShare = useCallback(async () => {
    if (isSharing || isShared || !selectedRecipientId) return;
    setIsSharing(true);
    try {
      await onShare(selectedRecipientId);
      setIsShared(true);
      setTimeout(onDismiss, 2000);
    } catch {
      setIsSharing(false);
    }
  }, [isSharing, isShared, selectedRecipientId, onShare, onDismiss]);

  const handleGenerateEmail = useCallback(() => {
    const selectedRecipient = recipients.find(r => r.slackUserId === selectedRecipientId);
    if (!selectedRecipient) return;
    
    // Filter action items for this recipient
    const recipientActionItems = actionItems
      .filter(item => item.assigneeEmail === selectedRecipient.participantEmail)
      .map(item => item.title);
    
    onGenerateEmail(selectedRecipient.participantEmail, recipientActionItems);
  }, [selectedRecipientId, recipients, actionItems, onGenerateEmail]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (showSummary) {
        setShowSummary(false);
      } else {
        onDismiss();
      }
    }
  }, [showSummary, onDismiss]);

  const selectedRecipient = recipients.find(r => r.slackUserId === selectedRecipientId);
  const showSummaryPopover = showSummary || isHoveringSummary;

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full rounded-xl",
        "border border-neutral-800/80",
        "bg-gradient-to-b from-neutral-900/95 to-neutral-950/90",
        "backdrop-blur-sm overflow-hidden",
        "shadow-lg shadow-black/10",
        className
      )}
    >
      {/* Accent line */}
      <div className="h-px bg-gradient-to-r from-transparent via-amber-500/30 to-transparent" />

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800/50">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <SlackIcon className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="text-sm font-medium text-white">Share to Slack</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Send meeting summary to a team member
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800/50 transition-colors"
          aria-label="Dismiss"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="p-5 space-y-4">
        {/* Meeting Title */}
        <div className="flex items-start gap-3">
          <div className="flex items-center justify-center w-5 h-5 rounded bg-neutral-800/60 mt-0.5 shrink-0">
            <MeetingIcon className="w-3 h-3 text-neutral-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-neutral-500 mb-0.5">Meeting</p>
            <p className="text-sm font-medium text-neutral-200 truncate">{meetingTitle}</p>
          </div>
        </div>

        {/* Summary Preview */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSummary(!showSummary)}
            onMouseEnter={handleSummaryMouseEnter}
            onMouseLeave={handleSummaryMouseLeave}
            className={cn(
              "w-full text-left",
              "rounded-lg p-3",
              "bg-neutral-800/30 hover:bg-neutral-800/50",
              "border border-neutral-700/30 hover:border-neutral-600/40",
              "transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40",
              showSummaryPopover && "bg-neutral-800/50 border-neutral-600/40"
            )}
            aria-expanded={showSummaryPopover}
            aria-label="Toggle summary preview"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <DocumentIcon className="w-3.5 h-3.5 text-neutral-500" />
                <span className="text-xs font-medium text-neutral-300">Summary</span>
              </div>
              <motion.div
                animate={{ rotate: showSummary ? 180 : 0 }}
                transition={{ duration: 0.15 }}
              >
                <ChevronIcon className="w-3.5 h-3.5 text-neutral-500" />
              </motion.div>
            </div>
            {!showSummaryPopover && (
              <p className="mt-2 text-xs text-neutral-500 line-clamp-2 leading-relaxed">
                {summary.slice(0, 150)}…
              </p>
            )}
          </button>

          {/* Summary Popover */}
          <AnimatePresence>
            {showSummaryPopover && (
              <motion.div
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                onMouseEnter={() => setIsHoveringSummary(true)}
                onMouseLeave={handleSummaryMouseLeave}
                className="mt-2 rounded-lg border border-neutral-700/50 bg-neutral-900/95 backdrop-blur-md overflow-hidden"
              >
                <div className="px-3 py-2 border-b border-neutral-800/60 bg-neutral-800/30">
                  <span className="text-[10px] font-medium text-neutral-400 uppercase tracking-wider">
                    Full Summary
                  </span>
                </div>
                <div className="px-3 py-3 max-h-48 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-neutral-700">
                  <p className="text-xs text-neutral-300 leading-relaxed whitespace-pre-wrap">
                    {summary}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Recipient Selection */}
        <div>
          <p className="text-xs text-neutral-500 mb-2 flex items-center gap-1.5">
            <UserIcon className="w-3 h-3" />
            Share with
          </p>
          
          {recipients.length === 0 ? (
            <div className="rounded-lg bg-neutral-800/30 border border-neutral-700/30 p-3">
              <p className="text-xs text-neutral-500 text-center">
                No participants found. Connect your calendar to see meeting attendees.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {recipients.map((recipient) => (
                <button
                  key={recipient.participantEmail}
                  type="button"
                  onClick={() => recipient.slackUserId && setSelectedRecipientId(recipient.slackUserId)}
                  disabled={!recipient.slackUserId}
                  className={cn(
                    "w-full flex items-center gap-3 p-2.5 rounded-lg",
                    "transition-all duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40",
                    recipient.slackUserId === selectedRecipientId
                      ? "bg-amber-500/10 border border-amber-500/30"
                      : "bg-neutral-800/30 border border-neutral-700/30 hover:bg-neutral-800/50 hover:border-neutral-600/40",
                    !recipient.slackUserId && "opacity-50 cursor-not-allowed"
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
                      <div className="w-8 h-8 rounded-full bg-neutral-700 flex items-center justify-center">
                        <span className="text-xs font-medium text-neutral-300">
                          {recipient.participantName.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    {/* Match indicator */}
                    {recipient.slackUserId && (
                      <div className={cn(
                        "absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-neutral-900",
                        recipient.matchConfidence === "high" && "bg-emerald-500",
                        recipient.matchConfidence === "medium" && "bg-amber-500",
                        recipient.matchConfidence === "low" && "bg-orange-500",
                      )} />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0 text-left">
                    <p className={cn(
                      "text-sm font-medium truncate",
                      recipient.slackUserId === selectedRecipientId ? "text-amber-200" : "text-neutral-200"
                    )}>
                      {recipient.slackUserName || recipient.participantName}
                    </p>
                    <p className="text-xs text-neutral-500 truncate">
                      {recipient.participantEmail}
                    </p>
                  </div>

                  {/* Status */}
                  {recipient.slackUserId ? (
                    <SlackIcon className={cn(
                      "w-4 h-4 shrink-0",
                      recipient.slackUserId === selectedRecipientId ? "text-amber-400" : "text-neutral-500"
                    )} />
                  ) : (
                    <span className="text-[10px] text-neutral-500 shrink-0">Not on Slack</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 px-5 py-4 border-t border-neutral-800/50 bg-neutral-950/30">
        <button
          type="button"
          onClick={handleGenerateEmail}
          disabled={!selectedRecipient}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg",
            "text-xs font-medium",
            "bg-neutral-800/60 hover:bg-neutral-800",
            "text-neutral-300 hover:text-white",
            "border border-neutral-700/40 hover:border-neutral-600/60",
            "transition-all duration-150",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500",
            "disabled:opacity-50 disabled:cursor-not-allowed"
          )}
        >
          <MailIcon className="w-4 h-4" />
          Email Instead
        </button>
        <button
          type="button"
          onClick={handleShare}
          disabled={isSharing || isShared || !selectedRecipientId}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg",
            "text-xs font-medium",
            "transition-all duration-150",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500",
            "disabled:cursor-not-allowed",
            isShared
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:border-amber-500/50 disabled:opacity-50"
          )}
        >
          {isShared ? (
            <>
              <CheckIcon className="w-4 h-4" />
              Sent
            </>
          ) : isSharing ? (
            <>
              <LoadingSpinner className="w-4 h-4" />
              Sending…
            </>
          ) : (
            <>
              <SendIcon className="w-4 h-4" />
              Send to Slack
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
});

// Icons
function SlackIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function MeetingIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function MailIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function LoadingSpinner({ className }: { className?: string }) {
  return (
    <svg className={cn("animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}
