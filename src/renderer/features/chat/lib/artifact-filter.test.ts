import { describe, expect, it } from "bun:test";
import { shouldHideArtifact } from "./artifact-filter";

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

  it("keeps connect prompts visible", () => {
    expect(
      shouldHideArtifact("getTeamsConversations", {
        type: "connect_prompt",
        notConnected: true,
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
});
