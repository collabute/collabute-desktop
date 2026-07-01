import { useCallback, useEffect, useRef, useState } from "react";
import type { MeetingNotes } from "@shared/types";
import { useNetworkStatus } from "@renderer/hooks/use-network-status";

const SAVE_DEBOUNCE_MS = 800;
const EMPTY_UPDATED_AT = new Date(0).toISOString();

interface UseMeetingNotesResult {
  content: string;
  setContent: (value: string) => void;
  syncState: MeetingNotes["syncState"];
  updatedAt: string;
  flushNow: () => Promise<void>;
  isSaving: boolean;
  remoteSupported: boolean;
}

export function useMeetingNotes(
  meetingId: string | null
): UseMeetingNotesResult {
  const { isOnline } = useNetworkStatus();
  const [content, setContentState] = useState("");
  const [updatedAt, setUpdatedAt] = useState(EMPTY_UPDATED_AT);
  const [syncState, setSyncState] =
    useState<MeetingNotes["syncState"]>("synced");
  const [remoteSupported, setRemoteSupported] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const meetingIdRef = useRef<string | null>(meetingId);
  const contentRef = useRef(content);
  const isOnlineRef = useRef(isOnline);
  const lastPersistedContentRef = useRef("");
  const isHydratedRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  meetingIdRef.current = meetingId;
  contentRef.current = content;

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  const applyMeetingNote = useCallback((note: MeetingNotes) => {
    setContentState(note.content);
    setUpdatedAt(note.updatedAt);
    setSyncState(note.syncState);
    setRemoteSupported(note.remoteSupported);
    lastPersistedContentRef.current = note.content;
  }, []);

  const flushNow = useCallback(async () => {
    const activeMeetingId = meetingIdRef.current;
    if (!activeMeetingId || !isHydratedRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const nextContent = contentRef.current;
    if (nextContent === lastPersistedContentRef.current) {
      return;
    }

    setIsSaving(true);
    setSyncState("pending");

    try {
      const note = await window.collabute.meetings.saveNotes(activeMeetingId, {
        content: nextContent,
        updatedAt: new Date().toISOString(),
      });
      applyMeetingNote(note);
    } catch (error) {
      console.error("[useMeetingNotes] Failed to save notes:", error);
      setSyncState("error");
    } finally {
      setIsSaving(false);
    }
  }, [applyMeetingNote]);

  const syncNow = useCallback(async () => {
    const activeMeetingId = meetingIdRef.current;
    if (!activeMeetingId || !isHydratedRef.current || !isOnline) return;

    if (contentRef.current !== lastPersistedContentRef.current) {
      await flushNow();
    }

    try {
      const note = await window.collabute.meetings.syncNotes(activeMeetingId);
      applyMeetingNote(note);
    } catch (error) {
      console.error("[useMeetingNotes] Failed to sync notes:", error);
      setSyncState("error");
    }
  }, [applyMeetingNote, flushNow, isOnline]);

  const setContent = useCallback((value: string) => {
    setContentState(value);
  }, []);

  useEffect(() => {
    isHydratedRef.current = false;
    setContentState("");
    setUpdatedAt(EMPTY_UPDATED_AT);
    setSyncState("synced");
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
        applyMeetingNote(localNote);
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
        try {
          const syncedNote =
            await window.collabute.meetings.syncNotes(activeMeetingId);
          if (!cancelled) {
            applyMeetingNote(syncedNote);
          }
        } catch (error) {
          console.error("[useMeetingNotes] Failed to sync notes:", error);
          if (!cancelled) {
            setSyncState("error");
          }
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [applyMeetingNote, meetingId]);

  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (!meetingIdRef.current) return;
    if (content === lastPersistedContentRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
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
    updatedAt,
    flushNow,
    isSaving,
    remoteSupported,
  };
}
