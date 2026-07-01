import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { Button } from "@renderer/components/ui/button";
import { formatRecordingDuration } from "@renderer/features/recording/lib/recording-format";

interface RecordingConflictDialogProps {
  open: boolean;
  meetingName?: string | null;
  elapsedSeconds?: number;
  onContinueCurrent: () => void;
  onStopAndStartNew: () => void;
  onOpenChange: (open: boolean) => void;
}

export function RecordingConflictDialog({
  open,
  meetingName,
  elapsedSeconds = 0,
  onContinueCurrent,
  onStopAndStartNew,
  onOpenChange,
}: RecordingConflictDialogProps) {
  const label = meetingName || "Current meeting";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-xl p-6">
        <DialogHeader>
          <DialogTitle>A meeting is already being recorded</DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            {label} is still active at{" "}
            <span className="font-medium text-foreground">
              {formatRecordingDuration(elapsedSeconds)}
            </span>
            . Continue this meeting or stop it and start a new one.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-5">
          <Button variant="destructive" onClick={onStopAndStartNew}>
            Stop &amp; start new
          </Button>
          <Button onClick={onContinueCurrent}>Continue current meeting</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
