/**
 * Sync decisions for a user's private meeting notes against
 * GET/PUT /api/meetings/:id/notes. Pure apart from the injected transport, so
 * the rules can be tested without Electron.
 *
 * The server is a second writer (the chat agent appends with addMeetingNote),
 * so whole-document last-writer-wins would lose text. Instead:
 * - Conflicts are decided by the server's own updatedAt (`remoteUpdatedAt`,
 *   the last one we saw), never by comparing the local clock with it.
 * - "Dirty" means the local content differs from `lastSyncedContent`, the
 *   content as of the last successful GET/PUT.
 * - Every PUT carries baseUpdatedAt. The server answers 409 when its note is
 *   newer; we merge the two texts and retry once.
 */
import {
  isMeetingNotesTooLarge,
  mergeNoteText,
  sameServerTimestamp,
} from "../../shared/meeting-notes-merge";

export interface RemoteMeetingNote {
  content: string;
  updatedAt: string;
}

export interface NotesSyncLocal {
  content: string;
  /** Content as of the last successful GET/PUT; null when never synced. */
  lastSyncedContent: string | null;
  /** Server updatedAt from the last successful GET/PUT; null when never seen. */
  remoteUpdatedAt: string | null;
}

export type NotesFetchResult =
  | { kind: "ok"; note: RemoteMeetingNote }
  | { kind: "unsupported" }
  | { kind: "error" };

export type NotesPutResult =
  | { kind: "ok"; note: RemoteMeetingNote }
  /** 409. `note` is the server's current note when the body carried it. */
  | { kind: "conflict"; note: RemoteMeetingNote | null }
  | { kind: "unsupported" }
  | { kind: "too_large" }
  | { kind: "error" };

export interface NotesSyncTransport {
  fetchRemote(): Promise<NotesFetchResult>;
  putRemote(content: string, baseUpdatedAt: string): Promise<NotesPutResult>;
}

export type NotesSyncFailure = "network" | "too_large" | "conflict";

export type NotesSyncOutcome =
  /** Local should become exactly this server note. */
  | { kind: "synced"; note: RemoteMeetingNote }
  /** Older backend without the notes routes (404/405/501). */
  | { kind: "unsupported" }
  /**
   * Nothing reached the server. `local` is what to keep: it may already hold
   * merged remote text and a newer base, so the next sync starts from there.
   */
  | { kind: "failed"; reason: NotesSyncFailure; local: NotesSyncLocal };

export type NotesSyncPlan =
  | { kind: "take_remote"; note: RemoteMeetingNote }
  | { kind: "push"; content: string; baseUpdatedAt: string }
  | { kind: "too_large"; content: string };

export function isNotesDirty(local: NotesSyncLocal): boolean {
  // Never synced (including records stored before this field existed): any
  // text is unsynced and must not be replaced by the server's copy.
  if (local.lastSyncedContent === null) return local.content.length > 0;
  return local.content !== local.lastSyncedContent;
}

/** Decides what to do once the server's current note is known. */
export function planNotesSync(
  local: NotesSyncLocal,
  remote: RemoteMeetingNote
): NotesSyncPlan {
  if (!isNotesDirty(local)) {
    return { kind: "take_remote", note: remote };
  }

  const remoteUnchanged = sameServerTimestamp(
    local.remoteUpdatedAt,
    remote.updatedAt
  );
  const content = remoteUnchanged
    ? local.content
    : mergeNoteText({
        local: local.content,
        remote: remote.content,
        base: local.lastSyncedContent,
      });

  if (!remoteUnchanged && content === remote.content) {
    return { kind: "take_remote", note: remote };
  }
  if (isMeetingNotesTooLarge(content)) {
    return { kind: "too_large", content };
  }
  return { kind: "push", content, baseUpdatedAt: remote.updatedAt };
}

/**
 * Reads the server's current note out of a 409 body. Nest puts the object
 * passed to ConflictException at the top level, but filters and the gateway
 * may move it under `message`, `details` or `data`. Returns null when absent.
 */
export function parseConflictNote(body: unknown): RemoteMeetingNote | null {
  const candidates: unknown[] = [body];
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    candidates.push(record.message, record.details, record.data);
    if (record.error && typeof record.error === "object") {
      const error = record.error as Record<string, unknown>;
      candidates.push(error, error.details, error.message);
    }
  }
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const note = candidate as Record<string, unknown>;
    if (
      typeof note.content === "string" &&
      typeof note.updatedAt === "string" &&
      !Number.isNaN(Date.parse(note.updatedAt))
    ) {
      return { content: note.content, updatedAt: note.updatedAt };
    }
  }
  return null;
}

/**
 * Syncs one note.
 *
 * `pushFirst` (used on save): when we already know the server version and
 * have local edits, PUT straight away with baseUpdatedAt = remoteUpdatedAt and
 * let a 409 tell us the server moved. When remoteUpdatedAt is null we have
 * never read the server note, so we GET first and use its updatedAt as the
 * base (the never-stored value for a missing note). A PUT never goes out
 * without a base that came from the server.
 */
export async function runMeetingNotesSync(
  initial: NotesSyncLocal,
  transport: NotesSyncTransport,
  options: { pushFirst?: boolean } = {}
): Promise<NotesSyncOutcome> {
  let local = initial;

  const fetchCurrent = async (): Promise<
    RemoteMeetingNote | "unsupported" | null
  > => {
    const result = await transport.fetchRemote();
    if (result.kind === "ok") return result.note;
    if (result.kind === "unsupported") return "unsupported";
    return null;
  };

  // Plans against `remote`, PUTs, and on 409 merges and retries
  // `retriesAfterConflict` more times.
  const resolveAgainst = async (
    remote: RemoteMeetingNote,
    retriesAfterConflict: number
  ): Promise<NotesSyncOutcome> => {
    let current = remote;
    for (let attempt = 0; ; attempt++) {
      const plan = planNotesSync(local, current);
      if (plan.kind === "take_remote") {
        return { kind: "synced", note: plan.note };
      }

      // The planned content already holds the remote text, so remember this
      // server version as the base even if the PUT below fails.
      local = {
        content: plan.content,
        lastSyncedContent: current.content,
        remoteUpdatedAt: current.updatedAt,
      };
      if (plan.kind === "too_large") {
        return { kind: "failed", reason: "too_large", local };
      }

      const put = await transport.putRemote(plan.content, plan.baseUpdatedAt);
      if (put.kind === "ok") return { kind: "synced", note: put.note };
      if (put.kind === "unsupported") return { kind: "unsupported" };
      if (put.kind === "too_large") {
        return { kind: "failed", reason: "too_large", local };
      }
      if (put.kind === "error") {
        return { kind: "failed", reason: "network", local };
      }

      if (attempt >= retriesAfterConflict) {
        return { kind: "failed", reason: "conflict", local };
      }
      const next = put.note ?? (await fetchCurrent());
      if (next === "unsupported") return { kind: "unsupported" };
      if (!next) return { kind: "failed", reason: "conflict", local };
      current = next;
    }
  };

  if (
    options.pushFirst &&
    local.remoteUpdatedAt !== null &&
    isNotesDirty(local)
  ) {
    if (isMeetingNotesTooLarge(local.content)) {
      return { kind: "failed", reason: "too_large", local };
    }
    const put = await transport.putRemote(local.content, local.remoteUpdatedAt);
    if (put.kind === "ok") return { kind: "synced", note: put.note };
    if (put.kind === "unsupported") return { kind: "unsupported" };
    if (put.kind === "too_large") {
      return { kind: "failed", reason: "too_large", local };
    }
    if (put.kind === "error") {
      return { kind: "failed", reason: "network", local };
    }
    // 409: merge with the server's note and retry the PUT once.
    const current = put.note ?? (await fetchCurrent());
    if (current === "unsupported") return { kind: "unsupported" };
    if (!current) return { kind: "failed", reason: "conflict", local };
    return resolveAgainst(current, 0);
  }

  const remote = await fetchCurrent();
  if (remote === "unsupported") return { kind: "unsupported" };
  if (!remote) return { kind: "failed", reason: "network", local };
  return resolveAgainst(remote, 1);
}
