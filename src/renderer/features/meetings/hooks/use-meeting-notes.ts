import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { MeetingNotes } from "@shared/types";
import { mergeNoteText } from "@shared/meeting-notes-merge";
import { useNetworkStatus } from "@renderer/hooks/use-network-status";
import {
  MEETING_NOTES_REMOTE_CHANGED_EVENT,
  type MeetingNotesRemoteChangedDetail,
} from "@renderer/features/meetings/lib/meeting-notes-events";

const SAVE_DEBOUNCE_MS = 800;
// The chat agent can append to the server note at any time; re-read it.
const REFRESH_INTERVAL_MS = 60_000;
const EMPTY_UPDATED_AT = new Date(0).toISOString();

interface UseMeetingNotesResult {
  content: string;
  setContent: (value: string) => void;
  syncState: MeetingNotes["syncState"];
  syncError: MeetingNotes["syncError"];
  updatedAt: string;
  flushNow: () => Promise<void>;
  isSaving: boolean;
  remoteSupported: boolean;
  /** Attach to the notes textarea so server merges keep the caret in place. */
  editorRef: RefObject<HTMLTextAreaElement>;
}

export function useMeetingNotes(
  meetingId: string | null
): UseMeetingNotesResult {
  const { isOnline } = useNetworkStatus();
  const [content, setContentState] = useState("");
  const [updatedAt, setUpdatedAt] = useState(EMPTY_UPDATED_AT);
  const [syncState, setSyncState] =
    useState<MeetingNotes["syncState"]>("synced");
  const [syncError, setSyncError] = useState<MeetingNotes["syncError"]>(null);
  const [remoteSupported, setRemoteSupported] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const meetingIdRef = useRef<string | null>(meetingId);
  const contentRef = useRef(content);
  const isOnlineRef = useRef(isOnline);
  // The content the main process last returned (what it has stored).
  const lastPersistedContentRef = useRef("");
  const isHydratedRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savePromiseRef = useRef<Promise<void> | null>(null);
  const syncInFlightRef = useRef(false);
  const resyncRequestedRef = useRef(false);
  const flushNowRef = useRef<() => Promise<void>>(async () => {});
  const syncNowRef = useRef<() => Promise<void>>(async () => {});
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(
    null
  );

  meetingIdRef.current = meetingId;
  contentRef.current = content;

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  const applyNoteStatus = useCallback((note: MeetingNotes) => {
    setUpdatedAt(note.updatedAt);
    setSyncState(note.syncState);
    setSyncError(note.syncError ?? null);
    setRemoteSupported(note.remoteSupported);
  }, []);

  // Replaces the editor content outright (initial load).
  const applyLoadedNote = useCallback(
    (note: MeetingNotes) => {
      contentRef.current = note.content;
      setContentState(note.content);
      lastPersistedContentRef.current = note.content;
      applyNoteStatus(note);
    },
    [applyNoteStatus]
  );

  // Applies a note returned by a save or sync that started from `base`. If the
  // user typed meanwhile, their edits are kept and merged with the result;
  // the debounced save then sends the merged text.
  const applyServerNote = useCallback(
    (note: MeetingNotes, base: string) => {
      const current = contentRef.current;
      const next =
        current === base
          ? note.content
          : mergeNoteText({ local: current, remote: note.content, base });
      lastPersistedContentRef.current = note.content;
      if (next !== current) {
        // Keep the caret where it was; merges only append, so the offsets
        // still point at the same text (clamped when restored).
        const editor = editorRef.current;
        if (editor && document.activeElement === editor) {
          pendingSelectionRef.current = {
            start: editor.selectionStart,
            end: editor.selectionEnd,
          };
        }
      }
      contentRef.current = next;
      setContentState(next);
      applyNoteStatus(note);
      // Merged text the main process has not stored yet: make sure it is
      // saved even if the editor value itself did not change.
      if (next !== note.content && !saveTimerRef.current) {
        saveTimerRef.current = setTimeout(() => {
          saveTimerRef.current = null;
          void flushNowRef.current();
        }, SAVE_DEBOUNCE_MS);
      }
    },
    [applyNoteStatus]
  );

  const flushNow = useCallback(async () => {
    const activeMeetingId = meetingIdRef.current;
    if (!activeMeetingId || !isHydratedRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    // One save at a time; the next one starts from what the last returned.
    if (savePromiseRef.current) {
      await savePromiseRef.current;
    }
    if (meetingIdRef.current !== activeMeetingId) return;

    const nextContent = contentRef.current;
    const baseContent = lastPersistedContentRef.current;
    if (nextContent === baseContent) {
      return;
    }

    setIsSaving(true);
    setSyncState("pending");

    const save = (async () => {
      try {
        const note = await window.collabute.meetings.saveNotes(
          activeMeetingId,
          {
            content: nextContent,
            updatedAt: new Date().toISOString(),
            baseContent,
          }
        );
        if (meetingIdRef.current !== activeMeetingId) return;
        applyServerNote(note, nextContent);
      } catch (error) {
        console.error("[useMeetingNotes] Failed to save notes:", error);
        setSyncState("error");
      } finally {
        setIsSaving(false);
      }
    })();
    savePromiseRef.current = save;
    try {
      await save;
    } finally {
      if (savePromiseRef.current === save) savePromiseRef.current = null;
    }
  }, [applyServerNote]);
  flushNowRef.current = flushNow;

  const syncNow = useCallback(async (): Promise<void> => {
    const activeMeetingId = meetingIdRef.current;
    if (!activeMeetingId || !isHydratedRef.current || !isOnlineRef.current) {
      return;
    }
    if (syncInFlightRef.current) {
      // The server may have changed after the running sync read it, or the
      // meeting changed under it: run again once it finishes.
      resyncRequestedRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    try {
      // Let a save in flight land first, so the base below is what the main
      // process actually stored (an undo typed meanwhile is then a local
      // edit against it, not lost).
      if (savePromiseRef.current) await savePromiseRef.current;
      if (meetingIdRef.current !== activeMeetingId) return;

      // Saving first sends local edits with the known server version; a 409
      // there merges in whatever the server gained.
      if (contentRef.current !== lastPersistedContentRef.current) {
        await flushNow();
      }
      if (meetingIdRef.current !== activeMeetingId) return;

      const base = lastPersistedContentRef.current;
      const note = await window.collabute.meetings.syncNotes(activeMeetingId);
      if (meetingIdRef.current !== activeMeetingId) return;
      applyServerNote(note, base);
    } catch (error) {
      console.error("[useMeetingNotes] Failed to sync notes:", error);
      if (meetingIdRef.current === activeMeetingId) setSyncState("error");
    } finally {
      syncInFlightRef.current = false;
      // Also runs when the meeting changed mid-sync, so the new meeting's
      // first sync is not skipped.
      if (resyncRequestedRef.current) {
        resyncRequestedRef.current = false;
        void syncNowRef.current();
      }
    }
  }, [applyServerNote, flushNow]);
  syncNowRef.current = syncNow;

  // Restore the caret after a server merge replaced the textarea value.
  useLayoutEffect(() => {
    const selection = pendingSelectionRef.current;
    if (!selection) return;
    pendingSelectionRef.current = null;
    const editor = editorRef.current;
    if (!editor) return;
    const length = editor.value.length;
    editor.setSelectionRange(
      Math.min(selection.start, length),
      Math.min(selection.end, length)
    );
  }, [content]);

  // Background refresh: skipped while the user has an edit waiting to save,
  // so it never interrupts typing (the save itself will catch up).
  const refreshIfIdle = useCallback(() => {
    if (saveTimerRef.current || savePromiseRef.current) return;
    if (contentRef.current !== lastPersistedContentRef.current) return;
    void syncNow();
  }, [syncNow]);

  const setContent = useCallback((value: string) => {
    setContentState(value);
  }, []);

  useEffect(() => {
    isHydratedRef.current = false;
    setContentState("");
    setUpdatedAt(EMPTY_UPDATED_AT);
    setSyncState("synced");
    setSyncError(null);
    setRemoteSupported(true);
    lastPersistedContentRef.current = "";

    const activeMeetingId = meetingIdRef.current;
    if (!activeMeetingId) return;

    let cancelled = false;

    const load = async () => {
      try {
        const localNote =
          await window.collabute.meetings.getNotes(activeMeetingId);
        if (cancelled) return;
        applyLoadedNote(localNote);
      } catch (error) {
        console.error("[useMeetingNotes] Failed to load notes:", error);
        if (!cancelled) {
          setSyncState("error");
        }
      } finally {
        if (!cancelled) {
          isHydratedRef.current = true;
        }
      }

      if (!cancelled && isOnlineRef.current) {
        await syncNow();
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [applyLoadedNote, meetingId, syncNow]);

  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (!meetingIdRef.current) return;
    if (content === lastPersistedContentRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void flushNow();
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [content, flushNow]);

  useEffect(() => {
    if (!isOnline) return;
    if (!isHydratedRef.current) return;
    if (!meetingIdRef.current) return;

    void syncNow();
  }, [isOnline, syncNow]);

  // Re-read the server note when the window comes back, every minute while
  // online, and right after the chat agent appends to this meeting's notes.
  useEffect(() => {
    if (!meetingId) return;

    const onFocus = () => refreshIfIdle();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshIfIdle();
    };
    const onRemoteChanged = (event: Event) => {
      const detail = (event as CustomEvent<MeetingNotesRemoteChangedDetail>)
        .detail;
      if (detail?.meetingId && detail.meetingId !== meetingIdRef.current) {
        return;
      }
      void syncNow();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(
      MEETING_NOTES_REMOTE_CHANGED_EVENT,
      onRemoteChanged
    );
    const interval = isOnline
      ? setInterval(refreshIfIdle, REFRESH_INTERVAL_MS)
      : null;

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(
        MEETING_NOTES_REMOTE_CHANGED_EVENT,
        onRemoteChanged
      );
      if (interval) clearInterval(interval);
    };
  }, [isOnline, meetingId, refreshIfIdle, syncNow]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void flushNow();
    };
  }, [flushNow]);

  return {
    content,
    setContent,
    syncState,
    syncError,
    updatedAt,
    flushNow,
    isSaving,
    remoteSupported,
    editorRef,
  };
}
