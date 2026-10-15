import { describe, expect, it } from "bun:test";
import {
  assertUpsertRepoBindingInput,
  isValidRepoBindingScope,
  parseRepoBinding,
  parseRepoBindings,
} from "./repo-binding";

const orgBinding = {
  id: "bind_1",
  organizationId: "org_1",
  repoFullName: "acme/api",
  baseBranch: "develop",
  preferredProvider: "cursor",
  linearTeamId: null,
  jiraProjectId: null,
  folderId: null,
} as const;

describe("repo binding parsers", () => {
  it("accepts org-wide or exactly one scope id", () => {
    expect(
      isValidRepoBindingScope({
        linearTeamId: null,
        jiraProjectId: null,
        folderId: null,
      })
    ).toBe(true);
    expect(
      isValidRepoBindingScope({
        linearTeamId: "team_1",
        jiraProjectId: null,
        folderId: null,
      })
    ).toBe(true);
    expect(
      isValidRepoBindingScope({
        linearTeamId: "team_1",
        jiraProjectId: "proj_1",
        folderId: null,
      })
    ).toBe(false);
  });

  it("reads a binding and skips invalid rows", () => {
    expect(parseRepoBinding(orgBinding)).toEqual({ ...orgBinding });
    expect(
      parseRepoBinding({
        ...orgBinding,
        preferredProvider: null,
      })?.preferredProvider
    ).toBeNull();
    expect(
      parseRepoBinding({
        ...orgBinding,
        repoFullName: "api",
      })
    ).toBeNull();
    expect(
      parseRepoBindings({
        items: [
          orgBinding,
          { ...orgBinding, id: "bind_2", linearTeamId: "team_1" },
          { ...orgBinding, id: "bad", linearTeamId: "t", jiraProjectId: "j" },
        ],
      })
    ).toEqual([
      { ...orgBinding },
      {
        ...orgBinding,
        id: "bind_2",
        linearTeamId: "team_1",
      },
    ]);
  });

  it("requires owner/name, a branch, and a single scope on upsert", () => {
    expect(
      assertUpsertRepoBindingInput({
        repoFullName: "acme/api",
        baseBranch: "main",
        preferredProvider: "tembo",
        linearTeamId: null,
        jiraProjectId: null,
        folderId: null,
      })
    ).toEqual({
      repoFullName: "acme/api",
      baseBranch: "main",
      preferredProvider: "tembo",
      linearTeamId: null,
      jiraProjectId: null,
      folderId: null,
    });
    expect(
      assertUpsertRepoBindingInput({
        repoFullName: "acme/api",
        baseBranch: "main",
        preferredProvider: "devin",
      }).preferredProvider
    ).toBe("devin");
    expect(() =>
      assertUpsertRepoBindingInput({
        repoFullName: "acme/api",
        baseBranch: "main",
        preferredProvider: "other",
      })
    ).toThrow("Choose a coding agent.");
    expect(() =>
      assertUpsertRepoBindingInput({
        repoFullName: "api",
        baseBranch: "main",
        preferredProvider: null,
        linearTeamId: null,
        jiraProjectId: null,
        folderId: null,
      })
    ).toThrow("Use owner/name.");
    expect(() =>
      assertUpsertRepoBindingInput({
        repoFullName: "acme/api",
        baseBranch: "main",
        preferredProvider: "cursor",
        linearTeamId: "team_1",
        jiraProjectId: "proj_1",
        folderId: null,
      })
    ).toThrow("Choose organization, a Linear team, or a Jira project.");
  });
});
