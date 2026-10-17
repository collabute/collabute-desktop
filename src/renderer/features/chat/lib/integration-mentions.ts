import type {
  ChatProviderContext,
  IntegrationMentionProvider,
  IntegrationsStatusSnapshot,
} from "@shared/types";
import type { IntegrationMention } from "@renderer/features/chat/components/types";

export interface IntegrationMentionOption extends IntegrationMention {
  keywords: string[];
  providerContext?: ChatProviderContext;
}

export interface IntegrationMentionTrigger {
  start: number;
  end: number;
  query: string;
}

export type IntegrationMentionTextSegment =
  | { type: "text"; text: string }
  | { type: "mention"; mention: IntegrationMention; token: string };

const MENTION_LAYOUT_SPACER = "\u00A0".repeat(10);

const INTEGRATION_CONFIG: Record<
  IntegrationMentionProvider,
  Pick<IntegrationMentionOption, "provider" | "label" | "iconSrc" | "keywords">
> = {
  google_calendar: {
    provider: "google_calendar",
    label: "Google Calendar",
    iconSrc: "/google-calendar-logo.png",
    keywords: ["calendar", "google", "schedule", "events"],
  },
  outlook_calendar: {
    provider: "outlook_calendar",
    label: "Outlook Calendar",
    iconSrc: "/Microsoft_Outlook-Logo.wine-4240596842.png",
    keywords: ["calendar", "outlook", "microsoft", "schedule", "events"],
  },
  caldav_calendar: {
    provider: "caldav_calendar",
    label: "CalDAV Calendar",
    iconSrc: "/caldav-logo.svg",
    keywords: [
      "calendar",
      "caldav",
      "icloud",
      "apple",
      "fastmail",
      "yahoo",
      "zoho",
      "nextcloud",
      "schedule",
      "events",
    ],
  },
  calendly: {
    provider: "calendly",
    label: "Calendly",
    iconSrc: "/calendly-logo.svg",
    keywords: ["calendly", "bookings", "scheduling", "invitees"],
  },
  calcom: {
    provider: "calcom",
    label: "Cal.com",
    iconSrc: "/calcom-logo.svg",
    keywords: ["cal.com", "calcom", "bookings", "scheduling", "invitees"],
  },
  linear: {
    provider: "linear",
    label: "Linear",
    iconSrc: "/linear-icon.png",
    keywords: ["linear", "tasks", "issues"],
  },
  jira: {
    provider: "jira",
    label: "Jira",
    iconSrc: "/jira-logo.png",
    keywords: ["jira", "tasks", "issues"],
  },
  slack: {
    provider: "slack",
    label: "Slack",
    iconSrc: "/slack-logo.png",
    keywords: ["slack", "messages", "channels"],
  },
  microsoft_teams: {
    provider: "microsoft_teams",
    label: "Microsoft Teams",
    iconSrc: "/teams-logo.png",
    keywords: ["teams", "microsoft teams", "messages", "channels"],
  },
  vercel: {
    provider: "vercel",
    label: "Vercel",
    iconSrc: "/vercel-logo.svg",
    keywords: ["vercel", "deployments", "logs", "billing"],
  },
  github: {
    provider: "github",
    label: "GitHub",
    iconSrc: "/github-invertocat-black.png",
    keywords: ["github", "repos", "pull requests", "issues", "actions"],
  },
  posthog: {
    provider: "posthog",
    label: "PostHog",
    iconSrc: "/posthog-logo-stacked.png",
    keywords: ["posthog", "analytics", "funnels", "errors", "dashboards"],
  },
  notion: {
    provider: "notion",
    label: "Notion",
    iconSrc: "/notion-logo.png",
    keywords: ["notion", "pages", "docs", "wiki", "databases"],
  },
};

function withSubtitle(
  provider: IntegrationMentionProvider,
  subtitle?: string | null,
  providerContext?: ChatProviderContext
): IntegrationMentionOption {
  return {
    ...INTEGRATION_CONFIG[provider],
    subtitle: subtitle ?? undefined,
    providerContext,
  };
}

export function buildConnectedIntegrationMentionOptions(
  snapshot?: IntegrationsStatusSnapshot | null
): IntegrationMentionOption[] {
  if (!snapshot) return [];

  const options: IntegrationMentionOption[] = [];

  if (snapshot.google?.connected) {
    options.push(withSubtitle("google_calendar", snapshot.google.email));
  }

  if (snapshot.outlook?.connected) {
    options.push(withSubtitle("outlook_calendar", snapshot.outlook.email));
  }

  if (snapshot.caldav?.connected) {
    options.push(withSubtitle("caldav_calendar"));
  }

  if (snapshot.calendly?.connected) {
    options.push(withSubtitle("calendly", snapshot.calendly.email));
  }

  if (snapshot.calcom?.connected) {
    options.push(withSubtitle("calcom", snapshot.calcom.email));
  }

  if (snapshot.linear?.connected) {
    options.push(withSubtitle("linear", snapshot.linear.teamName));
  }

  if (snapshot.jira?.connected) {
    options.push(withSubtitle("jira", snapshot.jira.projectName ?? snapshot.jira.siteName));
  }

  if (snapshot.slack?.connected) {
    options.push(withSubtitle("slack", snapshot.slack.workspaceName));
  }

  if (snapshot.teams?.connected) {
    options.push(withSubtitle("microsoft_teams", snapshot.teams.tenantName));
  }

  if (snapshot.vercel?.connected) {
    options.push(
      withSubtitle("vercel", snapshot.vercel.accountName ?? snapshot.vercel.accountEmail)
    );
  }

  if (snapshot.github?.connected) {
    const resources = [
      ...(snapshot.github.allowedResources.repositories ?? []),
      ...(snapshot.github.allowedResources.owners ?? []),
    ];
    options.push(
      withSubtitle(
        "github",
        (snapshot.github.displayName ?? resources.slice(0, 2).join(", ")) || null
      )
    );
  }

  if (snapshot.posthog?.connected) {
    options.push(
      withSubtitle(
        "posthog",
        snapshot.posthog.projectName ?? snapshot.posthog.organizationName,
        snapshot.posthog.projectId
          ? { posthog: { projectId: snapshot.posthog.projectId } }
          : undefined
      )
    );
  }

  if (snapshot.notion?.connected) {
    options.push(withSubtitle("notion", snapshot.notion.workspaceName));
  }

  return options;
}

export function findIntegrationMentionTrigger(
  input: string,
  cursorIndex: number
): IntegrationMentionTrigger | null {
  const cursor = Math.max(0, Math.min(cursorIndex, input.length));
  const beforeCursor = input.slice(0, cursor);
  const match = /(^|\s)@([^\s@]*)$/.exec(beforeCursor);
  if (!match) return null;

  const query = match[2] ?? "";
  const start = cursor - query.length - 1;
  return { start, end: cursor, query };
}

export function integrationMentionToken(
  mention: Pick<IntegrationMention, "label">
): string {
  const compactLabel = mention.label.replace(/[^A-Za-z0-9]+/g, "");
  return `@${compactLabel || mention.label.replace(/\s+/g, "")}`;
}

function isTokenBoundaryBefore(input: string, index: number): boolean {
  if (index <= 0) return true;
  return /[\s([{"']/.test(input[index - 1] ?? "");
}

function isTokenBoundaryAfter(input: string, index: number): boolean {
  if (index >= input.length) return true;
  return /[\s.,!?;:)\]}>"']/.test(input[index] ?? "");
}

function findMentionTokenOccurrence(
  input: string,
  token: string,
  fromIndex: number
): { start: number; tokenEnd: number; end: number } | null {
  let index = input.indexOf(token, fromIndex);
  while (index !== -1) {
    const tokenEnd = index + token.length;
    let end = tokenEnd;
    while (
      end < input.length &&
      end - tokenEnd < MENTION_LAYOUT_SPACER.length &&
      input[end] === "\u00A0"
    ) {
      end += 1;
    }

    if (
      isTokenBoundaryBefore(input, index) &&
      isTokenBoundaryAfter(input, end)
    ) {
      return { start: index, tokenEnd, end };
    }
    index = input.indexOf(token, tokenEnd);
  }
  return null;
}

function hasIntegrationMentionToken(
  input: string,
  mention: IntegrationMention
): boolean {
  return findMentionTokenOccurrence(input, integrationMentionToken(mention), 0) !== null;
}

export function insertIntegrationMentionToken(
  input: string,
  trigger: IntegrationMentionTrigger,
  mention: IntegrationMention
): { value: string; cursorIndex: number } {
  const token = integrationMentionToken(mention);
  const before = input.slice(0, trigger.start);
  const after = input.slice(trigger.end).replace(/^\s+/, "");
  const spacer = after.length === 0 || !/^[.,!?;:)\]}]/.test(after) ? " " : "";
  const value = `${before}${token}${MENTION_LAYOUT_SPACER}${spacer}${after}`;

  return {
    value,
    cursorIndex:
      before.length + token.length + MENTION_LAYOUT_SPACER.length + spacer.length,
  };
}

export function reconcileIntegrationMentionsForValue<T extends IntegrationMention>(
  input: string,
  mentions: T[]
): T[] {
  return mentions.filter((mention) => hasIntegrationMentionToken(input, mention));
}

export function getIntegrationMentionTextSegments(
  input: string,
  mentions: IntegrationMention[]
): IntegrationMentionTextSegment[] {
  if (!input || mentions.length === 0) {
    return input ? [{ type: "text", text: input }] : [];
  }

  const tokenMentions = mentions.map((mention) => ({
    mention,
    token: integrationMentionToken(mention),
  }));
  const segments: IntegrationMentionTextSegment[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    let next:
      | {
          index: number;
          end: number;
          mention: IntegrationMention;
          token: string;
        }
      | null = null;

    for (const tokenMention of tokenMentions) {
      const occurrence = findMentionTokenOccurrence(
        input,
        tokenMention.token,
        cursor
      );
      if (!occurrence) continue;
      if (!next || occurrence.start < next.index) {
        next = {
          index: occurrence.start,
          mention: tokenMention.mention,
          token: tokenMention.token,
          end: occurrence.end,
        };
      }
    }

    if (!next) {
      segments.push({ type: "text", text: input.slice(cursor) });
      break;
    }

    if (next.index > cursor) {
      segments.push({ type: "text", text: input.slice(cursor, next.index) });
    }

    segments.push({
      type: "mention",
      mention: next.mention,
      token: next.token,
    });
    cursor = next.end;
  }

  return segments;
}

export function stripIntegrationMentionTokens(
  input: string,
  mentions: IntegrationMention[]
): string {
  if (!input || mentions.length === 0) return input.trim();

  const ranges: Array<{ start: number; end: number }> = [];

  for (const mention of mentions) {
    const token = integrationMentionToken(mention);
    let cursor = 0;
    while (cursor < input.length) {
      const occurrence = findMentionTokenOccurrence(input, token, cursor);
      if (!occurrence) break;
      ranges.push({ start: occurrence.start, end: occurrence.end });
      cursor = occurrence.end;
    }
  }

  if (ranges.length === 0) return input.trim();

  const output = ranges
    .sort((a, b) => b.start - a.start)
    .reduce(
      (current, range) => `${current.slice(0, range.start)}${current.slice(range.end)}`,
      input
    );

  return output
    .replace(/(^|\s)[,:;.!?]+(?=\s|$)/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();
}

export function filterIntegrationMentionOptions(
  options: IntegrationMentionOption[],
  query: string,
  selected: IntegrationMention[] = []
): IntegrationMentionOption[] {
  const selectedProviders = new Set(selected.map((mention) => mention.provider));
  const normalizedQuery = query.trim().toLowerCase();

  return options
    .filter((option) => !selectedProviders.has(option.provider))
    .filter((option) => {
      if (!normalizedQuery) return true;
      return [option.label, option.provider, ...option.keywords].some((value) =>
        value.toLowerCase().includes(normalizedQuery)
      );
    });
}

export function removeIntegrationMentionTrigger(
  input: string,
  trigger: IntegrationMentionTrigger
): { value: string; cursorIndex: number } {
  const before = input.slice(0, trigger.start);
  const after = input.slice(trigger.end);
  const needsSpacer = before.trim().length > 0 && after.trimStart().length > 0;
  const nextValue = `${before}${needsSpacer ? " " : ""}${after.replace(/^\s+/, "")}`;
  return {
    value: nextValue,
    cursorIndex: Math.min(before.length + (needsSpacer ? 1 : 0), nextValue.length),
  };
}

export function mergeProviderContext(
  base: ChatProviderContext | undefined,
  mentions: IntegrationMentionOption[] | IntegrationMention[]
): ChatProviderContext | undefined {
  if (mentions.length === 0 && !base) return undefined;

  const mentionedIntegrations = Array.from(
    new Set([
      ...(base?.mentionedIntegrations ?? []),
      ...mentions.map((mention) => mention.provider),
    ])
  );

  const mentionPosthogProjectId = mentions
    .map((mention) =>
      "providerContext" in mention
        ? mention.providerContext?.posthog?.projectId
        : undefined
    )
    .find((projectId): projectId is string => Boolean(projectId));

  const posthogProjectId = base?.posthog?.projectId ?? mentionPosthogProjectId;

  return {
    ...base,
    mentionedIntegrations:
      mentionedIntegrations.length > 0 ? mentionedIntegrations : undefined,
    posthog: posthogProjectId ? { projectId: posthogProjectId } : base?.posthog,
  };
}

export function toIntegrationMention(option: IntegrationMentionOption): IntegrationMention {
  return {
    provider: option.provider,
    label: option.label,
    iconSrc: option.iconSrc,
    subtitle: option.subtitle,
  };
}
