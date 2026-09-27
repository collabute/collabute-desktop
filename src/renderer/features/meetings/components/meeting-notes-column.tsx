import { MeetingNotesPanel } from "./meeting-notes-panel";
import { MeetingPrepNote } from "./meeting-prep-note";
import { useMeetingPrepReport } from "@renderer/features/meetings/hooks/use-meeting-prep-report";
import type { NotesChatMessage } from "@renderer/features/meetings/hooks/use-meeting-notes-chat";
import { cn } from "@renderer/lib/utils";

interface MeetingNotesColumnProps {
  meetingId: string;
  calendarEventId: string | null;
  messages: NotesChatMessage[];
  currentUserName: string;
  onAsk: (selection: string) => void;
  className?: string;
  onFirstEdit?: () => void;
  showTitle?: boolean;
}

export function MeetingNotesColumn({
  meetingId,
  calendarEventId,
  messages,
  currentUserName,
  onAsk,
  className,
  onFirstEdit,
  showTitle = false,
}: MeetingNotesColumnProps) {
  const { data: report } = useMeetingPrepReport(meetingId, calendarEventId);
  const visibleMessages = messages.filter(
    (message) => message.content.trim().length > 0 || message.isStreaming || message.error
  );

  return (
    <div className={cn("flex min-h-0 flex-col overflow-y-auto", className)}>
      {report ? <MeetingPrepNote report={report} onAsk={onAsk} /> : null}
      {visibleMessages.length > 0 ? (
        <div className="mb-5 space-y-3 px-1">
          {visibleMessages.map((message) => (
            <NotesChatLine
              key={message.id}
              message={message}
              currentUserName={currentUserName}
            />
          ))}
        </div>
      ) : null}
      <MeetingNotesPanel
        meetingId={meetingId}
        className="min-h-[320px] flex-1"
        onFirstEdit={onFirstEdit}
        showTitle={showTitle}
      />
    </div>
  );
}

function NotesChatLine({
  message,
  currentUserName,
}: {
  message: NotesChatMessage;
  currentUserName: string;
}) {
  const label = message.role === "user" ? currentUserName : "Collabute";
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      {message.error ? (
        <p className="text-sm text-destructive">{message.error}</p>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
          {message.content}
          {message.isStreaming ? "…" : ""}
        </p>
      )}
    </div>
  );
}
