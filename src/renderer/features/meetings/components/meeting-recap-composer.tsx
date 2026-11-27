/* ─────────────────────────────────────────────────────────
 * Share recap drawer
 *
 * One side panel for every way a meeting leaves the app. Link
 * comes first: copy a private or public link. Slack and Email send
 * the recap (attendees picked by default) with the exact message
 * shown and editable; email goes out in the Collabute template.
 * Team gives teammates access. Past shares sit at the bottom.
 * ───────────────────────────────────────────────────────── */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Cancel01Icon,
  Copy01Icon,
  Globe02Icon,
  Link02Icon,
  LockIcon,
  Mail01Icon,
  Search01Icon,
  Tick02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { getSafeAvatarUrl } from "@renderer/lib/avatar-url";
import { Streamdown } from "streamdown";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import { Button } from "@renderer/components/ui/button";
import { Switch } from "@renderer/components/ui/switch";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  buildGmailComposeUrl,
  isValidEmail,
  normalizeEmailList,
  parseRecapMessage,
  stripLeadingTitle,
  type RecapBlock,
  toPlainTextMessage,
  toSlackMessage,
} from "../lib/share-recap-message";
import type {
  MeetingInternalShareEntry,
  MeetingTrailMessageStep,
  ShareLinkInfo,
  SlackRecipientMatch,
  TeamMember,
} from "@shared/types";

export type RecapChannel = "link" | "slack" | "email" | "team";

type LinkMode = "private" | "public";

type SendState = "sending" | "sent" | "failed";

export interface MeetingRecapComposerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Channel to show when the drawer opens. */
  initialChannel?: RecapChannel;
  meetingTitle: string;
  /** The first draft of the message. */
  defaultDraft: string;
  attendees: SlackRecipientMatch[];
  attendeeMatchError?: string | null;
  currentUserEmail?: string | null;
  currentUserName?: string | null;
  /** Teammates who aren't in the meeting. */
  organizationMembers: TeamMember[];
  internalShares: MeetingInternalShareEntry[];
  internalShareFeedback?: { tone: "success" | "error"; message: string } | null;
  sentHistory: MeetingTrailMessageStep[];
  isInternalShareBusy?: boolean;
  onSendSlack: (input: {
    slackUserId: string;
    message: string;
  }) => Promise<void>;
  /** Send the recap in the Collabute email template. */
  onSendEmail: (input: {
    to: string[];
    message: string;
    includeLink: boolean;
  }) => Promise<{ failed: string[] }>;
  /** Fallback: open a plain Gmail draft instead. */
  onOpenGmailDraft?: (input: { to: string[]; gmailUrl: string }) => void;
  onShareWithMembers?: (userIds: string[]) => Promise<boolean>;
  onShareWithOrganization?: () => Promise<void>;
  onRevokeInternalShare?: (entry: MeetingInternalShareEntry) => Promise<void>;
  /**
   * The meeting's link in this mode: reuses the live one when it matches,
   * otherwise makes one (which turns the previous link off).
   */
  onCreateLink?: (accessMode: "public" | "private") => Promise<string>;
  /** The live link whatever its mode, or a new private one when there's none. */
  onEnsureLink?: () => Promise<string>;
  /** The meeting's live link, if it has one. */
  activeLink?: ShareLinkInfo | null;
}

/** The gateway's limit on one recap email. */
const MAX_EMAIL_RECIPIENTS = 20;

export function MeetingRecapComposer({
  open,
  onOpenChange,
  initialChannel,
  meetingTitle,
  defaultDraft,
  attendees,
  attendeeMatchError,
  currentUserEmail,
  currentUserName,
  organizationMembers,
  internalShares,
  internalShareFeedback,
  sentHistory,
  isInternalShareBusy = false,
  onSendSlack,
  onSendEmail,
  onOpenGmailDraft,
  onShareWithMembers,
  onShareWithOrganization,
  onRevokeInternalShare,
  onCreateLink,
  onEnsureLink,
  activeLink = null,
}: MeetingRecapComposerProps) {
  const selfEmail = currentUserEmail?.trim().toLowerCase() ?? null;
  const people = useMemo(
    () =>
      attendees.filter(
        (person) => person.participantEmail.toLowerCase() !== selfEmail
      ),
    [attendees, selfEmail]
  );
  const slackReachable = useMemo(
    () => people.filter((person) => person.slackUserId),
    [people]
  );
  const showTeam = Boolean(onShareWithMembers || onShareWithOrganization);

  const preferredChannel: RecapChannel =
    initialChannel ?? (onCreateLink ? "link" : "slack");

  const [channel, setChannel] = useState<RecapChannel>(preferredChannel);
  const [draft, setDraft] = useState(defaultDraft);
  const [includeLink, setIncludeLink] = useState(true);
  const [slackPicked, setSlackPicked] = useState<Set<string>>(new Set());
  const [emailPicked, setEmailPicked] = useState<Set<string>>(new Set());
  const [extraEmails, setExtraEmails] = useState<string[]>([]);
  const [emailInput, setEmailInput] = useState("");
  const [teamPicked, setTeamPicked] = useState<Set<string>>(new Set());
  const [teamQuery, setTeamQuery] = useState("");
  const [sendStates, setSendStates] = useState<Record<string, SendState>>({});
  const [isSending, setIsSending] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [linkMode, setLinkMode] = useState<LinkMode>("private");
  const slackTouchedRef = useRef(false);
  const [copiedMode, setCopiedMode] = useState<LinkMode | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  // Fresh state each time the drawer opens.
  useEffect(() => {
    if (!open) return;
    setChannel(preferredChannel);
    setDraft(defaultDraft);
    setIsEditing(false);
    setIncludeLink(Boolean(onCreateLink));
    slackTouchedRef.current = false;
    setSlackPicked(
      new Set(slackReachable.map((person) => person.slackUserId as string))
    );
    setEmailPicked(new Set(people.map((person) => person.participantEmail)));
    setExtraEmails([]);
    setEmailInput("");
    setTeamPicked(new Set());
    setTeamQuery("");
    setSendStates({});
    setLinkMode(activeLink?.accessMode ?? "private");
    setCopiedMode(null);
    setNotice(null);
    // Only on open; the lists settle while the drawer is closed.
  }, [open]);

  // Slack matches can land after the drawer opens (right after a meeting
  // ends). Pick them up until the person changes the selection themselves.
  useEffect(() => {
    if (!open || slackTouchedRef.current) return;
    setSlackPicked(
      new Set(slackReachable.map((person) => person.slackUserId as string))
    );
  }, [open, slackReachable]);

  const emailRecipients = useMemo(
    () => normalizeEmailList([...emailPicked, ...extraEmails]),
    [emailPicked, extraEmails]
  );

  const recipientCount =
    channel === "slack"
      ? Array.from(slackPicked).filter((id) => sendStates[id] !== "sent").length
      : channel === "email"
        ? emailRecipients.filter((email) => sendStates[email] !== "sent").length
        : channel === "team"
          ? teamPicked.size
          : 1;

  const toggle = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    key: string
  ) =>
    setter((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const addExtraEmail = useCallback(() => {
    const value = emailInput.trim().toLowerCase();
    if (!isValidEmail(value)) return;
    if (!people.some((person) => person.participantEmail === value)) {
      setExtraEmails((current) =>
        current.includes(value) ? current : [...current, value]
      );
    } else {
      setEmailPicked((current) => new Set(current).add(value));
    }
    setEmailInput("");
  }, [emailInput, people]);

  const getLink = useCallback(
    async (mode: LinkMode): Promise<string> => {
      if (!onCreateLink) throw new Error(t("Links aren't available here."));
      return onCreateLink(mode);
    },
    [onCreateLink]
  );

  const resolveLink = useCallback(async (): Promise<string | null> => {
    if (!includeLink || !onEnsureLink) return null;
    return onEnsureLink();
  }, [includeLink, onEnsureLink]);

  const emailOverLimit =
    channel === "email" &&
    emailRecipients.filter((email) => sendStates[email] !== "sent").length >
      MAX_EMAIL_RECIPIENTS;

  const handleSend = useCallback(async () => {
    if (isSending || recipientCount === 0) return;
    setNotice(null);
    setIsSending(true);
    try {
      if (channel === "link") {
        const url = await getLink(linkMode);
        await window.collabute.clipboard.writeText(url);
        setCopiedMode(linkMode);
        setTimeout(() => setCopiedMode(null), 2000);
      } else if (channel === "slack") {
        const link = await resolveLink();
        const message = toSlackMessage(draft, link);
        const targets = slackReachable.filter(
          (person) =>
            person.slackUserId &&
            slackPicked.has(person.slackUserId) &&
            sendStates[person.slackUserId] !== "sent"
        );
        let failed = 0;
        for (const person of targets) {
          const id = person.slackUserId as string;
          setSendStates((current) => ({ ...current, [id]: "sending" }));
          try {
            await onSendSlack({ slackUserId: id, message });
            setSendStates((current) => ({ ...current, [id]: "sent" }));
          } catch {
            failed += 1;
            setSendStates((current) => ({ ...current, [id]: "failed" }));
          }
        }
        setNotice(
          failed === 0
            ? {
                tone: "success",
                message:
                  targets.length === 1
                    ? t("Recap sent on Slack.")
                    : t("Recap sent to {count} people on Slack.", {
                        count: targets.length,
                      }),
              }
            : {
                tone: "error",
                message: t("{count} couldn't be sent. Try them again.", {
                  count: failed,
                }),
              }
        );
      } else if (channel === "email") {
        const to = emailRecipients.filter(
          (email) => sendStates[email] !== "sent"
        );
        // The gateway puts the meeting's live link on the button, so make
        // sure there is one before sending.
        const withLink = Boolean(await resolveLink());
        const mark = (emails: string[], state: SendState) =>
          setSendStates((current) => ({
            ...current,
            ...Object.fromEntries(emails.map((email) => [email, state])),
          }));
        mark(to, "sending");
        try {
          const { failed } = await onSendEmail({
            to,
            message: stripLeadingTitle(draft, meetingTitle),
            includeLink: withLink,
          });
          const failedSet = new Set(failed);
          const sent = to.filter((email) => !failedSet.has(email));
          mark(sent, "sent");
          mark(failed, "failed");
          setNotice(
            failed.length === 0
              ? {
                  tone: "success",
                  message:
                    sent.length === 1
                      ? t("Recap emailed.")
                      : t("Recap emailed to {count} people.", {
                          count: sent.length,
                        }),
                }
              : {
                  tone: "error",
                  message: t("{count} couldn't be sent. Try them again.", {
                    count: failed.length,
                  }),
                }
          );
        } catch (error) {
          mark(to, "failed");
          throw error;
        }
      } else if (onShareWithMembers) {
        const shared = await onShareWithMembers(Array.from(teamPicked));
        if (shared) setTeamPicked(new Set());
      }
    } catch (error) {
      setNotice({
        tone: "error",
        message:
          error instanceof Error ? error.message : t("Something went wrong."),
      });
    } finally {
      setIsSending(false);
    }
  }, [
    isSending,
    recipientCount,
    channel,
    getLink,
    linkMode,
    resolveLink,
    draft,
    slackReachable,
    slackPicked,
    sendStates,
    onSendSlack,
    emailRecipients,
    meetingTitle,
    onSendEmail,
    onShareWithMembers,
    teamPicked,
  ]);

  const openGmailDraft = useCallback(async () => {
    if (!onOpenGmailDraft || emailRecipients.length === 0) return;
    const link = await resolveLink().catch(() => null);
    onOpenGmailDraft({
      to: emailRecipients,
      gmailUrl: buildGmailComposeUrl({
        to: emailRecipients,
        subject: t("Recap: {title}", { title: meetingTitle }),
        body: toPlainTextMessage(draft, link),
      }),
    });
  }, [onOpenGmailDraft, emailRecipients, resolveLink, meetingTitle, draft]);

  const sendLabel =
    channel === "link"
      ? copiedMode === linkMode
        ? t("Copied")
        : linkMode === "public"
          ? t("Create and copy public link")
          : t("Copy link")
      : channel === "team"
        ? recipientCount === 0
          ? t("Give access")
          : t("Give access to {count}", { count: recipientCount })
        : channel === "email"
          ? recipientCount === 0
            ? t("Send email")
            : t("Send email to {count}", { count: recipientCount })
          : recipientCount === 0
            ? t("Send")
            : t("Send to {count}", { count: recipientCount });

  const sharedWithOrganization = internalShares.some(
    (entry) => entry.scope === "organization"
  );

  // Teammates who already have a direct share aren't offered again.
  const shareableMembers = useMemo(() => {
    const withAccess = new Set(
      internalShares.flatMap((entry) =>
        entry.scope === "direct" ? [entry.recipient.userId] : []
      )
    );
    return organizationMembers.filter(
      (member) => !withAccess.has(member.userId)
    );
  }, [organizationMembers, internalShares]);

  const filteredMembers = useMemo(() => {
    const query = teamQuery.trim().toLowerCase();
    if (!query) return shareableMembers;
    return shareableMembers.filter(
      (member) =>
        member.email.toLowerCase().includes(query) ||
        (member.name ?? "").toLowerCase().includes(query)
    );
  }, [shareableMembers, teamQuery]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ui-overlay fixed inset-0 z-50 bg-black/25" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className={cn(
            "ui-sheet fixed inset-y-2 end-2 z-50 flex w-[min(440px,calc(100vw-1rem))] flex-col overflow-hidden",
            "rounded-[var(--radius-dialog)] border border-border bg-popover shadow-[var(--shadow-floating)] outline-none"
          )}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-border/70 px-5 pb-4 pt-5">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-base font-semibold tracking-tight text-foreground">
                {t("Share")}
              </DialogPrimitive.Title>
              <p
                dir="auto"
                className="mt-0.5 truncate text-xs text-muted-foreground"
              >
                {meetingTitle}
              </p>
            </div>
            <DialogPrimitive.Close
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t("Close")}
            >
              <HugeiconsIcon icon={Cancel01Icon} className="size-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {/* Channel */}
            <div
              role="radiogroup"
              aria-label={t("Share via")}
              className="flex gap-1 rounded-[var(--radius-control)] border border-border bg-muted/50 p-1"
            >
              {onCreateLink && (
                <ChannelOption
                  active={channel === "link"}
                  onSelect={() => setChannel("link")}
                  icon={
                    <HugeiconsIcon icon={Link02Icon} className="size-3.5" />
                  }
                  label={t("Link")}
                />
              )}
              <ChannelOption
                active={channel === "slack"}
                onSelect={() => setChannel("slack")}
                icon={
                  <img
                    src="/slack-logo.png"
                    alt=""
                    className="size-3.5 object-contain"
                  />
                }
                label={t("Slack")}
              />
              <ChannelOption
                active={channel === "email"}
                onSelect={() => setChannel("email")}
                icon={<HugeiconsIcon icon={Mail01Icon} className="size-3.5" />}
                label={t("Email")}
              />
              {showTeam && (
                <ChannelOption
                  active={channel === "team"}
                  onSelect={() => setChannel("team")}
                  icon={
                    <HugeiconsIcon icon={UserGroupIcon} className="size-3.5" />
                  }
                  label={t("Team")}
                />
              )}
            </div>

            {channel === "link" && onCreateLink && (
              <LinkPanel
                mode={linkMode}
                onModeChange={(mode) => {
                  setLinkMode(mode);
                  setNotice(null);
                }}
                url={
                  activeLink?.accessMode === linkMode
                    ? activeLink.shareUrl
                    : null
                }
                replaces={
                  activeLink && activeLink.accessMode !== linkMode
                    ? activeLink.accessMode
                    : null
                }
                copied={copiedMode === linkMode}
              />
            )}

            {/* Recipients */}
            {channel === "slack" && (
              <section>
                <SectionLabel
                  trailing={
                    slackReachable.length > 1 ? (
                      <SelectAllToggle
                        allSelected={slackPicked.size === slackReachable.length}
                        onToggle={(all) => {
                          slackTouchedRef.current = true;
                          setSlackPicked(
                            all
                              ? new Set(
                                  slackReachable.map(
                                    (person) => person.slackUserId as string
                                  )
                                )
                              : new Set()
                          );
                        }}
                      />
                    ) : null
                  }
                >
                  {t("To · attendees")}
                </SectionLabel>
                {attendeeMatchError ? (
                  <InlineNotice tone="error" className="mb-2">
                    {attendeeMatchError}
                  </InlineNotice>
                ) : null}
                {people.length === 0 ? (
                  <EmptyLine>
                    {t("No attendees with an email address.")}
                  </EmptyLine>
                ) : (
                  <div className="-mx-2 space-y-0.5">
                    {people.map((person) => {
                      const id = person.slackUserId;
                      return (
                        <PersonRow
                          key={person.participantEmail}
                          name={person.slackUserName || person.participantName}
                          detail={
                            id
                              ? person.participantEmail
                              : t("Not on Slack. Send by email instead.")
                          }
                          avatarUrl={person.slackAvatarUrl}
                          checked={Boolean(id && slackPicked.has(id))}
                          disabled={!id}
                          state={id ? sendStates[id] : undefined}
                          onToggle={() => {
                            if (!id) return;
                            slackTouchedRef.current = true;
                            toggle(setSlackPicked, id);
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {channel === "email" && (
              <section>
                <SectionLabel>{t("To")}</SectionLabel>
                <div className="-mx-2 space-y-0.5">
                  {people.map((person) => (
                    <PersonRow
                      key={person.participantEmail}
                      name={person.participantName}
                      detail={person.participantEmail}
                      avatarUrl={person.slackAvatarUrl}
                      checked={emailPicked.has(person.participantEmail)}
                      onToggle={() =>
                        toggle(setEmailPicked, person.participantEmail)
                      }
                    />
                  ))}
                  {extraEmails.map((email) => (
                    <PersonRow
                      key={email}
                      name={email}
                      detail={t("Added by you")}
                      checked
                      onToggle={() =>
                        setExtraEmails((current) =>
                          current.filter((value) => value !== email)
                        )
                      }
                    />
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="email"
                    dir="ltr"
                    value={emailInput}
                    onChange={(event) => setEmailInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === ",") {
                        event.preventDefault();
                        addExtraEmail();
                      }
                    }}
                    placeholder={t("Add an email address")}
                    aria-label={t("Add an email address")}
                    className="h-8 min-w-0 flex-1 rounded-[var(--radius-control)] border border-border bg-muted/40 px-2.5 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={!isValidEmail(emailInput)}
                    onClick={addExtraEmail}
                  >
                    {t("Add")}
                  </Button>
                </div>
              </section>
            )}

            {channel === "team" && (
              <section className="space-y-4">
                {onShareWithOrganization && (
                  <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-border/70 px-3 py-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <HugeiconsIcon icon={UserGroupIcon} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">
                        {t("Everyone in your organization")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {sharedWithOrganization
                          ? t("Everyone here already has access.")
                          : t("Everyone who's a member today can open it.")}
                      </p>
                    </div>
                    {sharedWithOrganization ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tone-mint)]">
                        <HugeiconsIcon icon={Tick02Icon} className="size-3.5" />
                        {t("Shared")}
                      </span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isInternalShareBusy}
                        onClick={() => void onShareWithOrganization()}
                      >
                        {t("Share")}
                      </Button>
                    )}
                  </div>
                )}
                {onShareWithMembers && !sharedWithOrganization && (
                  <div>
                    <SectionLabel>{t("Or pick teammates")}</SectionLabel>
                    {shareableMembers.length > 6 && (
                      <div className="relative mb-2">
                        <HugeiconsIcon
                          icon={Search01Icon}
                          className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                        />
                        <input
                          value={teamQuery}
                          onChange={(event) => setTeamQuery(event.target.value)}
                          placeholder={t("Search teammates")}
                          aria-label={t("Search teammates")}
                          className="h-8 w-full rounded-[var(--radius-control)] border border-border bg-muted/40 ps-8 pe-2.5 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-accent/40"
                        />
                      </div>
                    )}
                    {shareableMembers.length === 0 ? (
                      <EmptyLine>
                        {t("Everyone on your team already has it.")}
                      </EmptyLine>
                    ) : (
                      <div className="-mx-2 max-h-64 space-y-0.5 overflow-y-auto">
                        {filteredMembers.map((member) => (
                          <PersonRow
                            key={member.userId}
                            name={member.name?.trim() || member.email}
                            detail={member.email}
                            avatarUrl={member.image}
                            checked={teamPicked.has(member.userId)}
                            onToggle={() =>
                              toggle(setTeamPicked, member.userId)
                            }
                          />
                        ))}
                      </div>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t(
                        "They'll find it in their meetings. Attendees already have access."
                      )}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Message */}
            {(channel === "slack" || channel === "email") && (
              <section>
                <SectionLabel
                  trailing={
                    <div className="flex items-center gap-3">
                      {draft !== defaultDraft && (
                        <button
                          type="button"
                          onClick={() => setDraft(defaultDraft)}
                          className="text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          {t("Reset")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsEditing((editing) => !editing)}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {isEditing ? t("Preview") : t("Edit")}
                      </button>
                    </div>
                  }
                >
                  {t("Message")}
                </SectionLabel>
                {isEditing ? (
                  <textarea
                    dir="auto"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    rows={12}
                    autoFocus
                    aria-label={t("Message")}
                    className="w-full resize-y rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2.5 font-mono text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    aria-label={t("Edit message")}
                    className={cn(
                      "group relative block max-h-80 w-full overflow-hidden rounded-[var(--radius-control)] border border-border text-start transition-colors hover:border-foreground/20",
                      channel === "email"
                        ? "bg-muted/40 p-3"
                        : "bg-background/60 px-4 py-3.5"
                    )}
                  >
                    {channel === "email" ? (
                      <EmailTemplateFrame
                        meetingTitle={meetingTitle}
                        senderName={currentUserName || currentUserEmail || ""}
                        showButton={includeLink && Boolean(onCreateLink)}
                      >
                        <RecapEmailBody
                          blocks={parseRecapMessage(
                            stripLeadingTitle(draft, meetingTitle)
                          )}
                        />
                      </EmailTemplateFrame>
                    ) : (
                      <RecapMarkdown draft={draft} />
                    )}
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-background/90 to-transparent"
                    />
                  </button>
                )}
                {onCreateLink && (
                  <label className="mt-2 flex cursor-pointer items-center justify-between gap-3 text-sm text-foreground">
                    <span>
                      {t("Add a link to the meeting")}
                      <span className="block text-xs text-muted-foreground">
                        {activeLink?.accessMode === "public"
                          ? t("Uses the meeting's current public link.")
                          : t("Only people with access can open it.")}
                      </span>
                    </span>
                    <Switch
                      checked={includeLink}
                      onCheckedChange={setIncludeLink}
                      aria-label={t("Add a link to the meeting")}
                    />
                  </label>
                )}
              </section>
            )}

            {/* Already shared */}
            <ShareHistory
              sentHistory={sentHistory}
              internalShares={internalShares}
              onRevoke={onRevokeInternalShare}
            />
          </div>

          {/* Footer */}
          <div className="border-t border-border/70 px-5 py-3.5">
            {(notice ??
              (channel === "team" ? internalShareFeedback : null)) && (
              <InlineNotice
                tone={(notice ?? internalShareFeedback)!.tone}
                className="mb-3"
              >
                {(notice ?? internalShareFeedback)!.message}
              </InlineNotice>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {emailOverLimit
                  ? t("Up to {count} people per email", {
                      count: MAX_EMAIL_RECIPIENTS,
                    })
                  : channel === "slack" && people.length > slackReachable.length
                    ? t("{count} not on Slack", {
                        count: people.length - slackReachable.length,
                      })
                    : null}
              </p>
              {channel === "email" && onOpenGmailDraft && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={emailRecipients.length === 0}
                  onClick={() => void openGmailDraft()}
                >
                  {t("Use Gmail")}
                </Button>
              )}
              <Button
                size="lg"
                disabled={
                  recipientCount === 0 ||
                  emailOverLimit ||
                  isSending ||
                  (channel === "team" && isInternalShareBusy)
                }
                onClick={() => void handleSend()}
              >
                {isSending ? t("Sending…") : sendLabel}
              </Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SectionLabel({
  children,
  trailing,
}: {
  children: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <p className="text-micro font-medium uppercase tracking-[0.07em] text-muted-foreground">
        {children}
      </p>
      {trailing}
    </div>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-[var(--radius-control)] border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
      {children}
    </p>
  );
}

function SelectAllToggle({
  allSelected,
  onToggle,
}: {
  allSelected: boolean;
  onToggle: (selectAll: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(!allSelected)}
      className="text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      {allSelected ? t("Clear") : t("Select all")}
    </button>
  );
}

function ChannelOption({
  active,
  onSelect,
  icon,
  label,
}: {
  active: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={cn(
        "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <span aria-hidden className="flex items-center">
        {icon}
      </span>
      {label}
    </button>
  );
}

function initialsOf(name: string): string {
  return (
    name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function PersonRow({
  name,
  detail,
  avatarUrl,
  checked,
  disabled = false,
  state,
  onToggle,
}: {
  name: string;
  detail: string;
  avatarUrl?: string | null;
  checked: boolean;
  disabled?: boolean;
  state?: SendState;
  onToggle: () => void;
}) {
  const safeAvatar = getSafeAvatarUrl(avatarUrl ?? null);
  return (
    <label
      className={cn(
        "flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-1.5 transition-colors",
        disabled
          ? "cursor-default opacity-50"
          : "cursor-pointer hover:bg-muted/60"
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        disabled={disabled || state === "sent"}
        onChange={onToggle}
      />
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
          checked
            ? "border-accent bg-accent text-accent-foreground"
            : "border-border bg-background"
        )}
      >
        {checked && (
          <HugeiconsIcon icon={Tick02Icon} weight="bold" className="size-3" />
        )}
      </span>
      {safeAvatar ? (
        <img
          src={safeAvatar}
          alt=""
          className="size-7 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-micro font-semibold text-foreground">
          {initialsOf(name)}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span
          dir="auto"
          className="block truncate text-sm font-medium leading-tight text-foreground"
        >
          {name}
        </span>
        <span className="block truncate text-xs leading-tight text-muted-foreground">
          {detail}
        </span>
      </span>
      {state === "sending" && (
        <span className="text-xs text-muted-foreground">{t("Sending…")}</span>
      )}
      {state === "sent" && (
        <span className="text-xs font-medium text-[var(--tone-mint)]">
          {t("Sent")}
        </span>
      )}
      {state === "failed" && (
        <span className="text-xs font-medium text-destructive">
          {t("Failed")}
        </span>
      )}
    </label>
  );
}

const CHANNEL_LABEL: Record<MeetingTrailMessageStep["channel"], string> = {
  slack: "Slack",
  teams: "Teams",
  email: "Email",
  link: "Link",
};

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getIntlLocale(), {
    month: "short",
    day: "numeric",
  }).format(date);
}

function ShareHistory({
  sentHistory,
  internalShares,
  onRevoke,
}: {
  sentHistory: MeetingTrailMessageStep[];
  internalShares: MeetingInternalShareEntry[];
  onRevoke?: (entry: MeetingInternalShareEntry) => Promise<void>;
}) {
  if (sentHistory.length === 0 && internalShares.length === 0) return null;
  const sent = [...sentHistory].reverse().slice(0, 6);

  return (
    <section>
      <SectionLabel>{t("Already shared")}</SectionLabel>
      <ul className="divide-y divide-border/60 rounded-[var(--radius-control)] border border-border/70">
        {internalShares.map((entry) => {
          const name =
            entry.scope === "direct"
              ? entry.recipient.name?.trim() ||
                entry.recipient.email ||
                t("Teammate")
              : t("Everyone in your organization");
          return (
            <li
              key={`${entry.scope}-${entry.id}`}
              className="flex items-center gap-3 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-sm text-foreground">
                  {name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("Has access in Collabute · {date}", {
                    date: formatShortDate(entry.createdAt),
                  })}
                </p>
              </div>
              {entry.canRevoke && onRevoke && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => void onRevoke(entry)}
                >
                  {t("Remove")}
                </Button>
              )}
            </li>
          );
        })}
        {sent.map((step, index) => (
          <li
            key={`${step.at}-${index}`}
            className="flex items-center gap-3 px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p dir="auto" className="truncate text-sm text-foreground">
                {step.target}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("Sent on {channel} · {date}", {
                  channel: CHANNEL_LABEL[step.channel],
                  date: formatShortDate(step.at),
                })}
              </p>
            </div>
            {step.url && (
              <button
                type="button"
                onClick={() =>
                  void window.collabute.shell.openExternal(step.url as string)
                }
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {t("Open")}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The email body as the gateway template renders it (see parseRecapMessage). */
function RecapEmailBody({ blocks }: { blocks: RecapBlock[] }) {
  const bold = (text: string) =>
    text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
      part.length > 4 && part.startsWith("**") && part.endsWith("**") ? (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      ) : (
        part
      )
    );
  const lines = (items: string[]) =>
    items.map((line, index) => (
      <span key={index}>
        {index > 0 && <br />}
        {bold(line)}
      </span>
    ));

  return (
    <div dir="auto" className="text-[13px] leading-relaxed text-foreground/85">
      {blocks.map((block, index) => {
        switch (block.type) {
          case "heading":
            return (
              <p
                key={index}
                className={cn(
                  "font-semibold text-foreground",
                  index === 0 ? "mb-1" : "mb-1 mt-3"
                )}
              >
                {bold(block.content)}
              </p>
            );
          case "list-item":
            return (
              <p key={index} className="my-1 flex gap-2.5">
                <span aria-hidden className="text-accent">
                  ●
                </span>
                <span className="min-w-0">{bold(block.content)}</span>
              </p>
            );
          case "quote":
            return (
              <p
                key={index}
                className="mb-2 border-s-2 border-border ps-3 text-muted-foreground"
              >
                {lines(block.lines)}
              </p>
            );
          case "paragraph":
            return (
              <p key={index} className="mb-2">
                {lines(block.lines)}
              </p>
            );
        }
      })}
    </div>
  );
}

function RecapMarkdown({ draft }: { draft: string }) {
  return (
    <article dir="auto" className="recap-preview">
      <Streamdown mode="static" linkSafety={STREAMDOWN_LINK_SAFETY}>
        {draft}
      </Streamdown>
    </article>
  );
}

/** How the recap email looks in the inbox: our logo row, then the card. */
function EmailTemplateFrame({
  meetingTitle,
  senderName,
  showButton,
  children,
}: {
  meetingTitle: string;
  senderName: string;
  showButton: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <img src="/logo.png" alt="" className="size-4 rounded-[4px]" />
          Collabute
        </span>
        <span className="truncate text-micro text-muted-foreground">
          {t("Replies go to you")}
        </span>
      </div>
      <div className="rounded-[14px] border border-border bg-background px-4 py-4">
        <p className="text-micro font-medium uppercase tracking-[0.12em] text-muted-foreground">
          {t("Meeting recap")}
        </p>
        <p
          dir="auto"
          className="mt-1 font-display text-lg leading-tight text-foreground"
        >
          {meetingTitle}
        </p>
        {senderName && (
          <p className="mb-3 mt-1 text-xs text-muted-foreground">
            {t("Shared by {name} via Collabute", { name: senderName })}
          </p>
        )}
        {children}
        {showButton && (
          <span className="mt-1 inline-flex h-8 items-center rounded-[8px] bg-primary px-3 text-xs font-medium text-primary-foreground">
            {t("Open meeting notes")}
          </span>
        )}
      </div>
    </div>
  );
}

function LinkPanel({
  mode,
  onModeChange,
  url,
  replaces,
  copied,
}: {
  mode: LinkMode;
  onModeChange: (mode: LinkMode) => void;
  url: string | null;
  /** The live link's mode when copying would replace it. */
  replaces: LinkMode | null;
  copied: boolean;
}) {
  return (
    <section className="space-y-3">
      <div
        role="radiogroup"
        aria-label={t("Who can open the link")}
        className="divide-y divide-border/60 overflow-hidden rounded-[var(--radius-control)] border border-border/70"
      >
        <LinkModeOption
          active={mode === "private"}
          onSelect={() => onModeChange("private")}
          icon={LockIcon}
          title={t("Private link")}
          detail={t("Only people with access can open it.")}
        />
        <LinkModeOption
          active={mode === "public"}
          onSelect={() => onModeChange("public")}
          icon={Globe02Icon}
          title={t("Public link")}
          detail={t("No sign-in needed. Expires in 7 days.")}
        />
      </div>
      {replaces && (
        <InlineNotice tone="warning">
          {replaces === "public"
            ? t(
                "This turns off the current public link. Anyone you sent it to loses access."
              )
            : t(
                "This turns off the current private link. Links you already sent stop working."
              )}
        </InlineNotice>
      )}
      {mode === "public" && (
        <InlineNotice tone="warning">
          {t(
            "Anyone with it can read the overview without signing in, for 7 days. Don't post it publicly."
          )}
        </InlineNotice>
      )}
      <div className="flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-background/60 px-3">
        <HugeiconsIcon
          icon={copied ? Tick02Icon : Copy01Icon}
          className={cn(
            "size-3.5 shrink-0",
            copied ? "text-[var(--tone-mint)]" : "text-muted-foreground"
          )}
        />
        <span
          dir="ltr"
          className={cn(
            "min-w-0 flex-1 truncate font-mono text-xs",
            url ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {url ??
            (mode === "public"
              ? t("A public link is made when you copy it")
              : t("The link is made when you copy it"))}
        </span>
      </div>
    </section>
  );
}

function LinkModeOption({
  active,
  onSelect,
  icon,
  title,
  detail,
}: {
  active: boolean;
  onSelect: () => void;
  icon: typeof LockIcon;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 px-3 py-2.5 text-start transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50",
        active ? "bg-muted/60" : "hover:bg-muted/40"
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <HugeiconsIcon icon={icon} className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">
          {title}
        </span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded-full border",
          active ? "border-accent" : "border-border"
        )}
      >
        {active && <span className="size-2 rounded-full bg-accent" />}
      </span>
    </button>
  );
}
