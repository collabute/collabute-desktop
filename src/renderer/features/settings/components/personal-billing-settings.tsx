import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  RotateClockwiseIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect } from "react";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { useBillingEntitlement } from "@renderer/features/settings/hooks/use-billing-queries";
import { usePersonalBillingActions } from "@renderer/features/paywall/hooks/use-personal-billing-actions";
import { PersonalPlanCards } from "@renderer/features/paywall/components/personal-plan-cards";
import { ObveeCreditPacks } from "@renderer/features/paywall/components/obvee-credit-packs";
import {
  formatMonthlyPrice,
  formatShortDate,
  formatTrialOffer,
  formatUsd,
  getPersonalPlanName,
  secondsToMinutesLeft,
  secondsToMinutesUsed,
} from "@renderer/features/paywall/lib/personal-plans";
import {
  canStartPersonalTrial,
  getNextPersonalTier,
  OBVEE_CREDIT_PACK,
  PLANS,
} from "@shared/lib/billing";
import type {
  PersonalBillingEntitlement,
  PersonalBillingTier,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import { formatNumber, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { SettingsRow, SettingsSection } from "./settings-ui";

function getPlanStatusLine(personal: PersonalBillingEntitlement): string {
  const price = formatMonthlyPrice(personal.tier);
  if (personal.tier === "free") {
    return t("Unlimited Flow dictation, free forever.");
  }
  if (personal.status === "past_due") {
    return t("{price} · payment failed, update your payment method", {
      price,
    });
  }
  const trialEnds = formatShortDate(personal.trial.endsAt);
  if (personal.trial.active && trialEnds) {
    return t("Trial ends {date}, then {price}", { date: trialEnds, price });
  }
  const compUntil = formatShortDate(personal.compUntil);
  if (compUntil) {
    return t("Complimentary until {date}", { date: compUntil });
  }
  const periodEnd = formatShortDate(personal.currentPeriodEnd);
  if (personal.cancelAtPeriodEnd && periodEnd) {
    return t("{price} · ends {date}", { price, date: periodEnd });
  }
  return periodEnd
    ? t("{price} · renews {date}", { price, date: periodEnd })
    : price;
}

/** Settings › Billing for per-user plans (personal_v2). */
export function PersonalBillingSettings({
  personal,
}: {
  personal: PersonalBillingEntitlement;
}) {
  const { refetch, isRefetching } = useBillingEntitlement();
  const { checkout, buyCredits, openPortal, feedback, setFeedback, isBusy } =
    usePersonalBillingActions();
  const isPastDue = personal.status === "past_due";
  const plan = PLANS[personal.tier];
  const nextTier = getNextPersonalTier(personal.tier);
  const reset = formatShortDate(personal.usagePeriod.end);
  const creditMinutes = secondsToMinutesLeft(personal.obvee.creditSeconds);
  const trialTier: PersonalBillingTier | null =
    personal.tier === "free" && canStartPersonalTrial(personal, "pro")
      ? "pro"
      : null;
  const isLiteMigrated =
    personal.tier === "free" && Boolean(personal.liteMigratedAt);

  useEffect(() => {
    return window.collabute.billing.onSuccess(() => {
      void refetch();
      setFeedback({ tone: "success", message: t("Billing updated") });
    });
  }, [refetch, setFeedback]);

  const handleCheckout = (
    tier: PersonalBillingTier,
    options: { trial?: boolean }
  ) => {
    trackEvent(SETTINGS_EVENTS.UPGRADED_PLAN, {
      targetTier: tier,
      trial: options.trial === true,
      billingModel: personal.billingModel,
    });
    void checkout(tier, options);
  };

  const handlePortal = (tier?: PersonalBillingTier) => {
    trackEvent(SETTINGS_EVENTS.TAB_VIEWED_BILLING, {
      currentTier: personal.tier,
      targetTier: tier ?? personal.tier,
      billingModel: personal.billingModel,
    });
    void openPortal(tier);
  };

  const primaryAction = isPastDue
    ? { label: t("Update payment"), onClick: () => handlePortal() }
    : personal.tier !== "free"
      ? { label: t("Manage plan"), onClick: () => handlePortal() }
      : trialTier
        ? {
            label: t("Try {plan} for {offer}", {
              plan: getPersonalPlanName(trialTier),
              offer: formatTrialOffer(personal.trial),
            }),
            onClick: () => handleCheckout(trialTier, { trial: true }),
          }
        : nextTier
          ? {
              label: t("Choose {plan}", {
                plan: getPersonalPlanName(nextTier),
              }),
              onClick: () => handleCheckout(nextTier, {}),
            }
          : null;

  return (
    <div className="space-y-10">
      {feedback ? (
        <InlineNotice tone={feedback.tone}>{feedback.message}</InlineNotice>
      ) : null}

      {isLiteMigrated ? (
        <section
          aria-label={t("Lite plan retired")}
          className="rounded-[20px] border border-accent/35 bg-[radial-gradient(120%_80%_at_0%_0%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_70%),var(--card)] px-5 py-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h3 className="text-small font-semibold text-foreground">
                {t("The Lite plan has been retired")}
              </h3>
              <p className="text-small leading-5 text-muted-foreground">
                {t(
                  "Your account was moved to Free, so Flow dictation stays free and unlimited. Resubscribe to Pro ({price}) for unlimited meetings and Obvee.",
                  { price: formatMonthlyPrice("pro") }
                )}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {trialTier === "pro" ? (
                <>
                  <Button
                    onClick={() => handleCheckout("pro", { trial: true })}
                    disabled={isBusy}
                    className="rounded-full px-5"
                  >
                    {t("Try Pro for {offer}", {
                      offer: formatTrialOffer(personal.trial),
                    })}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCheckout("pro", {})}
                    disabled={isBusy}
                    className="rounded-full text-muted-foreground"
                  >
                    {t("Or subscribe now")}
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() => handleCheckout("pro", {})}
                  disabled={isBusy}
                  className="rounded-full px-5"
                >
                  {t("Resubscribe to Pro")}
                </Button>
              )}
            </div>
          </div>
        </section>
      ) : null}

      <SettingsSection
        label={t("Plan")}
        action={
          <Button
            variant="ghost"
            size="xs"
            onClick={() => void refetch()}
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
                {getPersonalPlanName(personal.tier)}
              </span>
              <span className="rounded-full bg-lavender/15 px-2 py-0.5 text-micro font-semibold uppercase tracking-[0.12em] text-lavender">
                {personal.trial.active ? t("Trial") : t("Current")}
              </span>
            </span>
          }
          description={
            <span className="mt-1 block">{getPlanStatusLine(personal)}</span>
          }
          control={
            primaryAction ? (
              <Button
                onClick={primaryAction.onClick}
                disabled={isBusy}
                variant={personal.tier === "free" ? "default" : "outline"}
                className="rounded-full px-5"
              >
                {primaryAction.label}
              </Button>
            ) : undefined
          }
        />
        <SettingsRow
          title={
            <span className="text-small text-muted-foreground">
              {t("Your plan is just for you. Stripe handles billing.")}
            </span>
          }
          control={
            personal.tier !== "free" ? (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 rounded-full"
                onClick={() => handlePortal()}
                disabled={isBusy}
              >
                <HugeiconsIcon
                  icon={SquareArrowUp01Icon}
                  className="size-3.5"
                />
                {t("Billing portal")}
              </Button>
            ) : undefined
          }
        />
      </SettingsSection>

      <SettingsSection
        label={t("This month")}
        description={
          reset ? t("Usage resets {date}.", { date: reset }) : undefined
        }
      >
        <UsageRow
          label={t("Meetings")}
          used={personal.meetings.used}
          limit={personal.meetings.included}
        />
        <UsageRow
          label={t("Obvee minutes")}
          used={secondsToMinutesUsed(personal.obvee.usedSeconds)}
          limit={
            personal.obvee.includedSeconds > 0
              ? secondsToMinutesLeft(personal.obvee.includedSeconds)
              : 0
          }
        />
      </SettingsSection>

      <SettingsSection
        label={t("Obvee credits")}
        description={t(
          "{price} per {minutes} minutes. Used after your monthly minutes, and they never expire.",
          {
            price: formatUsd(OBVEE_CREDIT_PACK.priceUsd),
            minutes: formatNumber(OBVEE_CREDIT_PACK.minutes),
          }
        )}
      >
        <SettingsRow
          title={t("Balance")}
          control={
            <span className="font-mono text-meta tabular-nums text-muted-foreground">
              {t("{minutes} min", { minutes: formatNumber(creditMinutes) })}
            </span>
          }
        >
          {plan.canBuyCredits ? (
            <ObveeCreditPacks
              className="mt-3"
              isBusy={isBusy}
              onBuy={(packs) => {
                trackEvent(SETTINGS_EVENTS.UPGRADED_PLAN, {
                  credits: packs,
                  billingModel: personal.billingModel,
                });
                void buyCredits(packs);
              }}
            />
          ) : (
            <p className="mt-2 text-small text-muted-foreground">
              {t("Credits are available on Pro.")}
            </p>
          )}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection label={t("Plans")}>
        <div className="p-3">
          <PersonalPlanCards
            personal={personal}
            featuredTier={nextTier}
            isBusy={isBusy}
            onCheckout={handleCheckout}
            onPortal={handlePortal}
          />
        </div>
      </SettingsSection>
    </div>
  );
}

/** `limit`: null is unlimited, 0 means the plan doesn't include it. */
function UsageRow({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number | null;
}) {
  const pct =
    limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const value =
    limit === null
      ? t("{used} · Unlimited", { used: formatNumber(used) })
      : limit === 0
        ? t("Not on your plan")
        : t("{used} / {limit}", {
            used: formatNumber(used),
            limit: formatNumber(limit),
          });

  return (
    <SettingsRow
      title={label}
      control={
        <span className="font-mono text-meta tabular-nums text-muted-foreground">
          {value}
        </span>
      }
    >
      {limit !== null && limit > 0 ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
          <div
            className={cn(
              "h-full rounded-full",
              pct >= 90 ? "bg-[var(--tone-rose)]" : "bg-lavender"
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
    </SettingsRow>
  );
}
