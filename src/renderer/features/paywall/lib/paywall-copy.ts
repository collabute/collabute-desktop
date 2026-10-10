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

const RESET_DATE = new Intl.DateTimeFormat("en-US", {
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
    return `${Math.min(usage.meetingsUsed, freeQuota.meetingsLimit)} of ${freeQuota.meetingsLimit} meetings this month`;
  }
  if (
    freeQuota.aiActionsLimit > 0 &&
    usage.aiActionsUsed >= freeQuota.aiActionsLimit
  ) {
    return `${Math.min(usage.aiActionsUsed, freeQuota.aiActionsLimit)} of ${freeQuota.aiActionsLimit} AI actions this month`;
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
      eyebrow: "Billing",
      title: "Your workspace billing is past due.",
      turn: "Nothing is lost.",
      description:
        "Update your payment method to restore recording, AI actions, and premium connectors for everyone in your workspace.",
    };
  }

  switch (request.reason) {
    case "PREMIUM_FEATURE_REQUIRES_PAID_PLAN":
      return {
        eyebrow: "Connectors",
        title: "Premium connectors are a paid feature.",
        turn: "Bring the meeting into the work.",
        description: `Connect Slack, Microsoft Teams, Notion, Jira and more with the ${tierLabel} plan.`,
      };
    case "FREE_QUOTA_EXCEEDED": {
      const reset = resetDate(context);
      return {
        eyebrow: quotaEyebrow(context),
        title: "You've reached the Free plan limit.",
        turn: "Keep the team on the same page.",
        description: reset
          ? `Your notes are safe. Upgrade to keep going, or wait until ${reset}.`
          : "Your notes are safe. Upgrade to keep going without limits.",
      };
    }
    case "DICTATION_QUOTA_EXCEEDED":
      return {
        eyebrow: "2,000 of 2,000 words this month",
        title: "You've used this month's dictation.",
        turn: "Keep talking.",
        description:
          "Free includes 2,000 dictation words a month. Pro and Business include unlimited dictation.",
      };
    case "TEAM_SIZE_REQUIRES_SUBSCRIPTION": {
      const size = context.entitlement?.billingTeamSize ?? 0;
      return {
        eyebrow: size > 1 ? `${size} people on your team` : null,
        title: "Your team has outgrown Free.",
        turn: "Bring everyone along.",
        description: `Free covers one seat. Move to ${tierLabel} and pay per seat to work with your whole team.`,
      };
    }
    case "BUSINESSES_PLAN_REQUIRED":
      return {
        eyebrow: null,
        title: "This needs the Business plan.",
        turn: "Built for teams that need control.",
        description: `Your current plan has reached its member limit. Business bills per seat with a ${TIER_MIN_SEATS.businesses}-seat minimum.`,
      };
    default:
      return {
        eyebrow: null,
        title: `This feature needs the ${tierLabel} plan.`,
        turn: "One step away.",
        description: `Upgrade your workspace to ${tierLabel} to continue.`,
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
    name: "Free",
    seats: 1,
    featuresHeading: "What's included",
    features: [
      "30 meetings a month",
      "100 AI actions a month",
      "2,000 dictation words a month",
      "Google Calendar & Notion",
    ],
  },
  {
    tier: "teams",
    name: "Pro",
    seats: 3,
    featuresHeading: "Everything in Free, plus",
    features: [
      "Unlimited meetings, AI actions & dictation",
      "Tasks and follow-ups drafted from every meeting",
      "Slack, Linear, Jira & Microsoft Teams",
      "Vercel & iMessage",
    ],
  },
  {
    tier: "businesses",
    name: "Business",
    seats: TIER_MIN_SEATS.businesses,
    featuresHeading: "Everything in Pro, plus",
    features: [
      "Priority support",
      "SSO (SAML) set up for your workspace",
      "Security review & DPA",
      "Invoice billing on annual plans",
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
      cadence: "/seat/yr",
      note: `About $${(price / 12).toFixed(2)} a month per seat`,
    };
  }

  return {
    amount: `$${price}`,
    cadence: "/seat/mo",
    note: "Per seat, billed monthly",
  };
}

export function getAnnualSavingsLabel(tier: PaidBillingTier): string {
  const monthly = getPaidTierPrice(tier, "monthly") * 12;
  const annual = getPaidTierPrice(tier, "annual");
  const percent = Math.round(((monthly - annual) / monthly) * 100);
  return `Save ${percent}%`;
}
