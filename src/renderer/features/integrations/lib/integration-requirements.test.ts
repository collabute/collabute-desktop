import { describe, expect, it } from "bun:test";
import { shouldHideArtifact } from "@renderer/features/chat/lib/artifact-filter";
import { normalizeConnectPromptResult } from "@renderer/features/chat/lib/connect-prompt-artifacts";
import {
  getConnectPromptActionLabel,
  isConnectPromptArtifactData,
  normalizeConnectPromptData,
  normalizeIntegrationProvider,
} from "./integration-requirements";

describe("integration requirement artifacts", () => {
  it("normalizes legacy and canonical provider keys", () => {
    expect(normalizeIntegrationProvider("google")).toBe("google_calendar");
    expect(normalizeIntegrationProvider("outlook")).toBe("outlook_calendar");
    expect(normalizeIntegrationProvider("outlook-calendar")).toBe(
      "outlook_calendar"
    );
    expect(normalizeIntegrationProvider("google-calendar")).toBe(
      "google_calendar"
    );
    expect(normalizeIntegrationProvider("vercel")).toBe("vercel");
    expect(normalizeIntegrationProvider("TASK_PROVIDER")).toBeNull();
  });

  it("normalizes CalDAV, iCloud, Calendly, and Cal.com keys", () => {
    expect(normalizeIntegrationProvider("caldav")).toBe("caldav_calendar");
    expect(normalizeIntegrationProvider("icloud")).toBe("caldav_calendar");
    expect(normalizeIntegrationProvider("icloud_calendar")).toBe(
      "caldav_calendar"
    );
    expect(normalizeIntegrationProvider("calendly")).toBe("calendly");
    expect(normalizeIntegrationProvider("cal.com")).toBe("calcom");
    expect(
      getConnectPromptActionLabel(
        normalizeConnectPromptData({
          type: "connect_prompt",
          notConnected: true,
          integrationType: "calcom",
          integrationName: "",
          message: "Connect Cal.com to see booking answers.",
        })
      )
    ).toBe("Connect Cal.com");
  });

  it("recognizes first-class connect prompts", () => {
    const prompt = normalizeConnectPromptData({
      type: "connect_prompt",
      notConnected: true,
      integrationType: "google",
      integrationName: "Google Calendar",
      message: "I can help with that, but Google Calendar isn't connected yet. Connect it and I'll continue.",
    });

    expect(prompt.integrationType).toBe("google_calendar");
    expect(prompt.requiredAction).toBe("connect");
    expect(isConnectPromptArtifactData(prompt)).toBe(true);
    expect(getConnectPromptActionLabel(prompt)).toBe(
      "Connect Google Calendar"
    );
  });

  it("turns an older Linear-or-Jira prompt into a Linear connect", () => {
    const prompt = normalizeConnectPromptData({
      type: "connect_prompt",
      notConnected: true,
      integrationType: "linear",
      integrationName: "Linear or Jira",
      reason: "setup_required",
      requiredAction: "open_settings",
      message: "I can help with that, but Linear or Jira isn't connected yet. Connect it and I'll continue.",
    });

    expect(prompt.integrationName).toBe("Linear");
    expect(prompt.integrationType).toBe("linear");
    expect(prompt.requiredAction).toBe("connect");
    expect(getConnectPromptActionLabel(prompt)).toBe("Connect Linear");
  });

  it("hides connect prompts from background calendar reads", () => {
    expect(
      shouldHideArtifact("getUpcomingCalendarEvents", {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "google_calendar",
        integrationName: "Google Calendar",
        message: "I can help with that, but Google Calendar isn't connected yet. Connect it and I'll continue.",
      })
    ).toBe(true);
  });

  it("keeps connect prompts when creating a calendar event", () => {
    expect(
      shouldHideArtifact("prepareCreateCalendarEvent", {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "google_calendar",
        integrationName: "Google Calendar",
        message: "Connect Google Calendar to create this event.",
      })
    ).toBe(false);
  });

  it("converts legacy notConnected tool results into connect prompts with resume context", () => {
    const result = normalizeConnectPromptResult(
      {
        type: "calendar_events",
        events: [],
        notConnected: true,
        error: "Google Calendar is not connected.",
      },
      {
        toolName: "getUpcomingCalendarEvents",
        resume: {
          message: "What's on my schedule?",
          providerContext: { mentionedIntegrations: ["google_calendar"] },
        },
      }
    );

    expect(result).toMatchObject({
      type: "connect_prompt",
      notConnected: true,
      integrationType: "google_calendar",
      integrationName: "Google Calendar",
      toolName: "getUpcomingCalendarEvents",
      resume: {
        message: "What's on my schedule?",
        providerContext: { mentionedIntegrations: ["google_calendar"] },
      },
    });
    expect(getConnectPromptActionLabel(result)).toBe("Connect Google Calendar");
  });

  it("does not assume Outlook when a calendar tool has no provider", () => {
    const result = normalizeConnectPromptResult(
      {
        type: "calendar_events",
        events: [],
        notConnected: true,
        error: "Calendar is not connected.",
      },
      { toolName: "getUpcomingCalendarEvents" }
    );

    expect(result).toMatchObject({
      type: "connect_prompt",
      integrationType: "google_calendar",
    });
  });

  it("normalizes access_prompt into ask_admin connect prompts", () => {
    const result = normalizeConnectPromptResult(
      {
        type: "access_prompt",
        notConnected: false,
        integrationType: "posthog",
        integrationName: "PostHog",
        reason: "permission_denied",
        requiredAction: "ask_admin",
        message: "Ask an admin to enable PostHog.",
      },
      { toolName: "posthogAskAnalytics" }
    );

    expect(result).toMatchObject({
      type: "connect_prompt",
      notConnected: true,
      integrationType: "posthog",
      reason: "permission_denied",
      requiredAction: "ask_admin",
    });
    expect(getConnectPromptActionLabel(result as never)).toBe("Ask admin");
  });

  it("normalizes reconnect tool_error into reconnect connect prompts", () => {
    const result = normalizeConnectPromptResult(
      {
        type: "tool_error",
        integrationType: "posthog",
        integrationName: "PostHog",
        message: "Reconnect PostHog to finish setup",
      },
      { toolName: "posthogRunQuery" }
    );

    expect(result).toMatchObject({
      type: "connect_prompt",
      reason: "reconnect_required",
      requiredAction: "reconnect",
      integrationType: "posthog",
    });
    expect(getConnectPromptActionLabel(result as never)).toBe("Reconnect PostHog");
  });

  it("shows PostHog connect prompts from analytics reads", () => {
    expect(
      shouldHideArtifact("posthogAskAnalytics", {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "posthog",
        integrationName: "PostHog",
        message: "Connect PostHog to continue.",
      })
    ).toBe(false);
  });

  it("labels PostHog select_project actions correctly", () => {
    const prompt = normalizeConnectPromptData({
      type: "connect_prompt",
      notConnected: true,
      integrationType: "posthog",
      integrationName: "PostHog",
      reason: "setup_required",
      requiredAction: "select_project",
      message: "Pick a PostHog project.",
    });

    expect(prompt.requiredAction).toBe("select_project");
    expect(getConnectPromptActionLabel(prompt)).toBe("Select PostHog project");
  });
});
