import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { MeetingNotes } from "../../shared/types";

const STORAGE_FILE = "meeting-notes.json";
const STORAGE_VERSION = 1;
const EMPTY_TIMESTAMP = new Date(0).toISOString();

export interface StoredMeetingNotesRecord {
  content: string;
  /** Local edit time (or server time after a sync). Display only. */
  updatedAt: string;
  lastSyncedAt: string | null;
  remoteSupported: boolean;
  /**
   * Server updatedAt from the last successful GET/PUT. Null for notes never
   * synced and for records written before this field existed.
   */
  remoteUpdatedAt: string | null;
  /**
   * Content as of the last successful GET/PUT; null when never synced. Local
   * content that differs from it is unsynced ("dirty").
   */
  lastSyncedContent: string | null;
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

/**
 * Reads one stored record, filling fields older app versions did not write.
 * Old records have no lastSyncedContent, so any text in them counts as
 * unsynced and is merged with the server copy rather than replaced by it.
 */
export function normalizeStoredRecord(
  raw: unknown
): StoredMeetingNotesRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<
    Record<keyof StoredMeetingNotesRecord, unknown>
  >;
  const content = typeof record.content === "string" ? record.content : "";
  return {
    content,
    updatedAt: normalizeTimestamp(
      typeof record.updatedAt === "string" ? record.updatedAt : null,
      EMPTY_TIMESTAMP
    ),
    lastSyncedAt:
      typeof record.lastSyncedAt === "string" ? record.lastSyncedAt : null,
    remoteSupported:
      typeof record.remoteSupported === "boolean"
        ? record.remoteSupported
        : true,
    remoteUpdatedAt:
      typeof record.remoteUpdatedAt === "string"
        ? record.remoteUpdatedAt
        : null,
    lastSyncedContent:
      typeof record.lastSyncedContent === "string"
        ? record.lastSyncedContent
        : null,
  };
}

function normalizeStoredNotes(
  raw: unknown
): Record<string, StoredMeetingNotesRecord> {
  if (!raw || typeof raw !== "object") return {};
  const notes: Record<string, StoredMeetingNotesRecord> = {};
  for (const [meetingId, value] of Object.entries(raw)) {
    const record = normalizeStoredRecord(value);
    if (record) notes[meetingId] = record;
  }
  return notes;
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
        notes: normalizeStoredNotes(parsed.notes),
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
    syncState: MeetingNotes["syncState"] = "synced",
    syncError: MeetingNotes["syncError"] = null
  ): MeetingNotes {
    return {
      meetingId,
      content: record.content,
      updatedAt: record.updatedAt,
      lastSyncedAt: record.lastSyncedAt,
      syncState,
      remoteSupported: record.remoteSupported,
      syncError,
    };
  }

  /** The stored record with its sync fields; null when nothing is stored. */
  async getRecord(meetingId: string): Promise<StoredMeetingNotesRecord | null> {
    const data = await this.load();
    return data.notes[meetingId] ?? null;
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
      /** Undefined keeps the stored value. */
      remoteUpdatedAt?: string | null;
      /** Undefined keeps the stored value. */
      lastSyncedContent?: string | null;
      syncState?: MeetingNotes["syncState"];
      syncError?: MeetingNotes["syncError"];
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
      remoteUpdatedAt:
        input.remoteUpdatedAt === undefined
          ? (existing?.remoteUpdatedAt ?? null)
          : input.remoteUpdatedAt,
      lastSyncedContent:
        input.lastSyncedContent === undefined
          ? (existing?.lastSyncedContent ?? null)
          : input.lastSyncedContent,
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
      input.syncState ?? "synced",
      input.syncError ?? null
    );
  }
}
