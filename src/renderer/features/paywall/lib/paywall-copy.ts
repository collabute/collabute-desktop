import {
  getBillingTierLabel,
  getPaidTierPrice,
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
        "Update your payment method to restore recording, AI actions, and premium integrations for everyone in your workspace.",
    };
  }

  switch (request.reason) {
    case "PREMIUM_FEATURE_REQUIRES_PAID_PLAN":
      return {
        title: "Premium integrations are a paid feature",
        description: `Connect Slack, Microsoft Teams, Notion, Jira and more with the ${tierLabel} plan.`,
      };
    case "FREE_QUOTA_EXCEEDED":
      return {
        title: "You've reached the Starter limit",
        description:
          "Your workspace used up this month's free meetings or AI actions. Upgrade to keep going without limits.",
      };
    case "TEAM_SIZE_REQUIRES_SUBSCRIPTION":
      return {
        title: "Your team has outgrown Starter",
        description: `Starter covers one reserved member. Move to ${tierLabel} to work with your whole team.`,
      };
    case "BUSINESSES_PLAN_REQUIRED":
      return {
        title: "This needs the Businesses plan",
        description:
          "Businesses covers workspaces with 5 or more reserved members.",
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
// meetings/AI quotas, recording, premium integrations, reserved team size.
export const PAYWALL_PLANS: PaywallPlan[] = [
  {
    tier: "starter",
    name: "Starter",
    tagline: "For getting started solo",
    features: [
      "1 reserved member",
      "30 meetings per month",
      "100 AI actions per month",
      "Core integrations",
    ],
  },
  {
    tier: "teams",
    name: "Teams",
    tagline: "Flat pricing for 2–4 reserved members",
    features: [
      "2–4 reserved members",
      "Unlimited meetings & recording",
      "Unlimited AI actions",
      "Premium integrations — Slack, Microsoft Teams, Notion, Jira & more",
      "Sidekick on iMessage",
    ],
  },
  {
    tier: "businesses",
    name: "Businesses",
    tagline: "Flat pricing for 5+ reserved members",
    features: [
      "5+ reserved members",
      "Everything in Teams",
      "Unlimited meetings & recording",
      "Unlimited AI actions",
      "Premium integrations & Sidekick",
    ],
  },
];

export function getPlanPriceParts(
  tier: PaidBillingTier,
  interval: BillingInterval
): { amount: string; cadence: string; note: string | null } {
  const price = getPaidTierPrice(tier, interval);

  if (interval === "annual") {
    const perMonth = Math.round(price / 12);
    return {
      amount: `$${perMonth}`,
      cadence: "/month",
      note: `$${price} billed yearly`,
    };
  }

  return { amount: `$${price}`, cadence: "/month", note: "billed monthly" };
}

export function getAnnualSavingsLabel(tier: PaidBillingTier): string {
  const monthly = getPaidTierPrice(tier, "monthly") * 12;
  const annual = getPaidTierPrice(tier, "annual");
  const percent = Math.round(((monthly - annual) / monthly) * 100);
  return `Save ${percent}%`;
}
