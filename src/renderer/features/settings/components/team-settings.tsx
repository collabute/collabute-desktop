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
        alt={name ?? "Member"}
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
    <div className="flex size-9 items-center justify-center rounded-full bg-foreground/[0.06] text-[12px] font-medium text-foreground">
      {initials}
    </div>
  );
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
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

function getTierRequirementMessage(
  requiredTier: BillingTier,
  teamSize: number
) {
  return `This workspace needs ${getBillingTierLabel(requiredTier)} for ${teamSize} reserved members.`;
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
  const [inviteSuccessMessage, setInviteSuccessMessage] =
    useState("Invitation sent!");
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
  const [pendingBillingAction, setPendingBillingAction] =
    useState<PendingBillingAction | null>(null);

  const getBillingErrorMessage = useCallback(
    (
      billingError: TeamInvitationMutationResult["billingError"],
      fallbackTeamSize: number,
      requireAdminAction = true
    ) => {
      if (!billingError) {
        return "Billing update required.";
      }

      if (billingError.requiredTier) {
        const teamSize = billingError.billingTeamSize ?? fallbackTeamSize;
        const suffix = requireAdminAction
          ? " Ask your org admin to update billing."
          : "";
        return `${getTierRequirementMessage(billingError.requiredTier, teamSize)}${suffix}`;
      }

      return billingError.message;
    },
    []
  );

  const handleInviteResult = useCallback(
    (result: TeamInvitationMutationResult) => {
      if (result.success) {
        const isPendingApproval =
          result.invitation?.status === "pending_approval";
        const msg = isPendingApproval
          ? "Invite request submitted — awaiting admin approval."
          : "Invitation sent!";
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

      setInviteError(result.error ?? "Failed to send invitation");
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
          err instanceof Error ? err.message : "Failed to send invitation"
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
          `${getTierRequirementMessage(requiredTier, nextTeamSize)} Ask your org admin to update billing.`
        );
        return;
      }

      setPendingBillingAction({
        type: "send_invite",
        email,
        requiredTier,
      });
      const actionLabel =
        currentTier === "starter"
          ? `Start ${getBillingTierLabel(requiredTier)} trial`
          : `Upgrade to ${getBillingTierLabel(requiredTier)}`;

      try {
        const { url } = await launchBillingForRequiredTier(requiredTier);

        if (url) {
          await window.collabute.shell.openExternal(url);
          setTeamFeedback({
            tone: "info",
            message: `${actionLabel} to continue inviting teammates.`,
          });
        } else {
          setPendingBillingAction(null);
        }
      } catch (err) {
        setPendingBillingAction(null);
        setInviteError(
          userFacingBillingError(err, "We couldn't open billing. Try again.")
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
            message: `Approved invitation for ${email}`,
          });
          return;
        }

        if (!result.billingError) {
          const message = result.error ?? "Failed to approve invitation";
          setTeamFeedback({ tone: "error", message });
          return;
        }

        const requiredTier = result.billingError.requiredTier;
        const billingMessage = getBillingErrorMessage(
          result.billingError,
          result.billingError.billingTeamSize ?? reservedTeamSize
        );

        if (!requiredTier || !canManageBilling) {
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
              message: `Upgrade to ${getBillingTierLabel(requiredTier)} to approve this invitation.`,
            });
          } else {
            setPendingBillingAction(null);
          }
        } catch (err) {
          setPendingBillingAction(null);
          const message = userFacingBillingError(
            err,
            "We couldn't open billing. Try again."
          );
          setTeamFeedback({ tone: "error", message });
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to approve invitation";
        setTeamFeedback({ tone: "error", message });
      }
    },
    [
      approveInvitation,
      canManageBilling,
      getBillingErrorMessage,
      launchBillingForRequiredTier,
      reservedTeamSize,
    ]
  );

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(async () => {
      if (!pendingBillingAction) {
        setTeamFeedback({ tone: "success", message: "Billing updated" });
        return;
      }

      const syncedEntitlement = await waitForBillingTier(
        refetchEntitlement,
        pendingBillingAction.requiredTier
      );
      if (!syncedEntitlement) {
        setPendingBillingAction(null);
        const message =
          "Billing updated, but workspace limits are still syncing. Try again in a moment.";
        setTeamFeedback({ tone: "error", message });
        return;
      }

      const actionToResume = pendingBillingAction;
      setPendingBillingAction(null);

      if (actionToResume.type === "send_invite") {
        setTeamFeedback({
          tone: "info",
          message: "Billing updated. Sending invitation…",
        });
        await sendInviteRequest(actionToResume.email);
        return;
      }

      setTeamFeedback({
        tone: "info",
        message: "Billing updated. Approving invitation…",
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

  const inviteActionPending =
    sendInvitation.isPending ||
    createCheckout.isPending ||
    createPortal.isPending;

  return (
    <div className="space-y-10">
      {canInvite ? (
        <SettingsSection
          label="Invite a teammate"
          description={`${getBillingTierLabel(currentTier)} plan · ${reservedTeamSize} reserved ${reservedTeamSize === 1 ? "seat" : "seats"}, counted from members and pending invites.`}
        >
          <form onSubmit={handleInvite} className="flex gap-2 p-3">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              disabled={inviteActionPending}
              aria-label="Teammate email"
              className="h-10 flex-1 rounded-full border-transparent bg-foreground/[0.04] px-4"
            />
            <Button
              type="submit"
              disabled={inviteActionPending || !inviteEmail.trim()}
              className="h-10 rounded-full px-5"
            >
              {inviteActionPending ? (
                createCheckout.isPending || createPortal.isPending ? (
                  "Opening billing…"
                ) : (
                  "Sending…"
                )
              ) : (
                <>
                  <HugeiconsIcon icon={Navigation03Icon} weight="regular" className="size-3.5" />
                  Invite
                </>
              )}
            </Button>
          </form>
          {pendingBillingAction?.type === "send_invite" || inviteError || inviteSuccess ? (
            <div className="space-y-1 px-5 py-3 text-[13px]">
              {pendingBillingAction?.type === "send_invite" ? (
                <p className="text-muted-foreground">
                  Billing is updating. The invite to{" "}
                  <span className="text-foreground">{pendingBillingAction.email}</span> goes out once
                  the plan change finishes.
                </p>
              ) : null}
              {inviteError ? <p className="text-destructive">{inviteError}</p> : null}
              {inviteSuccess ? (
                <p className="text-[var(--tone-mint)]">{inviteSuccessMessage}</p>
              ) : null}
            </div>
          ) : null}
        </SettingsSection>
      ) : (
        <SettingsSection label="Invite a teammate">
          <SettingsRow
            title="Ask an admin"
            description="Admins invite new members to the organization."
          />
        </SettingsSection>
      )}

      {teamFeedback ? (
        <InlineNotice tone={teamFeedback.tone}>{teamFeedback.message}</InlineNotice>
      ) : null}

      <SettingsSection
        label={`Members${members.length ? ` · ${members.length}` : ""}`}
        description={!(canUpdateRole || canRemove) ? "Only admins can change roles or remove people." : undefined}
      >
        {membersLoading ? (
          <SettingsRow title={<span className="text-muted-foreground">Loading members…</span>} />
        ) : members.length === 0 ? (
          <SettingsRow title="No members yet" />
        ) : (
          members.map((m) => (
            <SettingsRow
              key={m.id}
              className="py-3"
              title={
                <span className="flex items-center gap-3">
                  <MemberAvatar name={m.name} image={m.image} />
                  <span className="min-w-0">
                    <span className="block truncate">{m.name ?? m.email}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">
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
                            ? "At least one admin is required"
                            : undefined
                        }
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="member">Member</SelectItem>
                        <SelectItem value="pm">PM</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="rounded-full bg-foreground/[0.06] px-2.5 py-1 text-[12px] capitalize text-muted-foreground">
                      {m.role}
                    </span>
                  )}
                  {canRemove ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setMemberToRemove(m)}
                      disabled={currentUserId === m.userId}
                      aria-label={`Remove ${m.name ?? m.email}`}
                      title={currentUserId === m.userId ? "You can’t remove yourself" : "Remove member"}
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
        <SettingsSection label={`Awaiting approval · ${pendingApprovals.length}`}>
          {pendingApprovals.map((inv) => (
            <SettingsRow
              key={inv.id}
              className="py-3"
              title={
                <span className="flex items-center gap-3">
                  <InviteMark icon={HourglassIcon} tone="sand" />
                  <span className="min-w-0">
                    <span className="block truncate">{inv.email}</span>
                    <span className="block text-[13px] text-muted-foreground">
                      Requested {formatDate(inv.createdAt)}
                      {inv.inviterName ? ` by ${inv.inviterName}` : ""}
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
                      onClick={() => void handleApproveInvitation(inv.id, inv.email)}
                      disabled={
                        createCheckout.isPending ||
                        createPortal.isPending ||
                        approveInvitation.isPending ||
                        rejectInvitation.isPending
                      }
                      className="gap-1 rounded-full"
                    >
                      <HugeiconsIcon icon={CheckmarkCircle01Icon} className="size-3.5 text-[var(--tone-mint)]" />
                      Approve
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => rejectInvitation.mutate(inv.id)}
                      disabled={approveInvitation.isPending || rejectInvitation.isPending}
                      aria-label={`Decline ${inv.email}`}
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
          label={`Invited${sentInvitations.length ? ` · ${sentInvitations.length}` : ""}`}
        >
          {invitationsLoading ? (
            <SettingsRow title={<span className="text-muted-foreground">Loading invitations…</span>} />
          ) : (
            sentInvitations.map((inv) => (
              <SettingsRow
                key={inv.id}
                className="py-3"
                title={
                  <span className="flex items-center gap-3">
                    <InviteMark icon={Airplane01Icon} />
                    <span className="min-w-0">
                      <span className="block truncate">{inv.email}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        Invited {formatDate(inv.createdAt)}
                        {inv.inviterName ? ` by ${inv.inviterName}` : ""}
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
                              message: `Removed invitation for ${inv.email}`,
                            }),
                          onError: (error) =>
                            setTeamFeedback({
                              tone: "error",
                              message:
                                error instanceof Error ? error.message : "Failed to remove invitation",
                            }),
                        })
                      }
                      disabled={revokeInvitation.isPending}
                      aria-label={`Remove invitation for ${inv.email}`}
                      title="Remove invitation"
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
            <DialogTitle>Remove member</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove{" "}
              {memberToRemove?.name ?? memberToRemove?.email} from the
              organization? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMemberToRemove(null)}
            >
              Cancel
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
                      message: "Member removed",
                    }),
                  onSettled: () => setMemberToRemove(null),
                });
              }}
              disabled={removeMember.isPending}
            >
              {removeMember.isPending ? "Removing..." : "Remove member"}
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
