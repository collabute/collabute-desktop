import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Airplane01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import {
  useSendInvitation,
  useTeamInvitations,
  useTeamMembers,
} from "@renderer/features/settings/hooks/use-team-queries";
import {
  useBillingEntitlement,
  useCreateCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { userFacingBillingError } from "@renderer/lib/ipc-error";
import { OrgPermission, type BillingTier } from "@shared/types";
import {
  getBillingTierForTeamSize,
  getBillingTierLabel,
  isBillingTierSufficient,
} from "@shared/lib/billing";
import { useBillingIntervalPreference } from "@renderer/features/settings/hooks/use-billing-interval-preference";
import { waitForBillingTier } from "@renderer/features/settings/lib/billing-upgrade";
import { deepLinkUrl } from "@shared/deep-link";
import { t } from "@renderer/lib/i18n";

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Plan names stay in Latin except "Free", which reads as a word. */
function getPlanLabel(tier: BillingTier) {
  const label = getBillingTierLabel(tier);
  return label === "Free" ? t("Free") : label;
}

function getPendingInvitationCount(statuses: string[]) {
  return statuses.filter(
    (status) => status === "pending" || status === "pending_approval"
  ).length;
}

export function InviteModal({ isOpen, onClose }: InviteModalProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pendingInviteAfterBilling, setPendingInviteAfterBilling] = useState<{
    email: string;
    requiredTier: BillingTier;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sendInvitation = useSendInvitation();
  const { data: members = [] } = useTeamMembers({ enabled: isOpen });
  const { data: invitations = [] } = useTeamInvitations({ enabled: isOpen });
  const { data: entitlement, refetch: refetchEntitlement } =
    useBillingEntitlement();
  const [billingInterval] = useBillingIntervalPreference();
  const { data: permissions } = useMyPermissions();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();

  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const pendingInvitationCount = useMemo(
    () => getPendingInvitationCount(invitations.map((inv) => inv.status)),
    [invitations]
  );
  const reservedTeamSize = members.length + pendingInvitationCount;
  const currentTier = entitlement?.currentTier ?? "starter";
  const isActionPending =
    sendInvitation.isPending ||
    createCheckout.isPending ||
    createPortal.isPending;

  useEffect(() => {
    if (isOpen) {
      setEmail("");
      setError(null);
      setSuccess(false);
      setPendingInviteAfterBilling(null);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const sendInviteRequest = useCallback(
    async (targetEmail: string) => {
      try {
        const result = await sendInvitation.mutateAsync(targetEmail);
        if (result.success) {
          setSuccess(true);
          setEmail("");
          setTimeout(() => onClose(), 1500);
          return;
        }

        if (result.billingError) {
          setError(
            result.billingError.requiredTier
              ? t(
                  "Your workspace needs {plan} before inviting more members. Open Billing in Settings to continue.",
                  { plan: getPlanLabel(result.billingError.requiredTier) }
                )
              : t("{message} Open Billing in Settings to continue.", {
                  message: result.billingError.message,
                })
          );
          return;
        }

        setError(result.error ?? t("Failed to send invitation"));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : t("Failed to send invitation")
        );
      }
    },
    [onClose, sendInvitation]
  );

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(async () => {
      if (!pendingInviteAfterBilling) {
        return;
      }

      const syncedEntitlement = await waitForBillingTier(
        refetchEntitlement,
        pendingInviteAfterBilling.requiredTier
      );
      if (!syncedEntitlement) {
        setPendingInviteAfterBilling(null);
        setError(
          t(
            "Billing updated, but your workspace limits are still syncing. Try sending the invite again in a moment."
          )
        );
        return;
      }

      const queuedEmail = pendingInviteAfterBilling.email;
      setPendingInviteAfterBilling(null);
      await sendInviteRequest(queuedEmail);
    });

    return unsub;
  }, [pendingInviteAfterBilling, refetchEntitlement, sendInviteRequest]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail) {
        setError(t("Email is required"));
        return;
      }

      setError(null);
      setSuccess(false);

      const nextReservedTeamSize = reservedTeamSize + 1;
      const requiredTier = getBillingTierForTeamSize(nextReservedTeamSize);

      if (
        entitlement &&
        !isBillingTierSufficient(entitlement.currentTier, requiredTier)
      ) {
        if (!canManageBilling) {
          setError(
            t(
              "Your workspace needs {plan} before inviting more members. Ask your org admin to update billing.",
              { plan: getPlanLabel(requiredTier) }
            )
          );
          return;
        }

        setPendingInviteAfterBilling({
          email: trimmedEmail,
          requiredTier,
        });

        try {
          const { url } =
            currentTier === "starter"
              ? await createCheckout.mutateAsync({
                  targetTier: requiredTier,
                  billingInterval,
                })
              : await createPortal.mutateAsync({
                  returnUrl: deepLinkUrl("billing/success"),
                  targetTier: requiredTier,
                  billingInterval,
                });

          if (url) {
            await window.collabute.shell.openExternal(url);
          } else {
            setPendingInviteAfterBilling(null);
          }
        } catch (err) {
          setPendingInviteAfterBilling(null);
          setError(
            userFacingBillingError(
              err,
              t("We couldn't open billing. Try again.")
            )
          );
        }
        return;
      }

      await sendInviteRequest(trimmedEmail);
    },
    [
      canManageBilling,
      createCheckout,
      createPortal,
      currentTier,
      billingInterval,
      email,
      entitlement,
      reservedTeamSize,
      sendInviteRequest,
    ]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-sm mx-4 bg-background border border-border rounded-lg shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">
            {t("Invite Teammate")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded"
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              weight="regular"
              className="w-4 h-4"
            />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="invite-email"
              className="text-xs font-medium text-muted-foreground"
            >
              {t("Email address")}
            </label>
            <Input
              ref={inputRef}
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              disabled={isActionPending}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            {t("Current plan: {plan}. Reserved members: {count}", {
              plan: getPlanLabel(currentTier),
              count: reservedTeamSize,
            })}
          </p>

          {error && <p className="text-xs text-destructive">{error}</p>}
          {success && (
            <p className="text-xs text-[var(--tone-mint)]">
              {t("Invitation sent!")}
            </p>
          )}
          {pendingInviteAfterBilling && (
            <p className="text-xs text-muted-foreground">
              {t(
                "Billing is updating. The invite will be sent after the plan change completes."
              )}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isActionPending}
            >
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={isActionPending || !email.trim()}>
              {isActionPending ? (
                createCheckout.isPending || createPortal.isPending ? (
                  t("Opening billing…")
                ) : (
                  t("Sending…")
                )
              ) : (
                <>
                  <HugeiconsIcon
                    icon={Airplane01Icon}
                    weight="regular"
                    className="w-3.5 h-3.5 me-1.5"
                  />
                  {t("Send Invite")}
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
