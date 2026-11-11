import {
  createNumberFormat,
  formatNumber,
  getIntlLocale,
  t,
} from "@renderer/lib/i18n";
import { voiceKeyPlatform } from "@renderer/lib/platform";
import { flowShortcutLabel } from "@shared/flow-shortcut";
import {
  canStartPersonalTrial,
  comparePersonalTiers,
  getPersonalTierForGate,
  OBVEE_CREDIT_PACK,
  PLANS,
} from "@shared/lib/billing";
import type {
  PersonalBillingEntitlement,
  PersonalBillingTier,
} from "@shared/types";
import type { PaywallHeadline } from "./paywall-copy";

/** "Free" is a plain word; Lite, Pro and Ultra are product names. */
export function getPersonalPlanName(tier: PersonalBillingTier): string {
  return tier === "free" ? t("Free") : PLANS[tier].name;
}

export function formatUsd(amount: number): string {
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  return createNumberFormat({
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount);
}

export function formatMonthlyPrice(tier: PersonalBillingTier): string {
  return t("{price}/month", { price: formatUsd(PLANS[tier].monthlyPriceUsd) });
}

/** "$2 for 7 days", from the entitlement's trial terms. */
export function formatTrialOffer(
  trial: Pick<PersonalBillingEntitlement["trial"], "priceCents" | "days">
): string {
  return t("{price} for {days} days", {
    price: formatUsd(trial.priceCents / 100),
    days: trial.days,
  });
}

export function formatShortDate(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(getIntlLocale(), {
    month: "long",
    day: "numeric",
  });
}

/** Whole minutes still available (rounded down). */
export function secondsToMinutesLeft(seconds: number): number {
  return Math.max(0, Math.floor(seconds / 60));
}

/** Whole minutes used (rounded up, so a started minute counts). */
export function secondsToMinutesUsed(seconds: number): number {
  return Math.max(0, Math.ceil(seconds / 60));
}

export interface CreditPackChoice {
  packs: number;
  minutes: number;
  priceUsd: number;
  label: string;
}

export function getCreditPackChoice(packs: number): CreditPackChoice {
  const minutes = packs * OBVEE_CREDIT_PACK.minutes;
  const priceUsd = packs * OBVEE_CREDIT_PACK.priceUsd;
  return {
    packs,
    minutes,
    priceUsd,
    label: t("{minutes} min · {price}", {
      minutes: formatNumber(minutes),
      price: formatUsd(priceUsd),
    }),
  };
}

export interface PersonalPlanFeature {
  text: string;
  /** Shown muted: something the plan doesn't have. */
  missing?: boolean;
}

export function getPersonalPlanFeatures(
  tier: PersonalBillingTier
): PersonalPlanFeature[] {
  const plan = PLANS[tier];
  const meetings =
    plan.meetingsPerMonth === null
      ? { text: t("Unlimited meetings") }
      : plan.meetingsPerMonth === 0
        ? { text: t("No meeting transcription"), missing: true }
        : {
            text: t("{count} meetings a month", {
              count: formatNumber(plan.meetingsPerMonth),
            }),
          };
  const obvee =
    plan.obveeMinutesPerMonth > 0
      ? {
          text: t("Obvee voice assistant: {minutes} minutes a month", {
            minutes: formatNumber(plan.obveeMinutesPerMonth),
          }),
        }
      : { text: t("No Obvee"), missing: true };

  return [
    { text: t("Unlimited Flow dictation") },
    meetings,
    obvee,
    ...(plan.canBuyCredits
      ? [
          {
            text: t("Buy more Obvee minutes: {price} per {minutes} minutes", {
              price: formatUsd(OBVEE_CREDIT_PACK.priceUsd),
              minutes: formatNumber(OBVEE_CREDIT_PACK.minutes),
            }),
          },
        ]
      : []),
  ];
}

function meetingsEyebrow(personal: PersonalBillingEntitlement): string | null {
  const { included, used } = personal.meetings;
  if (included === null || included <= 0) return null;
  return t("{used} of {limit} meetings this month", {
    used: Math.min(used, included),
    limit: included,
  });
}

/**
 * Headline for each personal_v2 gate reason. No seat, team, or admin wording:
 * every account is one person on its own plan.
 */
export function getPersonalPaywallHeadline(
  reason: string,
  personal: PersonalBillingEntitlement,
  requiredTier?: PersonalBillingTier
): PaywallHeadline {
  const target =
    requiredTier ?? getPersonalTierForGate(reason, personal.tier) ?? null;
  const targetName = target ? getPersonalPlanName(target) : null;
  const reset = formatShortDate(personal.usagePeriod.end);

  switch (reason) {
    case "PAST_DUE":
      return {
        eyebrow: t("Billing"),
        title: t("Your payment didn't go through."),
        turn: t("Nothing is lost."),
        description: t(
          "Update your payment method to get meeting notes and Obvee back. Flow dictation keeps working."
        ),
      };
    case "PLAN_REQUIRED_LITE":
      return {
        eyebrow: t("Meetings"),
        title: t("Meeting notes start on Lite."),
        turn: t("Every meeting, written up."),
        description: t(
          "Lite transcribes {count} meetings a month for {price}. Flow dictation stays free on every plan.",
          {
            count: formatNumber(PLANS.lite.meetingsPerMonth ?? 0),
            price: formatMonthlyPrice("lite"),
          }
        ),
      };
    case "PLAN_REQUIRED_PRO":
      return {
        eyebrow: t("Obvee"),
        title: t("Obvee is on the Pro plan."),
        turn: t("Ask out loud. Get it done."),
        description:
          voiceKeyPlatform() === "windows"
            ? t(
                "Pro includes {minutes} Obvee minutes and {count} meetings a month for {price}. Press {keys} to talk to Obvee.",
                {
                  minutes: formatNumber(PLANS.pro.obveeMinutesPerMonth),
                  count: formatNumber(PLANS.pro.meetingsPerMonth ?? 0),
                  price: formatMonthlyPrice("pro"),
                  keys: flowShortcutLabel("windows"),
                }
              )
            : t(
                "Pro includes {minutes} Obvee minutes and {count} meetings a month for {price}. Double-tap ⌘ to talk to Obvee.",
                {
                  minutes: formatNumber(PLANS.pro.obveeMinutesPerMonth),
                  count: formatNumber(PLANS.pro.meetingsPerMonth ?? 0),
                  price: formatMonthlyPrice("pro"),
                }
              ),
      };
    case "MEETING_LIMIT_REACHED":
      return {
        eyebrow: meetingsEyebrow(personal),
        title: t("You've used this month's meetings."),
        turn: t("Your notes are safe."),
        description: targetName
          ? reset
            ? t("Move to {plan} for more meetings, or wait until {date}.", {
                plan: targetName,
                date: reset,
              })
            : t("Move to {plan} for more meetings.", { plan: targetName })
          : reset
            ? t("Your meetings reset on {date}.", { date: reset })
            : t("Your meetings reset next month."),
      };
    case "OBVEE_MINUTES_EXHAUSTED":
      return {
        eyebrow: t("Obvee"),
        title: t("Obvee minutes used up."),
        turn: t("Top up, or move up."),
        description: PLANS[personal.tier].canBuyCredits
          ? targetName
            ? t(
                "Buy more minutes ({price} per {minutes} minutes, they never expire) or move to {plan} for more each month.",
                {
                  price: formatUsd(OBVEE_CREDIT_PACK.priceUsd),
                  minutes: formatNumber(OBVEE_CREDIT_PACK.minutes),
                  plan: targetName,
                }
              )
            : t(
                "Buy more minutes: {price} per {minutes} minutes, and they never expire.",
                {
                  price: formatUsd(OBVEE_CREDIT_PACK.priceUsd),
                  minutes: formatNumber(OBVEE_CREDIT_PACK.minutes),
                }
              )
          : t("Move to {plan} for more Obvee minutes each month.", {
              plan: targetName ?? getPersonalPlanName("pro"),
            }),
      };
    case "FREE_QUOTA_EXCEEDED":
      return {
        eyebrow: null,
        title: t("You've reached the Free plan limit."),
        turn: t("Pick the plan that fits."),
        description: reset
          ? t(
              "Your notes are safe. Upgrade to keep going, or wait until {date}.",
              { date: reset }
            )
          : t("Your notes are safe. Upgrade to keep going without limits."),
      };
    default:
      return {
        eyebrow: null,
        title: targetName
          ? t("This feature needs the {plan} plan.", { plan: targetName })
          : t("Choose your plan."),
        turn: t("One step away."),
        description: t(
          "Plans are for you alone, billed monthly. Cancel any time."
        ),
      };
  }
}

export type PersonalPlanAction =
  /** The plan you're on. Paid plans open the portal to manage it. */
  | { kind: "current" }
  /** From Free: $2 for 7 days, then the monthly price. */
  | { kind: "trial" }
  /** From Free: subscribe straight away. */
  | { kind: "subscribe" }
  /** From a paid plan: change plan in the portal. */
  | { kind: "change"; direction: "upgrade" | "downgrade" }
  | { kind: "none" };

export function getPersonalPlanAction(
  personal: PersonalBillingEntitlement,
  tier: PersonalBillingTier
): PersonalPlanAction {
  if (tier === personal.tier) return { kind: "current" };
  // Going back to Free is cancelling, which lives in the portal (Manage plan).
  if (tier === "free") return { kind: "none" };
  if (personal.tier === "free") {
    return canStartPersonalTrial(personal, tier)
      ? { kind: "trial" }
      : { kind: "subscribe" };
  }
  return {
    kind: "change",
    direction:
      comparePersonalTiers(tier, personal.tier) > 0 ? "upgrade" : "downgrade",
  };
}
