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

  it("lets the user pick Google, Outlook, or CalDAV for a calendar connect", () => {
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
    expect(html).toContain('aria-label="Connect CalDAV Calendar"');
    expect(html).not.toContain("Calendly");
    expect(html).not.toContain("Cal.com");
  });

  it("keeps Google listed but not connectable when only Outlook can create events", () => {
    const html = renderToStaticMarkup(
      <ConnectPromptCard
        integrationType="outlook_calendar"
        integrationName="Outlook Calendar"
        message="I can help with that, but Outlook Calendar isn't connected yet. Connect it and I'll continue."
        scope="calendar.write"
        toolName="prepareCreateCalendarEvent"
        onConnect={() => {}}
        onSkip={() => {}}
      />
    );

    expect(html).toContain("Connect a calendar");
    expect(html).toContain('aria-label="Connect Outlook Calendar"');
    expect(html).toContain("Google Calendar");
    expect(html).toContain("Can&#x27;t create events yet");
    expect(html).not.toContain('aria-label="Connect Google Calendar"');
    expect(html).toContain("CalDAV Calendar");
    expect(html).not.toContain('aria-label="Connect CalDAV Calendar"');
  });

  it("offers a booking source on its own, not as a calendar choice", () => {
    const html = renderToStaticMarkup(
      <ConnectPromptCard
        integrationType="calendly"
        integrationName="Calendly"
        message="I can help with that, but Calendly isn't connected yet. Connect it and I'll continue."
        onConnect={() => {}}
        onSkip={() => {}}
      />
    );

    expect(html).toContain("Calendly");
    expect(html).not.toContain("Connect a calendar");
    expect(html).not.toContain("Google Calendar");
  });

  it("lets the user pick Linear or Jira for tasks", () => {
    const html = renderToStaticMarkup(
      <ConnectPromptCard
        integrationType="linear"
        integrationName="Linear or Jira"
        message="I can help with that, but Linear or Jira isn't connected yet. Connect it and I'll continue."
        requiredAction="open_settings"
        toolName="getMyTasks"
        onConnect={() => {}}
        onSkip={() => {}}
      />
    );

    expect(html).toContain("Connect a task tracker");
    expect(html).toContain('aria-label="Connect Linear"');
    expect(html).toContain('aria-label="Connect Jira"');
    expect(html).toContain('aria-label="Skip connecting a task tracker"');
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
