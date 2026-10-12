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
import { useDeleteFolder } from "@renderer/features/folders/hooks/use-folder-queries";
import type { Folder } from "@shared/types";

interface DeleteFolderDialogProps {
  folder: Folder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (folder: Folder) => void;
}

export function DeleteFolderDialog({
  folder,
  open,
  onOpenChange,
  onDeleted,
}: DeleteFolderDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const deleteFolder = useDeleteFolder();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) setErrorMessage(null);
  }, [open, folder?.id]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteFolder.isPending && !nextOpen) return;
    onOpenChange(nextOpen);
  };

  const handleDelete = async () => {
    if (!folder || deleteFolder.isPending) return;
    setErrorMessage(null);
    try {
      await deleteFolder.mutateAsync(folder.id);
      onOpenChange(false);
      onDeleted?.(folder);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : t("Couldn't delete the folder")
      );
    }
  };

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
          <DialogTitle>{t("Delete folder?")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t(
              "{name} will be removed. The meetings, tasks, and events in it stay where they are.",
              { name: folder?.name ?? "" }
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
            disabled={deleteFolder.isPending}
          >
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleDelete()}
            disabled={deleteFolder.isPending}
            aria-busy={deleteFolder.isPending}
          >
            {deleteFolder.isPending
              ? t("Deleting…")
              : errorMessage
                ? t("Try again")
                : t("Delete folder")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
