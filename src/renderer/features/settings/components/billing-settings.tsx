import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  RotateClockwiseIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { deepLinkUrl } from "@shared/deep-link";
import { useCallback, useEffect, useState } from "react";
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
import { cn } from "@renderer/lib/utils";
import { SettingsChoice, SettingsRow, SettingsSection } from "./settings-ui";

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
      <div className="space-y-10">
        <div className="h-44 animate-pulse rounded-[20px] bg-muted" />
        <div className="h-28 animate-pulse rounded-[20px] bg-muted" />
      </div>
    );
  }

  const pendingChangeText = status?.pendingTierChange
    ? `${
        status.pendingTierChange.direction === "downgrade"
          ? `Moves to ${getBillingPageTierLabel(status.pendingTierChange.tier)} on ${
              status.pendingTierChange.effectiveAt
                ? formatDate(status.pendingTierChange.effectiveAt)
                : "your next renewal"
            }`
          : `Moving to ${getBillingPageTierLabel(status.pendingTierChange.tier)}`
      }${
        status.pendingTierChange.billingInterval
          ? `, billed ${getBillingIntervalLabel(status.pendingTierChange.billingInterval).toLowerCase()}`
          : ""
      }.`
    : null;

  return (
    <div className="space-y-10">
      {billingFeedback ? (
        <InlineNotice tone={billingFeedback.tone}>{billingFeedback.message}</InlineNotice>
      ) : null}

      <SettingsSection
        label="Plan"
        action={
          <Button
            variant="ghost"
            size="xs"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="gap-1.5 rounded-full text-muted-foreground"
            title="Refresh billing status"
          >
            <HugeiconsIcon
              icon={RotateClockwiseIcon}
              className={cn("size-3", isRefetching && "animate-spin")}
            />
            Refresh
          </Button>
        }
      >
        <SettingsRow
          className="py-5"
          title={
            <span className="flex items-baseline gap-3">
              <span className="font-display text-[30px] leading-none tracking-[-0.02em]">
                {planName}
              </span>
              <span className="rounded-full bg-lavender/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-lavender">
                Current
              </span>
            </span>
          }
          description={<span className="mt-1 block">{ctaDescription}</span>}
          control={
            canManageBilling ? (
              <Button
                onClick={ctaAction}
                disabled={createCheckout.isPending || createPortal.isPending}
                variant={currentTier === "starter" && !isPastDue ? "default" : "outline"}
                className="rounded-full px-5"
              >
                {ctaLabel}
              </Button>
            ) : undefined
          }
        />

        {currentTier === "starter" ? (
          <SettingsRow
            title="Billing for your next plan"
            description={`${billableSeats} ${billableSeats === 1 ? "seat" : "seats"} · ${getBillingPagePriceLabel(pricingTier, billingInterval)}`}
            control={
              <SettingsChoice
                options={[
                  { id: "monthly", label: "Monthly" },
                  { id: "annual", label: "Yearly" },
                ]}
                value={billingInterval}
                onChange={setBillingInterval}
                ariaLabel="Billing interval"
              />
            }
          />
        ) : (
          <SettingsRow title="Billing" description={currentPlanIntervalLabel} />
        )}

        {requiresPlanUpgrade || pendingChangeText ? (
          <SettingsRow
            title={requiresPlanUpgrade ? `Your team size needs ${targetTierLabel}` : "Plan change scheduled"}
            description={pendingChangeText ?? undefined}
          />
        ) : null}

        <SettingsRow
          title={<span className="text-[13px] text-muted-foreground">Stripe handles billing.</span>}
          control={
            canManageBilling && currentTier !== "starter" ? (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 rounded-full"
                onClick={handleManageSubscription}
                disabled={createPortal.isPending}
              >
                <HugeiconsIcon icon={SquareArrowUp01Icon} className="size-3.5" />
                Billing portal
              </Button>
            ) : !canManageBilling ? (
              <span className="text-[13px] text-muted-foreground">Your admin manages billing.</span>
            ) : undefined
          }
        />
      </SettingsSection>

      <SettingsSection label="Seats" description="Counted from active members and pending invites.">
        <div className="grid grid-cols-3 divide-x divide-border">
          {(
            [
              ["Reserved", billingTeamSize],
              ["Active", acceptedMemberCount],
              ["Pending", pendingInviteCount],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="px-5 py-4">
              <div className="font-display text-[28px] leading-none tabular-nums text-foreground">
                {value}
              </div>
              <div className="mt-1.5 text-[12px] text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      </SettingsSection>

      {currentTier === "starter" ? (
        <SettingsSection label="Free plan usage">
          <UsageRow label="Meetings" used={meetingsUsed} limit={meetingsLimit} pct={meetingsPct} />
          <UsageRow label="AI actions" used={aiUsed} limit={aiLimit} pct={aiPct} />
        </SettingsSection>
      ) : null}
    </div>
  );
}

function UsageRow({
  label,
  used,
  limit,
  pct,
}: {
  label: string;
  used: number;
  limit: number;
  pct: number;
}) {
  return (
    <SettingsRow
      title={label}
      control={
        <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
          {used} / {limit}
        </span>
      }
    >
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
        <div
          className={cn("h-full rounded-full", pct >= 90 ? "bg-[var(--tone-rose)]" : "bg-lavender")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </SettingsRow>
  );
}
