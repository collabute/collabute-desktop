import { t } from "@renderer/lib/i18n";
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
  const {
    content,
    setContent,
    syncState,
    syncError,
    flushNow,
    isSaving,
    editorRef,
  } = useMeetingNotes(meetingId);
  const { isOnline } = useNetworkStatus();
  const firstEditTrackedRef = useRef(false);

  useEffect(() => {
    firstEditTrackedRef.current = false;
  }, [meetingId]);

  const saveLabel = useMemo(() => {
    if (isSaving) return t("Saving…");
    if (!isOnline) return t("Offline");
    if (syncState === "local_only") return t("Saved");
    if (syncState === "error" && syncError === "too_large") {
      return t("Notes too long to sync");
    }
    if (syncState === "error") return t("Sync error");
    if (syncState === "pending") return t("Pending sync");
    return t("Saved");
  }, [isOnline, isSaving, syncError, syncState]);

  return (
    <section
      className={cn(
        "flex h-full min-h-[320px] flex-col overflow-hidden",
        className
      )}
      aria-label={t("Meeting notes")}
    >
      <div className="flex items-center justify-between px-1 py-1">
        {showTitle ? (
          <p className="text-xs font-medium text-foreground">{t("Notes")}</p>
        ) : (
          <span />
        )}
        <p className="text-caption text-muted-foreground" aria-live="polite">
          {saveLabel}
        </p>
      </div>

      <textarea
        ref={editorRef}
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
        placeholder={t("Write notes...")}
        className="h-full w-full flex-1 resize-none bg-transparent px-1 py-2 text-[15px] leading-7 text-foreground placeholder:text-muted-foreground focus:outline-none"
      />
    </section>
  );
}
