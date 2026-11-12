import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import { applyChatStreamEvent } from "./chat-stream-apply";

function assistant(artifacts: ChatMessage["artifacts"] = []): ChatMessage {
  return {
    id: "assistant-1",
    role: "assistant",
    content: "",
    timestamp: 1,
    artifacts,
  };
}

describe("applyChatStreamEvent", () => {
  it("adds parts-only evidence: tool_call creates no artifact", () => {
    const next = applyChatStreamEvent(
      [assistant()],
      "assistant-1",
      {
        type: "tool_call",
        toolCall: { id: "c1", name: "getRecentMeetings" },
      },
      {}
    );

    expect(next[0]?.artifacts ?? []).toEqual([]);
  });

  it("creates a loading artifact for hitl tools", () => {
    const next = applyChatStreamEvent(
      [assistant()],
      "assistant-1",
      {
        type: "tool_call",
        toolCall: { id: "c1", name: "prepareCreateTask" },
      },
      {}
    );

    expect(next[0]?.artifacts).toEqual([
      {
        id: "c1",
        type: "task_preview",
        status: "loading",
        toolName: "prepareCreateTask",
      },
    ]);
  });

  it("does not duplicate a replayed tool_call artifact", () => {
    const existing = assistant([
      {
        id: "c1",
        type: "task_preview",
        status: "loading",
        toolName: "prepareCreateTask",
      },
    ]);
    const next = applyChatStreamEvent(
      [existing],
      "assistant-1",
      {
        type: "tool_call",
        toolCall: { id: "c1", name: "prepareCreateTask" },
      },
      {}
    );

    expect(next[0]?.artifacts).toHaveLength(1);
  });

  it("drops a connect prompt stamped by a calendar read", () => {
    const withLoading = applyChatStreamEvent(
      [assistant()],
      "assistant-1",
      {
        type: "tool_call",
        toolCall: { id: "c1", name: "getUpcomingCalendarEvents" },
      },
      {}
    );
    expect(withLoading[0]?.artifacts ?? []).toEqual([]);

    const seeded = assistant([
      {
        id: "c1",
        type: "provider_result",
        status: "loading",
        toolName: "getUpcomingCalendarEvents",
      },
    ]);
    const next = applyChatStreamEvent(
      [seeded],
      "assistant-1",
      {
        type: "tool_result",
        toolResult: {
          id: "c1",
          result: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "outlook_calendar",
          },
        },
      },
      {}
    );

    expect(next[0]?.artifacts ?? []).toEqual([]);
  });

  it("creates a Teams connect prompt even without a loading artifact", () => {
    const next = applyChatStreamEvent(
      [assistant()],
      "assistant-1",
      {
        type: "tool_result",
        toolResult: {
          id: "c1",
          name: "getTeamsConversations",
          result: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "microsoft_teams",
            integrationName: "Microsoft Teams",
          },
        },
      },
      {}
    );

    expect(next[0]?.artifacts).toEqual([
      expect.objectContaining({
        id: "c1",
        type: "connect_prompt",
        status: "complete",
        toolName: "getTeamsConversations",
      }),
    ]);
  });

  it("does not create an incidental Outlook connect prompt without a loading artifact", () => {
    const next = applyChatStreamEvent(
      [assistant()],
      "assistant-1",
      {
        type: "tool_result",
        toolResult: {
          id: "c1",
          name: "getUpcomingCalendarEvents",
          result: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "outlook_calendar",
          },
        },
      },
      {}
    );

    expect(next[0]?.artifacts ?? []).toEqual([]);
  });

  it("creates an Outlook connect prompt when the user asked about calendar", () => {
    const next = applyChatStreamEvent(
      [assistant()],
      "assistant-1",
      {
        type: "tool_result",
        toolResult: {
          id: "c1",
          name: "getUpcomingCalendarEvents",
          result: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "outlook_calendar",
            integrationName: "Outlook Calendar",
          },
        },
      },
      { resume: { message: "hey catch me up with my calendar" } }
    );

    expect(next[0]?.artifacts?.[0]?.type).toBe("connect_prompt");
    expect(next[0]?.artifacts?.[0]?.status).toBe("complete");
  });

  it("keeps a connect prompt from a hitl prepare tool", () => {
    const seeded = assistant([
      {
        id: "c1",
        type: "calendar_event_preview",
        status: "loading",
        toolName: "prepareCreateCalendarEvent",
      },
    ]);
    const next = applyChatStreamEvent(
      [seeded],
      "assistant-1",
      {
        type: "tool_result",
        toolResult: {
          id: "c1",
          result: {
            type: "connect_prompt",
            notConnected: true,
            integrationType: "outlook_calendar",
          },
        },
      },
      {}
    );

    expect(next[0]?.artifacts?.[0]?.type).toBe("connect_prompt");
    expect(next[0]?.artifacts?.[0]?.status).toBe("complete");
  });

  it("keeps task_preview when the result type is task_executed", () => {
    const seeded = assistant([
      {
        id: "c1",
        type: "task_preview",
        status: "loading",
        toolName: "prepareCreateTask",
      },
    ]);
    const next = applyChatStreamEvent(
      [seeded],
      "assistant-1",
      {
        type: "tool_result",
        toolResult: {
          id: "c1",
          result: { type: "task_executed", pendingId: "p1" },
        },
      },
      {}
    );

    expect(next[0]?.artifacts?.[0]?.type).toBe("task_preview");
    expect(next[0]?.artifacts?.[0]?.status).toBe("complete");
  });
});

describe("applyChatStreamEvent: Mac jobs", () => {
  const call = {
    type: "tool_call",
    toolCall: {
      id: "c1",
      name: "delegateToAgent",
      arguments: { title: "Fix the flaky upload test", task: "…" },
    },
  };

  it("turns a started job into a card with its title, job and agent", () => {
    const started = applyChatStreamEvent([assistant()], "assistant-1", call);
    const next = applyChatStreamEvent(started, "assistant-1", {
      type: "tool_result",
      toolResult: {
        id: "c1",
        name: "delegateToAgent",
        result: {
          started: true,
          jobId: "job-1",
          agent: "Claude Code",
          project: "desktop",
        },
      },
    });

    expect(next[0]?.artifacts).toEqual([
      expect.objectContaining({
        id: "c1",
        type: "mac_agent_job",
        status: "complete",
        toolName: "delegateToAgent",
        data: {
          title: "Fix the flaky upload test",
          started: true,
          jobId: "job-1",
          agent: "Claude Code",
          project: "desktop",
        },
      }),
    ]);
  });

  it("drops the card when nothing started", () => {
    const started = applyChatStreamEvent([assistant()], "assistant-1", call);
    const next = applyChatStreamEvent(started, "assistant-1", {
      type: "tool_result",
      toolResult: {
        id: "c1",
        name: "delegateToAgent",
        result: { started: false, error: "No coding agent is signed in." },
      },
    });

    expect(next[0]?.artifacts ?? []).toEqual([]);
  });
});
