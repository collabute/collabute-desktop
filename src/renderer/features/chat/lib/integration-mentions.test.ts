import { describe, expect, it } from "bun:test";
import type { IntegrationsStatusSnapshot } from "@shared/types";
import {
  buildConnectedIntegrationMentionOptions,
  filterIntegrationMentionOptions,
  findIntegrationMentionTrigger,
  getIntegrationMentionTextSegments,
  insertIntegrationMentionToken,
  integrationMentionToken,
  mergeProviderContext,
  reconcileIntegrationMentionsForValue,
  stripIntegrationMentionTokens,
} from "./integration-mentions";

function snapshot(
  overrides: Partial<IntegrationsStatusSnapshot> = {}
): IntegrationsStatusSnapshot {
  return {
    google: { connected: false },
    outlook: { connected: false },
    caldav: { connected: false, accountCount: 0, needsReauth: false },
    calendly: { connected: false },
    calcom: { connected: false },
    linear: { connected: false, teamId: null, teamName: null, lastSyncedAt: null },
    jira: {
      connected: false,
      cloudId: null,
      siteUrl: null,
      siteName: null,
      projectId: null,
      projectName: null,
      lastSyncedAt: null,
    },
    slack: {
      connected: false,
      workspaceName: null,
      workspaceId: null,
      installedAt: null,
    },
    teams: {
      connected: false,
      tenantName: null,
      tenantId: null,
      installedAt: null,
    },
    vercel: {
      connected: false,
      accountName: null,
      accountEmail: null,
      scope: null,
      capabilities: null,
      expiresAt: null,
      installedAt: null,
    },
    github: {
      connected: false,
      provider: "github",
      displayName: null,
      host: null,
      organizationId: null,
      projectId: null,
      scopes: [],
      status: "disconnected",
      lastValidatedAt: null,
      lastValidationError: null,
      connectedBy: null,
      expiresAt: null,
      allowedResources: {},
    },
    posthog: {
      connected: false,
      status: "disconnected",
      connectedUser: null,
      organizationId: null,
      organizationName: null,
      projectId: null,
      projectName: null,
      lastValidationError: null,
      availableProjects: [],
    },
    ...overrides,
  };
}

describe("integration mentions", () => {
  it("returns only connected integrations", () => {
    const options = buildConnectedIntegrationMentionOptions(
      snapshot({
        slack: {
          connected: true,
          workspaceName: "Collabute",
          workspaceId: "T1",
          installedAt: null,
        },
        posthog: {
          connected: true,
          status: "connected",
          connectedUser: "ops@example.com",
          organizationId: "org_1",
          organizationName: "Collabute",
          projectId: "305636",
          projectName: "Collabute Desktop",
          lastValidationError: null,
          availableProjects: [],
        },
      })
    );

    expect(options.map((option) => option.provider)).toEqual([
      "slack",
      "posthog",
    ]);
    expect(options[1]?.providerContext?.posthog?.projectId).toBe("305636");
  });

  it("detects an at-mention trigger at the cursor", () => {
    expect(findIntegrationMentionTrigger("ask @post", 9)).toEqual({
      start: 4,
      end: 9,
      query: "post",
    });
    expect(findIntegrationMentionTrigger("email@domain.com", 16)).toBeNull();
  });

  it("filters options and prevents duplicate providers", () => {
    const options = buildConnectedIntegrationMentionOptions(
      snapshot({
        slack: {
          connected: true,
          workspaceName: "Collabute",
          workspaceId: "T1",
          installedAt: null,
        },
        vercel: {
          connected: true,
          accountName: "Collabute",
          accountEmail: null,
          scope: [],
          capabilities: null,
          expiresAt: null,
          installedAt: null,
        },
      })
    );

    const filtered = filterIntegrationMentionOptions(options, "ver", [
      {
        provider: "slack",
        label: "Slack",
        iconSrc: "/slack-logo.png",
      },
    ]);

    expect(filtered.map((option) => option.provider)).toEqual(["vercel"]);
  });

  it("inserts inline mention tokens and serializes provider context", () => {
    const trigger = findIntegrationMentionTrigger("@posthog analyze errors", 8);
    expect(trigger).not.toBeNull();

    const posthog = {
      provider: "posthog" as const,
      label: "PostHog",
      iconSrc: "/posthog-logo-stacked.png",
      keywords: [],
      providerContext: { posthog: { projectId: "305636" } },
    };

    const inserted = insertIntegrationMentionToken(
      "@posthog analyze errors",
      trigger!,
      posthog
    );
    const layoutSpacer = "\u00A0".repeat(10);
    expect(inserted.value).toBe(`@PostHog${layoutSpacer} analyze errors`);
    expect(inserted.cursorIndex).toBe(`@PostHog${layoutSpacer} `.length);
    expect(stripIntegrationMentionTokens(inserted.value, [posthog])).toBe(
      "analyze errors"
    );

    const context = mergeProviderContext(undefined, [posthog]);

    expect(context).toEqual({
      mentionedIntegrations: ["posthog"],
      posthog: { projectId: "305636" },
    });
  });

  it("renders and reconciles inline token segments", () => {
    const mentions = [
      {
        provider: "posthog" as const,
        label: "PostHog",
        iconSrc: "/posthog-logo-stacked.png",
        keywords: [],
      },
      {
        provider: "google_calendar" as const,
        label: "Google Calendar",
        iconSrc: "/google-calendar-logo.png",
        keywords: [],
      },
    ];

    expect(integrationMentionToken(mentions[1])).toBe("@GoogleCalendar");

    const segments = getIntegrationMentionTextSegments(
      "compare @PostHog with @GoogleCalendar tomorrow",
      mentions
    );

    expect(segments.map((segment) => segment.type)).toEqual([
      "text",
      "mention",
      "text",
      "mention",
      "text",
    ]);
    expect(reconcileIntegrationMentionsForValue("@PostHog only", mentions)).toEqual([
      mentions[0],
    ]);
  });
});
