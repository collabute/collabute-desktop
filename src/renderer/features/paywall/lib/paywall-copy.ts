import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  getBillingTierLabel,
  getPaidTierPrice,
  TIER_MIN_SEATS,
  type PaidBillingTier,
} from "@shared/lib/billing";
import type {
  BillingEntitlement,
  BillingInterval,
  BillingTier,
} from "@shared/types";
import type { PaywallRequest } from "./paywall-bus";

export interface PaywallHeadline {
  /** Small caps line above the title, from real usage when we have it. */
  eyebrow: string | null;
  title: string;
  /** Italic second line. */
  turn: string;
  description: string;
}

/** Live billing numbers that make the headline specific. */
export interface PaywallContext {
  entitlement?: Pick<
    BillingEntitlement,
    "usage" | "freeQuota" | "usagePeriod" | "billingTeamSize"
  > | null;
}

const RESET_DATE = new Intl.DateTimeFormat(getIntlLocale(), {
  day: "numeric",
  month: "long",
});

function quotaEyebrow(context: PaywallContext): string | null {
  const entitlement = context.entitlement;
  if (!entitlement) return null;
  const { usage, freeQuota } = entitlement;
  if (
    freeQuota.meetingsLimit > 0 &&
    usage.meetingsUsed >= freeQuota.meetingsLimit
  ) {
    return t("{used} of {limit} meetings this month", {
      used: Math.min(usage.meetingsUsed, freeQuota.meetingsLimit),
      limit: freeQuota.meetingsLimit,
    });
  }
  if (
    freeQuota.aiActionsLimit > 0 &&
    usage.aiActionsUsed >= freeQuota.aiActionsLimit
  ) {
    return t("{used} of {limit} AI actions this month", {
      used: Math.min(usage.aiActionsUsed, freeQuota.aiActionsLimit),
      limit: freeQuota.aiActionsLimit,
    });
  }
  return null;
}

function resetDate(context: PaywallContext): string | null {
  const end = context.entitlement?.usagePeriod?.periodEnd;
  if (!end) return null;
  const date = new Date(end);
  return Number.isNaN(date.getTime()) ? null : RESET_DATE.format(date);
}

export function getPaywallHeadline(
  request: PaywallRequest,
  context: PaywallContext = {}
): PaywallHeadline {
  const tierLabel = getBillingTierLabel(request.requiredTier);

  if (request.variant === "past_due") {
    return {
      eyebrow: t("Billing"),
      title: t("Your workspace billing is past due."),
      turn: t("Nothing is lost."),
      description: t(
        "Update your payment method to restore recording, AI actions, and premium connectors for everyone in your workspace."
      ),
    };
  }

  switch (request.reason) {
    case "PREMIUM_FEATURE_REQUIRES_PAID_PLAN":
      return {
        eyebrow: t("Connectors"),
        title: t("Premium connectors are a paid feature."),
        turn: t("Bring the meeting into the work."),
        description: t(
          "Connect Slack, Microsoft Teams, Notion, Jira and more with the {plan} plan.",
          { plan: tierLabel }
        ),
      };
    case "FREE_QUOTA_EXCEEDED": {
      const reset = resetDate(context);
      return {
        eyebrow: quotaEyebrow(context),
        title: t("You've reached the Free plan limit."),
        turn: t("Keep the team on the same page."),
        description: reset
          ? t(
              "Your notes are safe. Upgrade to keep going, or wait until {date}.",
              {
                date: reset,
              }
            )
          : t("Your notes are safe. Upgrade to keep going without limits."),
      };
    }
    case "DICTATION_QUOTA_EXCEEDED":
      return {
        eyebrow: t("2,000 of 2,000 words this month"),
        title: t("You've used this month's dictation."),
        turn: t("Keep talking."),
        description: t(
          "Free includes 2,000 dictation words a month. Pro and Business include unlimited dictation."
        ),
      };
    case "TEAM_SIZE_REQUIRES_SUBSCRIPTION": {
      const size = context.entitlement?.billingTeamSize ?? 0;
      return {
        eyebrow:
          size > 1 ? t("{count} people on your team", { count: size }) : null,
        title: t("Your team has outgrown Free."),
        turn: t("Bring everyone along."),
        description: t(
          "Free covers one seat. Move to {plan} and pay per seat to work with your whole team.",
          { plan: tierLabel }
        ),
      };
    }
    case "BUSINESSES_PLAN_REQUIRED":
      return {
        eyebrow: null,
        title: t("This needs the Business plan."),
        turn: t("Built for teams that need control."),
        description: t(
          "Your current plan has reached its member limit. Business bills per seat with a {count}-seat minimum.",
          { count: TIER_MIN_SEATS.businesses }
        ),
      };
    default:
      return {
        eyebrow: null,
        title: t("This feature needs the {plan} plan.", { plan: tierLabel }),
        turn: t("One step away."),
        description: t("Upgrade your workspace to {plan} to continue.", {
          plan: tierLabel,
        }),
      };
  }
}

export interface PaywallPlan {
  tier: BillingTier;
  name: string;
  /** Dots in the plan mark, one per seat it suits. */
  seats: number;
  featuresHeading: string;
  features: string[];
}

// Feature lists mirror the entitlement gates enforced by the gateway:
// meetings/AI quotas, recording, premium connectors, reserved team size.
// Wording follows collabute.ai/pricing (collabute-landing
// components/marketing/pricing-cards.tsx), which is the source of truth.
export const PAYWALL_PLANS: PaywallPlan[] = [
  {
    tier: "starter",
    name: t("Free"),
    seats: 1,
    featuresHeading: t("What's included"),
    features: [
      t("30 meetings a month"),
      t("100 AI actions a month"),
      t("2,000 dictation words a month"),
      "Google Calendar & Notion",
    ],
  },
  {
    tier: "teams",
    name: "Pro",
    seats: 3,
    featuresHeading: t("Everything in Free, plus"),
    features: [
      t("Unlimited meetings, AI actions & dictation"),
      t("Tasks and follow-ups drafted from every meeting"),
      "Slack, Linear, Jira & Microsoft Teams",
      "Vercel & iMessage",
    ],
  },
  {
    tier: "businesses",
    name: "Business",
    seats: TIER_MIN_SEATS.businesses,
    featuresHeading: t("Everything in Pro, plus"),
    features: [
      t("Priority support"),
      t("SSO (SAML) set up for your workspace"),
      t("Security review & DPA"),
      t("Invoice billing on annual plans"),
    ],
  },
];

export function getPlanPriceParts(
  tier: PaidBillingTier,
  interval: BillingInterval
): { amount: string; cadence: string; note: string } {
  const price = getPaidTierPrice(tier, interval);

  if (interval === "annual") {
    return {
      amount: `$${price}`,
      cadence: t("/seat/yr"),
      note: t("About {price} a month per seat", {
        price: `$${(price / 12).toFixed(2)}`,
      }),
    };
  }

  return {
    amount: `$${price}`,
    cadence: t("/seat/mo"),
    note: t("Per seat, billed monthly"),
  };
}

export function getAnnualSavingsLabel(tier: PaidBillingTier): string {
  const monthly = getPaidTierPrice(tier, "monthly") * 12;
  const annual = getPaidTierPrice(tier, "annual");
  const percent = Math.round(((monthly - annual) / monthly) * 100);
  return t("Save {percent}%", { percent });
}
