import { describe, expect, it } from "bun:test";
import {
  EXTERNAL_TASK_PAGE_SIZE,
  EXTERNAL_TASK_STALE_MS,
  formatLastSyncedLabel,
  getExternalTasksNextPageParam,
  isExternalTaskSyncStale,
  externalTaskSyncButtonState,
} from "./external-task-sync-utils";
import { shouldAutoSyncExternalTasks } from "@renderer/features/tasks/hooks/use-external-task-queries";

describe("isExternalTaskSyncStale", () => {
  const now = Date.parse("2026-05-30T12:00:00.000Z");

  it("returns true when lastSyncedAt is null", () => {
    expect(isExternalTaskSyncStale(null, now)).toBe(true);
  });

  it("returns true when last sync is older than stale threshold", () => {
    const staleAt = new Date(now - EXTERNAL_TASK_STALE_MS - 1).toISOString();
    expect(isExternalTaskSyncStale(staleAt, now)).toBe(true);
  });

  it("returns false when last sync is within stale threshold", () => {
    const freshAt = new Date(now - EXTERNAL_TASK_STALE_MS + 60_000).toISOString();
    expect(isExternalTaskSyncStale(freshAt, now)).toBe(false);
  });
});

describe("formatLastSyncedLabel", () => {
  it("formats recent sync times", () => {
    const now = Date.now();
    expect(formatLastSyncedLabel(new Date(now - 30_000).toISOString())).toBe(
      "Last synced just now"
    );
    expect(formatLastSyncedLabel(new Date(now - 5 * 60_000).toISOString())).toBe(
      "Last synced 5m ago"
    );
  });
});

describe("getExternalTasksNextPageParam", () => {
  const page = (tasks: number, total: number) => ({
    tasks: Array.from({ length: tasks }),
    total,
  });

  it("returns the next offset while full pages remain", () => {
    const lastPage = page(EXTERNAL_TASK_PAGE_SIZE, 250);
    expect(
      getExternalTasksNextPageParam(lastPage, [lastPage], 0)
    ).toBe(EXTERNAL_TASK_PAGE_SIZE);
  });

  it("stops when all tasks have been loaded", () => {
    const firstPage = page(EXTERNAL_TASK_PAGE_SIZE, 200);
    const secondPage = page(EXTERNAL_TASK_PAGE_SIZE, 200);
    expect(
      getExternalTasksNextPageParam(secondPage, [firstPage, secondPage], 100)
    ).toBeUndefined();
  });

  it("stops on a short final page", () => {
    const firstPage = page(EXTERNAL_TASK_PAGE_SIZE, 150);
    const secondPage = page(50, 150);
    expect(
      getExternalTasksNextPageParam(secondPage, [firstPage, secondPage], 100)
    ).toBeUndefined();
  });

  it("stops on empty pages", () => {
    const firstPage = page(EXTERNAL_TASK_PAGE_SIZE, 250);
    const emptyPage = page(0, 250);
    expect(
      getExternalTasksNextPageParam(emptyPage, [firstPage, emptyPage], 100)
    ).toBeUndefined();
  });
});

describe("shouldAutoSyncExternalTasks", () => {
  const now = Date.parse("2026-05-30T12:00:00.000Z");

  it("skips when sync is disabled or in progress", () => {
    expect(
      shouldAutoSyncExternalTasks({
        enabled: false,
        inProgress: false,
        lastSyncedAt: null,
        nowMs: now,
      })
    ).toBe(false);

    expect(
      shouldAutoSyncExternalTasks({
        enabled: true,
        inProgress: true,
        lastSyncedAt: null,
        nowMs: now,
      })
    ).toBe(false);
  });

  it("queues incremental sync when stale or never synced", () => {
    expect(
      shouldAutoSyncExternalTasks({
        enabled: true,
        inProgress: false,
        lastSyncedAt: null,
        nowMs: now,
      })
    ).toBe(true);

    const staleAt = new Date(now - EXTERNAL_TASK_STALE_MS - 1).toISOString();
    expect(
      shouldAutoSyncExternalTasks({
        enabled: true,
        inProgress: false,
        lastSyncedAt: staleAt,
        nowMs: now,
      })
    ).toBe(true);
  });
});

describe("externalTaskSyncButtonState", () => {
  it("is enabled with the idle label when nothing is running", () => {
    expect(
      externalTaskSyncButtonState({
        idleLabel: "Sync now",
        isQueueing: false,
        inProgress: false,
      })
    ).toEqual({ disabled: false, label: "Sync now" });
  });

  it("disables and shows 'Queueing…' while the sync request is in flight", () => {
    expect(
      externalTaskSyncButtonState({
        idleLabel: "Sync now",
        isQueueing: true,
        inProgress: false,
      })
    ).toEqual({ disabled: true, label: "Queueing…" });
  });

  it("disables and shows 'Syncing…' while the backend sync runs", () => {
    expect(
      externalTaskSyncButtonState({
        idleLabel: "Full resync",
        isQueueing: false,
        inProgress: true,
      })
    ).toEqual({ disabled: true, label: "Syncing…" });
  });

  it("prefers 'Queueing…' when both the request and a backend sync overlap", () => {
    expect(
      externalTaskSyncButtonState({
        idleLabel: "Sync now",
        isQueueing: true,
        inProgress: true,
      })
    ).toEqual({ disabled: true, label: "Queueing…" });
  });
});
