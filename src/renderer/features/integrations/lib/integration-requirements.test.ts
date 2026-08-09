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

  it("renders generic task-provider setup prompts as open settings CTAs", () => {
    const prompt = normalizeConnectPromptData({
      type: "connect_prompt",
      notConnected: true,
      integrationType: "linear",
      integrationName: "Linear or Jira",
      reason: "setup_required",
      requiredAction: "open_settings",
      message: "I can help with that, but Linear or Jira isn't connected yet. Connect it and I'll continue.",
    });

    expect(prompt.integrationName).toBe("Linear or Jira");
    expect(prompt.requiredAction).toBe("open_settings");
    expect(getConnectPromptActionLabel(prompt)).toBe("Open task settings");
  });

  it("keeps connect prompt artifacts visible", () => {
    expect(
      shouldHideArtifact("getUpcomingCalendarEvents", {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "google_calendar",
        integrationName: "Google Calendar",
        message: "I can help with that, but Google Calendar isn't connected yet. Connect it and I'll continue.",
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
});
