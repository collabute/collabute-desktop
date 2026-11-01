import { describe, expect, it } from "bun:test";
import { resolveAgentMessageRoute } from "./agent-message-route";

describe("resolveAgentMessageRoute", () => {
  it("maps top-level views", () => {
    expect(resolveAgentMessageRoute("/")).toEqual({
      kind: "view",
      view: "home",
    });
    expect(resolveAgentMessageRoute("/settings")).toEqual({
      kind: "view",
      view: "settings",
    });
    expect(resolveAgentMessageRoute("/inbox")).toEqual({
      kind: "activity",
      tab: "inbox",
    });
    expect(resolveAgentMessageRoute("/activity/scheduled")).toEqual({
      kind: "activity",
      tab: "scheduled",
    });
  });

  it("maps item paths and ignores the query and hash", () => {
    expect(resolveAgentMessageRoute("/meetings/m_1?tab=notes#top")).toEqual({
      kind: "meeting",
      meetingId: "m_1",
    });
    expect(resolveAgentMessageRoute("/chat/job_abc")).toEqual({
      kind: "chat",
      sessionId: "job_abc",
    });
    expect(resolveAgentMessageRoute("/schedules/s-1")).toEqual({
      kind: "schedule",
      scheduleId: "s-1",
    });
  });

  it("opens nothing for unknown or odd paths", () => {
    for (const path of [
      "/nope",
      "/chat",
      "/settings/x",
      "/meetings/m_1/extra",
      "/meetings/%2e%2e",
      "/activity/elsewhere",
      "//evil.example.com",
      "meetings/m_1",
    ]) {
      expect(resolveAgentMessageRoute(path)).toBeNull();
    }
  });
});
