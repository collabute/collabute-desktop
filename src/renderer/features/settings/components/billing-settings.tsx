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
  type BillingTier,
  type BillingTierChange,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import {
  getBillableSeats,
  getBillingTierLabel,
  getDefaultPaidTier,
  getPaidBillingTier,
  getPaidTierPrice,
  TRIAL_DAYS,
} from "@shared/lib/billing";
import { useBillingIntervalPreference } from "@renderer/features/settings/hooks/use-billing-interval-preference";
import { userFacingBillingError } from "@renderer/lib/ipc-error";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { SettingsChoice, SettingsRow, SettingsSection } from "./settings-ui";
import { PersonalBillingSettings } from "./personal-billing-settings";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(getIntlLocale()).format(value);
}

// "Pro" and "Business" are product tier names and stay as they are; "Free" is a plain word.
function getBillingPageTierLabel(tier: BillingTier): string {
  const label = getBillingTierLabel(tier);
  return label === "Free" ? t("Free") : label;
}

function formatUsd(amount: number): string {
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  return new Intl.NumberFormat(getIntlLocale(), {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount);
}

function getBillingPagePriceLabel(
  tier: "teams" | "businesses",
  interval: BillingInterval
): string {
  const price = formatUsd(getPaidTierPrice(tier, interval));
  return interval === "annual"
    ? t("{price}/seat/yr", { price })
    : t("{price}/seat/mo", { price });
}

function getPendingChangeText(change: BillingTierChange): string {
  const plan = getBillingPageTierLabel(change.tier);
  const move =
    change.direction === "downgrade"
      ? change.effectiveAt
        ? t("Moves to {plan} on {date}.", {
            plan,
            date: formatDate(change.effectiveAt),
          })
        : t("Moves to {plan} on your next renewal.", { plan })
      : t("Moving to {plan}.", { plan });
  if (!change.billingInterval) return move;
  const billed =
    change.billingInterval === "annual"
      ? t("Billed yearly.")
      : t("Billed monthly.");
  return `${move} ${billed}`;
}

function BillingSettingsSkeleton() {
  return (
    <div className="space-y-10">
      <div className="h-44 animate-pulse rounded-[20px] bg-muted" />
      <div className="h-28 animate-pulse rounded-[20px] bg-muted" />
    </div>
  );
}

/**
 * Per-user plans (personal_v2) get their own page; workspaces keep the
 * per-seat page below. Waits for the entitlement so neither flashes.
 */
export function BillingSettings() {
  const { data: entitlement, isPending } = useBillingEntitlement();
  if (!entitlement && isPending) return <BillingSettingsSkeleton />;
  if (entitlement?.personal) {
    return <PersonalBillingSettings personal={entitlement.personal} />;
  }
  return <WorkspaceBillingSettings />;
}

function WorkspaceBillingSettings() {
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
    ? t("Update billing")
    : currentTier === "starter"
      ? t("Start {plan} trial", { plan: targetTierLabel })
      : requiresPlanUpgrade && currentTier !== targetTier
        ? t("Upgrade to {plan}", { plan: targetTierLabel })
        : t("Manage plan");
  const ctaDescription =
    currentTier === "starter"
      ? t(
          "Free plan · 1 seat · {days}-day {plan} trial · payment method required",
          { days: TRIAL_DAYS, plan: targetTierLabel }
        )
      : status?.legacyPricing
        ? t("Legacy flat-rate plan · seats are not billed individually")
        : billedSeats
          ? billedSeats === 1
            ? t(
                "Per seat · 1 seat billed · new members are added automatically"
              )
            : t(
                "Per seat · {count} seats billed · new members are added automatically",
                { count: billedSeats }
              )
          : t("Per seat · new members are added automatically");
  const currentPlanIntervalLabel =
    currentTier === "starter"
      ? t("Choose monthly or yearly billing for your next plan.")
      : currentPlanBillingInterval
        ? currentPlanBillingInterval === "annual"
          ? t("Annual billing")
          : t("Monthly billing")
        : t("Billing interval unavailable");

  useEffect(() => {
    const unsub = window.collabute.billing.onSuccess(() => {
      void refetch();
      setBillingFeedback({ tone: "success", message: t("Billing updated") });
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
        message: t("Only organization admins or owners can manage billing."),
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
        // Safe server messages arrive in English; t() maps the known ones.
        message: t(
          userFacingBillingError(
            err,
            t("We couldn't open checkout. Try again.")
          )
        ),
      });
    }
  }, [billingInterval, canManageBilling, createCheckout, targetTier]);

  const handleManageSubscription = useCallback(async () => {
    setBillingFeedback(null);
    if (!canManageBilling) {
      setBillingFeedback({
        tone: "error",
        message: t("Only organization admins or owners can manage billing."),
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
        message: t(
          userFacingBillingError(err, t("We couldn't open billing. Try again."))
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
    return <BillingSettingsSkeleton />;
  }

  const pendingChangeText = status?.pendingTierChange
    ? getPendingChangeText(status.pendingTierChange)
    : null;

  return (
    <div className="space-y-10">
      {billingFeedback ? (
        <InlineNotice tone={billingFeedback.tone}>
          {billingFeedback.message}
        </InlineNotice>
      ) : null}

      <SettingsSection
        label={t("Plan")}
        action={
          <Button
            variant="ghost"
            size="xs"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="gap-1.5 rounded-full text-muted-foreground"
            title={t("Refresh billing status")}
          >
            <HugeiconsIcon
              icon={RotateClockwiseIcon}
              className={cn("size-3", isRefetching && "animate-spin")}
            />
            {t("Refresh")}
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
              <span className="rounded-full bg-lavender/15 px-2 py-0.5 text-micro font-semibold uppercase tracking-[0.12em] text-lavender">
                {t("Current")}
              </span>
            </span>
          }
          description={<span className="mt-1 block">{ctaDescription}</span>}
          control={
            canManageBilling ? (
              <Button
                onClick={ctaAction}
                disabled={createCheckout.isPending || createPortal.isPending}
                variant={
                  currentTier === "starter" && !isPastDue
                    ? "default"
                    : "outline"
                }
                className="rounded-full px-5"
              >
                {ctaLabel}
              </Button>
            ) : undefined
          }
        />

        {currentTier === "starter" ? (
          <SettingsRow
            title={t("Billing for your next plan")}
            description={
              billableSeats === 1
                ? t("1 seat · {price}", {
                    price: getBillingPagePriceLabel(
                      pricingTier,
                      billingInterval
                    ),
                  })
                : t("{count} seats · {price}", {
                    count: billableSeats,
                    price: getBillingPagePriceLabel(
                      pricingTier,
                      billingInterval
                    ),
                  })
            }
            control={
              <SettingsChoice
                options={[
                  { id: "monthly", label: t("Monthly") },
                  { id: "annual", label: t("Yearly") },
                ]}
                value={billingInterval}
                onChange={setBillingInterval}
                ariaLabel={t("Billing interval")}
              />
            }
          />
        ) : (
          <SettingsRow
            title={t("Billing")}
            description={currentPlanIntervalLabel}
          />
        )}

        {requiresPlanUpgrade || pendingChangeText ? (
          <SettingsRow
            title={
              requiresPlanUpgrade
                ? t("Your team size needs {plan}", { plan: targetTierLabel })
                : t("Plan change scheduled")
            }
            description={pendingChangeText ?? undefined}
          />
        ) : null}

        <SettingsRow
          title={
            <span className="text-small text-muted-foreground">
              {t("Stripe handles billing.")}
            </span>
          }
          control={
            canManageBilling && currentTier !== "starter" ? (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 rounded-full"
                onClick={handleManageSubscription}
                disabled={createPortal.isPending}
              >
                <HugeiconsIcon
                  icon={SquareArrowUp01Icon}
                  className="size-3.5"
                />
                {t("Billing portal")}
              </Button>
            ) : !canManageBilling ? (
              <span className="text-small text-muted-foreground">
                {t("Your admin manages billing.")}
              </span>
            ) : undefined
          }
        />
      </SettingsSection>

      <SettingsSection
        label={t("Seats")}
        description={t("Counted from active members and pending invites.")}
      >
        <div className="grid grid-cols-3 divide-x divide-border">
          {(
            [
              [t("Reserved"), billingTeamSize],
              [t("Active"), acceptedMemberCount],
              [t("Pending"), pendingInviteCount],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="px-5 py-4">
              <div className="font-display text-[28px] leading-none tabular-nums text-foreground">
                {formatNumber(value)}
              </div>
              <div className="mt-1.5 text-meta text-muted-foreground">
                {label}
              </div>
            </div>
          ))}
        </div>
      </SettingsSection>

      {currentTier === "starter" ? (
        <SettingsSection label={t("Free plan usage")}>
          <UsageRow
            label={t("Meetings")}
            used={meetingsUsed}
            limit={meetingsLimit}
            pct={meetingsPct}
          />
          <UsageRow
            label={t("AI actions")}
            used={aiUsed}
            limit={aiLimit}
            pct={aiPct}
          />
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
        <span className="font-mono text-meta tabular-nums text-muted-foreground">
          {t("{used} / {limit}", { used, limit })}
        </span>
      }
    >
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
        <div
          className={cn(
            "h-full rounded-full",
            pct >= 90 ? "bg-[var(--tone-rose)]" : "bg-lavender"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </SettingsRow>
  );
}
