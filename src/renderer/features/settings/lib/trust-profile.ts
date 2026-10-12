import { t } from "@renderer/lib/i18n";
import type { TrustLevel, TrustPolicy, TrustProfile } from "@shared/types";

const TRUST_LEVEL_LABELS: Record<TrustLevel, string> = {
  learning: t("Learning"),
  low: t("Low"),
  medium: t("Medium"),
  high: t("High"),
};

const TRUST_POLICY_LABELS: Record<TrustPolicy, string> = {
  ask_first: t("Ask first"),
  confirm_preview: t("Show a preview before acting"),
  auto_execute_reversible: t("Can act on reversible task changes"),
};

export function formatTrustLevel(level: TrustLevel): string {
  return TRUST_LEVEL_LABELS[level];
}

export function formatTrustPolicy(policy: TrustPolicy): string {
  return TRUST_POLICY_LABELS[policy];
}

export function formatTrustHeading(trust: TrustProfile): string {
  return t("Collabute's confidence with you: {level} — here's why.", {
    level: formatTrustLevel(trust.level),
  });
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
    remainingOutcomes === 1
      ? t("1 more reviewed suggestion needed for a stable score.")
      : t("{count} more reviewed suggestions needed for a stable score.", {
          count: remainingOutcomes,
        }),
  ];
}
