import type { TrustLevel, TrustPolicy, TrustProfile } from "../../shared/types";

const TRUST_LEVEL_LABELS: Record<TrustLevel, string> = {
  learning: "Learning",
  low: "Low",
  medium: "Medium",
  high: "High",
};

const TRUST_POLICY_LABELS: Record<TrustPolicy, string> = {
  ask_first: "Ask first",
  confirm_preview: "Show a preview before acting",
  auto_execute_reversible: "Can act on reversible task changes",
};

export function formatTrustLevel(level: TrustLevel): string {
  return TRUST_LEVEL_LABELS[level];
}

export function formatTrustPolicy(policy: TrustPolicy): string {
  return TRUST_POLICY_LABELS[policy];
}

export function formatTrustHeading(trust: TrustProfile): string {
  return `Collabute's confidence with you: ${formatTrustLevel(trust.level)} — here's why.`;
}

export function getTrustReasonLines(trust: TrustProfile): string[] {
  if (trust.level !== "learning") {
    return trust.reasons;
  }

  const remainingOutcomes = Math.max(
    0,
    trust.requirements.minOutcomesRequired - trust.outcomes.total
  );
  return [
    ...trust.reasons,
    `${remainingOutcomes} more reviewed suggestion${
      remainingOutcomes === 1 ? "" : "s"
    } needed for a stable score.`,
  ];
}
