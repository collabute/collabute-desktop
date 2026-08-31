import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectPromptCard } from "./connect-prompt-card";

describe("ConnectPromptCard", () => {
  it("renders logo title Skip and Connect without come-back copy", () => {
    const html = renderToStaticMarkup(
      <ConnectPromptCard
        integrationType="microsoft_teams"
        integrationName="Microsoft Teams"
        message="I can help with that, but Microsoft Teams isn't connected yet. Connect it and I'll continue."
        toolName="getTeamsConversations"
        onConnect={() => {}}
        onSkip={() => {}}
      />
    );

    expect(html).toContain('data-slot="connect-prompt-card"');
    expect(html).toContain("Microsoft Teams");
    expect(html).toContain("Fetching Teams messages");
    expect(html).toContain("Skip");
    expect(html).toContain("Connect");
    expect(html).not.toContain("Connect Microsoft Teams</button>");
    expect(html).not.toContain("go connect");
    expect(html).not.toContain("come back");
    expect(html).not.toContain("Connect it and I'll continue");
  });

  it("lets the user pick Google or Outlook for a calendar connect", () => {
    const html = renderToStaticMarkup(
      <ConnectPromptCard
        integrationType="outlook_calendar"
        integrationName="Outlook Calendar"
        message="Connect Outlook Calendar, and I'll summarize today's schedule."
        scope="calendar.read"
        toolName="getUpcomingCalendarEvents"
        onConnect={() => {}}
        onSkip={() => {}}
      />
    );

    expect(html).toContain("Connect a calendar");
    expect(html).toContain("Google Calendar");
    expect(html).toContain("Outlook Calendar");
    expect(html).toContain("Skip");
    expect(html).not.toContain("calendar.read");
    expect(html).toContain('aria-label="Connect Google Calendar"');
    expect(html).toContain('aria-label="Connect Outlook Calendar"');
  });

  it("keeps admin action labels and still offers Skip", () => {
    const html = renderToStaticMarkup(
      <ConnectPromptCard
        integrationType="posthog"
        integrationName="PostHog"
        message="Ask an admin to enable PostHog."
        requiredAction="ask_admin"
        onConnect={() => {}}
        onSkip={() => {}}
      />
    );

    expect(html).toContain("Skip");
    expect(html).toContain("Ask admin");
  });
});
