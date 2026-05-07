import { describe, expect, it } from "bun:test";
import type { ExternalTask } from "../../../shared/types";
import {
  UNASSIGNED_FILTER_VALUE,
  applyTaskFiltersAndSort,
  buildTaskAssigneeOptions,
  isCreatedTodayLocal,
} from "./tasks-listing";

function createTask(overrides: Partial<ExternalTask> = {}): ExternalTask {
  return {
    id: "task-1",
    providerType: "LINEAR",
    externalId: "ext-1",
    externalKey: "COL-1",
    externalUrl: "https://linear.app/collabute/issue/COL-1",
    title: "Task",
    description: null,
    status: "TODO",
    priority: "MEDIUM",
    assigneeUserId: null,
    assigneeExternalId: null,
    assigneeName: null,
    assigneeAvatarUrl: null,
    dueDate: null,
    lastSyncedAt: "2026-02-25T11:00:00.000Z",
    createdAt: "2026-02-25T10:00:00.000Z",
    ...overrides,
  };
}

describe("tasks-listing", () => {
  it("detects local same-day createdAt values", () => {
    const now = new Date("2026-02-25T19:30:00.000Z");
    expect(isCreatedTodayLocal("2026-02-25T01:00:00.000Z", now)).toBe(true);
    expect(isCreatedTodayLocal("2026-02-24T23:59:59.000Z", now)).toBe(false);
    expect(isCreatedTodayLocal("invalid-date", now)).toBe(false);
  });

  it("sorts tasks newest first then title for ties", () => {
    const tasks = [
      createTask({
        id: "a",
        title: "Zeta",
        createdAt: "2026-02-25T10:00:00.000Z",
      }),
      createTask({
        id: "b",
        title: "Alpha",
        createdAt: "2026-02-25T10:00:00.000Z",
      }),
      createTask({
        id: "c",
        title: "Older",
        createdAt: "2026-02-24T10:00:00.000Z",
      }),
    ];

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "newest",
      todayOnly: false,
      searchQuery: "",
      filters: { priorities: [], assignees: [] },
    });

    expect(result.map((task) => task.id)).toEqual(["b", "a", "c"]);
  });

  it("sorts tasks oldest first", () => {
    const tasks = [
      createTask({ id: "new", createdAt: "2026-02-25T10:00:00.000Z" }),
      createTask({ id: "old", createdAt: "2026-02-22T10:00:00.000Z" }),
    ];

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "oldest",
      todayOnly: false,
      searchQuery: "",
      filters: { priorities: [], assignees: [] },
    });

    expect(result.map((task) => task.id)).toEqual(["old", "new"]);
  });

  it("filters tasks created today", () => {
    const tasks = [
      createTask({ id: "today", createdAt: "2026-02-25T03:00:00.000Z" }),
      createTask({ id: "old", createdAt: "2026-02-24T23:00:00.000Z" }),
    ];

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "newest",
      todayOnly: true,
      searchQuery: "",
      filters: { priorities: [], assignees: [] },
      now: new Date("2026-02-25T18:00:00.000Z"),
    });

    expect(result.map((task) => task.id)).toEqual(["today"]);
  });

  it("filters tasks by multiple priorities (OR semantics)", () => {
    const tasks = [
      createTask({ id: "high", priority: "HIGH" }),
      createTask({ id: "low", priority: "LOW" }),
      createTask({ id: "medium", priority: "MEDIUM" }),
    ];

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "newest",
      todayOnly: false,
      searchQuery: "",
      filters: { priorities: ["HIGH", "LOW"], assignees: [] },
    });

    expect(result.map((task) => task.id)).toEqual(["high", "low"]);
  });

  it("filters tasks by assignee including unassigned", () => {
    const tasks = [
      createTask({
        id: "alice",
        assigneeExternalId: "user_1",
        assigneeName: "Alice",
      }),
      createTask({
        id: "none",
        assigneeExternalId: null,
        assigneeName: null,
      }),
    ];

    const options = buildTaskAssigneeOptions(tasks);
    expect(
      options.some((option) => option.value === UNASSIGNED_FILTER_VALUE)
    ).toBe(true);

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "newest",
      todayOnly: false,
      searchQuery: "",
      filters: {
        priorities: [],
        assignees: [UNASSIGNED_FILTER_VALUE],
      },
    });

    expect(result.map((task) => task.id)).toEqual(["none"]);
  });

  it("combines today, priority and assignee filters with AND semantics", () => {
    const tasks = [
      createTask({
        id: "match",
        createdAt: "2026-02-25T10:00:00.000Z",
        priority: "HIGH",
        assigneeExternalId: "user_1",
        assigneeName: "Alice",
      }),
      createTask({
        id: "wrong-priority",
        createdAt: "2026-02-25T10:00:00.000Z",
        priority: "LOW",
        assigneeExternalId: "user_1",
        assigneeName: "Alice",
      }),
      createTask({
        id: "wrong-day",
        createdAt: "2026-02-24T10:00:00.000Z",
        priority: "HIGH",
        assigneeExternalId: "user_1",
        assigneeName: "Alice",
      }),
    ];

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "newest",
      todayOnly: true,
      searchQuery: "",
      filters: {
        priorities: ["HIGH"],
        assignees: ["external:user_1"],
      },
      now: new Date("2026-02-25T12:00:00.000Z"),
    });

    expect(result.map((task) => task.id)).toEqual(["match"]);
  });

  it("keeps invalid createdAt entries and places them last when date sorting", () => {
    const tasks = [
      createTask({ id: "valid", createdAt: "2026-02-25T10:00:00.000Z" }),
      createTask({ id: "invalid", createdAt: "not-a-date" }),
    ];

    const result = applyTaskFiltersAndSort(tasks, {
      sort: "newest",
      todayOnly: false,
      searchQuery: "",
      filters: { priorities: [], assignees: [] },
    });

    expect(result.map((task) => task.id)).toEqual(["valid", "invalid"]);
  });

});
