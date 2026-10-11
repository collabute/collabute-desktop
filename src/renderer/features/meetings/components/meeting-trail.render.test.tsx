import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { MeetingTrailResponse } from "@shared/types";
import { MeetingTrail } from "./meeting-trail";

const trail: MeetingTrailResponse = {
  meetingId: "m1",
  threads: [
    {
      id: "dec_1",
      origin: {
        kind: "decision",
        sourceId: "dec_1",
        title: "Signed-in users skip the login screen",
        quote: "Signed-in users skip the login screen and land where they left off.",
        speaker: "Behrooz Evans",
        segmentId: "s2",
        startTime: 78,
      },
      steps: [
        {
          type: "pull_request",
          at: "2026-10-07T09:29:00.000Z",
          runId: "run_1",
          number: 212,
          url: "https://github.com/acme/web/pull/212",
          state: "merged",
          mergedAt: "2026-10-07T09:29:00.000Z",
          additions: 38,
          deletions: 12,
          changedFiles: 4,
        },
      ],
    },
    {
      id: "act_2",
      origin: {
        kind: "action",
        sourceId: "act_2",
        title: "Tell Maya the discount is 31%",
        quote: null,
        speaker: null,
        segmentId: null,
        startTime: 151,
      },
      steps: [
        { type: "message", at: "2026-10-07T09:33:00.000Z", channel: "teams", target: "Maya Ross", url: null },
      ],
    },
  ],
  meetingSteps: [
    { type: "message", at: "2026-10-07T09:35:00.000Z", channel: "slack", target: "#launch", url: null },
  ],
  decisionsAvailable: false,
  generatedAt: "2026-10-07T10:00:00.000Z",
};

describe("MeetingTrail", () => {
  const html = renderToStaticMarkup(
    <MeetingTrail trail={trail} meetingStartAt="2026-10-07T09:00:00.000Z" />
  );

  it("opens the furthest-along thread, timed from the meeting moment", () => {
    expect(html).toContain("Signed-in users skip the login screen and land where they left off.");
    expect(html).toContain("1:18");
    expect(html).toContain("+28 min");
    expect(html).toContain("PR #212 · 4 files · +38 −12");
  });

  it("lists the other threads and what was sent about the meeting", () => {
    expect(html).toContain("Also from this meeting");
    expect(html).toContain("Tell Maya the discount is 31%");
    expect(html).toContain("Teams · Sent to Maya Ross");
    expect(html).toContain("Posted to #launch");
  });

  it("says when decisions could not load", () => {
    expect(html).toContain("Decisions from memory couldn&#x27;t load just now");
  });
});
