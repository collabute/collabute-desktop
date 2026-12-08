import { describe, expect, it } from "bun:test";
import {
  approvalParts,
  approvalWithPreview,
  isActiveJob,
  parseAgentJob,
} from "./agent-jobs";

describe("approval previews", () => {
  it("carries what an approval acts on with its question, and splits it again", () => {
    expect(approvalWithPreview("Allow it?")).toBe("Allow it?");
    expect(approvalWithPreview("Allow it?", "  ")).toBe("Allow it?");
    const both = approvalWithPreview("Allow it?", "rm -rf build\nls");
    expect(both).toBe("Allow it?\n\n“rm -rf build\nls”");
    expect(approvalParts(both)).toEqual({
      ask: "Allow it?",
      preview: "rm -rf build\nls",
    });
    expect(approvalParts("Send it to Ali?")).toEqual({
      ask: "Send it to Ali?",
    });
  });
});

const job = {
  id: "j1",
  title: "Draft replies",
  status: "needs_you",
  detail: "Send the reply to Ali?",
  progress: 0.4,
  conversationId: "job_j1",
  spokenSummary: null,
  approval: { kind: "email_preview", question: "Send the reply to Ali?" },
  error: null,
  watchable: false,
  createdAt: "2026-10-23T10:00:00.000Z",
  startedAt: null,
  finishedAt: null,
};

describe("agent jobs", () => {
  it("parses a job", () => {
    expect(parseAgentJob(job)).toEqual(job as never);
  });

  it("rejects malformed jobs", () => {
    expect(parseAgentJob(null)).toBeNull();
    expect(parseAgentJob({ ...job, status: "exploded" })).toBeNull();
    expect(parseAgentJob({ ...job, conversationId: 3 })).toBeNull();
  });

  it("knows which jobs are still going", () => {
    expect(isActiveJob({ status: "queued" })).toBe(true);
    expect(isActiveJob({ status: "needs_you" })).toBe(true);
    expect(isActiveJob({ status: "done" })).toBe(false);
  });
});
