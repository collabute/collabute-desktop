import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Artifact, ChatMessage } from "./types";
import { getArtifactType } from "./artifacts/types";
import { HomeChatThread } from "./home-chat-thread";
import { appendConfirmationContinuationMessage } from "../lib/chat-confirmation";
import {
  buildLoadedHomeChatMessages,
  buildPersistableHomeChatMessages,
} from "../lib/home-chat-persistence";
import { ThemeProvider } from "@renderer/lib/theme/theme-provider";

const PREAMBLE = "Let me pull up the latest from your Teams channels.";
const ANSWER = "Latest activity from your Collabute Teams channel.";

function teamsArtifact(id: string, toolName: string, data: unknown): Artifact {
  return {
    id,
    type: getArtifactType(toolName),
    status: "complete",
    toolName,
    data,
  };
}

// Regression for the "Teams turn renders as stacked bubbles + empty meetings
// cards" bug: one agent turn (preamble → two Teams tool calls → answer) must
// render as a single assistant bubble with no tool-result cards.
describe("HomeChatThread Teams turn rendering", () => {
  it("renders one merged bubble and no meetings empty state", () => {
    const assistantMessage: ChatMessage = {
      id: "assistant-1",
      role: "assistant",
      content: `${PREAMBLE}${ANSWER}`,
      timestamp: 1,
      isStreaming: false,
      assistantParts: [
        { id: "t1", type: "text_chunk", text: PREAMBLE },
        {
          id: "part-tool-call-c1",
          type: "tool_call",
          toolCallId: "c1",
          toolName: "listTeamsChannels",
        },
        {
          id: "part-tool-result-c1",
          type: "tool_result",
          toolCallId: "c1",
          toolName: "listTeamsChannels",
        },
        {
          id: "part-tool-call-c2",
          type: "tool_call",
          toolCallId: "c2",
          toolName: "getTeamsConversations",
        },
        {
          id: "part-tool-result-c2",
          type: "tool_result",
          toolCallId: "c2",
          toolName: "getTeamsConversations",
        },
        { id: "t2", type: "text_chunk", text: ANSWER },
      ],
      artifacts: [
        teamsArtifact("c1", "listTeamsChannels", {
          type: "teams_channels",
          channels: [{ id: "ch-1", displayName: "General" }],
        }),
        teamsArtifact("c2", "getTeamsConversations", {
          type: "teams_conversations",
          conversations: [{ id: "m-1", body: "Mobile booking drop thread" }],
        }),
      ],
    };

    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "user-1",
            role: "user",
            content: "any updates on Microsoft teams?",
            timestamp: 0,
          },
          assistantMessage,
        ]}
        isLoading={false}
        currentUserName="Sadi"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).not.toContain("No meetings found.");
    expect(html).toContain(PREAMBLE);
    expect(html).toContain(ANSWER);
    expect(html).toContain("Looked up Teams channels");
    expect(html).toContain("fetched Teams messages");
    expect(html).toContain('data-slot="tool-work-row"');
    // Preamble and answer merged into one markdown block — the preamble is
    // immediately followed by the answer as a sibling paragraph, not a
    // separate bubble (no second assistant bubble in between).
    const preambleCount = html.split(PREAMBLE).length - 1;
    expect(preambleCount).toBe(1);
  });
});

// Integration @mentions travel on the message as `integrationMentions` (the
// tokens are stripped from the text before sending), so the user bubble must
// render them as chips — same presentation as the composer overlay.
describe("HomeChatThread user message integration mentions", () => {
  it("renders mention chips in the user bubble", () => {
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "user-1",
            role: "user",
            content: "what are my open tasks?",
            timestamp: 0,
            integrationMentions: [
              {
                provider: "linear",
                label: "Linear",
                iconSrc: "/linear-icon.png",
              },
            ],
          },
        ]}
        isLoading={false}
        currentUserName="Sadi"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).toContain("what are my open tasks?");
    expect(html).toContain("Linear");
    expect(html).toContain("/linear-icon.png");
    // The chip is attached above the bubble (top-left), not inside it: the
    // chip markup must appear before the bubble-content element opens.
    expect(html.indexOf("/linear-icon.png")).toBeLessThan(
      html.indexOf('data-slot="bubble-content"')
    );
  });
});

describe("HomeChatThread sent pasted text", () => {
  it("renders pasted context as ordered collapsed cards in the user message", () => {
    const firstBody =
      "Speaker 1: Keep the exact transcript.\n\nSpeaker 2: Yes.";
    const secondBody = "Decision: ship the company-brain ingestion.";
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "user-paste",
            role: "user",
            content: "Attach this to my memory",
            timestamp: 0,
            displayParts: [
              {
                type: "pasted_text",
                label: "Product meeting transcript",
                text: firstBody,
              },
              {
                type: "pasted_text",
                label: "Decision log",
                text: secondBody,
              },
            ],
          },
        ]}
        isLoading={false}
        currentUserName="Behrooz"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).toContain("<details");
    expect(html).toContain("Show pasted text");
    expect(html).toContain("Attach this to my memory");
    expect(html).toContain(firstBody);
    expect(html).toContain(secondBody);
    expect(html.indexOf("Product meeting transcript")).toBeLessThan(
      html.indexOf("Decision log")
    );
  });
});

describe("HomeChatThread confirmation receipts", () => {
  it("keeps the resolved approval in its original turn and hides the live receipt", () => {
    const completion = "Saved to company brain: Planning transcript.";
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "assistant-preview",
            role: "assistant",
            content: "Review the company-brain import preview.",
            timestamp: 1,
            artifacts: [
              {
                id: "tool-brain-1",
                type: "company_brain_preview",
                status: "complete",
                toolName: "prepareCompanyBrainIngestion",
                data: {
                  type: "company_brain_preview",
                  action: "ingest",
                  pendingId: "pending-brain-1",
                  confirmationState: "done",
                  confirmationResult: {
                    type: "company_brain_executed",
                    action: "ingest",
                    status: "ready",
                    source: { title: "Planning transcript" },
                  },
                },
              },
            ],
          },
          {
            id: "assistant-server-receipt-1",
            role: "assistant",
            content: completion,
            confirmationReceipt: {
              pendingId: "pending-brain-1",
              state: "succeeded",
              retryable: false,
            },
            timestamp: 2,
          },
        ]}
        isLoading={false}
        currentUserName="Behrooz"
        onSuggestionClick={() => {}}
      />
    );

    expect(html.split("Saved to company brain").length - 1).toBe(1);
    expect(html).not.toContain(completion);
    expect(html).toContain("Planning transcript");
    expect(html.split('data-chat-role="assistant"').length - 1).toBe(1);
    expect(html.split('aria-label="Mark response as helpful"').length - 1).toBe(
      1
    );
  });

  it("shows the persisted receipt on reload when the original artifact is absent", () => {
    const completion = "Saved to company brain: Planning transcript.";
    const receipt = appendConfirmationContinuationMessage(
      [],
      "pending-brain-1",
      {
        pendingId: "pending-brain-1",
        state: "succeeded",
        message: completion,
        retryable: false,
      },
      2
    );
    const persisted = buildPersistableHomeChatMessages(receipt, {});
    const loaded = buildLoadedHomeChatMessages(
      persisted.map((message, index) => ({
        id: `server-message-${index}`,
        ...message,
        createdAt: "2026-07-29T20:00:00.000Z",
      }))
    );
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={loaded}
        isLoading={false}
        currentUserName="Behrooz"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).toContain(completion);
    expect(loaded[0]?.id).toBe("assistant-server-message-0");
    expect(loaded[0]?.confirmationReceipt).toEqual({
      pendingId: "pending-brain-1",
      state: "succeeded",
      retryable: false,
    });
    expect(html).not.toContain('aria-label="Mark response as helpful"');
  });

  it("keeps a retryable failure visible while the original artifact remains pending", () => {
    const failure = "Company brain is temporarily unavailable. Try again.";
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "assistant-preview",
            role: "assistant",
            content: "Review the company-brain import preview.",
            timestamp: 1,
            artifacts: [
              {
                id: "tool-brain-1",
                type: "company_brain_preview",
                status: "complete",
                toolName: "prepareCompanyBrainIngestion",
                data: {
                  type: "company_brain_preview",
                  action: "ingest",
                  pendingId: "pending-brain-1",
                  confirmationState: "pending",
                  confirmationError: failure,
                },
              },
            ],
          },
          {
            id: "assistant-server-receipt-failed",
            role: "assistant",
            content: failure,
            confirmationReceipt: {
              pendingId: "pending-brain-1",
              state: "failed",
              retryable: true,
            },
            timestamp: 2,
          },
        ]}
        isLoading={false}
        currentUserName="Behrooz"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).toContain(failure);
    expect(html.split('data-chat-role="assistant"').length - 1).toBe(2);
    expect(html.split('aria-label="Mark response as helpful"').length - 1).toBe(
      1
    );
  });

  it("keeps an in-progress receipt visible while the artifact has no terminal outcome", () => {
    const progress = "The import is still being indexed.";
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "assistant-preview",
            role: "assistant",
            content: "Review the company-brain import preview.",
            timestamp: 1,
            artifacts: [
              {
                id: "tool-brain-1",
                type: "company_brain_preview",
                status: "complete",
                toolName: "prepareCompanyBrainIngestion",
                data: {
                  type: "company_brain_preview",
                  action: "ingest",
                  pendingId: "pending-brain-1",
                  confirmationState: "pending",
                },
              },
            ],
          },
          {
            id: "assistant-server-receipt-progress",
            role: "assistant",
            content: progress,
            confirmationReceipt: {
              pendingId: "pending-brain-1",
              state: "in_progress",
              retryable: true,
            },
            timestamp: 2,
          },
        ]}
        isLoading={false}
        currentUserName="Behrooz"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).toContain(progress);
    expect(html.split('data-chat-role="assistant"').length - 1).toBe(2);
    expect(html.split('aria-label="Mark response as helpful"').length - 1).toBe(
      1
    );
  });

  it("does not render an empty assistant bubble for an empty receipt", () => {
    const html = renderToStaticMarkup(
      <HomeChatThread
        messages={[
          {
            id: "assistant-server-empty-receipt",
            role: "assistant",
            content: "",
            confirmationReceipt: {
              pendingId: "pending-brain-1",
              state: "succeeded",
              retryable: false,
            },
            timestamp: 2,
          },
        ]}
        isLoading={false}
        currentUserName="Behrooz"
        onSuggestionClick={() => {}}
      />
    );

    expect(html).not.toContain('data-chat-role="assistant"');
    expect(html).not.toContain('data-slot="bubble-content"');
  });
});

describe("HomeChatThread catch-up meeting evidence", () => {
  it("does not render the recent-meetings list used as context", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <HomeChatThread
        messages={[
          {
            id: "user-1",
            role: "user",
            content: "Catch me up with the latest things in my projects.",
            timestamp: 0,
          },
          {
            id: "assistant-1",
            role: "assistant",
            content: "Here is what moved recently.",
            timestamp: 1,
            isStreaming: false,
            assistantParts: [
              {
                id: "part-tool-call-meetings",
                type: "tool_call",
                toolCallId: "meetings-1",
                toolName: "getRecentMeetings",
              },
              {
                id: "part-tool-result-meetings",
                type: "tool_result",
                toolCallId: "meetings-1",
                toolName: "getRecentMeetings",
              },
              {
                id: "part-tool-call-summary",
                type: "tool_call",
                toolCallId: "summary-1",
                toolName: "getMeetingSummary",
              },
              {
                id: "part-tool-result-summary",
                type: "tool_result",
                toolCallId: "summary-1",
                toolName: "getMeetingSummary",
              },
              {
                id: "t1",
                type: "text_chunk",
                text: "Here is what moved recently.",
              },
            ],
            artifacts: [
              {
                id: "meetings-1",
                type: "meetings",
                status: "complete",
                toolName: "getRecentMeetings",
                data: {
                  type: "meetings",
                  meetings: [
                    {
                      id: "m1",
                      title: "Google Meet",
                      status: "SCHEDULED",
                      actualStart: null,
                      scheduledStart: "2026-08-21T16:00:00.000Z",
                      createdAt: "2026-08-21T16:00:00.000Z",
                      participantCount: 2,
                      hasTranscription: false,
                    },
                    {
                      id: "m2",
                      title: "Subscription Plan V1 Finalization",
                      status: "COMPLETED",
                      actualStart: "2026-08-18T12:21:00.000Z",
                      scheduledStart: null,
                      createdAt: "2026-08-18T12:21:00.000Z",
                      participantCount: 1,
                      hasTranscription: true,
                    },
                  ],
                },
              },
              {
                id: "summary-1",
                type: "meeting_summary",
                status: "complete",
                toolName: "getMeetingSummary",
                data: {
                  type: "meeting_summary",
                  meeting: {
                    id: "m2",
                    title: "Subscription Plan V1 Finalization",
                    status: "COMPLETED",
                    actualStart: "2026-08-18T12:21:00.000Z",
                    scheduledStart: null,
                    createdAt: "2026-08-18T12:21:00.000Z",
                    participantCount: 1,
                    hasTranscription: true,
                    brief: "Locked the v1 plan.",
                  },
                },
              },
            ],
          },
        ]}
        isLoading={false}
        currentUserName="Behrooz Evans"
        onSuggestionClick={() => {}}
        />
      </ThemeProvider>
    );

    expect(html).not.toContain("Recent meetings");
    expect(html).not.toContain("matches");
    expect(html).not.toContain("Google Meet");
    expect(html).toContain("Found your meetings");
    expect(html).toContain("Meeting Summary");
    expect(html).toContain("Subscription Plan V1 Finalization");
  });

  it("does not stamp a calendar connect chip onto an org catch-up reply", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <HomeChatThread
          messages={[
            {
              id: "user-1",
              role: "user",
              content: "Catch me up with the latest things in my projects.",
              timestamp: 0,
            },
            {
              id: "assistant-1",
              role: "assistant",
              content:
                "I found recent scheduled meetings, but Outlook Calendar is not currently connected.",
              timestamp: 1,
              isStreaming: false,
              assistantParts: [
                {
                  id: "part-tool-call-cal",
                  type: "tool_call",
                  toolCallId: "cal-1",
                  toolName: "getUpcomingCalendarEvents",
                },
                {
                  id: "part-tool-result-cal",
                  type: "tool_result",
                  toolCallId: "cal-1",
                  toolName: "getUpcomingCalendarEvents",
                },
                {
                  id: "t1",
                  type: "text_chunk",
                  text: "I found recent scheduled meetings, but Outlook Calendar is not currently connected.",
                },
              ],
              artifacts: [
                {
                  id: "cal-1",
                  type: "connect_prompt",
                  status: "complete",
                  toolName: "getUpcomingCalendarEvents",
                  data: {
                    type: "connect_prompt",
                    notConnected: true,
                    integrationType: "outlook_calendar",
                    integrationName: "Outlook Calendar",
                    message:
                      "Outlook Calendar is not connected, so I could not verify upcoming meetings.",
                  },
                },
              ],
            },
          ]}
          isLoading={false}
          currentUserName="Behrooz Evans"
          onSuggestionClick={() => {}}
        />
      </ThemeProvider>
    );

    expect(html).not.toContain("Connect Outlook Calendar");
    expect(html).not.toContain('data-slot="connect-prompt-card"');
    expect(html).not.toContain(">Skip<");
    expect(html).toContain(
      "Outlook Calendar is not currently connected"
    );
  });
});

describe("HomeChatThread connect Skip/Connect card", () => {
  const teamsConnectArtifact: Artifact = {
    id: "teams-1",
    type: "connect_prompt",
    status: "complete",
    toolName: "getTeamsConversations",
    data: {
      type: "connect_prompt",
      notConnected: true,
      integrationType: "microsoft_teams",
      integrationName: "Microsoft Teams",
      message:
        "I can help with that, but Microsoft Teams isn't connected yet. Connect it and I'll continue.",
    },
  };

  it("shows Skip and Connect when Teams is not connected", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <HomeChatThread
          messages={[
            {
              id: "user-1",
              role: "user",
              content: "any updates on Microsoft teams?",
              timestamp: 0,
            },
            {
              id: "assistant-1",
              role: "assistant",
              content:
                "I can help with that, but Microsoft Teams isn't connected yet. Connect it and I'll continue.",
              timestamp: 1,
              isStreaming: false,
              assistantParts: [
                {
                  id: "part-tool-call-c1",
                  type: "tool_call",
                  toolCallId: "teams-1",
                  toolName: "getTeamsConversations",
                },
                {
                  id: "part-tool-result-c1",
                  type: "tool_result",
                  toolCallId: "teams-1",
                  toolName: "getTeamsConversations",
                },
                {
                  id: "t1",
                  type: "text_chunk",
                  text: "I can help with that, but Microsoft Teams isn't connected yet. Connect it and I'll continue.",
                },
              ],
              artifacts: [teamsConnectArtifact],
            },
          ]}
          isLoading={false}
          currentUserName="Sadi"
          onSuggestionClick={() => {}}
          onConnectIntegration={() => {}}
          onSkipConnect={() => {}}
        />
      </ThemeProvider>
    );

    expect(html).toContain('data-slot="connect-prompt-card"');
    expect(html).toContain("Microsoft Teams");
    expect(html).toContain("Skip");
    expect(html).toContain("Connect");
    expect(html).not.toContain("go connect");
    expect(html).not.toContain("Connect it and I'll continue");
  });

  it("hides the card after skip", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <HomeChatThread
          messages={[
            {
              id: "user-1",
              role: "user",
              content: "any updates on Microsoft teams?",
              timestamp: 0,
            },
            {
              id: "assistant-1",
              role: "assistant",
              content: "Latest from Slack instead.",
              timestamp: 1,
              isStreaming: false,
              artifacts: [
                {
                  ...teamsConnectArtifact,
                  data: {
                    type: "connect_prompt",
                    notConnected: true,
                    integrationType: "microsoft_teams",
                    integrationName: "Microsoft Teams",
                    message:
                      "I can help with that, but Microsoft Teams isn't connected yet. Connect it and I'll continue.",
                    skipped: true,
                  },
                },
              ],
            },
          ]}
          isLoading={false}
          currentUserName="Sadi"
          onSuggestionClick={() => {}}
          onConnectIntegration={() => {}}
          onSkipConnect={() => {}}
        />
      </ThemeProvider>
    );

    expect(html).not.toContain('data-slot="connect-prompt-card"');
    expect(html).not.toContain(">Skip<");
  });

  it("shows a mentioned Outlook connect card", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <HomeChatThread
          messages={[
            {
              id: "user-1",
              role: "user",
              content: "What's on my Outlook calendar?",
              timestamp: 0,
            },
            {
              id: "assistant-1",
              role: "assistant",
              content: "Outlook isn't connected yet.",
              timestamp: 1,
              isStreaming: false,
              artifacts: [
                {
                  id: "cal-mentioned",
                  type: "connect_prompt",
                  status: "complete",
                  toolName: "getUpcomingCalendarEvents",
                  data: {
                    type: "connect_prompt",
                    notConnected: true,
                    integrationType: "outlook_calendar",
                    integrationName: "Outlook Calendar",
                    message:
                      "I can help with that, but Outlook Calendar isn't connected yet. Connect it and I'll continue.",
                    resume: {
                      message: "What's on my Outlook calendar?",
                      providerContext: {
                        mentionedIntegrations: ["outlook_calendar"],
                      },
                    },
                  },
                },
              ],
            },
          ]}
          isLoading={false}
          currentUserName="Sadi"
          onSuggestionClick={() => {}}
          onConnectIntegration={() => {}}
          onSkipConnect={() => {}}
        />
      </ThemeProvider>
    );

    expect(html).toContain('data-slot="connect-prompt-card"');
    expect(html).toContain("Outlook Calendar");
    expect(html).toContain("Skip");
    expect(html).toContain("Connect");
  });

  it("shows Skip and Connect when the user asked to catch up with their calendar", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <HomeChatThread
          messages={[
            {
              id: "user-1",
              role: "user",
              content: "hey catch me up with my calendar",
              timestamp: 0,
            },
            {
              id: "assistant-1",
              role: "assistant",
              content:
                "# Calendar catch-up\n\nOutlook Calendar isn't connected, so I can't see today's or upcoming events yet. Connect it, and I'll summarize your schedule, key meetings, and any conflicts.",
              timestamp: 1,
              isStreaming: false,
              assistantParts: [
                {
                  id: "part-tool-call-cal",
                  type: "tool_call",
                  toolCallId: "cal-1",
                  toolName: "getUpcomingCalendarEvents",
                },
                {
                  id: "part-tool-result-cal",
                  type: "tool_result",
                  toolCallId: "cal-1",
                  toolName: "getUpcomingCalendarEvents",
                },
                {
                  id: "t1",
                  type: "text_chunk",
                  text: "# Calendar catch-up\n\nOutlook Calendar isn't connected, so I can't see today's or upcoming events yet. Connect it, and I'll summarize your schedule, key meetings, and any conflicts.",
                },
              ],
              artifacts: [
                {
                  id: "cal-1",
                  type: "connect_prompt",
                  status: "complete",
                  toolName: "getUpcomingCalendarEvents",
                  data: {
                    type: "connect_prompt",
                    notConnected: true,
                    integrationType: "outlook_calendar",
                    integrationName: "Outlook Calendar",
                    message:
                      "Outlook Calendar isn't connected, so I can't see today's or upcoming events yet. Connect it, and I'll summarize your schedule, key meetings, and any conflicts.",
                    resume: { message: "hey catch me up with my calendar" },
                  },
                },
              ],
            },
          ]}
          isLoading={false}
          currentUserName="Sadi"
          onSuggestionClick={() => {}}
          onConnectIntegration={() => {}}
          onSkipConnect={() => {}}
        />
      </ThemeProvider>
    );

    expect(html).toContain('data-slot="connect-prompt-card"');
    expect(html).toContain("Connect a calendar");
    expect(html).toContain("Google Calendar");
    expect(html).toContain("Outlook Calendar");
    expect(html).toContain("Skip");
    expect(html).toContain("Connect");
    expect(html).toContain("Calendar catch-up");
    expect(html).not.toContain("Connect it, and I'll summarize");
  });
});
