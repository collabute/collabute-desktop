import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { AgentJob } from "@shared/agent-jobs";
import {
  MAC_AGENT_JOB_START_GRACE_MS,
  MAC_AGENT_JOB_STORAGE_KEY,
  forgetMacAgentJobAnchors,
  formatJobElapsed,
  macAgentJobCardState,
  macAgentJobTextKey,
  parseMacAgentJobRef,
  readMacAgentJobAnchors,
  restoreMacAgentJobArtifacts,
  saveMacAgentJobAnchors,
  shouldHideMacAgentJobResult,
} from "./mac-agent-job";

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

const visible = { loaded: true, restored: false, missingForMs: 0 };

describe("which Mac job results get a card", () => {
  it("keeps a started delegateToAgent or followUpAgentJob", () => {
    for (const tool of ["delegateToAgent", "followUpAgentJob"]) {
      expect(
        shouldHideMacAgentJobResult(tool, {
          started: true,
          jobId: "job-1",
          agent: "Claude Code",
        })
      ).toBe(false);
    }
  });

  it("hides results that started nothing", () => {
    for (const result of [
      { started: false, error: "No coding agent is signed in on the Mac." },
      { started: false, needsProject: true, projects: ["desktop"] },
      { started: false, steered: true, job: "Fix the test" },
      { started: true, jobId: "  " },
      null,
    ]) {
      expect(shouldHideMacAgentJobResult("delegateToAgent", result)).toBe(true);
    }
  });

  it("leaves other tools alone", () => {
    expect(shouldHideMacAgentJobResult("checkAgentJob", { ok: true })).toBe(
      false
    );
  });

  it("reads the job, agent and project from the start result", () => {
    expect(
      parseMacAgentJobRef({
        started: true,
        jobId: "job-1",
        agent: "Codex",
        project: "desktop",
        title: "Fix it",
      })
    ).toEqual({
      jobId: "job-1",
      agent: "Codex",
      project: "desktop",
      title: "Fix it",
    });
  });
});

describe("macAgentJobCardState", () => {
  it("is running with the start time for elapsed", () => {
    const state = macAgentJobCardState({ job: job(), ...visible });
    expect(state.kind).toBe("running");
    expect(state.kind === "running" && state.since).toBe(
      Date.parse("2026-11-12T10:00:05.000Z")
    );
  });

  it("is queued before the agent starts", () => {
    expect(
      macAgentJobCardState({ job: job({ status: "queued" }), ...visible }).kind
    ).toBe("queued");
  });

  it("asks for approval with the question", () => {
    const state = macAgentJobCardState({
      job: job({
        status: "needs_you",
        approval: {
          kind: "command",
          question: 'Claude wants to run "bun test". Allow it?',
        },
      }),
      ...visible,
    });
    expect(state).toMatchObject({
      kind: "needs_you",
      question: 'Claude wants to run "bun test". Allow it?',
      answerable: true,
      isQuestion: false,
    });
  });

  it("marks the agent's own questions and approvals it can't answer", () => {
    expect(
      macAgentJobCardState({
        job: job({
          status: "needs_you",
          approval: { kind: "question", question: "Which branch?" },
        }),
        ...visible,
      })
    ).toMatchObject({ isQuestion: true, answerable: true });
    expect(
      macAgentJobCardState({
        job: job({ status: "needs_you", detail: "Waiting on you" }),
        ...visible,
      })
    ).toMatchObject({ question: "Waiting on you", answerable: false });
  });

  it("is done with its short result", () => {
    expect(
      macAgentJobCardState({
        job: job({ status: "done", detail: "Fixed it on fix/upload-test" }),
        ...visible,
      })
    ).toMatchObject({ kind: "done", result: "Fixed it on fix/upload-test" });
    expect(
      macAgentJobCardState({
        job: job({ status: "done", spokenSummary: "Claude fixed the test." }),
        ...visible,
      })
    ).toMatchObject({ kind: "done", result: "Claude fixed the test." });
  });

  it("is failed with the reason, and stopped when cancelled", () => {
    expect(
      macAgentJobCardState({
        job: job({ status: "failed", error: "Your Mac went offline" }),
        ...visible,
      })
    ).toMatchObject({ kind: "failed", reason: "Your Mac went offline" });
    expect(
      macAgentJobCardState({ job: job({ status: "cancelled" }), ...visible })
        .kind
    ).toBe("stopped");
  });

  it("waits for the job list before deciding anything", () => {
    expect(
      macAgentJobCardState({ job: undefined, ...visible, loaded: false }).kind
    ).toBe("checking");
  });

  it("gives a job started this turn a moment to arrive", () => {
    expect(macAgentJobCardState({ job: undefined, ...visible }).kind).toBe(
      "starting"
    );
    expect(
      macAgentJobCardState({
        job: undefined,
        ...visible,
        missingForMs: MAC_AGENT_JOB_START_GRACE_MS,
      }).kind
    ).toBe("unavailable");
  });

  it("is no longer available at once in a reopened chat", () => {
    expect(
      macAgentJobCardState({ job: undefined, ...visible, restored: true }).kind
    ).toBe("unavailable");
  });

  it("formats elapsed time", () => {
    expect(formatJobElapsed(0)).toBe("0:00");
    expect(formatJobElapsed(65_400)).toBe("1:05");
    expect(formatJobElapsed(-5)).toBe("0:00");
  });
});

describe("Mac job cards in a reopened chat", () => {
  const ref = { jobId: "job-1", agent: "Claude Code", title: "Fix it" };

  it("puts each card back on the reply with the same saved text", () => {
    const restored = restoreMacAgentJobArtifacts(
      [
        { role: "user", content: "fix the upload test" },
        { role: "assistant", content: "Claude is on it on your Mac." },
        { role: "user", content: "thanks" },
        { role: "assistant", content: "Anytime." },
      ],
      [
        {
          textKey: macAgentJobTextKey("  Claude is on it on your Mac.\n"),
          jobs: [ref],
        },
      ]
    );
    expect([...restored.keys()]).toEqual([1]);
    expect(restored.get(1)).toEqual([
      {
        id: "restored-mac-job-job-1",
        type: "mac_agent_job",
        status: "complete",
        toolName: "delegateToAgent",
        data: { ...ref, restored: true },
      },
    ]);
  });

  it("uses each anchor once, in order, for replies with the same text", () => {
    const key = macAgentJobTextKey("On it.");
    const restored = restoreMacAgentJobArtifacts(
      [
        { role: "assistant", content: "On it." },
        { role: "assistant", content: "On it." },
      ],
      [
        { textKey: key, jobs: [{ jobId: "a" }] },
        { textKey: key, jobs: [{ jobId: "b" }] },
      ]
    );
    expect(restored.get(0)?.[0]?.id).toBe("restored-mac-job-a");
    expect(restored.get(1)?.[0]?.id).toBe("restored-mac-job-b");
  });

  it("restores nothing when no reply matches", () => {
    expect(
      restoreMacAgentJobArtifacts(
        [{ role: "assistant", content: "Something else" }],
        [{ textKey: macAgentJobTextKey("On it."), jobs: [ref] }]
      ).size
    ).toBe(0);
  });

  describe("local store", () => {
    const original = globalThis.localStorage;
    let data: Map<string, string>;

    beforeEach(() => {
      data = new Map();
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: {
          getItem: (key: string) => data.get(key) ?? null,
          setItem: (key: string, value: string) => data.set(key, value),
          removeItem: (key: string) => data.delete(key),
        },
      });
    });

    afterEach(() => {
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: original,
      });
    });

    it("saves, reads and forgets a chat's anchors", () => {
      const anchors = [{ textKey: macAgentJobTextKey("On it."), jobs: [ref] }];
      saveMacAgentJobAnchors("session-1", anchors);
      expect(readMacAgentJobAnchors("session-1")).toEqual(anchors);
      expect(readMacAgentJobAnchors("session-2")).toEqual([]);
      forgetMacAgentJobAnchors("session-1");
      expect(readMacAgentJobAnchors("session-1")).toEqual([]);
    });

    it("survives a corrupt store", () => {
      data.set(MAC_AGENT_JOB_STORAGE_KEY, "{not json");
      expect(readMacAgentJobAnchors("session-1")).toEqual([]);
    });
  });
});
