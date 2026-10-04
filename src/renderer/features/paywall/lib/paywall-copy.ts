import {
  getBillingTierLabel,
  getPaidTierPrice,
  TIER_MIN_SEATS,
  type PaidBillingTier,
} from "@shared/lib/billing";
import type { BillingInterval, BillingTier } from "@shared/types";
import type { PaywallRequest } from "./paywall-bus";

export interface PaywallHeadline {
  title: string;
  description: string;
}

export function getPaywallHeadline(request: PaywallRequest): PaywallHeadline {
  const tierLabel = getBillingTierLabel(request.requiredTier);

  if (request.variant === "past_due") {
    return {
      title: "Your workspace billing is past due",
      description:
        "Update your payment method to restore recording, AI actions, and premium connectors for everyone in your workspace.",
    };
  }

  switch (request.reason) {
    case "PREMIUM_FEATURE_REQUIRES_PAID_PLAN":
      return {
        title: "Premium connectors are a paid feature",
        description: `Connect Slack, Microsoft Teams, Notion, Jira and more with the ${tierLabel} plan.`,
      };
    case "FREE_QUOTA_EXCEEDED":
      return {
        title: "You've reached the Free plan limit",
        description:
          "Your workspace used up this month's free meetings or AI actions. Upgrade to keep going without limits.",
      };
    case "DICTATION_QUOTA_EXCEEDED":
      return {
        title: "You've used this month's dictation",
        description:
          "Free includes 2,000 dictation words a month. Pro and Business include unlimited dictation.",
      };
    case "TEAM_SIZE_REQUIRES_SUBSCRIPTION":
      return {
        title: "Your team has outgrown Free",
        description: `Free covers one seat. Move to ${tierLabel} and pay per seat to work with your whole team.`,
      };
    case "BUSINESSES_PLAN_REQUIRED":
      return {
        title: "This needs the Business plan",
        description: `Your current plan has reached its member limit. Business bills per seat with a ${TIER_MIN_SEATS.businesses}-seat minimum.`,
      };
    default:
      return {
        title: `This feature needs the ${tierLabel} plan`,
        description: `Upgrade your workspace to ${tierLabel} to continue.`,
      };
  }
}

export interface PaywallPlan {
  tier: BillingTier;
  name: string;
  tagline: string;
  features: string[];
}

// Feature lists mirror the entitlement gates enforced by the gateway:
// meetings/AI quotas, recording, premium connectors, reserved team size.
export const PAYWALL_PLANS: PaywallPlan[] = [
  {
    tier: "starter",
    name: "Free",
    tagline: "For one person",
    features: [
      "1 seat",
      "30 meetings per month",
      "100 AI actions per month",
      "2,000 dictation words a month",
      "Google Calendar & Notion",
    ],
  },
  {
    tier: "teams",
    name: "Pro",
    tagline: "Per seat, any team size",
    features: [
      "Seats added automatically as you invite people",
      "Unlimited meetings & recording",
      "Unlimited AI actions",
      "Unlimited dictation",
      "Tasks and follow-ups from every meeting",
      "Slack, Linear, Jira, Microsoft Teams & Vercel",
      "Sidekick on iMessage",
    ],
  },
  {
    tier: "businesses",
    name: "Business",
    tagline: `Per seat, ${TIER_MIN_SEATS.businesses}-seat minimum`,
    features: [
      "Everything in Pro",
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
): { amount: string; cadence: string; note: string | null } {
  const price = getPaidTierPrice(tier, interval);

  if (interval === "annual") {
    const monthlyEquivalent = (price / 12).toFixed(2);
    return {
      amount: `$${monthlyEquivalent}`,
      cadence: "/seat/month",
      note: `$${price} per seat, billed yearly`,
    };
  }

  return { amount: `$${price}`, cadence: "/seat/month", note: "per seat, billed monthly" };
}

export function getAnnualSavingsLabel(tier: PaidBillingTier): string {
  const monthly = getPaidTierPrice(tier, "monthly") * 12;
  const annual = getPaidTierPrice(tier, "annual");
  const percent = Math.round(((monthly - annual) / monthly) * 100);
  return `Save ${percent}%`;
}
