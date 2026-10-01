import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  RotateClockwiseIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { deepLinkUrl } from "@shared/deep-link";
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useBillingEntitlement,
  useBillingStatus,
  useCreateCheckout,
  useCreatePortal,
} from "@renderer/features/settings/hooks/use-billing-queries";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import {
  OrgPermission,
  type AuthUser,
  type BillingInterval,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import {
  getBillableSeats,
  getBillingIntervalLabel,
  getBillingTierLabel,
  getDefaultPaidTier,
  getPaidBillingTier,
  getPaidTierPrice,
  TRIAL_DAYS,
} from "@shared/lib/billing";
import { useBillingIntervalPreference } from "@renderer/features/settings/hooks/use-billing-interval-preference";
import { userFacingBillingError } from "@renderer/lib/ipc-error";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const getBillingPageTierLabel = getBillingTierLabel;

function getBillingPagePriceLabel(
  tier: "teams" | "businesses",
  interval: BillingInterval
): string {
  const price = getPaidTierPrice(tier, interval);
  return interval === "annual" ? `$${price}/seat/yr` : `$${price}/seat/mo`;
}

export function BillingSettings() {
  const { data: status, isLoading, refetch, isRefetching } = useBillingStatus();
  const { data: entitlement } = useBillingEntitlement();
  const createCheckout = useCreateCheckout();
  const createPortal = useCreatePortal();
  const { data: permissions } = useMyPermissions();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [billingFeedback, setBillingFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const canManageBilling =
    permissions?.permissions?.includes(OrgPermission.ORG_UPDATE) === true ||
    permissions?.role === "admin" ||
    permissions?.role === "owner" ||
    currentUser?.permissions?.includes(OrgPermission.ORG_UPDATE) === true ||
    currentUser?.role === "admin" ||
    currentUser?.role === "owner";
  const isPastDue = status?.status === "past_due";
  const currentTier =
    status?.currentTier ?? entitlement?.currentTier ?? "starter";
  const [billingInterval, setBillingInterval] = useBillingIntervalPreference(
    status?.billingInterval
  );
  const currentPlanBillingInterval = status?.billingInterval;
  const requiredTier = entitlement?.requiredTier ?? currentTier;
  const requiresPlanUpgrade = entitlement?.requiresPlanUpgrade ?? false;
  const targetTier =
    currentTier === "starter" ? getDefaultPaidTier(requiredTier) : requiredTier;
  const pricingTier = getPaidBillingTier(targetTier);
  const planName = getBillingPageTierLabel(currentTier);
  const targetTierLabel = getBillingPageTierLabel(targetTier);
  const billingTeamSize = entitlement?.billingTeamSize ?? 0;
  const acceptedMemberCount =
    entitlement?.acceptedMemberCount ?? entitlement?.memberCount ?? 0;
  const pendingInviteCount = entitlement?.pendingInviteCount ?? 0;
  const meetingsUsed = entitlement?.usage.meetingsUsed ?? 0;
  const meetingsLimit = entitlement?.freeQuota.meetingsLimit ?? 30;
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
  const billableSeats = getBillableSeats(pricingTier, billingTeamSize);
  const billedSeats = status?.seatQuantity ?? entitlement?.seats?.purchased;
  const ctaLabel = isPastDue
    ? "Update billing"
    : currentTier === "starter"
      ? `Start ${targetTierLabel} trial`
      : requiresPlanUpgrade && currentTier !== targetTier
        ? `Upgrade to ${targetTierLabel}`
        : "Manage plan";
  const ctaDescription =
    currentTier === "starter"
      ? `Free plan · 1 seat · ${TRIAL_DAYS}-day ${targetTierLabel} trial · payment method required`
      : status?.legacyPricing
        ? "Legacy flat-rate plan · seats are not billed individually"
        : billedSeats
          ? `Per seat · ${billedSeats} ${billedSeats === 1 ? "seat" : "seats"} billed · new members are added automatically`
          : "Per seat · new members are added automatically";
  const currentPlanIntervalLabel =
    currentTier === "starter"
      ? "Choose monthly or yearly billing for your next plan."
      : currentPlanBillingInterval
        ? `${getBillingIntervalLabel(currentPlanBillingInterval)} billing`
        : "Billing interval unavailable";

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(() => {
      void refetch();
      setBillingFeedback({ tone: "success", message: "Billing updated" });
    });
    return unsub;
  }, [refetch]);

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

  const handleSubscribe = useCallback(async () => {
    setBillingFeedback(null);
    if (!canManageBilling) {
      setBillingFeedback({
        tone: "error",
        message: "Only organization admins or owners can manage billing.",
      });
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
      setBillingFeedback({
        tone: "error",
        message: userFacingBillingError(
          err,
          "We couldn't open checkout. Try again."
        ),
      });
    }
  }, [billingInterval, canManageBilling, createCheckout, targetTier]);

  const handleManageSubscription = useCallback(async () => {
    setBillingFeedback(null);
    if (!canManageBilling) {
      setBillingFeedback({
        tone: "error",
        message: "Only organization admins or owners can manage billing.",
      });
      return;
    }

    trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {
      currentTier,
      targetTier: requiresPlanUpgrade ? targetTier : currentTier,
    });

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
        message: userFacingBillingError(
          err,
          "We couldn't open billing. Try again."
        ),
      });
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
    currentTier === "starter" && !isPastDue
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

        {billingFeedback ? (
          <InlineNotice tone={billingFeedback.tone} className="mb-3">
            {billingFeedback.message}
          </InlineNotice>
        ) : null}

        <Card className="border-border/80">
          <CardContent className="px-0">
            <div className="flex flex-col gap-6 px-6 pb-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <p className="text-xl font-medium tracking-tight text-foreground">
                    {planName}
                  </p>
                  <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Current plan
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {ctaDescription}
                </p>
              </div>
              {canManageBilling && (
                <Button
                  onClick={ctaAction}
                  disabled={createCheckout.isPending || createPortal.isPending}
                  className="h-9 shrink-0 px-5 text-xs font-semibold"
                  variant={
                    currentTier === "starter" && !isPastDue
                      ? "default"
                      : "outline"
                  }
                >
                  {ctaLabel}
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-4 border-t border-border/40 bg-muted/10 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {currentPlanIntervalLabel}
                </p>
                {currentTier === "starter" && (
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
                    Next billing interval preference for upgrades
                  </p>
                )}
              </div>
              {currentTier === "starter" && (
                <div className="flex items-center rounded-md border border-border/50 bg-background p-0.5">
                  {(["monthly", "annual"] as const).map((interval) => {
                    const isSelected = billingInterval === interval;

                    return (
                      <button
                        key={interval}
                        type="button"
                        className={[
                          "h-6 rounded-[calc(var(--radius)-8px)] px-3 text-[11px] font-medium transition-all",
                          isSelected
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        ].join(" ")}
                        onClick={() => setBillingInterval(interval)}
                      >
                        {`${interval === "annual" ? "Yearly" : "Monthly"} ${getBillingPagePriceLabel(pricingTier, interval)} × ${billableSeats}`}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-border/40 px-6 py-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h4 className="text-label">Team structure</h4>
                <p className="text-[11px] text-muted-foreground">
                  Based on active members and pending invites
                </p>
              </div>
              <div className="grid grid-cols-3 gap-6 sm:gap-8">
                <div className="space-y-1">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Reserved size
                  </p>
                  <p className="text-lg font-medium tabular-nums text-foreground">
                    {billingTeamSize}
                  </p>
                </div>
                <div className="space-y-1 border-l border-border/50 pl-4 sm:pl-8">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Active
                  </p>
                  <p className="text-lg font-medium tabular-nums text-foreground">
                    {acceptedMemberCount}
                  </p>
                </div>
                <div className="space-y-1 border-l border-border/50 pl-4 sm:pl-8">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Pending
                  </p>
                  <p className="text-lg font-medium tabular-nums text-foreground">
                    {pendingInviteCount}
                  </p>
                </div>
              </div>
            </div>

            {(requiresPlanUpgrade || status?.pendingTierChange) && (
              <div className="space-y-2 border-t border-border/40 px-6 py-3 text-xs text-muted-foreground">
                {requiresPlanUpgrade && (
                  <div>
                    Your current team size requires{" "}
                    <span className="font-medium text-foreground">
                      {targetTierLabel}
                    </span>
                    .
                  </div>
                )}

                {status?.pendingTierChange && (
                  <div>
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
              </div>
            )}

            {currentTier === "starter" && (
              <div className="space-y-5 border-t border-border/40 px-6 py-5">
                <div>
                  <h4 className="text-label">Current usage</h4>
                </div>

                <div className="space-y-2">
                  <div className="flex items-end justify-between gap-3">
                    <span className="text-[11px] font-medium text-foreground">
                      Meetings
                    </span>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {meetingsUsed} / {meetingsLimit}
                      <span className="ml-1 text-[10px] opacity-60">limit</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${meetingsPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-end justify-between gap-3">
                    <span className="text-[11px] font-medium text-foreground">
                      AI actions
                    </span>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {aiUsed} / {aiLimit}
                      <span className="ml-1 text-[10px] opacity-60">limit</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${aiPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-border/40 px-6 py-3">
              <p className="text-xs text-muted-foreground">
                Stripe handles billing securely.
              </p>

              {canManageBilling && currentTier !== "starter" && (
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
              <p className="px-6 pb-3 text-xs text-muted-foreground">
                Ask your org admin to manage billing.
              </p>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
