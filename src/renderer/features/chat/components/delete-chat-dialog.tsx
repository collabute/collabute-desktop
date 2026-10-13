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
import { useDeleteChatHistoryItem } from "@renderer/features/chat/hooks/use-home-chat-sessions";
import type { ChatHistoryItem } from "@shared/types";

interface DeleteChatDialogProps {
  item: ChatHistoryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (item: ChatHistoryItem) => void;
}

export function DeleteChatDialog({
  item,
  open,
  onOpenChange,
  onDeleted,
}: DeleteChatDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const deleteChat = useDeleteChatHistoryItem();
  const [failed, setFailed] = useState(false);
  const title = item?.title.trim() || t("Untitled chat");

  useEffect(() => {
    if (open) setFailed(false);
  }, [open, item?.id]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteChat.isPending && !nextOpen) return;
    onOpenChange(nextOpen);
  };

  const handleDelete = async () => {
    if (!item || deleteChat.isPending) return;
    setFailed(false);
    try {
      await deleteChat.mutateAsync(item);
      onOpenChange(false);
      onDeleted?.(item);
    } catch {
      setFailed(true);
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
          <DialogTitle>{t("Delete chat?")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {item?.kind === "meeting"
              ? t(
                  "Your chat about {title} will be deleted. The meeting, its notes, and its transcript stay. This can't be undone.",
                  { title }
                )
              : t(
                  "{title} will be deleted, and Collabute will forget what it learned from this chat. This can't be undone.",
                  { title }
                )}
          </DialogDescription>
        </DialogHeader>

        {failed && (
          <InlineNotice tone="error" className="mt-3">
            {t("Couldn't delete this chat. Check your connection and try again.")}
          </InlineNotice>
        )}

        <DialogFooter className="mt-5">
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteChat.isPending}
          >
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleDelete()}
            disabled={deleteChat.isPending}
            aria-busy={deleteChat.isPending}
          >
            {deleteChat.isPending
              ? t("Deleting…")
              : failed
                ? t("Try again")
                : t("Delete chat")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
