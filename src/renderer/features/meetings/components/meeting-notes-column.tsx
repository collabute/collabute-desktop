import type { ReactNode } from "react";
import { MeetingNotesPanel } from "./meeting-notes-panel";
import { cn } from "@renderer/lib/utils";

interface MeetingNotesColumnProps {
  meetingId: string;
  prepSlot: ReactNode;
  className?: string;
  onFirstEdit?: () => void;
  showTitle?: boolean;
}

export function MeetingNotesColumn({
  meetingId,
  prepSlot,
  className,
  onFirstEdit,
  showTitle = false,
}: MeetingNotesColumnProps) {
  return (
    <div className={cn("flex min-h-0 flex-col overflow-y-auto", className)}>
      {prepSlot}
      <MeetingNotesPanel
        meetingId={meetingId}
        className="min-h-[320px] flex-1"
        onFirstEdit={onFirstEdit}
        showTitle={showTitle}
      />
    </div>
  );
}
