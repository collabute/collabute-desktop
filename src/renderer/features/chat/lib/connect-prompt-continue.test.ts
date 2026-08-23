import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import {
  appendOutgoingTurn,
  buildSkipContinueMessage,
  dismissConnectPromptArtifacts,
  isDefaultConnectAssistantCopy,
  lastUserMessageContent,
  mergeSkippedIntegrations,
  resolveConnectResumeMessage,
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

describe("connect-prompt-continue", () => {
  it("builds skip copy that continues without the provider", () => {
    expect(buildSkipContinueMessage("Microsoft Teams")).toBe(
      "Continue without Microsoft Teams. Do not ask me to connect it. Answer with the other context you have."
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
    expect(mergeSkippedIntegrations(["slack"], "microsoft_teams")).toEqual([
      "slack",
      "microsoft_teams",
    ]);
    expect(
      mergeSkippedIntegrations(["microsoft_teams"], "microsoft_teams")
    ).toEqual(["microsoft_teams"]);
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
});
