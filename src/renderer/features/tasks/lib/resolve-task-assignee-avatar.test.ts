import { describe, expect, it } from "bun:test";
import type { ExternalTask, TeamMember } from "@shared/types";
import {
  enrichTaskAssigneeAvatar,
  resolveTaskAssigneeAvatarUrl,
} from "./resolve-task-assignee-avatar";

const baseTask: ExternalTask = {
  id: "task-1",
  providerType: "COLLABUTE",
  externalId: "ext-1",
  externalKey: "COL-1",
  externalUrl: "collabute://tasks/ext-1",
  title: "Test task",
  description: null,
  status: "TODO",
  priority: "MEDIUM",
  assigneeUserId: "user-1",
  assigneeExternalId: "user-1",
  assigneeName: "Behrooz Evans",
  assigneeAvatarUrl: null,
  dueDate: null,
  projectId: null,
  projectName: null,
  lastSyncedAt: "2026-08-05T00:00:00.000Z",
  createdAt: "2026-08-05T00:00:00.000Z",
};

const members: TeamMember[] = [
  {
    id: "member-1",
    userId: "user-1",
    name: "Behrooz Evans",
    email: "behrooz@example.com",
    role: "owner",
    jobTitle: null,
    image: "https://example.com/avatar.png",
    joinedAt: "2026-01-01T00:00:00.000Z",
  },
];

describe("resolveTaskAssigneeAvatarUrl", () => {
  it("falls back to org member image for native tasks with missing cached avatar", () => {
    const memberImageByUserId = new Map([
      ["user-1", "https://example.com/avatar.png"],
    ]);

    expect(
      resolveTaskAssigneeAvatarUrl(baseTask, memberImageByUserId)
    ).toBe("https://example.com/avatar.png");
  });

  it("prefers cached task avatar when present", () => {
    const memberImageByUserId = new Map([
      ["user-1", "https://example.com/avatar.png"],
    ]);

    expect(
      resolveTaskAssigneeAvatarUrl(
        {
          ...baseTask,
          assigneeAvatarUrl: "https://example.com/cached.png",
        },
        memberImageByUserId
      )
    ).toBe("https://example.com/cached.png");
  });

  it("ignores broken WorkOS CDN roots", () => {
    const memberImageByUserId = new Map([
      ["user-1", "https://workoscdn.com/"],
    ]);

    expect(
      resolveTaskAssigneeAvatarUrl(baseTask, memberImageByUserId)
    ).toBeNull();
  });
});

describe("enrichTaskAssigneeAvatar", () => {
  it("returns the same object when no avatar can be resolved", () => {
    const enriched = enrichTaskAssigneeAvatar(baseTask, new Map());
    expect(enriched).toBe(baseTask);
  });

  it("returns a new task object when avatar is resolved", () => {
    const enriched = enrichTaskAssigneeAvatar(
      baseTask,
      new Map([["user-1", "https://example.com/avatar.png"]])
    );

    expect(enriched).not.toBe(baseTask);
    expect(enriched.assigneeAvatarUrl).toBe("https://example.com/avatar.png");
  });
});
