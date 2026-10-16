import type {
  Artifact,
  ChatMessage,
  ConnectPromptArtifactData,
  IntegrationType,
} from "@renderer/features/chat/components/types";
import type {
  ChatProviderContext,
  IntegrationsStatusSnapshot,
} from "@shared/types";
import { getToolLabel } from "@renderer/features/chat/components/artifacts/types";
import {
  getIntegrationProviderLabel,
  normalizeIntegrationProvider,
} from "@renderer/features/integrations/lib/integration-requirements";
import { t } from "@renderer/lib/i18n";

export function buildSkipContinueMessage(
  integrationName: string,
  integrationType?: string
): string {
  if (isCalendarConnectProvider(integrationType)) {
    return "Continue without a calendar. Do not ask me to connect Google Calendar, Outlook Calendar, or a CalDAV calendar. Answer with the other context you have.";
  }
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
  data: Pick<
    ConnectPromptArtifactData,
    "resume" | "integrationName" | "integrationType"
  >,
  fallbackMessage?: string
): string {
  const original = resolveConnectResumeMessage(data, fallbackMessage);
  if (!isCalendarConnectProvider(data.integrationType)) return original;
  const ask = original.replace(/[.!?]+$/, "").trim();
  return `${data.integrationName} is now connected. ${ask}. Use ${data.integrationName}. Do not ask me to connect a different calendar.`;
}

export function providerContextAfterConnect(
  data: Pick<ConnectPromptArtifactData, "integrationType" | "resume">,
  projectId?: string
): ChatProviderContext {
  const existing = data.resume?.providerContext;
  const connected = data.integrationType;
  const mentioned: string[] = (existing?.mentionedIntegrations ?? []).filter(
    (id) => !isCalendarConnectProvider(id) || id === connected
  );
  if (!mentioned.includes(connected)) mentioned.unshift(connected);
  const skipped = (existing?.skippedIntegrations ?? []).filter(
    (id) => id !== connected
  );
  if (isCalendarConnectProvider(connected)) {
    for (const id of CALENDAR_CONNECT_PROVIDERS) {
      if (id !== connected && !skipped.includes(id)) skipped.push(id);
    }
  }
  return {
    ...existing,
    mentionedIntegrations:
      mentioned as ChatProviderContext["mentionedIntegrations"],
    skippedIntegrations: skipped.length > 0 ? skipped : undefined,
    ...(projectId ? { posthog: { projectId } } : {}),
  };
}

export function connectResumeSendOptions(
  data: ConnectPromptArtifactData,
  options?: { projectId?: string; artifactId?: string }
) {
  return {
    hidden: true as const,
    dismissConnectPromptId: options?.artifactId,
    providerContext: providerContextAfterConnect(data, options?.projectId),
  };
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

/**
 * Calendars the agent can read events from. Calendly and Cal.com are booking
 * sources, not calendars, so they never stand in for one here.
 */
export const CALENDAR_CONNECT_PROVIDERS = [
  "google_calendar",
  "outlook_calendar",
  "caldav_calendar",
] as const;

export function isCalendarConnectProvider(
  integrationType?: string | null
): boolean {
  const provider = normalizeIntegrationProvider(integrationType);
  return (CALENDAR_CONNECT_PROVIDERS as readonly string[]).includes(
    provider ?? ""
  );
}

export interface ConnectChoice {
  provider: IntegrationType;
  name: string;
  /** False when the provider can't do this ask yet: shown, but not connectable. */
  supported: boolean;
  note?: string;
}

type ConnectChoiceSource = Pick<
  ConnectPromptArtifactData,
  "integrationType" | "integrationName" | "message" | "options" | "scope"
> & { toolName?: string };

const CALENDAR_WRITE_TOOLS = new Set([
  "prepareCreateCalendarEvent",
  "prepareUpdateCalendarEvent",
  "calendar_event_preview",
]);

function isCalendarWrite(data: ConnectChoiceSource): boolean {
  if (data.toolName && CALENDAR_WRITE_TOOLS.has(data.toolName)) return true;
  const scopes = Array.isArray(data.scope) ? data.scope : [data.scope];
  return scopes.includes("calendar.write");
}

function isGenericTaskProvider(data: ConnectChoiceSource): boolean {
  return (
    /linear\s+or\s+jira/i.test(data.integrationName ?? "") ||
    /linear\s+or\s+jira/i.test(data.message ?? "")
  );
}

function choice(
  provider: IntegrationType,
  extra?: Partial<Omit<ConnectChoice, "provider">>
): ConnectChoice {
  return {
    provider,
    name: extra?.name || getIntegrationProviderLabel(provider),
    supported: extra?.supported ?? true,
    ...(extra?.note ? { note: extra.note } : {}),
  };
}

/**
 * Every provider that can answer the ask. The gateway sends `options`; older
 * prompts without them fall back to the known pairs. One or zero means the
 * card shows the single requested provider.
 */
export function connectChoicesFor(data: ConnectChoiceSource): ConnectChoice[] {
  if (data.options && data.options.length > 0) {
    return data.options.map((option) => choice(option.provider, option));
  }
  if (isCalendarConnectProvider(data.integrationType)) {
    return isCalendarWrite(data)
      ? [
          choice("outlook_calendar"),
          choice("google_calendar", {
            supported: false,
            note: t("Can't create events yet"),
          }),
          choice("caldav_calendar", {
            supported: false,
            note: t("Can't create events yet"),
          }),
        ]
      : [
          choice("google_calendar"),
          choice("outlook_calendar"),
          choice("caldav_calendar"),
        ];
  }
  if (isGenericTaskProvider(data)) {
    return [choice("linear"), choice("jira")];
  }
  return [];
}

const SNAPSHOT_KEY: Partial<Record<string, keyof IntegrationsStatusSnapshot>> =
  {
    google_calendar: "google",
    outlook_calendar: "outlook",
    caldav_calendar: "caldav",
    calendly: "calendly",
    calcom: "calcom",
    linear: "linear",
    jira: "jira",
    slack: "slack",
    microsoft_teams: "teams",
    vercel: "vercel",
    github: "github",
    posthog: "posthog",
    notion: "notion",
  };

export function connectedInSnapshot(
  snapshot: IntegrationsStatusSnapshot,
  provider: string
): boolean {
  const key = SNAPSHOT_KEY[normalizeIntegrationProvider(provider) ?? provider];
  if (!key) return false;
  const status = snapshot[key] as { connected?: boolean } | undefined;
  return Boolean(status?.connected);
}

export function connectChooserNoun(choices: ConnectChoice[]): string {
  if (choices.every((option) => isCalendarConnectProvider(option.provider))) {
    return "a calendar";
  }
  if (
    choices.every(
      (option) => option.provider === "linear" || option.provider === "jira"
    )
  ) {
    return "a task tracker";
  }
  return "an app";
}

export function mergeSkippedIntegrations(
  existing: string[] | undefined,
  data: ConnectChoiceSource
): string[] {
  const next = [...(existing ?? [])];
  const choices = connectChoicesFor(data);
  const extras =
    choices.length > 1
      ? choices.map((option) => option.provider)
      : [data.integrationType];
  for (const id of extras) {
    if (!next.includes(id)) next.push(id);
  }
  return next;
}

export function connectPromptSubtitle(
  toolName?: string,
  supportingCopy?: string
): string {
  if (supportingCopy?.trim()) return supportingCopy.trim();
  if (toolName) return getToolLabel(toolName, "active");
  return t("Connect to continue");
}

function isDisplayableConnectTarget(target: string): boolean {
  const trimmed = target.trim();
  if (!trimmed) return false;
  if (/[./:]/.test(trimmed)) return false;
  return true;
}

export function withChosenConnectProvider(
  data: ConnectPromptArtifactData,
  provider?: IntegrationType
): ConnectPromptArtifactData {
  if (!provider) return data;
  return {
    ...data,
    integrationType: provider,
    integrationName: getIntegrationProviderLabel(
      provider,
      data.integrationName
    ),
  };
}

export function connectPromptTitle(
  integrationName: string,
  scope?: string | string[]
): string {
  const target = Array.isArray(scope) ? scope[0] : scope;
  if (typeof target === "string" && isDisplayableConnectTarget(target)) {
    return `${integrationName}: ${target.trim()}`;
  }
  return integrationName;
}

const CALENDAR_ASK_RE =
  /\b(calendars?|outlook|google calendar|gcal|agenda|upcoming events?|what'?s on|my schedule|my day)\b/i;

export function askedForCalendarInResume(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  const message = (result as { resume?: { message?: unknown } }).resume
    ?.message;
  return typeof message === "string" && CALENDAR_ASK_RE.test(message);
}

function withoutMarkdownHeadings(text: string): string {
  return text.replace(/^#{1,6}\s+[^\n]+$/gm, "").trim();
}

function isConnectNudgeBody(body: string): boolean {
  return (
    /isn['’]t connected yet\. Connect it and I'll continue\.?$/i.test(body) ||
    /needs to be reconnected\. Reconnect it and I'll continue\.?$/i.test(
      body
    ) ||
    /Ask an admin to enable it for this workspace\.?$/i.test(body) ||
    /Pick one and I'll continue\.?$/i.test(body) ||
    (/\bisn['’]t connected\b/i.test(body) && /\bconnect it\b/i.test(body)) ||
    (/\bisn['’]t connected\b/i.test(body) && /\bso i can['’]t\b/i.test(body)) ||
    (/\bisn['’]t connected\b/i.test(body) &&
      /\bafter it['’]?s connected\b/i.test(body)) ||
    (/\bis not (currently )?connected\b/i.test(body) &&
      /\bconnect it\b/i.test(body))
  );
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
  const body = withoutMarkdownHeadings(trimmed);
  if (!body) return false;
  if (prompts.some((prompt) => prompt.message.trim() === body)) {
    return true;
  }
  return isConnectNudgeBody(body);
}

export function stripConnectNudgeCopy(
  text: string,
  prompts: Array<Pick<ConnectPromptArtifactData, "message">>
): string {
  const headings = text.match(/^#{1,6}\s+[^\n]+$/gm) ?? [];
  if (isDefaultConnectAssistantCopy(text, prompts)) {
    return headings.join("\n\n").trim();
  }

  return text
    .split(/\n{2,}/)
    .filter((block) => !isDefaultConnectAssistantCopy(block, prompts))
    .join("\n\n")
    .trim();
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
        artifact.id === artifactId ? withSkippedConnectData(artifact) : artifact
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

export function mentionedProviderForConnect(result: unknown): string | null {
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
