import type { TaskProviderType } from "@shared/types";
import type { TICKET_EVENTS } from "@renderer/lib/analytics/events";
import { t } from "@renderer/lib/i18n";

type TicketAction = keyof typeof TICKET_EVENTS;

export interface TaskProviderDisplayInfo {
  /** Human-readable name, e.g. "Linear", "Jira" */
  name: string;
  /** Lowercase key for analytics integrationType */
  analyticsKey: string;
  /** Path to provider logo in /public, or null */
  logo: string | null;
  /** Analytics action name for task creation, e.g. "CREATED_LINEAR" */
  createdAction: TicketAction;
  /** Base URL for browsing issues, or null if unknown */
  issueBaseUrl: string | null;
}

const PROVIDER_DISPLAY: Record<TaskProviderType, TaskProviderDisplayInfo> = {
  COLLABUTE: {
    name: "Collabute",
    analyticsKey: "collabute",
    logo: null,
    createdAction: "CREATED_TASK",
    issueBaseUrl: null,
  },
  LINEAR: {
    name: "Linear",
    analyticsKey: "linear",
    logo: "/linear-icon.png",
    createdAction: "CREATED_LINEAR",
    issueBaseUrl: "https://linear.app/issue/",
  },
  JIRA: {
    name: "Jira",
    analyticsKey: "jira",
    logo: "/jira-logo.png",
    createdAction: "CREATED_JIRA",
    issueBaseUrl: null, // Jira URLs are instance-specific, cannot construct generically
  },
  ASANA: {
    name: "Asana",
    analyticsKey: "asana",
    logo: null,
    createdAction: "CREATED_ASANA",
    issueBaseUrl: null,
  },
  MONDAY: {
    name: "Monday",
    analyticsKey: "monday",
    logo: null,
    createdAction: "CREATED_MONDAY",
    issueBaseUrl: null,
  },
};

const DEFAULT_DISPLAY: TaskProviderDisplayInfo = {
  name: t("Task provider"),
  analyticsKey: "other",
  logo: null,
  createdAction: "CREATED_TASK",
  issueBaseUrl: null,
};

/**
 * Get display info for a task provider type.
 * Returns sensible defaults for unknown/null provider types.
 */
export function getTaskProviderDisplay(
  providerType: TaskProviderType | string | null | undefined
): TaskProviderDisplayInfo {
  if (!providerType) return DEFAULT_DISPLAY;
  const upper = providerType.toUpperCase() as TaskProviderType;
  return PROVIDER_DISPLAY[upper] ?? DEFAULT_DISPLAY;
}

/**
 * Get the logo path for a provider type, or null if none available.
 */
export function getProviderLogo(
  providerType: TaskProviderType | string | null | undefined
): string | null {
  return getTaskProviderDisplay(providerType).logo;
}

export function isNativeCollabuteProvider(
  providerType: TaskProviderType | string | null | undefined
): boolean {
  if (!providerType) return false;
  return providerType.toUpperCase() === "COLLABUTE";
}

export function getTaskActivityTimestamp(task: {
  providerType?: TaskProviderType | string | null;
  externalUpdatedAt?: string | null;
  updatedAt?: string | null;
  lastSyncedAt?: string | null;
}): string | null {
  if (isNativeCollabuteProvider(task.providerType)) {
    return task.externalUpdatedAt ?? task.updatedAt ?? null;
  }

  return task.externalUpdatedAt ?? task.updatedAt ?? task.lastSyncedAt ?? null;
}

export interface TaskActionProvider {
  /** "Linear", "Jira", "Collabute", or null when the preview didn't say */
  name: string | null;
  /** Logo key for chat card headers, or null when there's no brand mark */
  logo: string | null;
  /** What the provider calls a task in a header verb */
  noun: "issue" | "task";
  isLinear: boolean;
}

/**
 * Labels for chat cards that write tasks. The agent writes to the org's task
 * destination, which is native Collabute tasks unless Linear or Jira is chosen.
 * Previews from before providerType shipped resolve to a neutral "task".
 */
export function getTaskActionProvider(
  providerType: TaskProviderType | string | null | undefined
): TaskActionProvider {
  const upper = providerType?.toUpperCase();
  if (upper === "LINEAR" || upper === "JIRA") {
    const display = getTaskProviderDisplay(upper);
    return {
      name: display.name,
      logo: display.analyticsKey,
      noun: "issue",
      isLinear: upper === "LINEAR",
    };
  }
  const display = getTaskProviderDisplay(upper);
  return {
    name: display === DEFAULT_DISPLAY ? null : display.name,
    logo: null,
    noun: "task",
    isLinear: false,
  };
}
