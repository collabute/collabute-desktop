import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Airplane01Icon,
  Cancel01Icon,
  CheckListIcon,
  Clock01Icon,
  Delete02Icon,
  HourglassIcon,
  Navigation03Icon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  useTeamMembers,
  useTeamInvitations,
  useSendInvitation,
  useRevokeInvitation,
  useApproveInvitation,
  useRejectInvitation,
  useRemoveMember,
  useUpdateMemberRole,
} from "../../hooks/use-team-queries";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { OrgPermission } from "../../../shared/types";
import type { AuthUser, TeamMember } from "../../../shared/types";
import { PermissionNotice } from "./permission-notice";
import { toast } from "../../lib/toast";
import { getSafeAvatarUrl } from "../../lib/avatar-url";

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

export function TeamSettings() {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const [inviteSuccessMessage, setInviteSuccessMessage] =
    useState("Invitation sent!");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  const { data: members = [], isLoading: membersLoading } = useTeamMembers();
  const { data: invitations = [], isLoading: invitationsLoading } =
    useTeamInvitations();
  const { data: permissions } = useMyPermissions();
  const sendInvitation = useSendInvitation();
  const revokeInvitation = useRevokeInvitation();
  const approveInvitation = useApproveInvitation();
  const rejectInvitation = useRejectInvitation();
  const updateMemberRole = useUpdateMemberRole();
  const removeMember = useRemoveMember();

  // Permission checks
  const canInvite =
    permissions?.permissions?.includes(OrgPermission.MEMBER_INVITE) ?? false;
  const canUpdateRole =
    permissions?.permissions?.includes(OrgPermission.MEMBER_ROLE_UPDATE) ??
    false;
  const canRemove =
    permissions?.permissions?.includes(OrgPermission.MEMBER_REMOVE) ?? false;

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

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail) return;

    setInviteError(null);
    setInviteSuccess(false);

    sendInvitation.mutate(trimmedEmail, {
      onSuccess: (result) => {
        if (result.success) {
          const isPendingApproval =
            result.invitation?.status === "pending_approval";
          const msg = isPendingApproval
            ? "Invite request submitted — awaiting admin approval."
            : "Invitation sent!";
          setInviteSuccessMessage(msg);
          setInviteSuccess(true);
          setInviteEmail("");
          toast.success(msg);
          setTimeout(() => setInviteSuccess(false), 4000);
        } else {
          setInviteError(result.error ?? "Failed to send invitation");
        }
      },
      onError: (err) => {
        setInviteError(
          err instanceof Error ? err.message : "Failed to send invitation"
        );
      },
    });
  };

  const sectionHeading = "text-label";

  return (
    <div className="flex flex-col gap-6">
      {/* Invite section */}
      {canInvite ? (
        <section className="flex flex-col gap-3">
          <h2 className={sectionHeading}>Invite teammates</h2>
          <p className="text-xs text-muted-foreground">
            Send an email invitation to add new members to your organization.
          </p>
          <form onSubmit={handleInvite} className="flex gap-2">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              disabled={sendInvitation.isPending}
              className="flex-1"
            />
            <Button
              type="submit"
              disabled={sendInvitation.isPending || !inviteEmail.trim()}
              size="sm"
            >
              {sendInvitation.isPending ? (
                "Sending..."
              ) : (
                <>
                  <HugeiconsIcon icon={Navigation03Icon} weight="regular" className="w-3.5 h-3.5 mr-1.5" />
                  Invite
                </>
              )}
            </Button>
          </form>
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

      {/* Members list */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <HugeiconsIcon icon={User02Icon} weight="regular" className="w-4 h-4 text-muted-foreground" />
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
                    <HugeiconsIcon icon={Delete02Icon} className="h-3.5 w-3.5" />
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
            <HugeiconsIcon icon={HourglassIcon} weight="regular" className="w-4 h-4 text-warning" />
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
                  <HugeiconsIcon icon={HourglassIcon} weight="regular" className="w-3.5 h-3.5 text-warning" />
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
                      onClick={() => approveInvitation.mutate(inv.id)}
                      disabled={
                        approveInvitation.isPending ||
                        rejectInvitation.isPending
                      }
                      className="text-success hover:text-success/90 hover:bg-success/10"
                    >
                      <HugeiconsIcon icon={CheckListIcon} weight="bold" className="w-3.5 h-3.5 mr-1" />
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
                      <HugeiconsIcon icon={Cancel01Icon} weight="regular" className="w-3.5 h-3.5" />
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
            <HugeiconsIcon icon={Clock01Icon} weight="regular" className="w-4 h-4 text-muted-foreground" />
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
                    <HugeiconsIcon icon={Airplane01Icon} weight="regular" className="w-3.5 h-3.5 text-muted-foreground" />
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
                      onClick={() => revokeInvitation.mutate(inv.id)}
                      disabled={revokeInvitation.isPending}
                      aria-label={`Remove invitation for ${inv.email}`}
                      title="Remove invitation"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <HugeiconsIcon icon={Delete02Icon} className="w-3.5 h-3.5" />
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
                  onSuccess: () => toast.success("Member removed"),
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
