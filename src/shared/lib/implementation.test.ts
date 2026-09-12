import { describe, expect, it } from "bun:test";
import {
  assertCreateImplementationInput,
  disconnectedCodingAgentStatus,
  parseCodingAgentConnectionStatus,
  parseGithubBranchSummaries,
  parseImplementationListResult,
  parseImplementationProposal,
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
