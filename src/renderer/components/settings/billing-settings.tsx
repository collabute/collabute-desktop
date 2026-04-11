import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  RotateClockwiseIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect } from "react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import {
  useBillingEntitlement,
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "../../hooks/use-billing-queries";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { OrgPermission } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS } from "../../lib/analytics/events";
import { toast } from "../../lib/toast";
import {
  getBillingIntervalLabel,
  getDefaultPaidTier,
} from "../../../shared/lib/billing";
import { useBillingIntervalPreference } from "../../hooks/use-billing-interval-preference";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getBillingPageTierLabel(
  tier: "free" | "small_teams" | "big_teams"
): string {
  switch (tier) {
    case "small_teams":
      return "Team";
    case "big_teams":
      return "Business";
    default:
      return "Starter";
  }
}

export function BillingSettings() {
  const { data: status, isLoading, refetch, isRefetching } = useBillingStatus();
  const { data: entitlement } = useBillingEntitlement();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const { data: permissions } = useMyPermissions();

  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) ?? false;
  const isPastDue = status?.status === "past_due";
  const currentTier = status?.currentTier ?? entitlement?.currentTier ?? "free";
  const [billingInterval, setBillingInterval] = useBillingIntervalPreference(
    status?.billingInterval
  );
  const currentPlanBillingInterval = status?.billingInterval;
  const requiredTier = entitlement?.requiredTier ?? currentTier;
  const requiresPlanUpgrade = entitlement?.requiresPlanUpgrade ?? false;
  const targetTier =
    currentTier === "free" ? getDefaultPaidTier(requiredTier) : requiredTier;
  const planName = getBillingPageTierLabel(currentTier);
  const targetTierLabel = getBillingPageTierLabel(targetTier);
  const billingTeamSize = entitlement?.billingTeamSize ?? 0;
  const acceptedMemberCount =
    entitlement?.acceptedMemberCount ?? entitlement?.memberCount ?? 0;
  const pendingInviteCount = entitlement?.pendingInviteCount ?? 0;
  const meetingsUsed = entitlement?.usage.meetingsUsed ?? 0;
  const meetingsLimit = entitlement?.freeQuota.meetingsLimit ?? 10;
  const aiUsed = entitlement?.usage.aiActionsUsed ?? 0;
  const aiLimit = entitlement?.freeQuota.aiActionsLimit ?? 100;
  const meetingsPct = Math.min(
    100,
    Math.round((meetingsUsed / Math.max(meetingsLimit, 1)) * 100)
  );
  const aiPct = Math.min(
    100,
    Math.round((aiUsed / Math.max(aiLimit, 1)) * 100)
  );
  const ctaLabel = isPastDue
    ? "Update billing"
    : currentTier === "free"
      ? `Subscribe to ${targetTierLabel}`
      : requiresPlanUpgrade && currentTier !== targetTier
        ? `Upgrade to ${targetTierLabel}`
        : "Manage plan";
  const ctaDescription =
    currentTier === "free"
      ? "Starter plan with free usage limits"
      : currentTier === "small_teams"
        ? "Flat pricing for 2-4 reserved members"
        : "Flat pricing for 5+ reserved members";
  const currentPlanIntervalLabel =
    currentTier === "free"
      ? "Choose monthly or yearly billing for your next plan."
      : currentPlanBillingInterval
        ? `${getBillingIntervalLabel(currentPlanBillingInterval)} billing`
        : "Billing interval unavailable";

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(() => {
      void refetch();
      toast.success("Billing updated");
    });
    return unsub;
  }, [refetch]);

  const handleSubscribe = useCallback(async () => {
    if (!canManageBilling) {
      toast.error("Only org admins can manage billing");
      return;
    }

    trackEvent(SETTINGS_EVENTS.UPGRADED_PLAN, {
      targetTier,
      billingInterval,
    });

    try {
      const { url } = await createCheckout.mutateAsync({
        targetTier,
        billingInterval,
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to open checkout";
      toast.error(message);
    }
  }, [billingInterval, canManageBilling, createCheckout, targetTier]);

  const handleManageSubscription = useCallback(async () => {
    if (!canManageBilling) {
      toast.error("Only org admins can manage billing");
      return;
    }

    trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {
      currentTier,
      targetTier: requiresPlanUpgrade ? targetTier : currentTier,
    });

    try {
      const { url } = await createPortal.mutateAsync({
        returnUrl: "collabute://billing/success",
        targetTier: requiresPlanUpgrade ? targetTier : undefined,
        billingInterval,
      });
      if (url) {
        await window.collabute.shell.openExternal(url);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to open billing portal";
      toast.error(message);
    }
  }, [
    canManageBilling,
    createPortal,
    currentTier,
    billingInterval,
    requiresPlanUpgrade,
    targetTier,
  ]);

  const ctaAction =
    currentTier === "free" && !isPastDue
      ? handleSubscribe
      : handleManageSubscription;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-36 bg-muted rounded-lg animate-pulse" />
        <div className="h-28 bg-muted rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section>
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h3 className="text-label">Billing & subscription</h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="h-8 w-8 p-0"
            title="Refresh billing status"
          >
            <HugeiconsIcon
              icon={RotateClockwiseIcon}
              className={`h-4 w-4 ${isRefetching ? "animate-spin" : ""}`}
            />
          </Button>
        </div>

        <Card className="border-border/80">
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-lg font-medium text-foreground">
                  {planName}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {ctaDescription}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {currentPlanIntervalLabel}
                </p>
                {currentTier === "free" && (
                  <div className="mt-3 flex gap-2">
                    {(["monthly", "annual"] as const).map((interval) => (
                      <Button
                        key={interval}
                        type="button"
                        size="sm"
                        variant={
                          billingInterval === interval ? "default" : "outline"
                        }
                        className="px-3"
                        onClick={() => setBillingInterval(interval)}
                      >
                        {interval === "annual"
                          ? `Yearly${targetTier === "small_teams" ? " $299" : ""}`
                          : `Monthly${targetTier === "small_teams" ? " $29" : ""}`}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              {canManageBilling && (
                <Button
                  onClick={ctaAction}
                  disabled={createCheckout.isPending || createPortal.isPending}
                  size="sm"
                  className="px-4"
                  variant={
                    currentTier === "free" && !isPastDue ? "default" : "outline"
                  }
                >
                  {ctaLabel}
                </Button>
              )}
            </div>

            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-foreground">
                  Team billing
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Based on active members and pending invites
                </p>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  Reserved team size
                </span>
                <span className="text-foreground tabular-nums">
                  {billingTeamSize}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Active members</span>
                <span className="text-foreground tabular-nums">
                  {acceptedMemberCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Pending invites</span>
                <span className="text-foreground tabular-nums">
                  {pendingInviteCount}
                </span>
              </div>
            </div>

            {requiresPlanUpgrade && (
              <div className="pt-0.5 text-xs text-muted-foreground">
                Your current team size requires{" "}
                <span className="text-foreground font-medium">
                  {targetTierLabel}
                </span>
                .
              </div>
            )}

            {status?.pendingTierChange && (
              <div className="pt-0.5 text-xs text-muted-foreground">
                {status.pendingTierChange.direction === "downgrade"
                  ? `Scheduled to move to ${getBillingPageTierLabel(status.pendingTierChange.tier)} on ${
                      status.pendingTierChange.effectiveAt
                        ? formatDate(status.pendingTierChange.effectiveAt)
                        : "your next renewal"
                    }${
                      status.pendingTierChange.billingInterval
                        ? ` with ${getBillingIntervalLabel(
                            status.pendingTierChange.billingInterval
                          ).toLowerCase()} billing`
                        : ""
                    }.`
                  : `Scheduled to move to ${getBillingPageTierLabel(status.pendingTierChange.tier)}${
                      status.pendingTierChange.billingInterval
                        ? ` with ${getBillingIntervalLabel(
                            status.pendingTierChange.billingInterval
                          ).toLowerCase()} billing`
                        : ""
                    }.`}
              </div>
            )}

            {currentTier === "free" && (
              <div className="space-y-2.5 pt-0.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-foreground">Usage</p>
                  <p className="text-[11px] text-muted-foreground">
                    Usage on Starter
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Meetings</span>
                    <span className="text-foreground tabular-nums">
                      {meetingsUsed}/{meetingsLimit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${meetingsPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">AI actions</span>
                    <span className="text-foreground tabular-nums">
                      {aiUsed}/{aiLimit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${aiPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Stripe handles billing securely.
              </p>

              {canManageBilling && currentTier !== "free" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={handleManageSubscription}
                  disabled={createPortal.isPending}
                >
                  <HugeiconsIcon
                    icon={SquareArrowUp01Icon}
                    className="h-3.5 w-3.5"
                  />
                  Billing portal
                </Button>
              )}
            </div>

            {!canManageBilling && (
              <p className="text-xs text-muted-foreground">
                Ask your org admin to manage billing.
              </p>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
