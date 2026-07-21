import { useEffect, useRef, useState } from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { useDeleteMeeting } from "@renderer/features/meetings/hooks/use-meeting-queries";

interface DeleteMeetingDialogProps {
  meetingId: string;
  meetingTitle?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}

export function DeleteMeetingDialog({
  meetingId,
  meetingTitle,
  open,
  onOpenChange,
  onDeleted,
}: DeleteMeetingDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const deleteMeeting = useDeleteMeeting();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) setErrorMessage(null);
  }, [open, meetingId]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteMeeting.isPending && !nextOpen) return;
    onOpenChange(nextOpen);
  };

  const handleDelete = async () => {
    setErrorMessage(null);
    try {
      await deleteMeeting.mutateAsync(meetingId);
      onOpenChange(false);
      onDeleted?.();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The meeting could not be deleted. Please try again."
      );
    }
  };

  const displayTitle = meetingTitle?.trim() || "Untitled Meeting";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-[380px] p-5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelButtonRef.current?.focus();
        }}
      >
        <DialogHeader className="pr-6">
          <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <HugeiconsIcon icon={Delete02Icon} className="h-4 w-4" />
          </div>
          <DialogTitle>Delete meeting?</DialogTitle>
          <DialogDescription className="leading-relaxed">
            <span className="font-medium text-foreground">{displayTitle}</span>{" "}
            and its stored content will be permanently removed. This can&apos;t
            be undone.
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <p
            role="alert"
            className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {errorMessage}
          </p>
        )}

        <DialogFooter className="mt-5">
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteMeeting.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleDelete()}
            disabled={deleteMeeting.isPending}
          >
            {deleteMeeting.isPending ? "Deleting…" : "Delete meeting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
