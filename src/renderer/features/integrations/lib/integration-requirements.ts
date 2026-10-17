import { t } from "@renderer/lib/i18n";
import type {
  ConnectPromptArtifactData,
  IntegrationRequirementAction,
  IntegrationRequirementProvider,
  IntegrationType,
} from "@renderer/features/chat/components/types";
import type { IntegrationMentionProvider } from "@shared/types";

export const CANONICAL_INTEGRATION_PROVIDERS = [
  "google_calendar",
  "outlook_calendar",
  "caldav_calendar",
  "calendly",
  "calcom",
  "linear",
  "jira",
  "slack",
  "microsoft_teams",
  "vercel",
  "github",
  "posthog",
  "notion",
] as const satisfies readonly IntegrationMentionProvider[];

export type CanonicalIntegrationProvider =
  (typeof CANONICAL_INTEGRATION_PROVIDERS)[number];

const PROVIDER_LABELS: Record<CanonicalIntegrationProvider, string> = {
  google_calendar: "Google Calendar",
  outlook_calendar: "Outlook Calendar",
  caldav_calendar: "CalDAV Calendar",
  calendly: "Calendly",
  calcom: "Cal.com",
  linear: "Linear",
  jira: "Jira",
  slack: "Slack",
  microsoft_teams: "Microsoft Teams",
  vercel: "Vercel",
  github: "GitHub",
  posthog: "PostHog",
  notion: "Notion",
};

export function normalizeIntegrationProvider(
  provider?: string | null
): CanonicalIntegrationProvider | null {
  switch (provider) {
    case "google":
    case "google-calendar":
    case "google_calendar":
      return "google_calendar";
    case "outlook":
    case "outlook-calendar":
    case "outlook_calendar":
      return "outlook_calendar";
    case "caldav":
    case "caldav-calendar":
    case "caldav_calendar":
    case "icloud":
    case "icloud-calendar":
    case "icloud_calendar":
      return "caldav_calendar";
    case "calendly":
      return "calendly";
    case "calcom":
    case "cal.com":
    case "cal_com":
      return "calcom";
    case "linear":
    case "jira":
      return provider;
    case "slack":
      return "slack";
    case "microsoft_teams":
    case "teams":
      return "microsoft_teams";
    case "vercel":
    case "github":
    case "posthog":
    case "notion":
      return provider;
    default:
      return null;
  }
}

export function getIntegrationProviderLabel(
  provider: IntegrationRequirementProvider | string | null | undefined,
  fallback?: string
): string {
  const normalized = normalizeIntegrationProvider(provider);
  if (normalized) return PROVIDER_LABELS[normalized];
  return fallback || "integration";
}

export function isConnectPromptArtifactData(
  value: unknown
): value is ConnectPromptArtifactData {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.type === "connect_prompt" && record.notConnected === true;
}

export function getConnectPromptActionLabel(
  data: ConnectPromptArtifactData,
  connected = false
): string {
  if (connected && data.resume?.message) {
    return t("Continue conversation");
  }

  const isGenericTaskProvider =
    /linear\s+or\s+jira/i.test(data.integrationName) ||
    /linear\s+or\s+jira/i.test(data.message ?? "");
  if (isGenericTaskProvider) {
    return t("Open task settings");
  }

  const integrationName =
    data.integrationName || getIntegrationProviderLabel(data.integrationType);
  const normalizedProvider = normalizeIntegrationProvider(data.integrationType);
  const action = data.requiredAction ?? inferRequiredAction(data);

  switch (action) {
    case "reconnect":
      return t("Reconnect {name}", { name: integrationName });
    case "select_default_team":
      return t("Select Linear team");
    case "select_default_project":
      return normalizedProvider === "posthog" ||
        /posthog/i.test(integrationName)
        ? t("Select PostHog project")
        : t("Select Jira project");
    case "select_project":
      return normalizedProvider === "posthog" ||
        /posthog/i.test(integrationName)
        ? t("Select PostHog project")
        : t("Select {name} project", { name: integrationName });
    case "ask_admin":
      return t("Ask admin");
    case "upgrade":
      return t("Upgrade");
    case "resolve_conflict":
      return t("Resolve in settings");
    case "open_settings":
      return t("Open settings");
    case "connect":
    default:
      return t("Connect {name}", { name: integrationName });
  }
}

export function inferRequiredAction(
  data: Pick<
    ConnectPromptArtifactData,
    | "requiredAction"
    | "reason"
    | "integrationType"
    | "integrationName"
    | "message"
  >
): IntegrationRequirementAction {
  const isGenericTaskProvider =
    /linear\s+or\s+jira/i.test(data.integrationName ?? "") ||
    /linear\s+or\s+jira/i.test(data.message ?? "");
  if (isGenericTaskProvider) {
    return "open_settings";
  }

  const normalizedProvider = normalizeIntegrationProvider(data.integrationType);
  if (
    data.requiredAction === "open_settings" &&
    (normalizedProvider === "linear" || normalizedProvider === "jira")
  ) {
    return "connect";
  }
  if (data.requiredAction === "select_project") {
    return "select_project";
  }
  if (data.requiredAction) return data.requiredAction;

  switch (data.reason) {
    case "reconnect_required":
    case "scope_missing":
      return "reconnect";
    case "default_team_required":
      return "select_default_team";
    case "default_project_required":
      return normalizedProvider === "posthog"
        ? "select_project"
        : "select_default_project";
    case "permission_denied":
      return "ask_admin";
    case "billing_required":
      return "upgrade";
    case "provider_conflict":
      return "resolve_conflict";
    case "setup_required":
      if (normalizedProvider === "posthog") {
        return "select_project";
      }
      if (normalizedProvider === "linear" || normalizedProvider === "jira") {
        return "connect";
      }
      return "open_settings";
    default:
      return normalizedProvider ? "connect" : "open_settings";
  }
}

export function normalizeConnectPromptData(
  value: ConnectPromptArtifactData
): ConnectPromptArtifactData {
  const isGenericTaskProvider =
    /linear\s+or\s+jira/i.test(value.integrationName) ||
    /linear\s+or\s+jira/i.test(value.message ?? "");
  const canonical = normalizeIntegrationProvider(value.integrationType);
  const integrationType = (canonical ??
    value.integrationType) as IntegrationType;
  const integrationName = isGenericTaskProvider
    ? "Linear or Jira"
    : value.integrationName || getIntegrationProviderLabel(integrationType);

  return {
    ...value,
    type: "connect_prompt",
    notConnected: true,
    integrationType,
    integrationName,
    reason: value.reason ?? "not_connected",
    requiredAction: inferRequiredAction({
      ...value,
      integrationType,
      integrationName,
    }),
  };
}
