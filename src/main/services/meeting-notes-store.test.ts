import { describe, expect, it } from "bun:test";
import {
  createEmptyMeetingNotes,
  mergeMeetingNotesByUpdatedAt,
  toLocalOnlyMeetingNotes,
} from "./meeting-notes-store";

function createNote(
  overrides: {
    meetingId?: string;
    content?: string;
    updatedAt?: string;
  } = {}
) {
  return {
    ...createEmptyMeetingNotes(overrides.meetingId ?? "meeting-1"),
    content: overrides.content ?? "",
    updatedAt: overrides.updatedAt ?? "2026-03-05T10:00:00.000Z",
  };
}

describe("meeting-notes-store merge rules", () => {
  it("keeps local note when local updatedAt is newer", () => {
    const local = createNote({
      content: "local",
      updatedAt: "2026-03-05T10:00:01.000Z",
    });
    const remote = createNote({
      content: "remote",
      updatedAt: "2026-03-05T10:00:00.000Z",
    });

    const merged = mergeMeetingNotesByUpdatedAt(local, remote);

    expect(merged.content).toBe("local");
    expect(merged.updatedAt).toBe("2026-03-05T10:00:01.000Z");
  });

  it("uses remote note when remote updatedAt is newer", () => {
    const local = createNote({
      content: "local",
      updatedAt: "2026-03-05T10:00:00.000Z",
    });
    const remote = createNote({
      content: "remote",
      updatedAt: "2026-03-05T10:00:01.000Z",
    });

    const merged = mergeMeetingNotesByUpdatedAt(local, remote);

    expect(merged.content).toBe("remote");
    expect(merged.updatedAt).toBe("2026-03-05T10:00:01.000Z");
  });

  it("keeps local note when timestamps are equal", () => {
    const local = createNote({
      content: "local",
      updatedAt: "2026-03-05T10:00:00.000Z",
    });
    const remote = createNote({
      content: "remote",
      updatedAt: "2026-03-05T10:00:00.000Z",
    });

    const merged = mergeMeetingNotesByUpdatedAt(local, remote);

    expect(merged.content).toBe("local");
  });

  it("marks note as local_only when remote notes endpoint is unsupported", () => {
    const local = createNote({
      content: "local",
      updatedAt: "2026-03-05T10:00:00.000Z",
    });

    const fallback = toLocalOnlyMeetingNotes(local);

    expect(fallback.syncState).toBe("local_only");
    expect(fallback.remoteSupported).toBe(false);
    expect(fallback.content).toBe("local");
  });
});
