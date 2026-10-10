import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { formatRecordingDuration } from "@renderer/features/recording/lib/recording-format";

interface RecordingConflictDialogProps {
  open: boolean;
  meetingName?: string | null;
  elapsedSeconds?: number;
  notice?: string | null;
  onContinueCurrent: () => void;
  onStopAndStartNew: () => void;
  onOpenChange: (open: boolean) => void;
}

export function RecordingConflictDialog({
  open,
  meetingName,
  elapsedSeconds = 0,
  notice,
  onContinueCurrent,
  onStopAndStartNew,
  onOpenChange,
}: RecordingConflictDialogProps) {
  const label = meetingName || "Current meeting";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-[22px] p-6">
        <DialogHeader>
          <DialogTitle>A meeting is already being recorded</DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            {label} is still active at{" "}
            <span className="font-mono font-medium tabular-nums text-foreground">
              {formatRecordingDuration(elapsedSeconds)}
            </span>
            . Continue this meeting or stop it and start a new one.
          </DialogDescription>
        </DialogHeader>
        {notice ? (
          <InlineNotice tone="info" className="mt-4">
            {notice}
          </InlineNotice>
        ) : null}
        <DialogFooter className="mt-5">
          <Button variant="destructive" onClick={onStopAndStartNew}>
            Stop &amp; start new
          </Button>
          {/* Focus the safe choice so Enter never ends a live recording. */}
          <Button autoFocus onClick={onContinueCurrent}>
            Continue current meeting
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
