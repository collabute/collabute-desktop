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
    expect(html.split(">Collabute<").length - 1).toBe(1);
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
    expect(html.split(">Collabute<").length - 1).toBe(2);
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
    expect(html.split(">Collabute<").length - 1).toBe(2);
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

    expect(html).not.toContain(">Collabute<");
    expect(html).not.toContain('data-slot="bubble-content"');
  });
});
