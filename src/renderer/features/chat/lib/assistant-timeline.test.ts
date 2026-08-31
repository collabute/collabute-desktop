import { describe, expect, it } from "bun:test";
import {
  buildAssistantTimeline,
  lastTextItemId,
  type AssistantTimelineItem,
} from "./assistant-timeline";
import type {
  Artifact,
  AssistantMessagePart,
} from "@renderer/features/chat/components/types";

function textPart(id: string, text: string): AssistantMessagePart {
  return { id, type: "text_chunk", text };
}

function toolCallPart(toolCallId: string): AssistantMessagePart {
  return {
    id: `part-tool-call-${toolCallId}`,
    type: "tool_call",
    toolCallId,
    toolName: "getTeamsConversations",
  };
}

function toolResultPart(toolCallId: string): AssistantMessagePart {
  return {
    id: `part-tool-result-${toolCallId}`,
    type: "tool_result",
    toolCallId,
    toolName: "getTeamsConversations",
  };
}

function artifact(id: string, status: Artifact["status"]): Artifact {
  return { id, type: "meetings", status, toolName: "getRecentMeetings" };
}

describe("buildAssistantTimeline", () => {
  it("merges text chunks split by hidden tool activity into one item", () => {
    const items = buildAssistantTimeline(
      [
        textPart("t1", "Let me pull up the latest from your Teams channels."),
        toolCallPart("call-1"),
        toolResultPart("call-1"),
        toolCallPart("call-2"),
        toolResultPart("call-2"),
        textPart("t2", "Here's what's happening in your Teams channel."),
      ],
      [] // both tool artifacts were filtered out (no visible card)
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      kind: "text",
      id: "t1",
      text: "Let me pull up the latest from your Teams channels.\n\nHere's what's happening in your Teams channel.",
    });
  });

  it("emits merged text first, then the finished card", () => {
    const visible = artifact("call-1", "complete");
    const items = buildAssistantTimeline(
      [
        textPart("t1", "Checking your meetings."),
        toolCallPart("call-1"),
        toolResultPart("call-1"),
        textPart("t2", "You had three meetings today."),
      ],
      [visible]
    );

    expect(items.map((item) => item.kind)).toEqual(["text", "artifact"]);
    expect(items[0]).toMatchObject({
      kind: "text",
      text: "Checking your meetings.\n\nYou had three meetings today.",
    });
    expect((items[1] as Extract<AssistantTimelineItem, { kind: "artifact" }>).artifact).toBe(visible);
  });

  it("renders each tool call at most once", () => {
    const visible = artifact("call-1", "complete");
    const items = buildAssistantTimeline(
      [
        toolCallPart("call-1"),
        toolResultPart("call-1"),
        toolCallPart("call-1"),
      ],
      [visible]
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("artifact");
  });

  it("skips loading artifacts (work log owns in-flight progress)", () => {
    const items = buildAssistantTimeline(
      [
        textPart("t1", "One moment."),
        toolCallPart("call-1"),
        textPart("t2", "Still on it."),
      ],
      [artifact("call-1", "loading")]
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "text",
      text: "One moment.\n\nStill on it.",
    });
  });

  it("drops empty and hidden text chunks", () => {
    const items = buildAssistantTimeline(
      [
        textPart("t1", ""),
        textPart("t2", "Want me to send it?"),
        textPart("t3", "Done."),
      ],
      [],
      new Set(["t2"])
    );

    expect(items).toEqual([{ kind: "text", id: "t3", text: "Done." }]);
  });

  it("keeps retrieval summaries after text", () => {
    const items = buildAssistantTimeline(
      [
        textPart("t1", "Answer."),
        { id: "r1", type: "retrieval_summary" },
      ],
      []
    );

    expect(items.map((item) => item.kind)).toEqual(["text", "retrieval"]);
  });
});

describe("lastTextItemId", () => {
  it("returns the id of the merged text item", () => {
    const items = buildAssistantTimeline(
      [
        textPart("t1", "First."),
        toolCallPart("call-1"),
        toolResultPart("call-1"),
        textPart("t2", "Second."),
      ],
      [artifact("call-1", "complete")]
    );

    expect(lastTextItemId(items)).toBe("t1");
  });

  it("returns null when the turn produced no text", () => {
    expect(lastTextItemId([])).toBeNull();
  });
});
