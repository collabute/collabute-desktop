import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Airplane01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Clock01Icon,
  Delete02Icon,
  HourglassIcon,
  Navigation03Icon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deepLinkUrl } from "@shared/deep-link";
import { Button } from "@renderer/components/ui/button";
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
import { PermissionNotice } from "./permission-notice";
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
        className="w-8 h-8 rounded-full object-cover"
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
    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium text-foreground">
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

  const sectionHeading = "text-label";
  const inviteActionPending =
    sendInvitation.isPending ||
    createCheckout.isPending ||
    createPortal.isPending;

  return (
    <div className="flex flex-col gap-6">
      {/* Invite section */}
      {canInvite ? (
        <section className="flex flex-col gap-3">
          <h2 className={sectionHeading}>Invite teammates</h2>
          <p className="text-xs text-muted-foreground">
            Reserved team size is based on active members and pending invites.
          </p>
          <div className="rounded-lg border border-border bg-card/40 px-3 py-2 text-xs text-muted-foreground">
            <span className="text-foreground font-medium">
              Current plan: {getBillingTierLabel(currentTier)}
            </span>
            {` · Reserved members: ${reservedTeamSize}`}
          </div>
          <form onSubmit={handleInvite} className="flex gap-2">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              disabled={inviteActionPending}
              className="flex-1"
            />
            <Button
              type="submit"
              disabled={inviteActionPending || !inviteEmail.trim()}
              size="sm"
            >
              {inviteActionPending ? (
                createCheckout.isPending || createPortal.isPending ? (
                  "Opening billing..."
                ) : (
                  "Sending..."
                )
              ) : (
                <>
                  <HugeiconsIcon
                    icon={Navigation03Icon}
                    weight="regular"
                    className="w-3.5 h-3.5 mr-1.5"
                  />
                  Invite
                </>
              )}
            </Button>
          </form>
          {pendingBillingAction?.type === "send_invite" && (
            <p className="text-xs text-muted-foreground">
              Billing is updating. Your invite to{" "}
              <span className="text-foreground">
                {pendingBillingAction.email}
              </span>{" "}
              will be sent after the plan change completes.
            </p>
          )}
          {inviteError && (
            <p className="text-xs text-destructive">{inviteError}</p>
          )}
          {inviteSuccess && (
            <p className="text-xs text-success">{inviteSuccessMessage}</p>
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className={sectionHeading}>Invite teammates</h2>
          <p className="text-xs text-muted-foreground">
            Contact an admin to invite new members to your organization.
          </p>
        </section>
      )}

      {teamFeedback ? (
        <InlineNotice tone={teamFeedback.tone}>
          {teamFeedback.message}
        </InlineNotice>
      ) : null}

      {/* Members list */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={User02Icon}
            weight="regular"
            className="w-4 h-4 text-muted-foreground"
          />
          <h2 className={sectionHeading}>Members ({members.length})</h2>
        </div>

        {membersLoading ? (
          <p className="text-xs text-muted-foreground">Loading members...</p>
        ) : members.length === 0 ? (
          <p className="text-xs text-muted-foreground">No members found.</p>
        ) : (
          <div className="space-y-1">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/60"
              >
                <MemberAvatar name={m.name} image={m.image} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {m.name ?? m.email}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {m.email}
                    {m.jobTitle && ` · ${m.jobTitle}`}
                  </p>
                </div>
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
                      className="w-[120px]"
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
                  <span className="text-xs text-muted-foreground capitalize px-2 py-0.5 rounded bg-muted">
                    {m.role}
                  </span>
                )}
                {canRemove && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setMemberToRemove(m)}
                    disabled={currentUserId === m.userId}
                    aria-label={`Remove ${m.name ?? m.email}`}
                    title={
                      currentUserId === m.userId
                        ? "You can't remove yourself"
                        : "Remove member"
                    }
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <HugeiconsIcon
                      icon={Delete02Icon}
                      className="h-3.5 w-3.5"
                    />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
        {!(canUpdateRole || canRemove) && <PermissionNotice />}
      </section>

      {/* Pending approval requests (admin/owner only) */}
      {!invitationsLoading && pendingApprovals.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={HourglassIcon}
              weight="regular"
              className="w-4 h-4 text-warning"
            />
            <h2 className={sectionHeading}>
              Awaiting approval ({pendingApprovals.length})
            </h2>
          </div>
          <div className="space-y-1">
            {pendingApprovals.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/60"
              >
                <div className="w-8 h-8 rounded-full bg-warning/10 border border-dashed border-warning/30 flex items-center justify-center">
                  <HugeiconsIcon
                    icon={HourglassIcon}
                    weight="regular"
                    className="w-3.5 h-3.5 text-warning"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground truncate">
                    {inv.email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Requested {formatDate(inv.createdAt)}
                    {inv.inviterName && ` by ${inv.inviterName}`}
                  </p>
                </div>
                {canInvite && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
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
                      className="text-success hover:text-success/90 hover:bg-success/10"
                    >
                      <HugeiconsIcon
                        icon={CheckmarkCircle01Icon}
                        weight="bold"
                        className="w-3.5 h-3.5 mr-1"
                      />
                      Approve
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => rejectInvitation.mutate(inv.id)}
                      disabled={
                        approveInvitation.isPending ||
                        rejectInvitation.isPending
                      }
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <HugeiconsIcon
                        icon={Cancel01Icon}
                        weight="regular"
                        className="w-3.5 h-3.5"
                      />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pending invitations (already sent via WorkOS) */}
      {(sentInvitations.length > 0 || invitationsLoading) && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={Clock01Icon}
              weight="regular"
              className="w-4 h-4 text-muted-foreground"
            />
            <h2 className={sectionHeading}>
              Pending invitations ({sentInvitations.length})
            </h2>
          </div>

          {invitationsLoading ? (
            <p className="text-xs text-muted-foreground">
              Loading invitations...
            </p>
          ) : (
            <div className="space-y-1">
              {sentInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/60"
                >
                  <div className="w-8 h-8 rounded-full bg-muted/60 border border-dashed border-border flex items-center justify-center">
                    <HugeiconsIcon
                      icon={Airplane01Icon}
                      weight="regular"
                      className="w-3.5 h-3.5 text-muted-foreground"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">
                      {inv.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Invited {formatDate(inv.createdAt)}
                      {inv.inviterName && ` by ${inv.inviterName}`}
                    </p>
                  </div>
                  {canInvite && (
                    <Button
                      variant="ghost"
                      size="sm"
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
                                error instanceof Error
                                  ? error.message
                                  : "Failed to remove invitation",
                            }),
                        })
                      }
                      disabled={revokeInvitation.isPending}
                      aria-label={`Remove invitation for ${inv.email}`}
                      title="Remove invitation"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <HugeiconsIcon
                        icon={Delete02Icon}
                        className="w-3.5 h-3.5"
                      />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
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
