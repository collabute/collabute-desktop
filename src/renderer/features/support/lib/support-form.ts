import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  getDistinctId,
  getSessionId,
  getSessionReplayUrl,
  type PostHogSupportResult,
} from "@renderer/lib/posthog";
import type { AuthUser } from "@shared/types";

export type SupportTopic = "bug" | "question" | "billing" | "feature";
export type SupportSubmitState = "idle" | "submitting" | "submitted" | "error";
export type SupportChatState =
  | "idle"
  | "loading"
  | "ready"
  | "sending"
  | "error";

export const SUPPORT_TOPICS: Array<{
  id: SupportTopic;
  label: string;
  description: string;
}> = [
  {
    id: "bug",
    label: "Bug",
    description: "Something is not working",
  },
  {
    id: "question",
    label: "Question",
    description: "Product or workflow help",
  },
  {
    id: "billing",
    label: "Billing",
    description: "Plan, invoice, or seats",
  },
  {
    id: "feature",
    label: "Request",
    description: "Suggest an improvement",
  },
];

export const SUPPORT_ERROR_COPY: Record<
  Extract<PostHogSupportResult, { ok: false }>["reason"],
  string
> = {
  not_initialized: t(
    "PostHog is not configured for this build, so support chat cannot start here."
  ),
  not_available: t(
    "PostHog Support is not enabled for Collabute yet. Enable Support and the in-app widget in PostHog, then try again."
  ),
  send_failed: t(
    "We could not submit this request to PostHog Support. Please try again."
  ),
};

function getBrowserPlatform(): string {
  return window.navigator.platform || "Unknown";
}

function getBrowserUserAgent(): string {
  return window.navigator.userAgent || "Unknown";
}

function formatDiagnosticLine(label: string, value: string | null | undefined) {
  return `- ${label}: ${value?.trim() || "Unknown"}`;
}

export function formatSupportMessageTime(createdAt: string) {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(getIntlLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function buildSupportMessage({
  appVersion,
  includeDiagnostics,
  message,
  surface,
  topic,
  user,
}: {
  appVersion: string | null;
  includeDiagnostics: boolean;
  message: string;
  surface: string;
  topic: (typeof SUPPORT_TOPICS)[number];
  user: AuthUser | null;
}) {
  const trimmedMessage = message.trim();
  const lines = [`Support topic: ${topic.label}`, "", trimmedMessage];

  if (!includeDiagnostics) {
    return lines.join("\n");
  }

  const replayUrl = getSessionReplayUrl(true, 30);

  return [
    ...lines,
    "",
    "Diagnostics",
    formatDiagnosticLine("User ID", user?.id),
    formatDiagnosticLine("Email", user?.email),
    formatDiagnosticLine("Name", user?.name),
    formatDiagnosticLine("Organization ID", user?.organizationId),
    formatDiagnosticLine("Organization", user?.organizationName),
    formatDiagnosticLine("App surface", surface),
    formatDiagnosticLine("App version", appVersion),
    formatDiagnosticLine("PostHog session ID", getSessionId()),
    formatDiagnosticLine("PostHog distinct ID", getDistinctId()),
    formatDiagnosticLine("Session replay", replayUrl),
    formatDiagnosticLine("Platform", getBrowserPlatform()),
    formatDiagnosticLine("User agent", getBrowserUserAgent()),
  ].join("\n");
}
