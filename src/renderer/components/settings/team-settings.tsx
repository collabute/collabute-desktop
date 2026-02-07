import { useState } from "react";
import { Send, X, Clock, Users } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  useTeamMembers,
  useTeamInvitations,
  useSendInvitation,
  useRevokeInvitation,
} from "../../hooks/use-team-queries";

function MemberAvatar({ name, image }: { name: string | null; image: string | null }) {
  if (image) {
    return (
      <img
        src={image}
        alt={name ?? "Member"}
        className="w-8 h-8 rounded-full object-cover"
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

  const { data: members = [], isLoading: membersLoading } = useTeamMembers();
  const { data: invitations = [], isLoading: invitationsLoading } =
    useTeamInvitations();
  const sendInvitation = useSendInvitation();
  const revokeInvitation = useRevokeInvitation();

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail) return;

    setInviteError(null);
    setInviteSuccess(false);

    sendInvitation.mutate(trimmedEmail, {
      onSuccess: (result) => {
        if (result.success) {
          setInviteSuccess(true);
          setInviteEmail("");
          setTimeout(() => setInviteSuccess(false), 3000);
        } else {
          setInviteError(result.error ?? "Failed to send invitation");
        }
      },
      onError: (err) => {
        setInviteError(
          err instanceof Error ? err.message : "Failed to send invitation",
        );
      },
    });
  };

  return (
    <div className="space-y-8">
      {/* Invite section */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Invite teammates</h2>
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
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Invite
              </>
            )}
          </Button>
        </form>
        {inviteError && (
          <p className="text-xs text-destructive">{inviteError}</p>
        )}
        {inviteSuccess && (
          <p className="text-xs text-green-500">Invitation sent!</p>
        )}
      </section>

      {/* Members list */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">
            Members ({members.length})
          </h2>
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
                <span className="text-xs text-muted-foreground capitalize">
                  {m.role}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pending invitations */}
      {(invitations.length > 0 || invitationsLoading) && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground">
              Pending invitations ({invitations.length})
            </h2>
          </div>

          {invitationsLoading ? (
            <p className="text-xs text-muted-foreground">Loading invitations...</p>
          ) : (
            <div className="space-y-1">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/60"
                >
                  <div className="w-8 h-8 rounded-full bg-muted/60 border border-dashed border-border flex items-center justify-center">
                    <Send className="w-3.5 h-3.5 text-muted-foreground" />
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
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => revokeInvitation.mutate(inv.id)}
                    disabled={revokeInvitation.isPending}
                    className="text-muted-foreground hover:text-red-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
