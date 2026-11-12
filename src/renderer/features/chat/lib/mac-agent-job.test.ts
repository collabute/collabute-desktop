import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { AgentJob } from "@shared/agent-jobs";
import {
  LEGACY_MAC_AGENT_JOB_STORAGE_KEY,
  forgetMacAgentJobAnchors,
  formatJobElapsed,
  macAgentJobCardState,
  macAgentJobStorageKey,
  macAgentJobTextKey,
  parseMacAgentJobRef,
  readMacAgentJobAnchors,
  restoreMacAgentJobArtifacts,
  saveMacAgentJobAnchors,
  setMacAgentJobAnchorsUser,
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

const visible = { lookup: undefined, restored: false } as const;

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

  it("is starting while a job from this turn is looked up", () => {
    for (const lookup of [undefined, "pending"] as const) {
      expect(
        macAgentJobCardState({ job: undefined, ...visible, lookup }).kind
      ).toBe("starting");
    }
  });

  it("is checking in a reopened chat until the lookup answers", () => {
    for (const lookup of [undefined, "pending"] as const) {
      expect(
        macAgentJobCardState({ job: undefined, restored: true, lookup }).kind
      ).toBe("checking");
    }
  });

  it("is checking, not gone, when the lookup failed (offline)", () => {
    for (const restored of [true, false]) {
      expect(
        macAgentJobCardState({ job: undefined, restored, lookup: "error" }).kind
      ).toBe("checking");
    }
  });

  it("is no longer available only when the server says not found", () => {
    for (const restored of [true, false]) {
      expect(
        macAgentJobCardState({ job: undefined, restored, lookup: "not_found" })
          .kind
      ).toBe("unavailable");
    }
  });

  it("follows the job once it is found, whatever the lookup said", () => {
    expect(
      macAgentJobCardState({ job: job(), restored: true, lookup: "error" }).kind
    ).toBe("running");
  });

  it("formats elapsed time", () => {
    expect(formatJobElapsed(0)).toBe("0:00");
    expect(formatJobElapsed(65_400)).toBe("1:05");
    expect(formatJobElapsed(-5)).toBe("0:00");
  });
});

describe("Mac job cards in a reopened chat", () => {
  const ref = { jobId: "job-1", agent: "Claude Code", title: "Fix it" };

  it("puts each card back on the reply at its place with its text", () => {
    const restored = restoreMacAgentJobArtifacts(
      [
        { role: "user", content: "fix the upload test" },
        { role: "assistant", content: "Claude is on it on your Mac." },
        { role: "user", content: "thanks" },
        { role: "assistant", content: "Anytime." },
      ],
      [
        {
          assistantIndex: 0,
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

  it("lands on the right one of two replies with the same text", () => {
    // Reply 1 passed words to a running job (no card); reply 2 started job-2.
    const restored = restoreMacAgentJobArtifacts(
      [
        { role: "user", content: "also fix the lint" },
        { role: "assistant", content: "On it, Claude has it." },
        { role: "user", content: "now open a PR" },
        { role: "assistant", content: "On it, Claude has it." },
      ],
      [
        {
          assistantIndex: 1,
          textKey: macAgentJobTextKey("On it, Claude has it."),
          jobs: [{ jobId: "job-2" }],
        },
      ]
    );
    expect([...restored.keys()]).toEqual([3]);
    expect(restored.get(3)?.[0]?.id).toBe("restored-mac-job-job-2");
  });

  it("restores nothing when the place or the text doesn't match", () => {
    const messages = [
      { role: "assistant", content: "On it." },
      { role: "assistant", content: "Something else" },
    ];
    // Right text, wrong place.
    expect(
      restoreMacAgentJobArtifacts(messages, [
        {
          assistantIndex: 1,
          textKey: macAgentJobTextKey("On it."),
          jobs: [ref],
        },
      ]).size
    ).toBe(0);
    // Right place, wrong text (the chat changed).
    expect(
      restoreMacAgentJobArtifacts(messages, [
        {
          assistantIndex: 0,
          textKey: macAgentJobTextKey("Hello"),
          jobs: [ref],
        },
      ]).size
    ).toBe(0);
  });

  describe("local store", () => {
    const original = globalThis.localStorage;
    let data: Map<string, string>;
    const anchors = [
      {
        assistantIndex: 0,
        textKey: macAgentJobTextKey("On it."),
        jobs: [ref],
      },
    ];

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
      setMacAgentJobAnchorsUser("user-a");
    });

    afterEach(() => {
      setMacAgentJobAnchorsUser(null);
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: original,
      });
    });

    it("saves, reads and forgets a chat's anchors", () => {
      saveMacAgentJobAnchors("session-1", anchors);
      expect(readMacAgentJobAnchors("session-1")).toEqual(anchors);
      expect(readMacAgentJobAnchors("session-2")).toEqual([]);
      forgetMacAgentJobAnchors("session-1");
      expect(readMacAgentJobAnchors("session-1")).toEqual([]);
    });

    it("keeps each account's cards across a switch to another and back", () => {
      saveMacAgentJobAnchors("session-a", anchors);

      setMacAgentJobAnchorsUser("user-b");
      expect(readMacAgentJobAnchors("session-a")).toEqual([]);
      saveMacAgentJobAnchors("session-b", anchors);

      // Signed out in between: nothing read or written.
      setMacAgentJobAnchorsUser(null);
      expect(readMacAgentJobAnchors("session-a")).toEqual([]);
      saveMacAgentJobAnchors("session-a", []);

      setMacAgentJobAnchorsUser("user-a");
      expect(readMacAgentJobAnchors("session-a")).toEqual(anchors);
      expect(readMacAgentJobAnchors("session-b")).toEqual([]);
      expect([...data.keys()].sort()).toEqual([
        macAgentJobStorageKey("user-a"),
        macAgentJobStorageKey("user-b"),
      ]);
    });

    it("drops the old unscoped key instead of adopting it", () => {
      data.set(
        LEGACY_MAC_AGENT_JOB_STORAGE_KEY,
        JSON.stringify({ "session-1": anchors })
      );
      setMacAgentJobAnchorsUser("user-a");
      expect(data.has(LEGACY_MAC_AGENT_JOB_STORAGE_KEY)).toBe(false);
      expect(readMacAgentJobAnchors("session-1")).toEqual([]);
    });

    it("drops anchors without a place", () => {
      data.set(
        macAgentJobStorageKey("user-a"),
        JSON.stringify({
          "session-1": [{ textKey: "x", jobs: [ref] }],
          "session-2": [{ assistantIndex: 0, textKey: "x", jobs: [ref] }],
        })
      );
      expect(readMacAgentJobAnchors("session-1")).toEqual([]);
      expect(readMacAgentJobAnchors("session-2")).toHaveLength(1);
    });

    it("survives a corrupt store", () => {
      data.set(macAgentJobStorageKey("user-a"), "{not json");
      expect(readMacAgentJobAnchors("session-1")).toEqual([]);
    });
  });
});
