import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CreditCardIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  OnboardingHeadline,
  OnboardingShell,
  SceneNote,
} from "./onboarding-shell";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useBillingEntitlement,
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { userFacingBillingError } from "@renderer/lib/ipc-error";
import { type AuthUser, OrgPermission } from "@shared/types";
import {
  getBillingIntervalLabel,
  isBillingEntitlementUnavailable,
  getBillingTierLabel,
  getDefaultPaidTier,
  TRIAL_DAYS,
} from "@shared/lib/billing";
import { useBillingIntervalPreference } from "@renderer/features/settings/hooks/use-billing-interval-preference";
import { deepLinkUrl } from "@shared/deep-link";
import { waitForBillingUpgradeClear } from "@renderer/features/settings/lib/billing-upgrade";

interface SubscriptionSetupStepProps {
  onComplete: () => void;
}

type BillingAccessState = "allowed" | "denied" | "unknown";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getBillingActionErrorMessage(error: unknown): string {
  return userFacingBillingError(error, "We couldn't open billing. Try again.");
}

export function SubscriptionSetupStep({
  onComplete,
}: SubscriptionSetupStepProps) {
  const { data: status, isLoading, refetch, isRefetching } = useBillingStatus();
  const { data: entitlement, refetch: refetchEntitlement } =
    useBillingEntitlement();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const {
    data: permissions,
    isLoading: isPermissionsLoading,
    isError: isPermissionsError,
  } = useMyPermissions();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [billingFeedback, setBillingFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    let isMounted = true;
    window.collabute.auth
      .getUser()
      .then((user) => {
        if (isMounted) setCurrentUser(user);
      })
      .catch(() => {
        if (isMounted) setCurrentUser(null);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const canManageBillingFromPermissions =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const isAdminOrOwnerFromPermissions =
    permissions?.role === "admin" || permissions?.role === "owner";
  const canManageBillingFromUser =
    currentUser?.permissions?.includes(OrgPermission.ORG_UPDATE) === true ||
    currentUser?.role === "admin" ||
    currentUser?.role === "owner";
  const canManageBilling =
    canManageBillingFromPermissions ||
    isAdminOrOwnerFromPermissions ||
    canManageBillingFromUser;
  const isPermissionsAuthoritative =
    !isPermissionsLoading && !isPermissionsError && permissions !== undefined;
  const isResolvedMember = permissions?.role === "member";
  const billingAccessState: BillingAccessState = canManageBilling
    ? "allowed"
    : isPermissionsAuthoritative && isResolvedMember
      ? "denied"
      : "unknown";
  const isBillingAccessDenied = billingAccessState === "denied";

  const isAccessRestricted = status?.status === "access_restricted";
  const isPastDue = status?.status === "past_due";
  const currentTier =
    entitlement?.currentTier ?? status?.currentTier ?? "starter";
  const [billingInterval, setBillingInterval] = useBillingIntervalPreference(
    status?.billingInterval
  );
  const requiredTier = entitlement?.requiredTier ?? currentTier;
  const requiresPlanUpgrade = entitlement?.requiresPlanUpgrade;
  const targetTier =
    currentTier === "starter" ? getDefaultPaidTier(requiredTier) : requiredTier;
  const targetTierLabel = getBillingTierLabel(targetTier);
  const isEntitlementUnavailable = isBillingEntitlementUnavailable(entitlement);

  useEffect(() => {
    if (isAccessRestricted) {
      onComplete();
      return;
    }

    if (
      !entitlement ||
      isEntitlementUnavailable ||
      requiresPlanUpgrade !== false
    ) {
      return;
    }

    if (!requiresPlanUpgrade) {
      onComplete();
    }
  }, [
    entitlement,
    isAccessRestricted,
    isEntitlementUnavailable,
    onComplete,
    requiresPlanUpgrade,
  ]);

  useEffect(() => {
    const unsubSuccess = window.collabute.billing.onSuccess(async () => {
      const [latestStatus, clearedEntitlement] = await Promise.all([
        refetch(),
        waitForBillingUpgradeClear(refetchEntitlement),
      ]);
      if (
        latestStatus.data?.status === "access_restricted" ||
        clearedEntitlement?.requiresPlanUpgrade === false
      ) {
        onComplete();
        return;
      }
      setBillingFeedback({
        tone: "success",
        message: "Billing updated. Checking workspace access…",
      });
    });
    return unsubSuccess;
  }, [onComplete, refetch, refetchEntitlement]);

  const handleStartTrial = useCallback(async () => {
    setBillingFeedback(null);
    if (isBillingAccessDenied) {
      setBillingFeedback({
        tone: "error",
        message: "Only organization admins or owners can manage billing.",
      });
      return;
    }
    try {
      const { url } = await createCheckout.mutateAsync({
        targetTier,
        billingInterval,
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      setBillingFeedback({
        tone: "error",
        message: getBillingActionErrorMessage(err),
      });
    }
  }, [billingInterval, createCheckout, isBillingAccessDenied, targetTier]);

  const handleUpdatePayment = useCallback(async () => {
    setBillingFeedback(null);
    if (isBillingAccessDenied) {
      setBillingFeedback({
        tone: "error",
        message: "Only organization admins or owners can manage billing.",
      });
      return;
    }
    try {
      const { url } = await createPortal.mutateAsync({
        returnUrl: deepLinkUrl("billing/success"),
        targetTier: requiresPlanUpgrade ? targetTier : undefined,
        billingInterval,
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      setBillingFeedback({
        tone: "error",
        message: getBillingActionErrorMessage(err),
      });
    }
  }, [
    billingInterval,
    createPortal,
    isBillingAccessDenied,
    requiresPlanUpgrade,
    targetTier,
  ]);

  const cardDescription = useMemo(() => {
    if (isPastDue) {
      return "Your team billing is past due. Update your payment method to restore access.";
    }
    if (currentTier === "starter") {
      return `The Free plan is one seat. Add a payment method to start a ${TRIAL_DAYS}-day ${targetTierLabel} trial and invite teammates.`;
    }
    return `Your current workspace size requires ${targetTierLabel}. Seats are billed for active members and pending invites.`;
  }, [currentTier, isPastDue, targetTierLabel]);

  const trialMeta =
    status?.currentPeriodEnd && !isPastDue
      ? `Trial ends ${formatDate(status.currentPeriodEnd)}`
      : currentTier === "starter"
        ? `${TRIAL_DAYS} days free before billing starts. Seats are billed per active member plus pending invites.`
        : "Billing changes will apply through your Stripe customer portal.";

  const headline = isPastDue
    ? { title: "Update payment.", turn: "Keep the team going." }
    : currentTier === "starter"
      ? {
          title: "Start your trial.",
          turn: `${TRIAL_DAYS} days of ${targetTierLabel}, on us.`,
        }
      : { title: `Move to ${targetTierLabel}.`, turn: "Your team has grown." };
  const primaryLabel =
    isPastDue || currentTier !== "starter"
      ? isPastDue
        ? "Update payment"
        : `Upgrade to ${targetTierLabel}`
      : `Start ${TRIAL_DAYS}-day ${targetTierLabel} trial`;

  return (
    <OnboardingShell
      step="plan"
      aside={
        <SceneNote eyebrow="Pricing" className="mt-auto max-w-[360px]">
          <p className="font-display text-[24px] leading-tight tracking-[-0.02em]">
            Start free.
            <em className="block font-light italic">Pay as the team grows.</em>
          </p>
          <p className="mt-2 text-[13px] leading-5 text-white/75">
            One seat is free. Seats are added as you invite people, and you can
            cancel any time.
          </p>
        </SceneNote>
      }
    >
      <div className="w-full space-y-6">
        <OnboardingHeadline
          title={headline.title}
          turn={headline.turn}
          lede={cardDescription}
        />

        <div className="space-y-2">
          <div className="inline-flex rounded-full border border-border p-1">
            {(["monthly", "annual"] as const).map((interval) => (
              <button
                key={interval}
                type="button"
                aria-pressed={billingInterval === interval}
                onClick={() => setBillingInterval(interval)}
                className={
                  billingInterval === interval
                    ? "h-8 rounded-full bg-primary px-4 text-[12.5px] font-medium text-primary-foreground"
                    : "h-8 rounded-full px-4 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                }
              >
                {getBillingIntervalLabel(interval)}
              </button>
            ))}
          </div>
          <p className="text-xs leading-5 text-muted-foreground">{trialMeta}</p>
          <p className="text-xs leading-5 text-muted-foreground">
            Seats count active members and pending invites.
          </p>
        </div>

        {billingFeedback ? (
          <InlineNotice tone={billingFeedback.tone}>
            {billingFeedback.message}
          </InlineNotice>
        ) : null}

        {isLoading ? (
          <div className="space-y-3">
            <div className="h-11 w-56 rounded-full ui-skeleton" />
            <div className="h-3 w-2/3 rounded-full ui-skeleton" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                onClick={
                  isPastDue || currentTier !== "starter"
                    ? handleUpdatePayment
                    : handleStartTrial
                }
                disabled={
                  createCheckout.isPending ||
                  createPortal.isPending ||
                  isBillingAccessDenied
                }
                title={
                  isBillingAccessDenied
                    ? "Only organization admins/owners can manage billing."
                    : undefined
                }
              >
                <HugeiconsIcon
                  icon={
                    isPastDue || currentTier !== "starter"
                      ? SquareArrowUp01Icon
                      : CreditCardIcon
                  }
                  className="h-4 w-4"
                />
                {primaryLabel}
              </button>
              <button
                type="button"
                onClick={() =>
                  void Promise.all([refetch(), refetchEntitlement()])
                }
                disabled={isRefetching}
                className="text-[12.5px] font-medium text-muted-foreground underline-offset-[3px] transition-colors hover:text-foreground hover:underline disabled:opacity-50"
              >
                {isRefetching ? "Checking…" : "I've updated billing"}
              </button>
            </div>

            {isBillingAccessDenied && (
              <div className="rounded-[14px] border border-border bg-card px-4 py-3 text-xs leading-5 text-muted-foreground">
                Ask your organization admin or owner to update billing, then
                refresh once the workspace plan changes.
              </div>
            )}

            {isPermissionsError && billingAccessState === "unknown" && (
              <div className="rounded-[14px] border border-border bg-card px-4 py-3 text-xs leading-5 text-muted-foreground">
                We couldn't check your role yet. You can still try, and
                we&apos;ll say so if you&apos;re not allowed to manage billing.
              </div>
            )}

            <p className="text-[11.5px] text-muted-foreground">
              Stripe handles billing securely. Cancel any time.
            </p>
          </div>
        )}
      </div>
    </OnboardingShell>
  );
}
