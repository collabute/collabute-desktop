import { describe, expect, it } from "bun:test";
import type {
  ChatMessage,
  ConnectPromptArtifactData,
  IntegrationType,
} from "@renderer/features/chat/components/types";
import {
  askedForCalendarInResume,
  appendOutgoingTurn,
  buildConnectContinueMessage,
  buildSkipContinueMessage,
  connectChoicesFor,
  connectPromptTitle,
  connectResumeSendOptions,
  dismissConnectPromptArtifacts,
  isDefaultConnectAssistantCopy,
  lastUserMessageContent,
  mergeSkippedIntegrations,
  providerContextAfterConnect,
  resolveConnectResumeMessage,
  stripConnectNudgeCopy,
  withChosenConnectProvider,
} from "./connect-prompt-continue";

function user(id: string, content: string): ChatMessage {
  return { id, role: "user", content, timestamp: 1 };
}

function assistant(
  id: string,
  artifacts: ChatMessage["artifacts"] = []
): ChatMessage {
  return {
    id,
    role: "assistant",
    content: "",
    timestamp: 2,
    artifacts,
  };
}

function connectPrompt(
  integrationType: IntegrationType,
  integrationName: string
): ConnectPromptArtifactData {
  return {
    type: "connect_prompt",
    notConnected: true,
    integrationType,
    integrationName,
    message: "",
  };
}

describe("connect-prompt-continue", () => {
  it("builds skip copy that continues without the provider", () => {
    expect(buildSkipContinueMessage("Microsoft Teams")).toBe(
      "Continue without Microsoft Teams. Do not ask me to connect it. Answer with the other context you have."
    );
    expect(
      buildSkipContinueMessage("Outlook Calendar", "outlook_calendar")
    ).toBe(
      "Continue without a calendar. Do not ask me to connect Google Calendar, Outlook Calendar, or a CalDAV calendar. Answer with the other context you have."
    );
  });

  it("resumes the original ask, then last user message, then a connected fallback", () => {
    expect(
      resolveConnectResumeMessage({
        integrationName: "Linear",
        resume: { message: "what are my open issues?" },
      })
    ).toBe("what are my open issues?");
    expect(
      resolveConnectResumeMessage(
        { integrationName: "Linear" },
        "what are my open issues?"
      )
    ).toBe("what are my open issues?");
    expect(resolveConnectResumeMessage({ integrationName: "Linear" })).toBe(
      "Continue now that Linear is connected."
    );
  });

  it("tells the model which calendar just connected", () => {
    expect(
      buildConnectContinueMessage(
        {
          integrationName: "Google Calendar",
          integrationType: "google_calendar",
          resume: { message: "hey catch me up with my calendar" },
        }
      )
    ).toBe(
      "Google Calendar is now connected. hey catch me up with my calendar. Use Google Calendar. Do not ask me to connect a different calendar."
    );
  });

  it("appends a hidden resume without a second user bubble", () => {
    const prev = [user("user-1", "any updates on Teams?")];
    const hiddenUser = user("user-2", "any updates on Teams?");
    const nextAssistant = assistant("assistant-2");

    const next = appendOutgoingTurn(prev, hiddenUser, nextAssistant, {
      hidden: true,
    });

    expect(next.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(next[1]?.id).toBe("assistant-2");
  });

  it("dismisses the connect card then fires a hidden continue", () => {
    const prev = [
      user("user-1", "any updates on Teams?"),
      assistant("assistant-1", [
        {
          id: "teams-1",
          type: "connect_prompt",
          status: "complete",
          toolName: "getTeamsConversations",
          data: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "microsoft_teams",
            integrationName: "Microsoft Teams",
            message: "Connect Microsoft Teams.",
          },
        },
      ]),
    ];
    const skipUser = user(
      "user-2",
      buildSkipContinueMessage("Microsoft Teams")
    );
    const nextAssistant = assistant("assistant-2");

    const next = appendOutgoingTurn(prev, skipUser, nextAssistant, {
      hidden: true,
      dismissConnectPromptId: "teams-1",
    });

    expect(next.map((message) => message.id)).toEqual([
      "user-1",
      "assistant-1",
      "assistant-2",
    ]);
    expect(
      (next[1]?.artifacts?.[0]?.data as { skipped?: boolean } | undefined)
        ?.skipped
    ).toBe(true);
  });

  it("marks a connect artifact skipped", () => {
    const messages = [
      assistant("assistant-1", [
        {
          id: "teams-1",
          type: "connect_prompt",
          status: "complete",
          toolName: "getTeamsConversations",
          data: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "microsoft_teams",
            integrationName: "Microsoft Teams",
            message: "Connect Microsoft Teams.",
          },
        },
      ]),
    ];

    const next = dismissConnectPromptArtifacts(messages, "teams-1");
    expect(
      (next[0]?.artifacts?.[0]?.data as { skipped?: boolean } | undefined)
        ?.skipped
    ).toBe(true);
  });

  it("merges skipped integrations without duplicates", () => {
    const teams = connectPrompt("microsoft_teams", "Microsoft Teams");
    expect(mergeSkippedIntegrations(["slack"], teams)).toEqual([
      "slack",
      "microsoft_teams",
    ]);
    expect(mergeSkippedIntegrations(["microsoft_teams"], teams)).toEqual([
      "microsoft_teams",
    ]);
    expect(
      mergeSkippedIntegrations([], connectPrompt("outlook_calendar", "Outlook Calendar"))
    ).toEqual(["google_calendar", "outlook_calendar", "caldav_calendar"]);
    expect(
      mergeSkippedIntegrations([], connectPrompt("linear", "Linear or Jira"))
    ).toEqual(["linear", "jira"]);
  });

  it("hides the default connect assistant sentence", () => {
    expect(
      isDefaultConnectAssistantCopy(
        "I can help with that, but Microsoft Teams isn't connected yet. Connect it and I'll continue.",
        [{ message: "unused" }]
      )
    ).toBe(true);
    expect(
      isDefaultConnectAssistantCopy("Here is the latest from Slack.", [
        { message: "Connect Microsoft Teams." },
      ])
    ).toBe(false);
    expect(
      isDefaultConnectAssistantCopy(
        "# Calendar catch-up\n\nOutlook Calendar isn't connected, so I can't see today's or upcoming events yet. Connect it, and I'll summarize your schedule.",
        [{ message: "unused" }]
      )
    ).toBe(true);
  });

  it("keeps a real heading when stripping connect-nudge copy", () => {
    expect(
      stripConnectNudgeCopy(
        "# Calendar catch-up\n\nOutlook Calendar isn't connected, so I can't see today's or upcoming events yet. Connect it, and I'll summarize your schedule.",
        [{ message: "unused" }]
      )
    ).toBe("# Calendar catch-up");
    expect(
      stripConnectNudgeCopy(
        "# Calendar catch-up\n\nOutlook Calendar isn't connected, so I can't identify your conflicts or back-to-back blocks yet.\n\nAfter it's connected, I'll review the next 48 hours.",
        [{ message: "unused" }]
      )
    ).toBe("# Calendar catch-up");
  });

  it("treats a calendar ask in resume as user-facing", () => {
    expect(
      askedForCalendarInResume({
        resume: { message: "hey catch me up with my calendar" },
      })
    ).toBe(true);
    expect(
      askedForCalendarInResume({
        resume: { message: "Catch me up with the latest things in my projects." },
      })
    ).toBe(false);
  });

  it("reads the last visible user ask", () => {
    expect(
      lastUserMessageContent([
        user("user-1", "first"),
        assistant("assistant-1"),
        user("user-2", "second"),
      ])
    ).toBe("second");
  });

  it("does not put OAuth scopes in the connect title", () => {
    expect(connectPromptTitle("Outlook Calendar", "calendar.read")).toBe(
      "Outlook Calendar"
    );
    expect(connectPromptTitle("Outlook Calendar", "Engineering standup")).toBe(
      "Outlook Calendar: Engineering standup"
    );
  });

  it("offers every provider that fits the ask", () => {
    const providers = (choices: ReturnType<typeof connectChoicesFor>) =>
      choices.map(({ provider, supported }) => [provider, supported]);

    expect(
      providers(connectChoicesFor(connectPrompt("outlook_calendar", "Outlook Calendar")))
    ).toEqual([
      ["google_calendar", true],
      ["outlook_calendar", true],
      ["caldav_calendar", true],
    ]);
    expect(
      providers(
        connectChoicesFor({
          ...connectPrompt("outlook_calendar", "Outlook Calendar"),
          toolName: "prepareCreateCalendarEvent",
        })
      )
    ).toEqual([
      ["outlook_calendar", true],
      ["google_calendar", false],
      ["caldav_calendar", false],
    ]);
    expect(
      providers(connectChoicesFor(connectPrompt("caldav_calendar", "CalDAV Calendar")))
    ).toEqual([
      ["google_calendar", true],
      ["outlook_calendar", true],
      ["caldav_calendar", true],
    ]);
    // Booking sources are not calendars: no calendar chooser for them.
    expect(connectChoicesFor(connectPrompt("calendly", "Calendly"))).toEqual([]);
    expect(connectChoicesFor(connectPrompt("calcom", "Cal.com"))).toEqual([]);
    expect(
      providers(connectChoicesFor(connectPrompt("linear", "Linear or Jira")))
    ).toEqual([
      ["linear", true],
      ["jira", true],
    ]);
    expect(connectChoicesFor(connectPrompt("slack", "Slack"))).toEqual([]);
  });

  it("uses the options the gateway sends", () => {
    expect(
      connectChoicesFor({
        ...connectPrompt("outlook_calendar", "Outlook Calendar"),
        options: [
          { provider: "outlook_calendar", name: "Outlook Calendar" },
          {
            provider: "google_calendar",
            supported: false,
            note: "Can't create events yet",
          },
        ],
      })
    ).toEqual([
      { provider: "outlook_calendar", name: "Outlook Calendar", supported: true },
      {
        provider: "google_calendar",
        name: "Google Calendar",
        supported: false,
        note: "Can't create events yet",
      },
    ]);
  });

  it("renames the connect prompt when the user picks a calendar", () => {
    expect(
      withChosenConnectProvider(
        {
          type: "connect_prompt",
          notConnected: true,
          integrationType: "outlook_calendar",
          integrationName: "Outlook Calendar",
          message: "Connect a calendar",
        },
        "google_calendar"
      )
    ).toMatchObject({
      integrationType: "google_calendar",
      integrationName: "Google Calendar",
    });
  });

  it("dismisses the card and prefers the connected calendar on resume", () => {
    const data = withChosenConnectProvider(
      {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "outlook_calendar",
        integrationName: "Outlook Calendar",
        message: "Connect a calendar",
        resume: {
          message: "hey catch me up with my calendar",
          providerContext: { mentionedIntegrations: ["outlook_calendar"] },
        },
      },
      "google_calendar"
    );
    expect(providerContextAfterConnect(data)).toMatchObject({
      mentionedIntegrations: ["google_calendar"],
      skippedIntegrations: ["outlook_calendar", "caldav_calendar"],
    });
    expect(connectResumeSendOptions(data, { artifactId: "cal-1" })).toMatchObject({
      hidden: true,
      dismissConnectPromptId: "cal-1",
    });
  });
});
