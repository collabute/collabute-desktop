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
  if (/slack/i.test(toolName)) return "slack";
  if (/vercel/i.test(toolName)) return "vercel";
  if (/github/i.test(toolName)) return "github";
  if (/posthog/i.test(toolName)) return "posthog";
  if (/notion/i.test(toolName)) return "notion";
  if (/jira/i.test(toolName)) return "jira";
  if (/linear|task/i.test(toolName)) return "linear";
  return null;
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
  const isLegacyNotConnected = record.notConnected === true;

  if (!isExplicitConnectPrompt && !isLegacyNotConnected) {
    return result;
  }

  const rawProvider =
    typeof record.integrationType === "string"
      ? record.integrationType
      : inferProviderFromResume(options.resume) ??
        inferProviderFromTool(options.toolName);
  const provider = normalizeIntegrationProvider(rawProvider) ?? rawProvider ?? "TASK_PROVIDER";
  const integrationName =
    typeof record.integrationName === "string" && record.integrationName.trim()
      ? record.integrationName
      : getIntegrationProviderLabel(provider);
  const message =
    typeof record.message === "string" && record.message.trim()
      ? record.message
      : typeof record.error === "string" && record.error.trim()
        ? record.error
        : `I can help with that, but ${integrationName} isn't connected yet. Connect it and I'll continue.`;

  const prompt: ConnectPromptArtifactData = normalizeConnectPromptData({
    ...record,
    type: "connect_prompt",
    notConnected: true,
    integrationType: provider as ConnectPromptArtifactData["integrationType"],
    integrationName,
    message,
    toolName: options.toolName,
    resume: options.resume,
  } as ConnectPromptArtifactData);

  return prompt as ToolResultInfo["result"];
}
