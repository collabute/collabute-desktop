import { t } from "@renderer/lib/i18n";
import {
  AI_BEHAVIOR_FOCUS_DOMAINS,
  type AiBehaviorFocusDomain,
  type AiBehaviorPreferences,
  type AiBehaviorProactivityLevel,
  type AiBehaviorResponseStyle,
} from "@shared/types";

export const DEFAULT_AI_BEHAVIOR_PREFERENCES: AiBehaviorPreferences = {
  proactivityLevel: "suggest",
  responseStyle: "concise",
  focusDomains: [],
  updatedAt: null,
};

export const AI_BEHAVIOR_PROACTIVITY_OPTIONS: Array<{
  id: AiBehaviorProactivityLevel;
  label: string;
  description: string;
}> = [
  {
    id: "only_when_asked",
    label: t("Only when asked"),
    description: t("Wait for direct prompts before suggesting next steps."),
  },
  {
    id: "suggest",
    label: t("Suggest"),
    description: t(
      "Offer relevant next steps while keeping review in your hands."
    ),
  },
  {
    id: "proactive",
    label: t("Proactive"),
    description: t("Surface useful next steps and risks when they matter."),
  },
];

export const AI_BEHAVIOR_RESPONSE_STYLE_OPTIONS: Array<{
  id: AiBehaviorResponseStyle;
  label: string;
  description: string;
}> = [
  {
    id: "concise",
    label: t("Concise"),
    description: t("Short, direct answers by default."),
  },
  {
    id: "detailed",
    label: t("Detailed"),
    description: t("More context and reasoning by default."),
  },
];

export const AI_BEHAVIOR_FOCUS_DOMAIN_OPTIONS: Array<{
  id: AiBehaviorFocusDomain;
  label: string;
  description: string;
}> = [
  {
    id: "pre-meeting-briefing",
    label: t("Pre-meeting prep"),
    description: t("The note before a meeting, and the message that sends it."),
  },
  {
    id: "post-meeting-share",
    label: t("Post-meeting share"),
    description: t("Follow-ups, summaries, and stakeholder updates."),
  },
  {
    id: "meeting-quality",
    label: t("Meeting quality"),
    description: t("Signals that improve recurring meeting outcomes."),
  },
  {
    id: "task-triage",
    label: t("Task triage"),
    description: t("Priorities, owners, due dates, and task cleanup."),
  },
  {
    id: "stale-task-detection",
    label: t("Stale tasks"),
    description: t("Old or blocked work that needs attention."),
  },
  {
    id: "decision-to-task",
    label: t("Decision to task"),
    description: t("Turning decisions into concrete tracked work."),
  },
  {
    id: "weekly-digest",
    label: t("Weekly digest"),
    description: t("Trends, summaries, and week-level review."),
  },
  {
    id: "decision-tracker",
    label: t("Decision tracking"),
    description: t("Open decisions, owners, and follow-through."),
  },
  {
    id: "topic-intelligence",
    label: t("Topic intelligence"),
    description: t("Recurring themes across meetings and tasks."),
  },
];

const PROACTIVITY_LABELS = Object.fromEntries(
  AI_BEHAVIOR_PROACTIVITY_OPTIONS.map((option) => [option.id, option.label])
) as Record<AiBehaviorProactivityLevel, string>;

const RESPONSE_STYLE_LABELS = Object.fromEntries(
  AI_BEHAVIOR_RESPONSE_STYLE_OPTIONS.map((option) => [option.id, option.label])
) as Record<AiBehaviorResponseStyle, string>;

const FOCUS_DOMAIN_LABELS = Object.fromEntries(
  AI_BEHAVIOR_FOCUS_DOMAIN_OPTIONS.map((option) => [option.id, option.label])
) as Record<AiBehaviorFocusDomain, string>;

export function formatAiBehaviorProactivity(
  value: AiBehaviorProactivityLevel
): string {
  return PROACTIVITY_LABELS[value];
}

export function formatAiBehaviorResponseStyle(
  value: AiBehaviorResponseStyle
): string {
  return RESPONSE_STYLE_LABELS[value];
}

export function formatAiBehaviorFocusDomain(
  value: AiBehaviorFocusDomain
): string {
  return FOCUS_DOMAIN_LABELS[value];
}

export function normalizeAiBehaviorPreferences(
  preferences: Partial<AiBehaviorPreferences> | null | undefined
): AiBehaviorPreferences {
  return {
    proactivityLevel: isProactivityLevel(preferences?.proactivityLevel)
      ? preferences.proactivityLevel
      : DEFAULT_AI_BEHAVIOR_PREFERENCES.proactivityLevel,
    responseStyle: isResponseStyle(preferences?.responseStyle)
      ? preferences.responseStyle
      : DEFAULT_AI_BEHAVIOR_PREFERENCES.responseStyle,
    focusDomains: normalizeFocusDomains(preferences?.focusDomains),
    updatedAt:
      typeof preferences?.updatedAt === "string"
        ? preferences.updatedAt
        : DEFAULT_AI_BEHAVIOR_PREFERENCES.updatedAt,
  };
}

function normalizeFocusDomains(value: unknown): AiBehaviorFocusDomain[] {
  if (!Array.isArray(value)) {
    return DEFAULT_AI_BEHAVIOR_PREFERENCES.focusDomains;
  }

  const validDomains = new Set(AI_BEHAVIOR_FOCUS_DOMAINS);
  const unique = new Set<AiBehaviorFocusDomain>();
  for (const item of value) {
    if (
      typeof item === "string" &&
      validDomains.has(item as AiBehaviorFocusDomain)
    ) {
      unique.add(item as AiBehaviorFocusDomain);
    }
  }

  return [...unique];
}

function isProactivityLevel(
  value: unknown
): value is AiBehaviorProactivityLevel {
  return (
    value === "only_when_asked" || value === "suggest" || value === "proactive"
  );
}

function isResponseStyle(value: unknown): value is AiBehaviorResponseStyle {
  return value === "concise" || value === "detailed";
}
