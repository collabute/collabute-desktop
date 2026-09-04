import { describe, expect, it } from "bun:test";
import type {
  GranolaConnectionStatus,
  GranolaImportJob,
  GranolaImportPreview,
} from "@shared/types";
import {
  formatGranolaJobDetail,
  formatGranolaJobHeadline,
  formatGranolaPreviewCount,
  formatGranolaPreviewRange,
  formatGranolaTileSubtitle,
  granolaJobPercent,
  granolaJobPollIntervalMs,
  isGranolaJobResumable,
  resolveGranolaDialogStep,
  validateGranolaCsvFile,
} from "./granola-import-state";

const job = (overrides: Partial<GranolaImportJob> = {}): GranolaImportJob => ({
  id: "job_1",
  source: "api",
  status: "running",
  total: 247,
  imported: 100,
  skipped: 40,
  failed: 2,
  error: null,
  startedAt: "2026-09-01T00:00:00Z",
  completedAt: null,
  failures: [],
  ...overrides,
});

const status = (
  overrides: Partial<GranolaConnectionStatus> = {}
): GranolaConnectionStatus => ({
  connected: true,
  keyLastFour: "abcd",
  validatedAt: "2026-09-01T00:00:00Z",
  lastError: null,
  latestJob: null,
  ...overrides,
});

const preview: GranolaImportPreview = {
  jobId: "job_1",
  source: "api",
  noteCount: 247,
  noteCountIsPartial: false,
  earliestNoteAt: "2025-11-03T10:00:00Z",
  latestNoteAt: "2026-08-30T10:00:00Z",
  folders: ["Product", "Finance"],
};

describe("resolveGranolaDialogStep", () => {
  it("starts on connect until a key is stored", () => {
    expect(
      resolveGranolaDialogStep({
        status: undefined,
        preview: null,
        activeJobId: null,
      })
    ).toBe("connect");
    expect(
      resolveGranolaDialogStep({
        status: status({ connected: false }),
        preview: null,
        activeJobId: null,
      })
    ).toBe("connect");
  });

  it("shows ready once connected, preview after a draft exists, progress once started", () => {
    expect(
      resolveGranolaDialogStep({
        status: status(),
        preview: null,
        activeJobId: null,
      })
    ).toBe("ready");
    expect(
      resolveGranolaDialogStep({ status: status(), preview, activeJobId: null })
    ).toBe("preview");
    expect(
      resolveGranolaDialogStep({
        status: status(),
        preview,
        activeJobId: "job_1",
      })
    ).toBe("progress");
  });

  it("lets a CSV preview proceed without a stored key", () => {
    expect(
      resolveGranolaDialogStep({
        status: status({ connected: false }),
        preview: { ...preview, source: "csv" },
        activeJobId: null,
      })
    ).toBe("preview");
  });
});

describe("isGranolaJobResumable", () => {
  it("allows failed and queued jobs, not live or finished ones", () => {
    expect(isGranolaJobResumable(job({ status: "failed" }))).toBe(true);
    expect(isGranolaJobResumable(job({ status: "queued" }))).toBe(true);
    expect(isGranolaJobResumable(job({ status: "running" }))).toBe(false);
    expect(isGranolaJobResumable(job({ status: "completed" }))).toBe(false);
    expect(isGranolaJobResumable(job({ status: "draft" }))).toBe(false);
  });
});

describe("polling", () => {
  it("polls while queued or running and stops on terminal states", () => {
    expect(granolaJobPollIntervalMs(undefined)).toBe(2000);
    expect(granolaJobPollIntervalMs(job({ status: "queued" }))).toBe(2000);
    expect(granolaJobPollIntervalMs(job({ status: "running" }))).toBe(2000);
    expect(granolaJobPollIntervalMs(job({ status: "completed" }))).toBe(false);
    expect(granolaJobPollIntervalMs(job({ status: "failed" }))).toBe(false);
  });
});

describe("progress copy", () => {
  it("reports processed / total while running", () => {
    expect(formatGranolaJobHeadline(job())).toBe("Importing 142 / 247");
    expect(granolaJobPercent(job())).toBe(57);
    expect(formatGranolaJobDetail(job())).toBe("40 unchanged · 2 failed");
  });

  it("handles the collect phase before totals are known", () => {
    expect(
      formatGranolaJobHeadline(
        job({ total: 0, imported: 0, skipped: 0, failed: 0 })
      )
    ).toBe("Reading your Granola notes…");
    expect(granolaJobPercent(job({ total: 0 }))).toBe(0);
  });

  it("summarizes completed and failed jobs", () => {
    expect(
      formatGranolaJobHeadline(job({ status: "completed", imported: 1 }))
    ).toBe("Imported 1 note");
    expect(granolaJobPercent(job({ status: "completed" }))).toBe(100);
    expect(
      formatGranolaJobHeadline(
        job({ status: "completed", imported: 0, skipped: 5, failed: 0 })
      )
    ).toBe("Nothing new to import");
    expect(
      formatGranolaJobDetail(
        job({
          status: "failed",
          error: "Import stopped after repeated errors.",
          skipped: 0,
        })
      )
    ).toBe("Import stopped after repeated errors. 2 failed.");
  });
});

describe("tile subtitle", () => {
  it("is empty when disconnected", () => {
    expect(formatGranolaTileSubtitle(undefined)).toBeUndefined();
    expect(
      formatGranolaTileSubtitle(status({ connected: false }))
    ).toBeUndefined();
  });

  it("prefers live import state, then the last result, then the key", () => {
    expect(formatGranolaTileSubtitle(status({ latestJob: job() }))).toBe(
      "Importing…"
    );
    expect(
      formatGranolaTileSubtitle(
        status({ latestJob: job({ status: "completed", imported: 12 }) })
      )
    ).toBe("12 notes imported");
    expect(formatGranolaTileSubtitle(status())).toBe("Key …abcd");
  });
});

describe("preview copy", () => {
  it("marks partial counts with a plus and formats the date range", () => {
    expect(formatGranolaPreviewCount(preview)).toBe("247 notes");
    expect(
      formatGranolaPreviewCount({ ...preview, noteCountIsPartial: true })
    ).toBe("247+ notes");
    expect(formatGranolaPreviewRange(preview)).toBe("Nov 2025 – Aug 2026");
    expect(
      formatGranolaPreviewRange({
        ...preview,
        earliestNoteAt: null,
        latestNoteAt: null,
      })
    ).toBeNull();
    expect(
      formatGranolaPreviewRange({
        ...preview,
        earliestNoteAt: preview.latestNoteAt,
      })
    ).toBe("Aug 2026");
  });
});

describe("validateGranolaCsvFile", () => {
  it("accepts a normal export and rejects wrong type, empty, or oversized files", () => {
    expect(
      validateGranolaCsvFile({ name: "granola-export.CSV", size: 1024 })
    ).toBeNull();
    expect(validateGranolaCsvFile({ name: "notes.json", size: 1024 })).toMatch(
      /\.csv/
    );
    expect(validateGranolaCsvFile({ name: "notes.csv", size: 0 })).toMatch(
      /empty/
    );
    expect(
      validateGranolaCsvFile({ name: "notes.csv", size: 51 * 1024 * 1024 })
    ).toMatch(/50 MB/);
  });
});
