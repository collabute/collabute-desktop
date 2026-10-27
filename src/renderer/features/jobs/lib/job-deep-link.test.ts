import { describe, expect, it } from "bun:test";
import { resolveJobChatSession } from "./job-deep-link";

describe("resolveJobChatSession", () => {
  it("reads the job's chat from metadata", () => {
    expect(
      resolveJobChatSession({
        actionUrl: null,
        metadata: { kind: "agent_job", jobId: "j1", conversationId: "job_j1" },
      } as never)
    ).toBe("job_j1");
  });

  it("falls back to the action url", () => {
    expect(
      resolveJobChatSession({
        actionUrl: "/chat/job_j2",
        metadata: null,
      } as never)
    ).toBe("job_j2");
  });

  it("ignores other notifications", () => {
    expect(
      resolveJobChatSession({
        actionUrl: "/schedules/s1",
        metadata: { kind: "schedule_run" },
      } as never)
    ).toBeNull();
  });
});
