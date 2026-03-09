import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { MeetingNotes } from "../../shared/types";

const STORAGE_FILE = "meeting-notes.json";
const STORAGE_VERSION = 1;
const EMPTY_TIMESTAMP = new Date(0).toISOString();

interface StoredMeetingNotesRecord {
  content: string;
  updatedAt: string;
  lastSyncedAt: string | null;
  remoteSupported: boolean;
}

interface MeetingNotesFile {
  version: number;
  notes: Record<string, StoredMeetingNotesRecord>;
}

export function createEmptyMeetingNotes(meetingId: string): MeetingNotes {
  return {
    meetingId,
    content: "",
    updatedAt: EMPTY_TIMESTAMP,
    lastSyncedAt: null,
    syncState: "synced",
    remoteSupported: true,
  };
}

function parseTimestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeTimestamp(
  value: string | null | undefined,
  fallback: string
): string {
  const parsed = parseTimestamp(value);
  if (parsed <= 0) return fallback;
  return new Date(parsed).toISOString();
}

export function mergeMeetingNotesByUpdatedAt(
  local: MeetingNotes,
  remote: MeetingNotes
): MeetingNotes {
  const localTs = parseTimestamp(local.updatedAt);
  const remoteTs = parseTimestamp(remote.updatedAt);

  if (remoteTs > localTs) {
    return remote;
  }

  return local;
}

export function toLocalOnlyMeetingNotes(note: MeetingNotes): MeetingNotes {
  return {
    ...note,
    remoteSupported: false,
    syncState: "local_only",
  };
}

export class MeetingNotesStore {
  private readonly storagePath: string;
  private cache: MeetingNotesFile | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(storagePath?: string) {
    this.storagePath = storagePath ?? join(process.cwd(), STORAGE_FILE);
  }

  private async load(): Promise<MeetingNotesFile> {
    if (this.cache) {
      return this.cache;
    }

    if (!existsSync(this.storagePath)) {
      this.cache = { version: STORAGE_VERSION, notes: {} };
      return this.cache;
    }

    try {
      const raw = await readFile(this.storagePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<MeetingNotesFile>;
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Invalid notes storage payload");
      }
      this.cache = {
        version: STORAGE_VERSION,
        notes:
          typeof parsed.notes === "object" && parsed.notes ? parsed.notes : {},
      };
    } catch (error) {
      console.error("[MeetingNotesStore] Failed to load notes storage:", error);
      this.cache = { version: STORAGE_VERSION, notes: {} };
    }

    return this.cache;
  }

  private async persist(next: MeetingNotesFile): Promise<void> {
    this.cache = next;
    const payload = JSON.stringify(next, null, 2);

    this.writeQueue = this.writeQueue
      .then(async () => {
        await mkdir(dirname(this.storagePath), { recursive: true });
        const tempPath = `${this.storagePath}.${process.pid}.${Date.now()}.tmp`;
        await writeFile(tempPath, payload, "utf-8");
        await rename(tempPath, this.storagePath);
      })
      .catch((error) => {
        console.error("[MeetingNotesStore] Failed to persist notes:", error);
        throw error;
      });

    await this.writeQueue;
  }

  private toMeetingNotes(
    meetingId: string,
    record: StoredMeetingNotesRecord,
    syncState: MeetingNotes["syncState"] = "synced"
  ): MeetingNotes {
    return {
      meetingId,
      content: record.content,
      updatedAt: record.updatedAt,
      lastSyncedAt: record.lastSyncedAt,
      syncState,
      remoteSupported: record.remoteSupported,
    };
  }

  async get(
    meetingId: string,
    syncState: MeetingNotes["syncState"] = "synced"
  ): Promise<MeetingNotes> {
    const data = await this.load();
    const record = data.notes[meetingId];
    if (!record) {
      return {
        ...createEmptyMeetingNotes(meetingId),
        syncState,
      };
    }
    return this.toMeetingNotes(meetingId, record, syncState);
  }

  async save(
    meetingId: string,
    input: {
      content: string;
      updatedAt: string;
      lastSyncedAt?: string | null;
      remoteSupported?: boolean;
      syncState?: MeetingNotes["syncState"];
    }
  ): Promise<MeetingNotes> {
    const data = await this.load();
    const existing = data.notes[meetingId];
    const fallbackUpdatedAt = existing?.updatedAt ?? new Date().toISOString();
    const nextRecord: StoredMeetingNotesRecord = {
      content: input.content,
      updatedAt: normalizeTimestamp(input.updatedAt, fallbackUpdatedAt),
      lastSyncedAt:
        input.lastSyncedAt === undefined
          ? (existing?.lastSyncedAt ?? null)
          : input.lastSyncedAt,
      remoteSupported:
        input.remoteSupported ?? existing?.remoteSupported ?? true,
    };

    const nextData: MeetingNotesFile = {
      ...data,
      notes: {
        ...data.notes,
        [meetingId]: nextRecord,
      },
    };

    await this.persist(nextData);
    return this.toMeetingNotes(
      meetingId,
      nextRecord,
      input.syncState ?? "synced"
    );
  }
}
