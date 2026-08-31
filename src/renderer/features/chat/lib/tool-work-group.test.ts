import { describe, expect, it } from "bun:test";
import { buildToolWorkGroup } from "./tool-work-group";
import type {
  Artifact,
  AssistantMessagePart,
} from "@renderer/features/chat/components/types";

function toolCall(
  id: string,
  toolName: string,
  args?: Record<string, unknown>
): AssistantMessagePart {
  return {
    id: `part-tool-call-${id}`,
    type: "tool_call",
    toolCallId: id,
    toolName,
    args,
  };
}

function toolResult(id: string, toolName: string): AssistantMessagePart {
  return {
    id: `part-tool-result-${id}`,
    type: "tool_result",
    toolCallId: id,
    toolName,
  };
}

describe("buildToolWorkGroup", () => {
  it("groups evidence tools into one past-tense work row", () => {
    const group = buildToolWorkGroup([
      toolCall("c1", "listTeamsChannels"),
      toolResult("c1", "listTeamsChannels"),
      toolCall("c2", "getTeamsConversations"),
      toolResult("c2", "getTeamsConversations"),
    ]);

    expect(group).not.toBeNull();
    expect(group?.calls).toHaveLength(2);
    expect(group?.label).toBe(
      "Looked up Teams channels, fetched Teams messages"
    );
    expect(group?.hasError).toBe(false);
  });

  it("does not repeat the same calendar label twice", () => {
    const group = buildToolWorkGroup([
      toolCall("c1", "getUpcomingCalendarEvents"),
      toolResult("c1", "getUpcomingCalendarEvents"),
      toolCall("c2", "getCalendarEventsForDate"),
      toolResult("c2", "getCalendarEventsForDate"),
    ]);

    expect(group?.label).toBe("Checked your calendar");
    expect(group?.label).not.toContain("checked your calendar");
  });

  it("keeps a present-tense label while a call is in flight", () => {
    const group = buildToolWorkGroup([toolCall("c1", "getRecentMeetings")]);

    expect(group?.label).toBe("Finding your meetings");
    expect(group?.calls[0]?.status).toBe("active");
  });

  it("drops a completed answer card from the work log", () => {
    const summary: Artifact = {
      id: "summary-1",
      type: "meeting_summary",
      status: "complete",
      toolName: "getMeetingSummary",
    };

    const group = buildToolWorkGroup(
      [
        toolCall("meetings-1", "getRecentMeetings"),
        toolResult("meetings-1", "getRecentMeetings"),
        toolCall("summary-1", "getMeetingSummary"),
        toolResult("summary-1", "getMeetingSummary"),
      ],
      [summary],
      [summary]
    );

    expect(group?.calls.map((call) => call.toolName)).toEqual([
      "getRecentMeetings",
    ]);
    expect(group?.label).toBe("Found your meetings");
  });

  it("returns null when every call became a card", () => {
    const preview: Artifact = {
      id: "task-1",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
    };

    expect(
      buildToolWorkGroup(
        [toolCall("task-1", "prepareCreateTask"), toolResult("task-1", "prepareCreateTask")],
        [preview],
        [preview]
      )
    ).toBeNull();
  });

  it("keeps the human label and lists the arg target as a detail", () => {
    const group = buildToolWorkGroup([
      toolCall("c1", "searchTasks", { query: "onboarding" }),
      toolResult("c1", "searchTasks"),
    ]);

    expect(group?.label).toBe("Searched your tasks");
    expect(group?.detailLines).toEqual(["onboarding"]);
  });

  it("marks a result-level error even without an artifact", () => {
    const group = buildToolWorkGroup([
      toolCall("c1", "searchTasks"),
      {
        id: "part-tool-result-c1",
        type: "tool_result",
        toolCallId: "c1",
        toolName: "searchTasks",
        error: "Linear is rate limited",
        resultPreview: "Linear is rate limited",
      },
    ]);

    expect(group?.hasError).toBe(true);
    expect(group?.calls[0]?.status).toBe("error");
    expect(group?.label.startsWith("Couldn't")).toBe(true);
  });

  it("does not put an email on the collapsed detail line", () => {
    const group = buildToolWorkGroup([
      toolCall("c1", "prepareCreateEmail", {
        email: "ada@example.com",
        title: "Kickoff notes",
      }),
      toolResult("c1", "prepareCreateEmail"),
    ]);

    expect(group?.detailLines).toEqual(["Kickoff notes"]);
    expect(group?.detailLines.join(" ")).not.toContain("ada@example.com");
  });

  it("uses a stable group key when one is provided", () => {
    const group = buildToolWorkGroup(
      [toolCall("c1", "getRecentMeetings"), toolResult("c1", "getRecentMeetings")],
      [],
      [],
      "group-assistant-1"
    );

    expect(group?.key).toBe("group-assistant-1");
  });
});
