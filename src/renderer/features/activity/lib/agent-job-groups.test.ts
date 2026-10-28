import { describe, expect, it } from "bun:test";
import type { AgentJob } from "@shared/agent-jobs";
import { groupAgentJobs, jobsFinishedSince } from "./agent-job-groups";

function job(
  overrides: Partial<AgentJob> & Pick<AgentJob, "id" | "status">
): AgentJob {
  return {
    title: overrides.id,
    detail: null,
    progress: null,
    conversationId: `job_${overrides.id}`,
    spokenSummary: null,
    approval: null,
    error: null,
    watchable: false,
    createdAt: "2026-10-27T09:00:00.000Z",
    startedAt: null,
    finishedAt: null,
    ...overrides,
  };
}

describe("groupAgentJobs", () => {
  it("puts questions first, then running work, then results by finish time", () => {
    const groups = groupAgentJobs([
      job({ id: "a", status: "done", finishedAt: "2026-10-27T10:00:00.000Z" }),
      job({ id: "b", status: "running" }),
      job({ id: "c", status: "needs_you" }),
      job({
        id: "d",
        status: "failed",
        finishedAt: "2026-10-27T11:00:00.000Z",
      }),
      job({ id: "e", status: "queued" }),
    ]);
    expect(groups.needsYou.map((j) => j.id)).toEqual(["c"]);
    expect(groups.queuedOrRunning.map((j) => j.id).sort()).toEqual(["b", "e"]);
    expect(groups.finished.map((j) => j.id)).toEqual(["d", "a"]);
  });
});

describe("jobsFinishedSince", () => {
  it("keeps finished, non-cancelled jobs after the cutoff", () => {
    const since = Date.parse("2026-10-27T10:30:00.000Z");
    const result = jobsFinishedSince(
      [
        job({
          id: "old",
          status: "done",
          finishedAt: "2026-10-27T10:00:00.000Z",
        }),
        job({
          id: "new",
          status: "done",
          finishedAt: "2026-10-27T11:00:00.000Z",
        }),
        job({
          id: "gone",
          status: "cancelled",
          finishedAt: "2026-10-27T11:00:00.000Z",
        }),
        job({ id: "live", status: "running" }),
      ],
      since
    );
    expect(result.map((j) => j.id)).toEqual(["new"]);
  });
});
