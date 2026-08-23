import type { ToolResultInfo } from "@shared/types";
import type {
  ConnectPromptArtifactData,
  IntegrationRequirementResumeContext,
} from "@renderer/features/chat/components/types";
import {
  getIntegrationProviderLabel,
  normalizeConnectPromptData,
  normalizeIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";

function inferProviderFromResume(
  resume?: IntegrationRequirementResumeContext
): string | null {
  const mentioned = resume?.providerContext?.mentionedIntegrations;
  if (!mentioned?.length) return null;

  const calendarMention = mentioned.find(
    (provider) =>
      provider === "google_calendar" || provider === "outlook_calendar"
  );
  return calendarMention ?? null;
}

function inferProviderFromTool(toolName?: string): string | null {
  if (!toolName) return null;
  if (/calendar/i.test(toolName)) return "outlook_calendar";
  if (/teams/i.test(toolName)) return "microsoft_teams";
  if (/slack/i.test(toolName)) return "slack";
  if (/vercel/i.test(toolName)) return "vercel";
  if (/github/i.test(toolName)) return "github";
  if (/posthog/i.test(toolName)) return "posthog";
  if (/notion/i.test(toolName)) return "notion";
  if (/jira/i.test(toolName)) return "jira";
  if (/linear|task/i.test(toolName)) return "linear";
  return null;
}

function isAuthSetupToolError(record: Record<string, unknown>): boolean {
  if (record.type !== "tool_error") return false;
  const message =
    (typeof record.message === "string" && record.message) ||
    (typeof record.error === "string" && record.error) ||
    "";
  return (
    /not connected|isn't connected|is not connected/i.test(message) ||
    /reconnect|finish setup/i.test(message) ||
    /select (a )?(posthog )?project/i.test(message) ||
    /permission|access denied|don't have access|do not have access/i.test(
      message
    )
  );
}

function inferReasonAndAction(record: Record<string, unknown>): {
  reason: ConnectPromptArtifactData["reason"];
  requiredAction: ConnectPromptArtifactData["requiredAction"];
} {
  const reason =
    typeof record.reason === "string"
      ? (record.reason as ConnectPromptArtifactData["reason"])
      : undefined;
  const requiredAction =
    typeof record.requiredAction === "string"
      ? (record.requiredAction as ConnectPromptArtifactData["requiredAction"])
      : undefined;
  if (reason || requiredAction) {
    return {
      reason: reason ?? "not_connected",
      requiredAction: requiredAction,
    };
  }

  const message =
    (typeof record.message === "string" && record.message) ||
    (typeof record.error === "string" && record.error) ||
    "";

  if (
    record.type === "access_prompt" ||
    /permission|access denied|don't have access|do not have access/i.test(
      message
    )
  ) {
    return { reason: "permission_denied", requiredAction: "ask_admin" };
  }
  if (/reconnect|finish setup/i.test(message)) {
    return { reason: "reconnect_required", requiredAction: "reconnect" };
  }
  if (
    /select (a )?(posthog )?project/i.test(message) ||
    /select a project from/i.test(message)
  ) {
    return { reason: "setup_required", requiredAction: "select_project" };
  }
  return { reason: "not_connected", requiredAction: "connect" };
}

export function normalizeConnectPromptResult(
  result: ToolResultInfo["result"],
  options: {
    toolName?: string;
    resume?: IntegrationRequirementResumeContext;
  } = {}
): ToolResultInfo["result"] {
  if (!result || typeof result !== "object") return result;

  const record = result as Record<string, unknown>;
  const isExplicitConnectPrompt =
    record.type === "connect_prompt" && record.notConnected === true;
  const isAccessPrompt =
    record.type === "access_prompt" ||
    record.reason === "permission_denied";
  const isLegacyNotConnected = record.notConnected === true;
  const isAuthToolError = isAuthSetupToolError(record);

  if (
    !isExplicitConnectPrompt &&
    !isAccessPrompt &&
    !isLegacyNotConnected &&
    !isAuthToolError
  ) {
    return result;
  }

  const rawProvider =
    typeof record.integrationType === "string"
      ? record.integrationType
      : inferProviderFromResume(options.resume) ??
        inferProviderFromTool(options.toolName);
  const provider =
    normalizeIntegrationProvider(rawProvider) ?? rawProvider ?? "TASK_PROVIDER";
  const integrationName =
    typeof record.integrationName === "string" && record.integrationName.trim()
      ? record.integrationName
      : getIntegrationProviderLabel(provider);
  const { reason, requiredAction } = inferReasonAndAction(record);
  const message =
    typeof record.message === "string" && record.message.trim()
      ? record.message
      : typeof record.error === "string" && record.error.trim()
        ? record.error
        : reason === "permission_denied"
          ? `I can help with that, but you don't have access to ${integrationName} yet. Ask an admin to enable it for this workspace.`
          : reason === "reconnect_required"
            ? `I can help with that, but ${integrationName} needs to be reconnected. Reconnect it and I'll continue.`
            : requiredAction === "select_project"
              ? `I can help with that, but I need a ${integrationName} project selected first. Pick one and I'll continue.`
              : `I can help with that, but ${integrationName} isn't connected yet. Connect it and I'll continue.`;

  const prompt: ConnectPromptArtifactData = normalizeConnectPromptData({
    ...record,
    type: "connect_prompt",
    notConnected: true,
    integrationType: provider as ConnectPromptArtifactData["integrationType"],
    integrationName,
    message,
    reason,
    requiredAction,
    toolName: options.toolName,
    resume:
      (record.resume as ConnectPromptArtifactData["resume"] | undefined) ??
      options.resume,
  } as ConnectPromptArtifactData);

  return prompt as ToolResultInfo["result"];
}
