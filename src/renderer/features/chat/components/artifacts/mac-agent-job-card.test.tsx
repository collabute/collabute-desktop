import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AgentJob } from "@shared/agent-jobs";
import type { Artifact } from "@renderer/features/chat/components/types";
import { macAgentJobCardState } from "@renderer/features/chat/lib/mac-agent-job";
import { ArtifactRenderer } from "./artifact-renderer";
import { MacAgentJobCardView } from "./mac-agent-job-card";

const NOW = Date.parse("2026-11-12T10:04:12.000Z");
const jobRef = {
  jobId: "job-1",
  agent: "Claude Code",
  project: "desktop",
  title: "Fix the upload test",
};

function job(overrides: Partial<AgentJob> = {}): AgentJob {
  return {
    id: "job-1",
    title: "Fix the flaky upload test",
    status: "running",
    detail: null,
    progress: null,
    conversationId: "job_job-1",
    spokenSummary: null,
    approval: null,
    error: null,
    watchable: false,
    createdAt: "2026-11-12T10:00:00.000Z",
    startedAt: "2026-11-12T10:00:05.000Z",
    finishedAt: null,
    ...overrides,
  };
}

function render(current: AgentJob | undefined, restored = false): string {
  const state = macAgentJobCardState({
    job: current,
    loaded: true,
    restored,
    missingForMs: 0,
  });
  return renderToStaticMarkup(
    <MacAgentJobCardView jobRef={jobRef} state={state} now={NOW} />
  );
}

describe("MacAgentJobCardView", () => {
  it("shows a running job with its agent, step, elapsed time and Stop", () => {
    const html = render(job({ detail: "Running bun test" }));
    expect(html).toContain('data-job-state="running"');
    expect(html).toContain("Claude Code");
    expect(html).toContain("on your Mac");
    expect(html).toContain("Fix the flaky upload test");
    expect(html).toContain("In desktop");
    expect(html).toContain("Running bun test");
    expect(html).toContain("Working · 4:07");
    expect(html).toContain("Stop");
    expect(html).toContain("View job");
  });

  it("asks for approval with the question and Approve / Deny", () => {
    const html = render(
      job({
        status: "needs_you",
        approval: {
          kind: "command",
          question: "Claude wants to run bun test. Allow it?",
        },
      })
    );
    expect(html).toContain('data-job-state="needs_you"');
    expect(html).toContain("Needs you");
    expect(html).toContain("Allow it?");
    expect(html).toContain("Approve");
    expect(html).toContain("Deny");
  });

  it("offers Yes / No and a reply for the agent's own question", () => {
    const html = render(
      job({
        status: "needs_you",
        approval: { kind: "question", question: "Claude asks: which branch?" },
      })
    );
    expect(html).toContain("Claude asks: which branch?");
    expect(html).toContain(">Yes<");
    expect(html).toContain(">No<");
    expect(html).toContain("Or reply here with your answer.");
  });

  it("points to the job when there is nothing to answer here", () => {
    const html = render(job({ status: "needs_you", detail: "Waiting" }));
    expect(html).not.toContain("Approve");
    expect(html).toContain("Open the job to answer it.");
  });

  it("shows the result when done, the reason when failed, and stopped", () => {
    const done = render(
      job({ status: "done", detail: "Fixed on fix/upload-test" })
    );
    expect(done).toContain('data-job-state="done"');
    expect(done).toContain("Fixed on fix/upload-test");
    expect(done).not.toContain(">Stop<");

    const failed = render(
      job({ status: "failed", error: "Your Mac went offline" })
    );
    expect(failed).toContain("Failed");
    expect(failed).toContain("Your Mac went offline");

    const stopped = render(job({ status: "cancelled" }));
    expect(stopped).toContain("Stopped");
    expect(stopped).toContain("You stopped this job.");
  });

  it("is quietly no longer available when the app lost the job", () => {
    const html = render(undefined, true);
    expect(html).toContain('data-job-state="unavailable"');
    expect(html).toContain("No longer available");
    expect(html).toContain("Fix the upload test");
    expect(html).not.toContain("View job");
    expect(html).not.toContain('data-state="failed"');
  });
});

describe("ArtifactRenderer: Mac job card", () => {
  it("renders a reopened chat's job card while the job list loads", () => {
    const artifact: Artifact = {
      id: "restored-mac-job-job-1",
      type: "mac_agent_job",
      status: "complete",
      toolName: "delegateToAgent",
      data: { ...jobRef, restored: true },
    };
    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);
    expect(html).toContain('data-job-state="checking"');
    expect(html).toContain("Fix the upload test");
  });

  it("renders nothing for a result without a job", () => {
    const artifact: Artifact = {
      id: "c1",
      type: "mac_agent_job",
      status: "complete",
      toolName: "delegateToAgent",
      data: { started: false, error: "No agent" },
    };
    expect(renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />)).toBe(
      ""
    );
  });
});
