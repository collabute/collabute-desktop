import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MeetingNotesStore,
  createEmptyMeetingNotes,
  normalizeStoredRecord,
  toLocalOnlyMeetingNotes,
} from "./meeting-notes-store";
import { isNotesDirty } from "./meeting-notes-sync";

const tempDirs: string[] = [];

function tempStoragePath(): string {
  const dir = mkdtempSync(join(tmpdir(), "meeting-notes-store-"));
  tempDirs.push(dir);
  return join(dir, "meeting-notes.json");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("meeting-notes-store", () => {
  it("marks note as local_only when remote notes endpoint is unsupported", () => {
    const local = {
      ...createEmptyMeetingNotes("meeting-1"),
      content: "local",
    };

    const fallback = toLocalOnlyMeetingNotes(local);

    expect(fallback.syncState).toBe("local_only");
    expect(fallback.remoteSupported).toBe(false);
    expect(fallback.content).toBe("local");
  });

  it("reads old records without the sync fields as never synced", () => {
    const record = normalizeStoredRecord({
      content: "typed before the backend had notes",
      updatedAt: "2026-03-05T10:00:00.000Z",
      lastSyncedAt: null,
      remoteSupported: false,
    });

    expect(record).toEqual({
      content: "typed before the backend had notes",
      updatedAt: "2026-03-05T10:00:00.000Z",
      lastSyncedAt: null,
      remoteSupported: false,
      remoteUpdatedAt: null,
      lastSyncedContent: null,
    });
    // Unsynced text: merged with the server copy, never replaced by it.
    expect(isNotesDirty(record!)).toBe(true);
  });

  it("treats an old record with empty content as clean", () => {
    const record = normalizeStoredRecord({ content: "" });
    expect(record?.lastSyncedContent).toBeNull();
    expect(isNotesDirty(record!)).toBe(false);
  });

  it("migrates an old storage file and keeps sync fields across saves", async () => {
    const path = tempStoragePath();
    writeFileSync(
      path,
      JSON.stringify({
        version: 1,
        notes: {
          "meeting-1": {
            content: "old notes",
            updatedAt: "2026-03-05T10:00:00.000Z",
            lastSyncedAt: "2026-03-05T10:00:01.000Z",
            remoteSupported: true,
          },
          broken: "not a record",
        },
      })
    );

    const store = new MeetingNotesStore(path);
    const record = await store.getRecord("meeting-1");
    expect(record?.content).toBe("old notes");
    expect(record?.remoteUpdatedAt).toBeNull();
    expect(record?.lastSyncedContent).toBeNull();
    expect(await store.getRecord("broken")).toBeNull();

    await store.save("meeting-1", {
      content: "synced",
      updatedAt: "2026-03-05T11:00:00.000Z",
      remoteUpdatedAt: "2026-03-05T11:00:00.123Z",
      lastSyncedContent: "synced",
    });
    // A later local edit leaves the sync fields alone.
    await store.save("meeting-1", {
      content: "synced + local edit",
      updatedAt: "2026-03-05T11:05:00.000Z",
    });

    const reloaded = new MeetingNotesStore(path);
    const after = await reloaded.getRecord("meeting-1");
    expect(after?.content).toBe("synced + local edit");
    expect(after?.remoteUpdatedAt).toBe("2026-03-05T11:00:00.123Z");
    expect(after?.lastSyncedContent).toBe("synced");
    expect(isNotesDirty(after!)).toBe(true);
  });

  it("returns the sync error with the saved note", async () => {
    const store = new MeetingNotesStore(tempStoragePath());
    const note = await store.save("meeting-1", {
      content: "x",
      updatedAt: "2026-03-05T11:00:00.000Z",
      syncState: "error",
      syncError: "too_large",
    });
    expect(note.syncState).toBe("error");
    expect(note.syncError).toBe("too_large");
  });
});
