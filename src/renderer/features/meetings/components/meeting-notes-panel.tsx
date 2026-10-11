import { useEffect, useMemo, useRef } from "react";
import { cn } from "@renderer/lib/utils";
import { useMeetingNotes } from "@renderer/hooks";
import { useNetworkStatus } from "@renderer/hooks/use-network-status";

interface MeetingNotesPanelProps {
  meetingId: string;
  className?: string;
  onFirstEdit?: () => void;
  showTitle?: boolean;
}

export function MeetingNotesPanel({
  meetingId,
  className,
  onFirstEdit,
  showTitle = true,
}: MeetingNotesPanelProps) {
  const { content, setContent, syncState, flushNow, isSaving } =
    useMeetingNotes(meetingId);
  const { isOnline } = useNetworkStatus();
  const firstEditTrackedRef = useRef(false);

  useEffect(() => {
    firstEditTrackedRef.current = false;
  }, [meetingId]);

  const saveLabel = useMemo(() => {
    if (isSaving) return "Saving...";
    if (!isOnline) return "Offline";
    if (syncState === "local_only") return "Saved";
    if (syncState === "error") return "Sync error";
    if (syncState === "pending") return "Pending sync";
    return "Saved";
  }, [isOnline, isSaving, syncState]);

  return (
    <section
      className={cn(
        "flex h-full min-h-[320px] flex-col overflow-hidden",
        className
      )}
      aria-label="Meeting notes"
    >
      <div className="flex items-center justify-between px-1 py-1">
        {showTitle ? (
          <p className="text-xs font-medium text-foreground">Notes</p>
        ) : (
          <span />
        )}
        <p className="text-caption text-muted-foreground" aria-live="polite">
          {saveLabel}
        </p>
      </div>

      <textarea
        value={content}
        onChange={(event) => {
          setContent(event.target.value);
          if (!firstEditTrackedRef.current) {
            firstEditTrackedRef.current = true;
            onFirstEdit?.();
          }
        }}
        onBlur={() => {
          void flushNow();
        }}
        onKeyDown={(event) => {
          if (
            (event.metaKey || event.ctrlKey) &&
            event.key.toLowerCase() === "s"
          ) {
            event.preventDefault();
            void flushNow();
          }
        }}
        placeholder="Write notes..."
        className="h-full w-full flex-1 resize-none bg-transparent px-1 py-2 text-[15px] leading-7 text-foreground placeholder:text-muted-foreground focus:outline-none"
      />
    </section>
  );
}
