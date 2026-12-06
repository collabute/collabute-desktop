import { describe, expect, it } from "bun:test";
import {
  MEETING_NOTES_MAX_BYTES,
  MEETING_NOTES_NEVER_STORED_AT,
  sameServerTimestamp,
} from "../../shared/meeting-notes-merge";
import {
  type NotesFetchResult,
  type NotesPutResult,
  type NotesSyncLocal,
  type NotesSyncTransport,
  type RemoteMeetingNote,
  isNotesDirty,
  parseConflictNote,
  planNotesSync,
  runMeetingNotesSync,
} from "./meeting-notes-sync";

// The agent-created note: updatedAt 2 ms after the epoch.
const AGENT_CREATED_AT = "1970-01-01T00:00:00.002Z";

/**
 * In-memory stand-in for GET/PUT /api/meetings/:id/notes with the server's
 * baseUpdatedAt rule (409 when the stored note is newer than the base).
 */
class FakeNotesServer implements NotesSyncTransport {
  note: RemoteMeetingNote;
  clock = Date.parse("2026-12-06T10:00:00.000Z");
  puts: Array<{ content: string; baseUpdatedAt: string }> = [];
  gets = 0;
  /** Runs before each PUT is applied (simulate another writer). */
  beforePut: ((server: FakeNotesServer) => void) | null = null;
  /** Mimics the global filter that strips the 409 body. */
  conflictBody = true;

  constructor(note: RemoteMeetingNote) {
    this.note = note;
  }

  agentAppend(text: string): void {
    this.note = {
      content: this.note.content ? `${this.note.content}\n\n${text}` : text,
      updatedAt: this.tick(),
    };
  }

  private tick(): string {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  async fetchRemote(): Promise<NotesFetchResult> {
    this.gets += 1;
    return { kind: "ok", note: { ...this.note } };
  }

  async putRemote(
    content: string,
    baseUpdatedAt: string
  ): Promise<NotesPutResult> {
    this.puts.push({ content, baseUpdatedAt });
    this.beforePut?.(this);
    if (Date.parse(this.note.updatedAt) > Date.parse(baseUpdatedAt)) {
      return {
        kind: "conflict",
        note: this.conflictBody ? { ...this.note } : null,
      };
    }
    this.note = { content, updatedAt: this.tick() };
    return { kind: "ok", note: { ...this.note } };
  }
}

function synced(note: RemoteMeetingNote): NotesSyncLocal {
  return {
    content: note.content,
    lastSyncedContent: note.content,
    remoteUpdatedAt: note.updatedAt,
  };
}

describe("runMeetingNotesSync", () => {
  it("stale panel: a save over an agent append gets 409, merges and keeps both", async () => {
    const server = new FakeNotesServer({
      content: "Agenda",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    const panel = synced(server.note);
    server.agentAppend("Follow up with Sam");

    const outcome = await runMeetingNotesSync(
      { ...panel, content: "Agenda\n- budget" },
      server,
      { pushFirst: true }
    );

    expect(outcome.kind).toBe("synced");
    expect(server.note.content).toBe("Agenda\n- budget\n\nFollow up with Sam");
    expect(server.puts).toHaveLength(2);
    expect(server.puts[0].baseUpdatedAt).toBe("2026-12-06T09:00:00.000Z");
    expect(server.gets).toBe(0);
  });

  it("stale panel: falls back to GET when the 409 body has no note", async () => {
    const server = new FakeNotesServer({
      content: "Agenda",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    server.conflictBody = false;
    const panel = synced(server.note);
    server.agentAppend("Follow up with Sam");

    const outcome = await runMeetingNotesSync(
      { ...panel, content: "Agenda\n- budget" },
      server,
      { pushFirst: true }
    );

    expect(outcome.kind).toBe("synced");
    expect(server.gets).toBe(1);
    expect(server.note.content).toBe("Agenda\n- budget\n\nFollow up with Sam");
  });

  it("gives up after one retry and keeps the merged local copy", async () => {
    const server = new FakeNotesServer({
      content: "Agenda",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    const panel = synced(server.note);
    server.beforePut = (s) => s.agentAppend(`append ${s.puts.length}`);

    const outcome = await runMeetingNotesSync(
      { ...panel, content: "Agenda\n- mine" },
      server,
      { pushFirst: true }
    );

    expect(outcome.kind).toBe("failed");
    if (outcome.kind !== "failed") return;
    expect(outcome.reason).toBe("conflict");
    expect(server.puts).toHaveLength(2);
    expect(outcome.local.content).toContain("- mine");
    expect(outcome.local.content).toContain("append 1");
    expect(isNotesDirty(outcome.local)).toBe(true);
  });

  it("never-uploaded local notes plus an agent-created remote keeps both", async () => {
    const server = new FakeNotesServer({
      content: "Agent: ask about pricing",
      updatedAt: AGENT_CREATED_AT,
    });
    // Old record: typed while the backend had no notes routes.
    const local: NotesSyncLocal = {
      content: "My notes from the call",
      lastSyncedContent: null,
      remoteUpdatedAt: null,
    };

    const outcome = await runMeetingNotesSync(local, server, {
      pushFirst: true,
    });

    expect(outcome.kind).toBe("synced");
    expect(server.gets).toBe(1);
    expect(server.puts[0].baseUpdatedAt).toBe(AGENT_CREATED_AT);
    expect(server.note.content).toBe(
      "My notes from the call\n\nAgent: ask about pricing"
    );
  });

  it("first upload of local notes uses the never-stored base", async () => {
    const server = new FakeNotesServer({
      content: "",
      updatedAt: MEETING_NOTES_NEVER_STORED_AT,
    });

    const outcome = await runMeetingNotesSync(
      { content: "first", lastSyncedContent: null, remoteUpdatedAt: null },
      server
    );

    expect(outcome.kind).toBe("synced");
    expect(server.puts).toEqual([
      { content: "first", baseUpdatedAt: MEETING_NOTES_NEVER_STORED_AT },
    ]);
  });

  it("remote unchanged + dirty local: PUTs local with the stored base", async () => {
    const server = new FakeNotesServer({
      content: "v1",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    const local = { ...synced(server.note), content: "v1 + edit" };

    const outcome = await runMeetingNotesSync(local, server);

    expect(outcome.kind).toBe("synced");
    expect(server.puts).toEqual([
      { content: "v1 + edit", baseUpdatedAt: "2026-12-06T09:00:00.000Z" },
    ]);
    expect(server.note.content).toBe("v1 + edit");
  });

  it("clean local takes the remote without a PUT", async () => {
    const server = new FakeNotesServer({
      content: "v1",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    const local = synced(server.note);
    server.agentAppend("agent line");

    const outcome = await runMeetingNotesSync(local, server);

    expect(outcome).toEqual({ kind: "synced", note: server.note });
    expect(server.puts).toHaveLength(0);
  });

  it("does not PUT notes over 90 KB, on save or on sync", async () => {
    const server = new FakeNotesServer({
      content: "v1",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    const huge = "x".repeat(MEETING_NOTES_MAX_BYTES + 1);
    const local = { ...synced(server.note), content: huge };

    const onSave = await runMeetingNotesSync(local, server, {
      pushFirst: true,
    });
    const onSync = await runMeetingNotesSync(local, server);

    expect(onSave.kind).toBe("failed");
    expect(onSync.kind).toBe("failed");
    if (onSave.kind === "failed") expect(onSave.reason).toBe("too_large");
    if (onSync.kind === "failed") {
      expect(onSync.reason).toBe("too_large");
      expect(onSync.local.content).toBe(huge);
    }
    expect(server.puts).toHaveLength(0);
  });

  it("keeps merged text and the newer base when a merge is too large", async () => {
    const server = new FakeNotesServer({
      content: "v1",
      updatedAt: "2026-12-06T09:00:00.000Z",
    });
    const local = {
      ...synced(server.note),
      content: `v1${"x".repeat(MEETING_NOTES_MAX_BYTES - 10)}`,
    };
    server.agentAppend("agent line that tips it over");

    const outcome = await runMeetingNotesSync(local, server);

    expect(outcome.kind).toBe("failed");
    if (outcome.kind !== "failed") return;
    expect(outcome.reason).toBe("too_large");
    expect(outcome.local.content).toContain("agent line that tips it over");
    expect(
      sameServerTimestamp(outcome.local.remoteUpdatedAt, server.note.updatedAt)
    ).toBe(true);
    expect(server.puts).toHaveLength(0);
  });

  it("reports unsupported for older backends", async () => {
    const transport: NotesSyncTransport = {
      fetchRemote: async () => ({ kind: "unsupported" }),
      putRemote: async () => ({ kind: "unsupported" }),
    };
    const local = {
      content: "x",
      lastSyncedContent: null,
      remoteUpdatedAt: null,
    };

    expect((await runMeetingNotesSync(local, transport)).kind).toBe(
      "unsupported"
    );
    expect(
      (
        await runMeetingNotesSync(
          { ...local, remoteUpdatedAt: "2026-12-06T09:00:00.000Z" },
          transport,
          { pushFirst: true }
        )
      ).kind
    ).toBe("unsupported");
  });

  it("keeps local on a network error", async () => {
    const transport: NotesSyncTransport = {
      fetchRemote: async () => ({ kind: "error" }),
      putRemote: async () => ({ kind: "error" }),
    };
    const local = {
      content: "x",
      lastSyncedContent: null,
      remoteUpdatedAt: null,
    };
    expect(await runMeetingNotesSync(local, transport)).toEqual({
      kind: "failed",
      reason: "network",
      local,
    });
  });
});

describe("planNotesSync", () => {
  it("keeps both texts for a never-synced note even if remote contains it", () => {
    const plan = planNotesSync(
      { content: "a", lastSyncedContent: null, remoteUpdatedAt: null },
      { content: "a\n\nagent", updatedAt: AGENT_CREATED_AT }
    );
    expect(plan).toEqual({
      kind: "push",
      content: "a\n\na\n\nagent",
      baseUpdatedAt: AGENT_CREATED_AT,
    });
  });

  it("takes remote when the only change was already merged locally", () => {
    const plan = planNotesSync(
      {
        content: "Agenda\n\nFollow up",
        lastSyncedContent: "Agenda",
        remoteUpdatedAt: "2026-12-06T09:00:00.000Z",
      },
      { content: "Agenda\n\nFollow up", updatedAt: "2026-12-06T09:01:00.000Z" }
    );
    expect(plan.kind).toBe("take_remote");
  });
});

describe("parseConflictNote", () => {
  const note = { content: "c", updatedAt: "2026-12-06T09:00:00.000Z" };

  it("reads the note from the top level or a nested field", () => {
    expect(parseConflictNote(note)).toEqual(note);
    expect(parseConflictNote({ statusCode: 409, message: note })).toEqual(note);
    expect(parseConflictNote({ statusCode: 409, details: note })).toEqual(note);
    expect(parseConflictNote({ error: { details: note } })).toEqual(note);
  });

  it("returns null when the body has no note", () => {
    expect(
      parseConflictNote({ statusCode: 409, message: "Conflict Exception" })
    ).toBeNull();
    expect(parseConflictNote(null)).toBeNull();
  });
});
