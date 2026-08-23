import type {
  Artifact,
  ChatMessage,
  ConnectPromptArtifactData,
  IntegrationType,
} from "@renderer/features/chat/components/types";
import { getToolLabel } from "@renderer/features/chat/components/artifacts/types";
import { normalizeIntegrationProvider } from "@renderer/features/integrations/lib/integration-requirements";

export function buildSkipContinueMessage(integrationName: string): string {
  return `Continue without ${integrationName}. Do not ask me to connect it. Answer with the other context you have.`;
}

export function lastUserMessageContent(
  messages: Array<{ role: string; content: string }>
): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user" && message.content.trim()) {
      return message.content;
    }
  }
  return undefined;
}

export function resolveConnectResumeMessage(
  data: Pick<ConnectPromptArtifactData, "resume" | "integrationName">,
  fallbackMessage?: string
): string {
  const resumeMessage = data.resume?.message?.trim();
  if (resumeMessage) return resumeMessage;
  const fallback = fallbackMessage?.trim();
  if (fallback) return fallback;
  return `Continue now that ${data.integrationName} is connected.`;
}

export function buildConnectContinueMessage(
  data: Pick<ConnectPromptArtifactData, "resume" | "integrationName">,
  fallbackMessage?: string
): string {
  return resolveConnectResumeMessage(data, fallbackMessage);
}

export function appendOutgoingTurn<T extends Pick<ChatMessage, "artifacts">>(
  prev: T[],
  userMessage: T,
  assistantMessage: T,
  options?: { hidden?: boolean; dismissConnectPromptId?: string }
): T[] {
  const dismissed = options?.dismissConnectPromptId
    ? dismissConnectPromptArtifacts(prev, options.dismissConnectPromptId)
    : prev;
  if (options?.hidden) return [...dismissed, assistantMessage];
  return [...dismissed, userMessage, assistantMessage];
}

export function mergeSkippedIntegrations(
  existing: string[] | undefined,
  integrationType: string
): string[] {
  const next = [...(existing ?? [])];
  if (!next.includes(integrationType)) next.push(integrationType);
  return next;
}

export function connectPromptSubtitle(
  toolName?: string,
  supportingCopy?: string
): string {
  if (supportingCopy?.trim()) return supportingCopy.trim();
  if (toolName) return getToolLabel(toolName, "active");
  return "Connect to continue";
}

export function connectPromptTitle(
  integrationName: string,
  scope?: string | string[]
): string {
  const target = Array.isArray(scope) ? scope[0] : scope;
  if (typeof target === "string" && target.trim()) {
    return `${integrationName} — ${target.trim()}`;
  }
  return integrationName;
}

export function isDefaultConnectAssistantCopy(
  text: string,
  prompts: Array<Pick<ConnectPromptArtifactData, "message">>
): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (prompts.some((prompt) => prompt.message.trim() === trimmed)) {
    return true;
  }
  return (
    /isn't connected yet\. Connect it and I'll continue\.?$/i.test(trimmed) ||
    /needs to be reconnected\. Reconnect it and I'll continue\.?$/i.test(
      trimmed
    ) ||
    /Ask an admin to enable it for this workspace\.?$/i.test(trimmed) ||
    /Pick one and I'll continue\.?$/i.test(trimmed)
  );
}

export function dismissConnectPromptArtifacts<
  T extends Pick<ChatMessage, "artifacts">,
>(messages: T[], artifactId: string): T[] {
  return messages.map((message) => {
    if (!message.artifacts?.some((artifact) => artifact.id === artifactId)) {
      return message;
    }
    return {
      ...message,
      artifacts: message.artifacts.map((artifact) =>
        artifact.id === artifactId
          ? withSkippedConnectData(artifact)
          : artifact
      ),
    };
  });
}

function withSkippedConnectData(artifact: Artifact): Artifact {
  const data =
    artifact.data &&
    typeof artifact.data === "object" &&
    !Array.isArray(artifact.data)
      ? { ...(artifact.data as Record<string, unknown>), skipped: true }
      : { skipped: true };
  return { ...artifact, data };
}

export function isSkippedConnectResult(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  return (result as { skipped?: unknown }).skipped === true;
}

export function mentionedProviderForConnect(
  result: unknown
): string | null {
  if (!result || typeof result !== "object") return null;
  const record = result as {
    integrationType?: unknown;
    resume?: { providerContext?: { mentionedIntegrations?: string[] } };
  };
  const provider = normalizeIntegrationProvider(
    typeof record.integrationType === "string" ? record.integrationType : null
  );
  if (!provider) return null;
  const mentioned = record.resume?.providerContext?.mentionedIntegrations;
  if (!mentioned?.includes(provider)) return null;
  return provider;
}

export function skippedProviderInContext(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  const record = result as {
    integrationType?: unknown;
    resume?: { providerContext?: { skippedIntegrations?: string[] } };
  };
  const provider =
    normalizeIntegrationProvider(
      typeof record.integrationType === "string" ? record.integrationType : null
    ) ??
    (typeof record.integrationType === "string"
      ? record.integrationType
      : null);
  if (!provider) return false;
  return Boolean(
    record.resume?.providerContext?.skippedIntegrations?.includes(provider)
  );
}

export function connectPromptFromProvider(
  integrationType: IntegrationType,
  integrationName: string,
  message: string
): ConnectPromptArtifactData {
  return {
    type: "connect_prompt",
    notConnected: true,
    integrationType,
    integrationName,
    message,
  };
}
