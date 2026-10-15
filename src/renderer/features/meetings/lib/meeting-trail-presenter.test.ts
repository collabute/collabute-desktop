import { describe, expect, it } from "bun:test";
import type { MeetingTrailResponse, MeetingTrailThread } from "@shared/types";
import {
  formatMeetingClock,
  formatOffset,
  hasTrail,
  isTrailActive,
  stepNode,
  threadNodes,
  threadSummary,
} from "./meeting-trail-presenter";

const thread: MeetingTrailThread = {
  id: "dec_1",
  origin: {
    kind: "decision",
    sourceId: "dec_1",
    title: "Signed-in users skip the login screen",
    quote: "Signed-in users skip the login screen and land where they left off.",
    speaker: "Sara Chen",
    segmentId: "seg_9",
    startTime: 1711,
  },
  steps: [
    {
      type: "ticket",
      at: "2026-10-07T09:28:40.000Z",
      taskId: "ext_1",
      provider: "LINEAR",
      key: "COL-184",
      title: "Let signed-in users through",
      url: "https://linear.app/acme/issue/COL-184",
      status: "IN_PROGRESS",
      assignee: "Sara Chen",
    },
    {
      type: "agent_run",
      at: "2026-10-07T09:40:31.000Z",
      runId: "run_1",
      taskId: "ext_1",
      provider: "cursor",
      status: "delivered",
      branch: "cursor/redirect",
      agentUrl: "https://cursor.com/agents/bc-1",
      repoFullName: "acme/web",
    },
    {
      type: "pull_request",
      at: "2026-10-07T09:56:31.000Z",
      runId: "run_1",
      number: 212,
      url: "https://github.com/acme/web/pull/212",
      state: "merged",
      mergedAt: "2026-10-07T09:56:31.000Z",
      additions: 38,
      deletions: 12,
      changedFiles: 4,
    },
  ],
};

const trail = (threads: MeetingTrailThread[]): MeetingTrailResponse => ({
  meetingId: "meeting_1",
  threads,
  meetingSteps: [],
  decisionsAvailable: true,
  generatedAt: "2026-10-07T12:00:00.000Z",
});

describe("meeting trail presenter", () => {
  it("formats meeting clock times", () => {
    expect(formatMeetingClock(1711)).toBe("28:31");
    expect(formatMeetingClock(3725)).toBe("1:02:05");
    expect(formatMeetingClock(-4)).toBe("0:00");
  });

  it("formats offsets from the meeting moment", () => {
    const t = Date.parse("2026-10-07T09:00:00Z");
    expect(formatOffset(t, t + 20_000)).toBe("same minute");
    expect(formatOffset(t, t + 12 * 60_000)).toBe("+12 min");
    expect(formatOffset(t, t + 3 * 3_600_000)).toBe("+3 h");
    expect(formatOffset(t, t + 50 * 3_600_000)).toBe("+2 d");
  });

  it("follows a decision to a merged pull request", () => {
    const nodes = threadNodes(thread, "2026-10-07T09:00:00.000Z");
    expect(nodes.map((node) => [node.label, node.when, node.title])).toEqual([
      ["Decided", "28:31", "Signed-in users skip the login screen"],
      ["Linear", "same minute", "Let signed-in users through"],
      ["Cursor", "+12 min", "Delivered"],
      ["GitHub", "+28 min", "Merged"],
    ]);
    expect(nodes[1]).toMatchObject({
      meta: "COL-184 · Sara Chen · In progress",
      taskId: "ext_1",
      logo: "linear",
    });
    expect(nodes[3]).toMatchObject({ meta: "PR #212 · 4 files · +38 −12", tone: "mint" });
  });

  it("leaves step times off when the meeting start is unknown", () => {
    expect(threadNodes(thread, null)[3].when).toBeNull();
  });

  it("words messages for channels and people", () => {
    const at = "2026-10-07T09:30:00.000Z";
    expect(stepNode({ type: "message", at, channel: "slack", target: "#launch", url: null }, 0).title).toBe(
      "Posted to #launch"
    );
    expect(stepNode({ type: "message", at, channel: "teams", target: "Dana Okafor", url: null }, 0)).toMatchObject({
      label: "Teams",
      title: "Sent to Dana Okafor",
    });
  });

  it("words Gmail drafts and copied links honestly", () => {
    const at = "2026-10-07T09:30:00.000Z";
    expect(stepNode({ type: "message", at, channel: "email", target: "dana@acme.com", url: null }, 0)).toMatchObject({
      label: "Gmail",
      title: "Gmail draft to dana@acme.com",
      logo: "gmail",
    });
    expect(stepNode({ type: "message", at, channel: "link", target: "Private link", url: null }, 0)).toMatchObject({
      label: "Link",
      title: "Shared a private link",
      icon: "link",
    });
  });

  it("labels each coding agent and uses its logo", () => {
    const run = thread.steps[1];
    if (run.type !== "agent_run") throw new Error("fixture");
    expect(stepNode(run, 0)).toMatchObject({ label: "Cursor", logo: "cursor" });
    expect(stepNode({ ...run, provider: "tembo" }, 0)).toMatchObject({ label: "Tembo", logo: "tembo" });
    expect(stepNode({ ...run, provider: "devin" }, 0)).toMatchObject({ label: "Devin", logo: "devin" });
    expect(stepNode({ ...run, provider: "other" }, 0)).toMatchObject({ label: "other", logo: null });
  });

  it("shows a run as live and a failed run in rose", () => {
    const run = thread.steps[1];
    if (run.type !== "agent_run") throw new Error("fixture");
    expect(stepNode({ ...run, status: "running" }, 0)).toMatchObject({ live: true, title: "Working on it" });
    expect(stepNode({ ...run, status: "failed" }, 0)).toMatchObject({ tone: "rose", live: false });
  });

  it("summarises a collapsed thread by where it got to", () => {
    expect(threadSummary(thread)).toBe("GitHub · Merged");
  });

  it("polls only while something is still moving", () => {
    expect(isTrailActive(trail([thread]))).toBe(false);
    const open = {
      ...thread,
      steps: thread.steps.map((step) =>
        step.type === "pull_request" ? { ...step, state: "open" as const, mergedAt: null } : step
      ),
    };
    expect(isTrailActive(trail([open]))).toBe(true);
    expect(isTrailActive(null)).toBe(false);
  });

  it("hides an empty trail", () => {
    expect(hasTrail(trail([]))).toBe(false);
    expect(hasTrail(trail([thread]))).toBe(true);
    expect(hasTrail(null)).toBe(false);
  });
});
