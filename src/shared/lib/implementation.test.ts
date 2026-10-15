import { describe, expect, it } from "bun:test";
import {
  CODING_AGENT_PROVIDERS,
  type CodingAgentProvider,
  type ImplementationRunStatus,
} from "../types";
import {
  assertCreateImplementationInput,
  assertImplementationPreflightInput,
  assertImplementationReviewInput,
  canCancelImplementation,
  canFollowUpImplementation,
  canReviewImplementationStatus,
  CODING_AGENT_SETUP,
  codingAgentLabel,
  disconnectedCodingAgentStatus,
  formatImplementationReviewMeta,
  implementationElapsedLabel,
  implementationFailureHint,
  implementationListPollInterval,
  implementationPollDelay,
  IMPLEMENTATION_PROMPT_MAX_LENGTH,
  IMPLEMENTATION_REVIEW_POLL_MS,
  implementationSlowMessage,
  implementationStatusLabel,
  isActiveImplementationStatus,
  isCodingAgentProvider,
  isFollowUpProposal,
  isImplementationSlow,
  isProposalAlreadyLaunchedError,
  isProposalNoLongerPendingError,
  isTerminalImplementationStatus,
  joinPreflightErrors,
  mapCodingAgentProviders,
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
  readableProposalError,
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

describe("coding agent providers", () => {
  it("lists Cursor, Tembo, then Devin", () => {
    expect([...CODING_AGENT_PROVIDERS]).toEqual(["cursor", "tembo", "devin"]);
    expect(CODING_AGENT_PROVIDERS.map(codingAgentLabel)).toEqual([
      "Cursor",
      "Tembo",
      "Devin",
    ]);
  });

  it("recognizes only known providers", () => {
    for (const provider of CODING_AGENT_PROVIDERS) {
      expect(isCodingAgentProvider(provider)).toBe(true);
    }
    expect(isCodingAgentProvider("Devin")).toBe(false);
    expect(isCodingAgentProvider("other")).toBe(false);
    expect(isCodingAgentProvider(null)).toBe(false);
  });

  it("doesn't label an unknown provider as Cursor", () => {
    expect(codingAgentLabel("other" as CodingAgentProvider)).toBe("other");
  });

  it("has setup copy for every provider", () => {
    for (const provider of CODING_AGENT_PROVIDERS) {
      expect(CODING_AGENT_SETUP[provider].keyUrl).toStartWith("https://");
      expect(CODING_AGENT_SETUP[provider].keySteps.length).toBeGreaterThan(0);
    }
    expect(CODING_AGENT_SETUP.devin.keyUrl).toBe(
      "https://app.devin.ai/settings"
    );
    expect(CODING_AGENT_SETUP.devin.accessUrl).toBe(
      "https://app.devin.ai/settings/connections/github"
    );
  });

  it("maps a value per provider", () => {
    expect(mapCodingAgentProviders((provider) => provider.length)).toEqual({
      cursor: 6,
      tembo: 5,
      devin: 5,
    });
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
        provider: "devin",
      }).provider
    ).toBe("devin");
    expect(() =>
      assertCreateImplementationInput({
        taskId: "task_1",
        repo: "acme/api",
        provider: "other",
      })
    ).toThrow("Choose a coding agent.");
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

  it("trims follow-up instructions, drops empty ones, and caps the length", () => {
    const base = {
      taskId: "task_1",
      repo: "acme/api",
      provider: "cursor",
      followUp: true,
      runId: "run_1",
    };
    expect(
      assertCreateImplementationInput({ ...base, prompt: "  Rename the flag  " })
        .prompt
    ).toBe("Rename the flag");
    expect(
      "prompt" in assertCreateImplementationInput({ ...base, prompt: "   " })
    ).toBe(false);
    expect(
      "prompt" in assertCreateImplementationInput({ ...base, prompt: 42 })
    ).toBe(false);
    expect(
      assertCreateImplementationInput({
        ...base,
        prompt: "x".repeat(IMPLEMENTATION_PROMPT_MAX_LENGTH + 50),
      }).prompt
    ).toHaveLength(IMPLEMENTATION_PROMPT_MAX_LENGTH);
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
    expect(canReviewImplementationStatus("changes_requested")).toBe(true);
    expect(canReviewImplementationStatus("delivered")).toBe(false);
    expect(canReviewImplementationStatus("running")).toBe(false);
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

  it("trusts the gateway's connected flag and keeps lastError when not connected", () => {
    const rejected = parseCodingAgentConnectionStatus(
      {
        connected: false,
        displayName: "Cursor",
        validatedAt: "2026-08-20T00:00:00.000Z",
        lastError:
          "Cursor rejected this API key (401). Replace it in Integrations.",
        isDefault: true,
      },
      "cursor"
    );
    expect(rejected.connected).toBe(false);
    expect(rejected.lastError).toBe(
      "Cursor rejected this API key (401). Replace it in Integrations."
    );
    expect(rejected.isDefault).toBe(true);

    const healthy = parseCodingAgentConnectionStatus(
      { connected: true, lastError: "old failure", validatedAt: null },
      "tembo"
    );
    expect(healthy.connected).toBe(true);
    expect(healthy.lastError).toBeNull();
  });

  it("falls back to validatedAt only when connected isn't a boolean", () => {
    expect(
      parseCodingAgentConnectionStatus(
        { validatedAt: "2026-08-20T00:00:00.000Z" },
        "cursor"
      ).connected
    ).toBe(true);
    expect(parseCodingAgentConnectionStatus({}, "cursor").connected).toBe(
      false
    );
  });

  it("reads an optional note and follow-up flag on a proposal", () => {
    expect(parseImplementationProposal(pendingProposal)).toEqual(
      pendingProposal
    );
    const parsed = parseImplementationProposal({
      ...pendingProposal,
      followUp: true,
      note: "  Keep the old endpoint  ",
    });
    expect(parsed.followUp).toBe(true);
    expect(parsed.note).toBe("Keep the old endpoint");
  });

  it("labels a proposal as a follow-up from its flag, note, or the run under review", () => {
    expect(isFollowUpProposal({ followUp: false }, { status: "in_review" })).toBe(
      false
    );
    expect(isFollowUpProposal({ followUp: true }, null)).toBe(true);
    expect(isFollowUpProposal({ note: "Fix tests" }, null)).toBe(true);
    expect(isFollowUpProposal({}, { status: "changes_requested" })).toBe(true);
    expect(isFollowUpProposal({}, { status: "in_review" })).toBe(true);
    expect(isFollowUpProposal({}, { status: "failed" })).toBe(false);
    expect(isFollowUpProposal({}, null)).toBe(false);
  });

  it("recognises and rewrites proposals that are no longer pending", () => {
    const executed =
      "Proposal 3f1c2a4e-1111-2222-3333-444455556666 is already executed";
    expect(isProposalNoLongerPendingError(executed)).toBe(true);
    expect(isProposalAlreadyLaunchedError(executed)).toBe(true);
    expect(readableProposalError(executed)).not.toContain("3f1c2a4e");
    expect(
      isProposalNoLongerPendingError("Proposal abc is already rejected")
    ).toBe(true);
    expect(isProposalAlreadyLaunchedError("Proposal abc is already rejected")).toBe(
      false
    );
    expect(readableProposalError("Proposal abc is already rejected")).toBe(
      "This was already dismissed."
    );
    expect(
      isProposalNoLongerPendingError(
        "This implementation has already been accepted"
      )
    ).toBe(true);
    expect(isProposalNoLongerPendingError("Cursor isn't connected.")).toBe(
      false
    );
    expect(readableProposalError("Cursor isn't connected.")).toBe(
      "Cursor isn't connected."
    );
  });
});

describe("implementation run progress", () => {
  const minute = 60_000;
  const start = Date.parse("2026-01-01T00:00:00.000Z");
  const at = (offsetMinutes: number) =>
    new Date(start + offsetMinutes * minute).toISOString();

  it("only lets a working agent with a vendor run be stopped", () => {
    const run = { id: "run_1", externalRunId: "ext_1" };
    expect(canCancelImplementation({ ...run, status: "queued" })).toBe(true);
    expect(canCancelImplementation({ ...run, status: "running" })).toBe(true);
    expect(canCancelImplementation({ ...run, status: "awaiting_pr" })).toBe(
      false
    );
    expect(
      canCancelImplementation({ ...run, status: "running", externalRunId: null })
    ).toBe(false);
    expect(
      canCancelImplementation({
        id: "pending:task_1",
        externalRunId: "ext_1",
        status: "queued",
      })
    ).toBe(false);
  });

  it("labels each review step distinctly", () => {
    expect(implementationStatusLabel("awaiting_pr")).toBe(
      "Opening pull request"
    );
    expect(implementationStatusLabel("pr_ready")).toBe("Pull request opened");
    expect(implementationStatusLabel("in_review")).toBe(
      "Ready for your review"
    );
    expect(implementationStatusLabel("cancelled")).toBe("Stopped");
  });

  it("reports elapsed time from createdAt", () => {
    const run = { createdAt: at(0) };
    expect(implementationElapsedLabel(run, start + 20_000)).toBe(
      "Started just now"
    );
    expect(implementationElapsedLabel(run, start + 4 * minute)).toBe(
      "Started 4 min ago"
    );
    expect(implementationElapsedLabel(run, start + 125 * minute)).toBe(
      "Started 2 h 5 min ago"
    );
    expect(implementationElapsedLabel({ createdAt: "" }, start)).toBeNull();
  });

  it("flags a slow step from updatedAt, per status", () => {
    const run = { createdAt: at(0), updatedAt: at(10) };
    expect(
      isImplementationSlow({ ...run, status: "queued" }, start + 12 * minute)
    ).toBe(false);
    expect(
      isImplementationSlow({ ...run, status: "queued" }, start + 13 * minute)
    ).toBe(true);
    expect(
      isImplementationSlow({ ...run, status: "running" }, start + 34 * minute)
    ).toBe(false);
    expect(
      isImplementationSlow({ ...run, status: "running" }, start + 35 * minute)
    ).toBe(true);
    expect(
      isImplementationSlow(
        { ...run, status: "awaiting_pr" },
        start + 15 * minute
      )
    ).toBe(true);
    expect(
      isImplementationSlow({ ...run, status: "pr_ready" }, start + 999 * minute)
    ).toBe(false);
    expect(
      implementationSlowMessage({ provider: "tembo", status: "awaiting_pr" })
    ).toBe(
      "Tembo finished but hasn't opened the pull request yet. If none appears, this run is marked failed with the agent's explanation."
    );
  });

  it("polls active runs by age, runs under review slowly, and finished runs never", () => {
    const run = (status: ImplementationRunStatus, id = "run_1") => ({
      id,
      status,
      createdAt: at(0),
    });
    expect(implementationListPollInterval(null, start)).toBe(false);
    expect(implementationListPollInterval(run("running"), start + minute)).toBe(
      4_000
    );
    expect(
      implementationListPollInterval(run("queued", "pending:task_1"), start)
    ).toBe(2_500);
    for (const status of ["pr_ready", "in_review", "changes_requested"] as const) {
      expect(implementationListPollInterval(run(status), start)).toBe(
        IMPLEMENTATION_REVIEW_POLL_MS
      );
    }
    for (const status of ["delivered", "failed", "cancelled"] as const) {
      expect(implementationListPollInterval(run(status), start)).toBe(false);
    }
  });

  it("backs off polling as the run ages", () => {
    const run = { id: "run_1", createdAt: at(0) };
    expect(implementationPollDelay(run, start + minute)).toBe(4_000);
    expect(implementationPollDelay(run, start + 5 * minute)).toBe(10_000);
    expect(implementationPollDelay(run, start + 20 * minute)).toBe(30_000);
    expect(
      implementationPollDelay({ id: "pending:task_1", createdAt: at(0) }, start)
    ).toBe(2_500);
    expect(
      implementationPollDelay(
        { id: "pending:task_1", createdAt: at(0) },
        start + 20 * minute
      )
    ).toBe(30_000);
  });

  it("maps common vendor failures to a next step", () => {
    const failed = (provider: CodingAgentProvider, error: string) =>
      implementationFailureHint({ provider, status: "failed", error })?.action;
    expect(
      failed(
        "cursor",
        "The SCM integration does not have access to repository acme/api to verify branch existence."
      )
    ).toBe("agent");
    expect(
      failed(
        "tembo",
        "Tembo does not have access to acme/api. Enable the repository in Tembo, then try again."
      )
    ).toBe("agent");
    expect(failed("cursor", "Cursor rejected this API key (401)")).toBe(
      "integrations"
    );
    expect(
      failed("cursor", "No cursor connection for this organization")
    ).toBe("integrations");
    expect(
      failed(
        "cursor",
        "The coding agent finished without opening a pull request. It said: done"
      )
    ).toBe("retry");
    expect(failed("cursor", "The Cursor run expired before it finished.")).toBe(
      "retry"
    );
    expect(failed("cursor", "Something else broke")).toBeUndefined();
  });

  it("maps Devin failures to a next step", () => {
    const hint = (error: string) =>
      implementationFailureHint({ provider: "devin", status: "failed", error });
    expect(
      hint(
        "Devin does not have access to acme/api. Add the repository to Devin's GitHub connection, then try again."
      )
    ).toEqual({
      message:
        "Add this repository to Devin's GitHub connection, then try again.",
      action: "agent",
    });
    for (const reason of [
      "out of credits",
      "payment declined",
      "usage limit reached",
      "contract expired",
    ]) {
      expect(hint(`Devin stopped: ${reason}`)).toEqual({
        message:
          "Check your Devin plan, credits, and usage limits, then try again.",
        action: "retry",
      });
    }
    expect(hint("The Devin session failed.")?.action).toBe("retry");
    expect(hint("No devin connection for this organization")).toEqual({
      message: "The Devin API key no longer works. Replace it in Settings.",
      action: "integrations",
    });
    expect(hint("Devin rejected this API key (401)")?.action).toBe(
      "integrations"
    );
    expect(hint("Devin rejected this API key (403)")?.action).toBe(
      "integrations"
    );
    expect(
      hint(
        "This Devin key isn't tied to an organization. Use a service-user key."
      )?.action
    ).toBe("integrations");
    expect(
      implementationFailureHint({
        provider: "cursor",
        status: "running",
        error: "Cursor rejected this API key (401)",
      })
    ).toBeNull();
  });
});
