import { useEffect, useRef, useState } from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { useDeleteSchedule } from "@renderer/features/schedules/hooks/use-schedule-queries";

interface DeleteScheduleDialogProps {
  scheduleId: string;
  scheduleName?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}

export function DeleteScheduleDialog({
  scheduleId,
  scheduleName,
  open,
  onOpenChange,
  onDeleted,
}: DeleteScheduleDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const deletionStartedRef = useRef(false);
  const deleteSchedule = useDeleteSchedule();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      deletionStartedRef.current = false;
      setErrorMessage(null);
    }
  }, [open, scheduleId]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteSchedule.isPending && !nextOpen) return;
    onOpenChange(nextOpen);
  };

  const handleDelete = async () => {
    if (deletionStartedRef.current) return;
    deletionStartedRef.current = true;
    setErrorMessage(null);
    try {
      await deleteSchedule.mutateAsync(scheduleId);
      onOpenChange(false);
      onDeleted?.();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Couldn't delete this routine"
      );
    } finally {
      deletionStartedRef.current = false;
    }
  };

  const displayName = scheduleName?.trim() || "Untitled routine";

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
          <DialogTitle>Delete routine?</DialogTitle>
          <DialogDescription className="leading-relaxed">
            <span className="font-medium text-foreground">{displayName}</span>{" "}
            will stop running and its history will be removed. This can&apos;t
            be undone.
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <InlineNotice tone="error" className="mt-3">
            {errorMessage}
          </InlineNotice>
        ) : null}

        <DialogFooter className="mt-5">
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteSchedule.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleDelete()}
            disabled={deleteSchedule.isPending}
            aria-busy={deleteSchedule.isPending}
          >
            {deleteSchedule.isPending ? "Deleting…" : "Delete routine"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
