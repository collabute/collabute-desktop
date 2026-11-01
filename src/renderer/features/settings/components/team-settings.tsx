import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import {
  Airplane01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Delete02Icon,
  HourglassIcon,
  Navigation03Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deepLinkUrl } from "@shared/deep-link";
import { Button } from "@renderer/components/ui/button";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { Input } from "@renderer/components/ui/input";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import {
  useTeamMembers,
  useTeamInvitations,
  useSendInvitation,
  useRevokeInvitation,
  useApproveInvitation,
  useRejectInvitation,
  useRemoveMember,
  useUpdateMemberRole,
} from "@renderer/features/settings/hooks/use-team-queries";
import {
  useBillingEntitlement,
  useCreateCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { userFacingBillingError } from "@renderer/lib/ipc-error";
import { OrgPermission } from "@shared/types";
import type {
  AuthUser,
  BillingTier,
  TeamInvitationMutationResult,
  TeamMember,
} from "@shared/types";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { getSafeAvatarUrl } from "@renderer/lib/avatar-url";
import {
  getBillingTierForTeamSize,
  getBillingTierLabel,
  isBillingTierSufficient,
} from "@shared/lib/billing";
import { useBillingIntervalPreference } from "@renderer/features/settings/hooks/use-billing-interval-preference";
import { waitForBillingTier } from "@renderer/features/settings/lib/billing-upgrade";

function MemberAvatar({
  name,
  image,
}: {
  name: string | null;
  image: string | null;
}) {
  const [hasImageError, setHasImageError] = useState(false);
  const safeImage = getSafeAvatarUrl(image);

  useEffect(() => {
    setHasImageError(false);
  }, [safeImage]);

  if (safeImage && !hasImageError) {
    return (
      <img
        src={safeImage}
        alt={name ?? t("Member")}
        className="size-9 rounded-full object-cover"
        onError={() => setHasImageError(true)}
      />
    );
  }

  const initials = (name ?? "?")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="flex size-9 items-center justify-center rounded-full bg-foreground/[0.06] text-meta font-medium text-foreground">
      {initials}
    </div>
  );
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getPendingInvitationCount(statuses: string[]) {
  return statuses.filter(
    (status) => status === "pending" || status === "pending_approval"
  ).length;
}

/** Plan names stay in Latin except "Free", which reads as a word. */
function getPlanLabel(tier: BillingTier) {
  const label = getBillingTierLabel(tier);
  return label === "Free" ? t("Free") : label;
}

const ROLE_LABELS: Record<string, string> = {
  owner: t("Owner"),
  admin: t("Admin"),
  pm: t("PM"),
  member: t("Member"),
};

function getRoleLabel(role: string) {
  return ROLE_LABELS[role] ?? role;
}

function getTierRequirementMessage(
  requiredTier: BillingTier,
  teamSize: number,
  askAdmin = false
) {
  const values = { plan: getPlanLabel(requiredTier), count: teamSize };
  return askAdmin
    ? t(
        "This workspace needs {plan} for {count} reserved members. Ask your org admin to update billing.",
        values
      )
    : t("This workspace needs {plan} for {count} reserved members.", values);
}

type PendingBillingAction =
  | {
      type: "send_invite";
      email: string;
      requiredTier: BillingTier;
    }
  | {
      type: "approve_invitation";
      invitationId: string;
      email: string;
      requiredTier: BillingTier;
    };

export function TeamSettings() {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const [inviteSuccessMessage, setInviteSuccessMessage] = useState(() =>
    t("Invitation sent!")
  );
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [teamFeedback, setTeamFeedback] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const { data: members = [], isLoading: membersLoading } = useTeamMembers();
  const { data: invitations = [], isLoading: invitationsLoading } =
    useTeamInvitations();
  const { data: entitlement, refetch: refetchEntitlement } =
    useBillingEntitlement();
  const [billingInterval] = useBillingIntervalPreference();
  const { data: permissions } = useMyPermissions();
  const sendInvitation = useSendInvitation();
  const revokeInvitation = useRevokeInvitation();
  const approveInvitation = useApproveInvitation();
  const rejectInvitation = useRejectInvitation();
  const updateMemberRole = useUpdateMemberRole();
  const removeMember = useRemoveMember();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();

  // Permission checks
  const canInvite =
    permissions?.permissions?.includes(OrgPermission.MEMBER_INVITE) ?? false;
  const canUpdateRole =
    permissions?.permissions?.includes(OrgPermission.MEMBER_ROLE_UPDATE) ??
    false;
  const canRemove =
    permissions?.permissions?.includes(OrgPermission.MEMBER_REMOVE) ?? false;
  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;

  useEffect(() => {
    window.collabute.auth.getUser().then(setCurrentUser);
  }, []);

  const currentUserId = useMemo(
    () => currentUser?.id ?? null,
    [currentUser?.id]
  );
  const adminCount = useMemo(
    () =>
      members.filter((m) => m.role === "admin" || m.role === "owner").length,
    [members]
  );

  const pendingApprovals = useMemo(
    () => invitations.filter((inv) => inv.status === "pending_approval"),
    [invitations]
  );

  const sentInvitations = useMemo(
    () => invitations.filter((inv) => inv.status === "pending"),
    [invitations]
  );
  const pendingInvitationCount = useMemo(
    () => getPendingInvitationCount(invitations.map((inv) => inv.status)),
    [invitations]
  );
  const reservedTeamSize = members.length + pendingInvitationCount;
  const currentTier = entitlement?.currentTier ?? "starter";
  // Per-user plans (personal_v2): inviting is free and nobody pays for seats.
  const isPersonalBilling = Boolean(entitlement?.personal);
  const [pendingBillingAction, setPendingBillingAction] =
    useState<PendingBillingAction | null>(null);

  const getBillingErrorMessage = useCallback(
    (
      billingError: TeamInvitationMutationResult["billingError"],
      fallbackTeamSize: number,
      requireAdminAction = true
    ) => {
      if (!billingError) {
        return t("Billing update required.");
      }

      if (isPersonalBilling) {
        return t("Couldn't send the invitation. Try again.");
      }

      if (billingError.requiredTier) {
        const teamSize = billingError.billingTeamSize ?? fallbackTeamSize;
        return getTierRequirementMessage(
          billingError.requiredTier,
          teamSize,
          requireAdminAction
        );
      }

      return billingError.message;
    },
    [isPersonalBilling]
  );

  const handleInviteResult = useCallback(
    (result: TeamInvitationMutationResult) => {
      if (result.success) {
        const isPendingApproval =
          result.invitation?.status === "pending_approval";
        const msg = isPendingApproval
          ? t("Invite request submitted — awaiting admin approval.")
          : t("Invitation sent!");
        setInviteSuccessMessage(msg);
        setInviteSuccess(true);
        setInviteEmail("");
        setTimeout(() => setInviteSuccess(false), 4000);
        return;
      }

      if (result.billingError) {
        const billingMessage = getBillingErrorMessage(
          result.billingError,
          reservedTeamSize + 1
        );
        setInviteError(billingMessage);
        return;
      }

      setInviteError(result.error ?? t("Failed to send invitation"));
    },
    [getBillingErrorMessage, reservedTeamSize]
  );

  const sendInviteRequest = useCallback(
    async (email: string) => {
      try {
        const result = await sendInvitation.mutateAsync(email);
        handleInviteResult(result);
        return result;
      } catch (err) {
        setInviteError(
          err instanceof Error ? err.message : t("Failed to send invitation")
        );
        return null;
      }
    },
    [handleInviteResult, sendInvitation]
  );

  const launchBillingForRequiredTier = useCallback(
    async (requiredTier: BillingTier) => {
      return currentTier === "starter"
        ? createCheckout.mutateAsync({
            targetTier: requiredTier,
            billingInterval,
          })
        : createPortal.mutateAsync({
            returnUrl: deepLinkUrl("billing/success"),
            targetTier: requiredTier,
            billingInterval,
          });
    },
    [billingInterval, createCheckout, createPortal, currentTier]
  );

  const handleBillingUpgradeRequired = useCallback(
    async (email: string, requiredTier: BillingTier, nextTeamSize: number) => {
      if (!canManageBilling) {
        setInviteError(
          getTierRequirementMessage(requiredTier, nextTeamSize, true)
        );
        return;
      }

      setPendingBillingAction({
        type: "send_invite",
        email,
        requiredTier,
      });
      const planValues = { plan: getPlanLabel(requiredTier) };
      const upgradeMessage =
        currentTier === "starter"
          ? t(
              "Start a {plan} trial to continue inviting teammates.",
              planValues
            )
          : t("Upgrade to {plan} to continue inviting teammates.", planValues);

      try {
        const { url } = await launchBillingForRequiredTier(requiredTier);

        if (url) {
          await window.collabute.shell.openExternal(url);
          setTeamFeedback({
            tone: "info",
            message: upgradeMessage,
          });
        } else {
          setPendingBillingAction(null);
        }
      } catch (err) {
        setPendingBillingAction(null);
        setInviteError(
          userFacingBillingError(err, t("We couldn't open billing. Try again."))
        );
      }
    },
    [canManageBilling, currentTier, launchBillingForRequiredTier]
  );

  const handleApproveInvitation = useCallback(
    async (invitationId: string, email: string) => {
      setInviteError(null);

      try {
        const result = await approveInvitation.mutateAsync(invitationId);
        if (result.success) {
          setTeamFeedback({
            tone: "success",
            message: t("Approved invitation for {email}", { email }),
          });
          return;
        }

        if (!result.billingError) {
          const message = result.error ?? t("Failed to approve invitation");
          setTeamFeedback({ tone: "error", message });
          return;
        }

        const requiredTier = result.billingError.requiredTier;
        const billingMessage = getBillingErrorMessage(
          result.billingError,
          result.billingError.billingTeamSize ?? reservedTeamSize
        );

        if (!requiredTier || !canManageBilling || isPersonalBilling) {
          setTeamFeedback({ tone: "error", message: billingMessage });
          return;
        }

        setPendingBillingAction({
          type: "approve_invitation",
          invitationId,
          email,
          requiredTier,
        });

        try {
          const { url } = await launchBillingForRequiredTier(requiredTier);
          if (url) {
            await window.collabute.shell.openExternal(url);
            setTeamFeedback({
              tone: "info",
              message: t("Upgrade to {plan} to approve this invitation.", {
                plan: getPlanLabel(requiredTier),
              }),
            });
          } else {
            setPendingBillingAction(null);
          }
        } catch (err) {
          setPendingBillingAction(null);
          const message = userFacingBillingError(
            err,
            t("We couldn't open billing. Try again.")
          );
          setTeamFeedback({ tone: "error", message });
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : t("Failed to approve invitation");
        setTeamFeedback({ tone: "error", message });
      }
    },
    [
      approveInvitation,
      canManageBilling,
      getBillingErrorMessage,
      isPersonalBilling,
      launchBillingForRequiredTier,
      reservedTeamSize,
    ]
  );

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(async () => {
      if (!pendingBillingAction) {
        setTeamFeedback({ tone: "success", message: t("Billing updated") });
        return;
      }

      const syncedEntitlement = await waitForBillingTier(
        refetchEntitlement,
        pendingBillingAction.requiredTier
      );
      if (!syncedEntitlement) {
        setPendingBillingAction(null);
        const message = t(
          "Billing updated, but workspace limits are still syncing. Try again in a moment."
        );
        setTeamFeedback({ tone: "error", message });
        return;
      }

      const actionToResume = pendingBillingAction;
      setPendingBillingAction(null);

      if (actionToResume.type === "send_invite") {
        setTeamFeedback({
          tone: "info",
          message: t("Billing updated. Sending invitation…"),
        });
        await sendInviteRequest(actionToResume.email);
        return;
      }

      setTeamFeedback({
        tone: "info",
        message: t("Billing updated. Approving invitation…"),
      });
      await handleApproveInvitation(
        actionToResume.invitationId,
        actionToResume.email
      );
    });

    return unsub;
  }, [
    handleApproveInvitation,
    pendingBillingAction,
    refetchEntitlement,
    sendInviteRequest,
  ]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail) return;

    setInviteError(null);
    setInviteSuccess(false);

    const nextReservedTeamSize = reservedTeamSize + 1;
    const requiredTier = getBillingTierForTeamSize(nextReservedTeamSize);

    if (
      entitlement &&
      !isPersonalBilling &&
      !isBillingTierSufficient(entitlement.currentTier, requiredTier)
    ) {
      await handleBillingUpgradeRequired(
        trimmedEmail,
        requiredTier,
        nextReservedTeamSize
      );
      return;
    }

    await sendInviteRequest(trimmedEmail);
  };

  const [billingNoticeBefore = "", billingNoticeAfter = ""] = t(
    "Billing is updating. The invite to {email} goes out once the plan change finishes."
  ).split("{email}");

  const inviteActionPending =
    sendInvitation.isPending ||
    createCheckout.isPending ||
    createPortal.isPending;

  return (
    <div className="space-y-10">
      {canInvite ? (
        <SettingsSection
          label={t("Invite a teammate")}
          description={
            isPersonalBilling
              ? t("Inviting is free. Everyone who joins has their own plan.")
              : reservedTeamSize === 1
                ? t(
                    "{plan} plan · 1 reserved seat, counted from members and pending invites.",
                    { plan: getPlanLabel(currentTier) }
                  )
                : t(
                    "{plan} plan · {count} reserved seats, counted from members and pending invites.",
                    { plan: getPlanLabel(currentTier), count: reservedTeamSize }
                  )
          }
        >
          <form onSubmit={handleInvite} className="flex gap-2 p-3">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              disabled={inviteActionPending}
              aria-label={t("Teammate email")}
              className="h-10 flex-1 rounded-full border-transparent bg-foreground/[0.04] px-4"
            />
            <Button
              type="submit"
              disabled={inviteActionPending || !inviteEmail.trim()}
              className="h-10 rounded-full px-5"
            >
              {inviteActionPending ? (
                createCheckout.isPending || createPortal.isPending ? (
                  t("Opening billing…")
                ) : (
                  t("Sending…")
                )
              ) : (
                <>
                  <HugeiconsIcon
                    icon={Navigation03Icon}
                    weight="regular"
                    className="size-3.5"
                  />
                  {t("Invite")}
                </>
              )}
            </Button>
          </form>
          {pendingBillingAction?.type === "send_invite" ||
          inviteError ||
          inviteSuccess ? (
            <div className="space-y-1 px-5 py-3 text-small">
              {pendingBillingAction?.type === "send_invite" ? (
                <p className="text-muted-foreground">
                  {billingNoticeBefore}
                  <bdi className="text-foreground">
                    {pendingBillingAction.email}
                  </bdi>
                  {billingNoticeAfter}
                </p>
              ) : null}
              {inviteError ? (
                <p className="text-destructive">{inviteError}</p>
              ) : null}
              {inviteSuccess ? (
                <p className="text-[var(--tone-mint)]">
                  {inviteSuccessMessage}
                </p>
              ) : null}
            </div>
          ) : null}
        </SettingsSection>
      ) : (
        <SettingsSection label={t("Invite a teammate")}>
          <SettingsRow
            title={t("Ask an admin")}
            description={t("Admins invite new members to the organization.")}
          />
        </SettingsSection>
      )}

      {teamFeedback ? (
        <InlineNotice tone={teamFeedback.tone}>
          {teamFeedback.message}
        </InlineNotice>
      ) : null}

      <SettingsSection
        label={
          members.length
            ? t("Members · {count}", { count: members.length })
            : t("Members")
        }
        description={
          !(canUpdateRole || canRemove)
            ? t("Only admins can change roles or remove people.")
            : undefined
        }
      >
        {membersLoading ? (
          <SettingsRow
            title={
              <span className="text-muted-foreground">
                {t("Loading members…")}
              </span>
            }
          />
        ) : members.length === 0 ? (
          <SettingsRow title={t("No members yet")} />
        ) : (
          members.map((m) => (
            // Member rows read left to right like the profile card: names and
            // emails are usually Latin.
            <SettingsRow
              key={m.id}
              dir="ltr"
              className="py-3"
              title={
                <span className="flex items-center gap-3">
                  <MemberAvatar name={m.name} image={m.image} />
                  <span className="min-w-0">
                    <span dir="auto" className="block truncate">
                      {m.name ?? m.email}
                    </span>
                    <span
                      dir="auto"
                      className="block truncate text-small text-muted-foreground"
                    >
                      {m.email}
                      {m.jobTitle ? ` · ${m.jobTitle}` : ""}
                    </span>
                  </span>
                </span>
              }
              control={
                <>
                  {canUpdateRole && m.role !== "owner" ? (
                    <Select
                      value={m.role}
                      onValueChange={(value) => {
                        setUpdatingMemberId(m.id);
                        updateMemberRole.mutate(
                          { memberId: m.id, role: value },
                          { onSettled: () => setUpdatingMemberId(null) }
                        );
                      }}
                      disabled={
                        updateMemberRole.isPending ||
                        updatingMemberId === m.id ||
                        (m.role === "admin" && adminCount === 1)
                      }
                    >
                      <SelectTrigger
                        className="h-8 w-[112px] rounded-full"
                        title={
                          m.role === "admin" && adminCount === 1
                            ? t("At least one admin is required")
                            : undefined
                        }
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="member">{t("Member")}</SelectItem>
                        <SelectItem value="pm">{t("PM")}</SelectItem>
                        <SelectItem value="admin">{t("Admin")}</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="rounded-full bg-foreground/[0.06] px-2.5 py-1 text-meta capitalize text-muted-foreground">
                      {getRoleLabel(m.role)}
                    </span>
                  )}
                  {canRemove ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setMemberToRemove(m)}
                      disabled={currentUserId === m.userId}
                      aria-label={t("Remove {name}", {
                        name: m.name ?? m.email,
                      })}
                      title={
                        currentUserId === m.userId
                          ? t("You can’t remove yourself")
                          : t("Remove member")
                      }
                      className="rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
                    </Button>
                  ) : null}
                </>
              }
            />
          ))
        )}
      </SettingsSection>

      {!invitationsLoading && pendingApprovals.length > 0 ? (
        <SettingsSection
          label={t("Awaiting approval · {count}", {
            count: pendingApprovals.length,
          })}
        >
          {pendingApprovals.map((inv) => (
            <SettingsRow
              key={inv.id}
              className="py-3"
              title={
                <span className="flex items-center gap-3">
                  <InviteMark icon={HourglassIcon} tone="sand" />
                  <span className="min-w-0">
                    <span className="block truncate">
                      <bdi>{inv.email}</bdi>
                    </span>
                    <span className="block text-small text-muted-foreground">
                      {inv.inviterName
                        ? t("Requested {date} by {name}", {
                            date: formatDate(inv.createdAt),
                            name: inv.inviterName,
                          })
                        : t("Requested {date}", {
                            date: formatDate(inv.createdAt),
                          })}
                    </span>
                  </span>
                </span>
              }
              control={
                canInvite ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void handleApproveInvitation(inv.id, inv.email)
                      }
                      disabled={
                        createCheckout.isPending ||
                        createPortal.isPending ||
                        approveInvitation.isPending ||
                        rejectInvitation.isPending
                      }
                      className="gap-1 rounded-full"
                    >
                      <HugeiconsIcon
                        icon={CheckmarkCircle01Icon}
                        className="size-3.5 text-[var(--tone-mint)]"
                      />
                      {t("Approve")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => rejectInvitation.mutate(inv.id)}
                      disabled={
                        approveInvitation.isPending ||
                        rejectInvitation.isPending
                      }
                      aria-label={t("Decline {email}", { email: inv.email })}
                      className="rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
                    </Button>
                  </>
                ) : undefined
              }
            />
          ))}
        </SettingsSection>
      ) : null}

      {sentInvitations.length > 0 || invitationsLoading ? (
        <SettingsSection
          label={
            sentInvitations.length
              ? t("Invited · {count}", { count: sentInvitations.length })
              : t("Invited")
          }
        >
          {invitationsLoading ? (
            <SettingsRow
              title={
                <span className="text-muted-foreground">
                  {t("Loading invitations…")}
                </span>
              }
            />
          ) : (
            sentInvitations.map((inv) => (
              <SettingsRow
                key={inv.id}
                className="py-3"
                title={
                  <span className="flex items-center gap-3">
                    <InviteMark icon={Airplane01Icon} />
                    <span className="min-w-0">
                      <span className="block truncate">
                        <bdi>{inv.email}</bdi>
                      </span>
                      <span className="block text-small text-muted-foreground">
                        {inv.inviterName
                          ? t("Invited {date} by {name}", {
                              date: formatDate(inv.createdAt),
                              name: inv.inviterName,
                            })
                          : t("Invited {date}", {
                              date: formatDate(inv.createdAt),
                            })}
                      </span>
                    </span>
                  </span>
                }
                control={
                  canInvite ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() =>
                        revokeInvitation.mutate(inv.id, {
                          onSuccess: () =>
                            setTeamFeedback({
                              tone: "success",
                              message: t("Removed invitation for {email}", {
                                email: inv.email,
                              }),
                            }),
                          onError: (error) =>
                            setTeamFeedback({
                              tone: "error",
                              message:
                                error instanceof Error
                                  ? error.message
                                  : t("Failed to remove invitation"),
                            }),
                        })
                      }
                      disabled={revokeInvitation.isPending}
                      aria-label={t("Remove invitation for {email}", {
                        email: inv.email,
                      })}
                      title={t("Remove invitation")}
                      className="rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
                    </Button>
                  ) : undefined
                }
              />
            ))
          )}
        </SettingsSection>
      ) : null}
      <Dialog
        open={!!memberToRemove}
        onOpenChange={(open) => !open && setMemberToRemove(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Remove member")}</DialogTitle>
            <DialogDescription>
              {t(
                "Are you sure you want to remove {name} from the organization? This action cannot be undone.",
                { name: memberToRemove?.name ?? memberToRemove?.email ?? "" }
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMemberToRemove(null)}
            >
              {t("Cancel")}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (!memberToRemove) return;
                removeMember.mutate(memberToRemove.id, {
                  onSuccess: () =>
                    setTeamFeedback({
                      tone: "success",
                      message: t("Member removed"),
                    }),
                  onSettled: () => setMemberToRemove(null),
                });
              }}
              disabled={removeMember.isPending}
            >
              {removeMember.isPending ? t("Removing…") : t("Remove member")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InviteMark({
  icon,
  tone = "muted",
}: {
  icon: IconSvgElement;
  tone?: "muted" | "sand";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full border border-dashed",
        tone === "sand"
          ? "border-[var(--tone-sand)]/50 text-[var(--tone-sand)]"
          : "border-border text-muted-foreground"
      )}
    >
      <HugeiconsIcon icon={icon} weight="regular" className="size-3.5" />
    </span>
  );
}
