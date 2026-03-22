import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CreditCardIcon, SparklesIcon, SquareArrowUp01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import {
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "../../hooks/use-billing-queries";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { type AuthUser, OrgPermission } from "../../../shared/types";
import { toast } from "../../lib/toast";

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
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const {
    data: permissions,
    isLoading: isPermissionsLoading,
    isError: isPermissionsError,
  } = useMyPermissions();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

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
  const isSubscribed = status?.subscribed ?? false;

  useEffect(() => {
    if (isSubscribed || isAccessRestricted) {
      onComplete();
    }
  }, [isAccessRestricted, isSubscribed, onComplete]);

  useEffect(() => {
    const unsubSuccess = window.collabute.billing.onSuccess(async () => {
      const latest = await refetch();
      if (latest.data?.subscribed) {
        onComplete();
      }
      toast.success("Subscription updated");
    });
    return unsubSuccess;
  }, [onComplete, refetch]);

  useEffect(() => {
    console.info("[SubscriptionSetup] Billing access state", {
      accessState: billingAccessState,
      permissionsRole: permissions?.role ?? null,
      hasOrgUpdateFromPermissions: canManageBillingFromPermissions,
      hasManageFromUser: canManageBillingFromUser,
      permissionsAuthoritative: isPermissionsAuthoritative,
      permissionsError: isPermissionsError,
    });
  }, [
    billingAccessState,
    permissions?.role,
    canManageBillingFromPermissions,
    canManageBillingFromUser,
    isPermissionsAuthoritative,
    isPermissionsError,
  ]);

  const handleStartTrial = useCallback(async () => {
    if (isBillingAccessDenied) {
      toast.error("Only organization admins/owners can manage billing.");
      return;
    }
    try {
      const { url } = await createCheckout.mutateAsync();
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      toast.error(getBillingActionErrorMessage(err));
    }
  }, [createCheckout, isBillingAccessDenied]);

  const handleUpdatePayment = useCallback(async () => {
    if (isBillingAccessDenied) {
      toast.error("Only organization admins/owners can manage billing.");
      return;
    }
    try {
      const { url } = await createPortal.mutateAsync({
        returnUrl: "collabute://billing/success",
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      toast.error(getBillingActionErrorMessage(err));
    }
  }, [createPortal, isBillingAccessDenied]);

  const cardTitle = useMemo(
    () =>
      isPastDue ? "Update payment to continue" : "Start your 30-day free trial",
    [isPastDue]
  );

  const cardDescription = useMemo(
    () =>
      isPastDue
        ? "Your subscription is past due. Update your payment method to restore access."
        : "Full access to Collabute. No credit card charged until your trial ends.",
    [isPastDue]
  );

  const trialMeta =
    status?.currentPeriodEnd && !isPastDue
      ? `Trial ends ${formatDate(status.currentPeriodEnd)}`
      : "30 days free. Cancel anytime before or after your trial ends.";

  return (
    <div className="flex h-screen w-full bg-background">
      <div className="w-[40%] flex flex-col justify-center px-12 py-8">
        <div className="absolute top-8 left-12">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="text-foreground font-medium">Subscription</span>
            <span className="text-muted-foreground">•</span>
            <span>Required to continue</span>
          </div>
        </div>

        <div className="max-w-md mx-auto w-full space-y-5">
          <div className="space-y-3">
            <Badge className="bg-primary/15 text-primary border-0 gap-1.5">
              <HugeiconsIcon icon={SparklesIcon} className="h-3 w-3" />
              30 days free
            </Badge>
            <h1 className="text-2xl font-semibold text-foreground">
              {cardTitle}
            </h1>
            <p className="text-sm text-muted-foreground">{cardDescription}</p>
            <p className="text-xs text-muted-foreground">{trialMeta}</p>
            <p className="text-xs text-muted-foreground">
              You can cancel your subscription at any time from billing settings
              or Stripe customer portal.
            </p>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <div className="h-11 rounded-md bg-muted animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
            </div>
          ) : (
            <div className="space-y-3">
              <Button
                className="w-full gap-2"
                onClick={isPastDue ? handleUpdatePayment : handleStartTrial}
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
                {isPastDue ? (
                  <>
                    <HugeiconsIcon icon={SquareArrowUp01Icon} className="h-4 w-4" />
                    Update payment
                  </>
                ) : (
                  <>
                    <HugeiconsIcon icon={CreditCardIcon} className="h-4 w-4" />
                    Start free trial
                  </>
                )}
              </Button>

              {isBillingAccessDenied && (
                <div className="rounded-lg border border-border bg-card/60 p-3 text-xs text-muted-foreground">
                  Ask your organization admin/owner to start the trial, then
                  click refresh after they add or approve you in Team settings.
                </div>
              )}

              {isPermissionsError && billingAccessState === "unknown" && (
                <div className="rounded-lg border border-border bg-card/60 p-3 text-xs text-muted-foreground">
                  Could not verify your org role yet. You can still try starting
                  the trial — if you're not allowed, we'll show an error.
                </div>
              )}

              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isRefetching}
                className="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline disabled:opacity-50"
              >
                {isRefetching ? "Checking status..." : "I've been added"}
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
