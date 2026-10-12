import { t } from "@renderer/lib/i18n";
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
import { useDeleteMeeting } from "@renderer/features/meetings/hooks/use-meeting-queries";
import { getMeetingDeletionErrorMessage } from "@renderer/features/meetings/lib/meeting-deletion";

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
  const deletionStartedRef = useRef(false);
  const deleteMeeting = useDeleteMeeting();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      deletionStartedRef.current = false;
      setErrorMessage(null);
    }
  }, [open, meetingId]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteMeeting.isPending && !nextOpen) return;
    onOpenChange(nextOpen);
  };

  const handleDelete = async () => {
    if (deletionStartedRef.current) return;
    deletionStartedRef.current = true;
    setErrorMessage(null);
    try {
      await deleteMeeting.mutateAsync(meetingId);
      onOpenChange(false);
      onDeleted?.();
    } catch (error) {
      setErrorMessage(getMeetingDeletionErrorMessage(error));
    } finally {
      deletionStartedRef.current = false;
    }
  };

  const displayTitle = meetingTitle?.trim() || t("Untitled meeting");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-[380px] p-5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelButtonRef.current?.focus();
        }}
      >
        <DialogHeader className="pe-6">
          <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <HugeiconsIcon icon={Delete02Icon} className="h-4 w-4" />
          </div>
          <DialogTitle>{t("Delete meeting?")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t(
              "{title} and its stored content will be permanently removed. This can't be undone.",
              { title: displayTitle }
            )}
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <InlineNotice tone="error" className="mt-3">
            {errorMessage}
          </InlineNotice>
        )}

        <DialogFooter className="mt-5">
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteMeeting.isPending}
          >
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleDelete()}
            disabled={deleteMeeting.isPending}
            aria-busy={deleteMeeting.isPending}
          >
            {deleteMeeting.isPending && (
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-e-transparent"
              />
            )}
            {deleteMeeting.isPending
              ? "Deleting…"
              : errorMessage
                ? t("Try again")
                : t("Delete meeting")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
