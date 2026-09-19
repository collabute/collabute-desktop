import { describe, expect, it } from "bun:test";
import {
  assertCreateImplementationInput,
  assertImplementationPreflightInput,
  assertImplementationReviewInput,
  canFollowUpImplementation,
  canReviewImplementationStatus,
  disconnectedCodingAgentStatus,
  formatImplementationReviewMeta,
  isActiveImplementationStatus,
  isTerminalImplementationStatus,
  joinPreflightErrors,
  parseCancelImplementationResult,
  parseCodingAgentConnectionStatus,
  parseGithubBranchSummaries,
  parseImplementationListResult,
  parseImplementationPreflightResult,
  parseImplementationProposal,
  parseImplementationReview,
  parseImplementationReviewResult,
  parseImplementationRun,
  parseImplementationSuggestResult,
  resolveImplementationBranch,
} from "./implementation";

const pendingProposal = {
  proposalId: "prop_1",
  status: "pending",
  autoApproved: false,
  actionType: "launch_implementation",
  provider: "cursor",
  repoFullName: "acme/api",
  branch: "main",
  taskId: "task_1",
} as const;

describe("resolveImplementationBranch", () => {
  it("prefers the requested branch over repo default", () => {
    expect(
      resolveImplementationBranch({
        requested: "feature/typecheck",
        repoDefault: "main",
        lastRun: "develop",
      })
    ).toBe("feature/typecheck");
  });

  it("uses the GitHub default branch when nothing else is set", () => {
    expect(
      resolveImplementationBranch({
        repoDefault: "develop",
      })
    ).toBe("develop");
  });

  it("does not invent main", () => {
    expect(resolveImplementationBranch({})).toBeNull();
    expect(
      resolveImplementationBranch({
        requested: "  ",
        suggested: "",
        repoDefault: null,
      })
    ).toBeNull();
  });
});

describe("parseGithubBranchSummaries", () => {
  it("reads names from a gateway items payload", () => {
    expect(
      parseGithubBranchSummaries({
        items: [
          { name: "main", protected: true },
          { name: "feature/search" },
          { name: "main" },
        ],
      })
    ).toEqual([
      { name: "main", protected: true },
      { name: "feature/search", protected: false },
    ]);
  });

  it("accepts a bare array of names", () => {
    expect(parseGithubBranchSummaries(["develop", "  "])).toEqual([
      { name: "develop", protected: false },
    ]);
  });
});

describe("implementation parsers", () => {
  it("requires owner/name and a coding-agent provider on create", () => {
    expect(
      assertCreateImplementationInput({
        taskId: "task_1",
        repo: "acme/api",
        provider: "cursor",
        branch: "develop",
      })
    ).toEqual({
      taskId: "task_1",
      repo: "acme/api",
      provider: "cursor",
      branch: "develop",
    });
    expect(() =>
      assertCreateImplementationInput({
        taskId: "task_1",
        repo: "acme/api",
        provider: "cursor",
      })
    ).not.toThrow();
    expect(() =>
      assertCreateImplementationInput({
        taskId: "task_1",
        repo: "api",
        provider: "cursor",
      })
    ).toThrow("Use owner/name.");
    expect(
      assertCreateImplementationInput({
        taskId: "task_1",
        repo: "acme/api",
        provider: "cursor",
        followUp: true,
        runId: "run_1",
      })
    ).toEqual({
      taskId: "task_1",
      repo: "acme/api",
      provider: "cursor",
      followUp: true,
      runId: "run_1",
    });
  });

  it("reads agentUrl from an implementation run", () => {
    const run = {
      id: "run_1",
      taskId: "task_1",
      proposalId: "prop_1",
      provider: "cursor",
      status: "running",
      repoFullName: "acme/api",
      branch: "main",
      prUrl: null,
      agentUrl: "https://cursor.com/agents/abc",
      externalRunId: "ext_1",
      error: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    expect(parseImplementationRun(run)?.agentUrl).toBe(
      "https://cursor.com/agents/abc"
    );
    expect(
      parseImplementationListResult({ items: [run] }, "task_1").items[0]
        ?.agentUrl
    ).toBe("https://cursor.com/agents/abc");
    expect(
      parseImplementationRun({ ...run, agentUrl: undefined })?.agentUrl
    ).toBeNull();
  });

  it("parses cancel payloads as a full run or id/status", () => {
    expect(
      parseCancelImplementationResult(
        {
          id: "run_1",
          taskId: "task_1",
          provider: "cursor",
          status: "cancelled",
          repoFullName: "acme/api",
        },
        "run_1"
      )
    ).toEqual({ id: "run_1", status: "cancelled" });
    expect(
      parseCancelImplementationResult({ id: "run_1", status: "cancelled" }, "fallback")
    ).toEqual({ id: "run_1", status: "cancelled" });
  });

  it("treats autoApproved as true only when the field is strictly true", () => {
    expect(
      parseImplementationProposal({
        ...pendingProposal,
        autoApproved: true,
      }).autoApproved
    ).toBe(true);
    expect(
      parseImplementationProposal({
        ...pendingProposal,
        autoApproved: "true",
      }).autoApproved
    ).toBe(false);
    expect(parseImplementationProposal(pendingProposal).autoApproved).toBe(
      false
    );
  });

  it("reads pendingProposal from GET /api/implementations?taskId=", () => {
    const result = parseImplementationListResult(
      { items: [], pendingProposal },
      "task_1"
    );
    expect(result.pendingProposal).toEqual({
      ...pendingProposal,
      autoApproved: false,
    });
  });

  it("keeps pendingProposal null when the gateway returns none", () => {
    expect(
      parseImplementationListResult(
        { items: [], pendingProposal: null },
        "task_1"
      ).pendingProposal
    ).toBeNull();
  });

  it("does not invent a pending proposal from leftover or incomplete payloads", () => {
    expect(
      parseImplementationListResult(
        {
          items: [],
          pendingProposal: { ...pendingProposal, repoFullName: "api" },
        },
        "task_1"
      ).pendingProposal
    ).toBeNull();
    expect(
      parseImplementationListResult(
        { items: [], pendingProposal: { ...pendingProposal, taskId: "other" } },
        "task_1"
      ).pendingProposal
    ).toBeNull();
  });

  it("returns a disconnected coding-agent status without a payload", () => {
    expect(disconnectedCodingAgentStatus("tembo")).toEqual({
      connected: false,
      provider: "tembo",
      displayName: null,
      validatedAt: null,
      lastError: null,
      isDefault: false,
    });
  });

  it("reads suggest nulls when the task is unbound", () => {
    expect(parseImplementationSuggestResult({})).toEqual({
      repoFullName: null,
      baseBranch: null,
      preferredProvider: null,
    });
    expect(
      parseImplementationSuggestResult({
        repoFullName: "acme/api",
        baseBranch: "develop",
        preferredProvider: "tembo",
      })
    ).toEqual({
      repoFullName: "acme/api",
      baseBranch: "develop",
      preferredProvider: "tembo",
    });
    expect(
      parseImplementationSuggestResult({
        repoFullName: "api",
        baseBranch: "main",
        preferredProvider: "other",
      })
    ).toEqual({
      repoFullName: null,
      baseBranch: "main",
      preferredProvider: null,
    });
  });

  it("requires owner/name and a branch on preflight", () => {
    expect(
      assertImplementationPreflightInput({
        provider: "cursor",
        repo: "acme/api",
        branch: "develop",
      })
    ).toEqual({
      provider: "cursor",
      repo: "acme/api",
      branch: "develop",
    });
    expect(() =>
      assertImplementationPreflightInput({
        repo: "api",
        branch: "main",
      })
    ).toThrow("Use owner/name.");
  });

  it("treats preflight as failed unless ok is strictly true", () => {
    expect(
      parseImplementationPreflightResult({
        ok: true,
        provider: "cursor",
        repoFullName: "acme/api",
        branch: "main",
        errors: ["  Repo missing  ", 12],
      })
    ).toEqual({
      ok: true,
      provider: "cursor",
      repoFullName: "acme/api",
      branch: "main",
      errors: ["Repo missing"],
    });
    expect(parseImplementationPreflightResult({ ok: "true" }).ok).toBe(false);
    expect(joinPreflightErrors(["Repo is private.", "Branch missing."])).toBe(
      "Repo is private. Branch missing."
    );
    expect(joinPreflightErrors([])).toBe("Can't implement with these settings.");
  });

  it("accepts the review lifecycle statuses on a run", () => {
    const run = {
      id: "run_1",
      taskId: "task_1",
      provider: "cursor",
      repoFullName: "acme/api",
    };
    expect(parseImplementationRun({ ...run, status: "in_review" })?.status).toBe(
      "in_review"
    );
    expect(
      parseImplementationRun({ ...run, status: "changes_requested" })?.status
    ).toBe("changes_requested");
    expect(parseImplementationRun({ ...run, status: "delivered" })?.status).toBe(
      "delivered"
    );
    expect(canReviewImplementationStatus("pr_ready")).toBe(true);
    expect(canReviewImplementationStatus("in_review")).toBe(true);
    expect(canReviewImplementationStatus("changes_requested")).toBe(false);
    expect(
      canFollowUpImplementation({
        prUrl: "https://github.com/acme/api/pull/12",
        status: "changes_requested",
      })
    ).toBe(true);
    expect(
      canFollowUpImplementation({
        prUrl: "https://github.com/acme/api/pull/12",
        status: "delivered",
      })
    ).toBe(false);
    expect(isActiveImplementationStatus("in_review")).toBe(false);
    expect(isTerminalImplementationStatus("delivered")).toBe(true);
    expect(isTerminalImplementationStatus("pr_ready")).toBe(false);
  });

  it("reads review meta and omits empty CI", () => {
    expect(
      parseImplementationReview({
        runId: "run_1",
        status: "in_review",
        prUrl: "https://github.com/acme/api/pull/12",
        agentUrl: "https://cursor.com/agents/abc",
        repoFullName: "acme/api",
        branch: "feat/review",
        available: true,
        unavailableReason: null,
        title: "Fix search",
        summary: "Tighten ranking",
        filesChanged: 3,
        additions: 12,
        deletions: 4,
        ci: [
          { name: "test", conclusion: "success" },
          { name: "skip" },
        ],
      })
    ).toEqual({
      runId: "run_1",
      status: "in_review",
      prUrl: "https://github.com/acme/api/pull/12",
      agentUrl: "https://cursor.com/agents/abc",
      repoFullName: "acme/api",
      branch: "feat/review",
      available: true,
      unavailableReason: null,
      title: "Fix search",
      summary: "Tighten ranking",
      filesChanged: 3,
      additions: 12,
      deletions: 4,
      ci: [
        { name: "test", conclusion: "success" },
        { name: "skip", conclusion: null },
      ],
    });
    expect(parseImplementationReview({ status: "in_review" })).toBeNull();
    expect(
      formatImplementationReviewMeta({
        filesChanged: 3,
        additions: 12,
        deletions: 4,
        ci: [{ conclusion: "success" }],
      })
    ).toBe("3 files +12/−4 · CI passing");
    expect(
      formatImplementationReviewMeta({
        filesChanged: 1,
        additions: null,
        deletions: null,
        ci: [{ conclusion: "failure" }],
      })
    ).toBe("1 file · CI failing");
    expect(
      formatImplementationReviewMeta({
        filesChanged: null,
        additions: null,
        deletions: null,
        ci: [{ conclusion: null }],
      })
    ).toBeNull();
  });

  it("requires accept or request_changes and allows an empty note", () => {
    expect(
      assertImplementationReviewInput({
        action: "request_changes",
        note: "  please add tests  ",
      })
    ).toEqual({
      action: "request_changes",
      note: "please add tests",
    });
    expect(assertImplementationReviewInput({ action: "accept", note: "  " })).toEqual({
      action: "accept",
    });
    expect(() =>
      assertImplementationReviewInput({ action: "merge" })
    ).toThrow("Choose accept or request changes.");
  });

  it("preserves the run and pending proposal returned by review", () => {
    expect(
      parseImplementationReviewResult(
        {
          run: {
            id: "run_1",
            taskId: "task_1",
            provider: "cursor",
            status: "delivered",
            repoFullName: "acme/api",
          },
          proposal: pendingProposal,
        }
      )
    ).toEqual({
      run: expect.objectContaining({
        id: "run_1",
        status: "delivered",
      }),
      proposal: pendingProposal,
    });
    expect(() =>
      parseImplementationReviewResult({
        runId: "run_1",
        status: "changes_requested",
      })
    ).toThrow("Unexpected review response");
  });

  it("does not map a validated coding-agent connection to disconnected", () => {
    const status = parseCodingAgentConnectionStatus(
      {
        connected: false,
        displayName: "Cursor",
        validatedAt: "2026-08-20T00:00:00.000Z",
        lastError: "token retry leftover",
        isDefault: true,
      },
      "cursor"
    );
    expect(status.connected).toBe(true);
    expect(status.lastError).toBeNull();
    expect(status.isDefault).toBe(true);
  });
});
