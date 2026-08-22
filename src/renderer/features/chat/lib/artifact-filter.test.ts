import { describe, expect, it } from "bun:test";
import {
  filterVisibleArtifacts,
  shouldCreateArtifactForTool,
  shouldHideArtifact,
} from "./artifact-filter";
import type { Artifact } from "@renderer/features/chat/components/types";

describe("shouldHideArtifact", () => {
  it("hides Teams read results (no dedicated card; text carries the answer)", () => {
    expect(
      shouldHideArtifact("getTeamsConversations", {
        type: "teams_conversations",
        conversations: [{ id: "1" }],
      })
    ).toBe(true);
    expect(
      shouldHideArtifact("listTeamsChannels", {
        type: "teams_channels",
        channels: [],
      })
    ).toBe(true);
  });

  it("hides Slack read results", () => {
    expect(
      shouldHideArtifact("getSlackConversations", {
        type: "slack_conversations",
        conversations: [],
      })
    ).toBe(true);
  });

  it("hides unknown tools' results instead of showing a foreign card", () => {
    expect(
      shouldHideArtifact("someBrandNewTool", { type: "unknown" })
    ).toBe(true);
  });

  it("hides meeting and calendar list dumps so the model writes the answer", () => {
    expect(
      shouldHideArtifact("getRecentMeetings", {
        type: "meetings",
        meetings: [{ id: "m1" }],
      })
    ).toBe(true);
    expect(
      shouldHideArtifact("getUpcomingCalendarEvents", {
        type: "calendar_events",
        events: [{ id: "e1" }],
      })
    ).toBe(true);
  });

  it("hides empty meeting results", () => {
    expect(
      shouldHideArtifact("getRecentMeetings", { type: "meetings", meetings: [] })
    ).toBe(true);
  });

  it("hides connect prompts from background org/calendar reads", () => {
    expect(
      shouldHideArtifact("getUpcomingCalendarEvents", {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "outlook_calendar",
      })
    ).toBe(true);
    expect(
      shouldHideArtifact("getTeamsConversations", {
        type: "connect_prompt",
        notConnected: true,
      })
    ).toBe(true);
  });

  it("keeps connect prompts on user-facing prepare actions", () => {
    expect(
      shouldHideArtifact("prepareCreateCalendarEvent", {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "outlook_calendar",
      })
    ).toBe(false);
  });

  it("keeps confirmation previews visible", () => {
    expect(
      shouldHideArtifact("prepareCreateTask", {
        type: "task_preview",
        pendingId: "p1",
      })
    ).toBe(false);
  });

  it("keeps executed-task results on the preview artifact", () => {
    expect(
      shouldHideArtifact("prepareCreateTask", {
        type: "task_executed",
        pendingId: "p1",
      })
    ).toBe(false);
  });
});

describe("shouldCreateArtifactForTool", () => {
  it("does not create cards for catch-up evidence tools", () => {
    expect(shouldCreateArtifactForTool("fetchWorkspaceContext")).toBe(false);
    expect(shouldCreateArtifactForTool("getRecentMeetings")).toBe(false);
    expect(shouldCreateArtifactForTool("searchMeetings")).toBe(false);
    expect(shouldCreateArtifactForTool("getUpcomingCalendarEvents")).toBe(
      false
    );
    expect(shouldCreateArtifactForTool("getUpcomingEvents")).toBe(false);
    expect(shouldCreateArtifactForTool("getCalendarEventsForDate")).toBe(
      false
    );
    expect(shouldCreateArtifactForTool("getTeamsConversations")).toBe(false);
    expect(shouldCreateArtifactForTool("confirmAction")).toBe(false);
  });

  it("still creates cards for answer and hitl tools", () => {
    expect(shouldCreateArtifactForTool("getMeetingSummary")).toBe(true);
    expect(shouldCreateArtifactForTool("prepareCreateTask")).toBe(true);
    expect(shouldCreateArtifactForTool("getTaskSuggestions")).toBe(true);
  });
});

describe("filterVisibleArtifacts", () => {
  it("drops persisted meeting dumps and incidental connect chips", () => {
    const artifacts: Artifact[] = [
      {
        id: "m1",
        type: "meetings",
        status: "complete",
        toolName: "getRecentMeetings",
        data: { type: "meetings", meetings: [{ id: "x" }] },
      },
      {
        id: "c1",
        type: "connect_prompt",
        status: "complete",
        toolName: "getUpcomingCalendarEvents",
        data: {
          type: "connect_prompt",
          notConnected: true,
          integrationType: "outlook_calendar",
        },
      },
      {
        id: "s1",
        type: "meeting_summary",
        status: "complete",
        toolName: "getMeetingSummary",
        data: { type: "meeting_summary", meeting: { id: "m2" } },
      },
    ];

    expect(filterVisibleArtifacts(artifacts).map((a) => a.id)).toEqual(["s1"]);
  });
});
