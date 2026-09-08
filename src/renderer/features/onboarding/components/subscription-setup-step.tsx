import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CreditCardIcon,
  SparklesIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { Badge } from "@renderer/components/ui/badge";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useBillingEntitlement,
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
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
  const rawMessage =
    error instanceof Error ? error.message : "Failed to open checkout";
  const lowerMessage = rawMessage.toLowerCase();
  if (
    lowerMessage.includes("403") ||
    lowerMessage.includes("forbidden") ||
    lowerMessage.includes("missing required permissions") ||
    lowerMessage.includes("org:update") ||
    lowerMessage.includes("admin")
  ) {
    return "Only organization admins/owners can manage billing.";
  }
  return rawMessage;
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

  const cardTitle = useMemo(() => {
    if (isPastDue) {
      return "Update payment to continue";
    }
    if (currentTier === "starter") {
      return `Start your ${targetTierLabel} trial`;
    }
    return `Upgrade to ${targetTierLabel}`;
  }, [currentTier, isPastDue, targetTierLabel]);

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

  return (
    <div className="flex h-screen w-full bg-background">
      <div className="w-[40%] flex flex-col justify-center px-12 py-8">
        <div className="absolute top-8 left-12">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="text-foreground font-medium">Billing</span>
            <span className="text-muted-foreground">•</span>
            <span>Required to continue</span>
          </div>
        </div>

        <div className="max-w-md mx-auto w-full space-y-5">
          <div className="space-y-3">
            <Badge className="bg-primary/15 text-primary border-0 gap-1.5">
              <HugeiconsIcon icon={SparklesIcon} className="h-3 w-3" />
              {TRIAL_DAYS} days free
            </Badge>
            <h1 className="text-2xl font-semibold text-foreground">
              {cardTitle}
            </h1>
            <p className="text-sm text-muted-foreground">{cardDescription}</p>
            <p className="text-xs text-muted-foreground">{trialMeta}</p>
            <p className="text-xs text-muted-foreground">
              Reserved team size includes active members and pending invites.
            </p>
            <div className="flex gap-2 pt-2">
              {(["monthly", "annual"] as const).map((interval) => (
                <Button
                  key={interval}
                  type="button"
                  size="sm"
                  variant={billingInterval === interval ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => setBillingInterval(interval)}
                >
                  {getBillingIntervalLabel(interval)}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {getBillingIntervalLabel(billingInterval)} billing will be used
              for this plan change.
            </p>
          </div>

          {billingFeedback ? (
            <InlineNotice tone={billingFeedback.tone}>
              {billingFeedback.message}
            </InlineNotice>
          ) : null}

          {isLoading ? (
            <div className="space-y-3">
              <div className="h-11 rounded-md bg-muted animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
            </div>
          ) : (
            <div className="space-y-3">
              <Button
                className="w-full gap-2"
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
                {isPastDue || currentTier !== "starter" ? (
                  <>
                    <HugeiconsIcon
                      icon={SquareArrowUp01Icon}
                      className="h-4 w-4"
                    />
                    {isPastDue
                      ? "Update payment"
                      : `Upgrade to ${targetTierLabel}`}
                  </>
                ) : (
                  <>
                    <HugeiconsIcon icon={CreditCardIcon} className="h-4 w-4" />
                    {`Start ${targetTierLabel} trial`}
                  </>
                )}
              </Button>

              {isBillingAccessDenied && (
                <div className="rounded-lg border border-border bg-card/60 p-3 text-xs text-muted-foreground">
                  Ask your organization admin/owner to update billing, then
                  refresh after the workspace plan changes.
                </div>
              )}

              {isPermissionsError && billingAccessState === "unknown" && (
                <div className="rounded-lg border border-border bg-card/60 p-3 text-xs text-muted-foreground">
                  Could not verify your org role yet. You can still try the
                  billing action and we&apos;ll show a permission error if you
                  are not allowed.
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  void Promise.all([refetch(), refetchEntitlement()])
                }
                disabled={isRefetching}
                className="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline disabled:opacity-50"
              >
                {isRefetching ? "Checking status..." : "I've updated billing"}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="w-[60%] overflow-hidden">
        <img
          src="/app-splash.jpg"
          alt="Collabute"
          className="h-full w-full object-cover"
        />
      </div>
    </div>
  );
}
