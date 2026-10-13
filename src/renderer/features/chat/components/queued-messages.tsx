import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp02Icon,
  Cancel01Icon,
  Clock01Icon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type {
  MessageQueue,
  QueuedChatMessage,
} from "@renderer/features/chat/hooks/use-message-queue";

interface QueuedMessagesProps {
  queue: MessageQueue;
  /** The assistant is replying, so "Send now" stops that reply first. */
  isReplying: boolean;
}

/** Messages waiting for the current reply, shown above the composer. */
export function QueuedMessages({ queue, isReplying }: QueuedMessagesProps) {
  if (queue.items.length === 0) return null;

  return (
    <section
      aria-label={t("Queued messages")}
      className="mb-2 overflow-hidden rounded-[18px] border border-border bg-chat-inset"
    >
      <p className="px-3 pt-2 text-xs text-chat-faint">
        {isReplying
          ? t("Sends when Collabute finishes replying")
          : t("Waiting to send")}
      </p>
      <ul className="max-h-48 overflow-y-auto pb-1">
        <AnimatePresence initial={false}>
          {queue.items.map((item) => (
            <motion.li
              key={item.id}
              layout="position"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              {queue.editingId === item.id ? (
                <QueuedMessageEditor
                  item={item}
                  onSave={(message) => {
                    queue.update(item.id, message);
                    queue.setEditingId(null);
                  }}
                  onCancel={() => queue.setEditingId(null)}
                />
              ) : (
                <QueuedMessageRow
                  item={item}
                  isReplying={isReplying}
                  onSteer={() => queue.steer(item.id)}
                  onEdit={() => queue.setEditingId(item.id)}
                  onRemove={() => queue.remove(item.id)}
                />
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function describeExtras(item: QueuedChatMessage): string | null {
  const files =
    (item.attachments?.length ?? 0) +
    (item.options?.attachedDocuments?.length ?? 0);
  const pasted = item.options?.pastedTexts?.length ?? 0;
  const parts = [
    files === 1
      ? t("1 file")
      : files > 1
        ? t("{count} files", { count: files })
        : null,
    pasted === 1
      ? t("1 pasted text")
      : pasted > 1
        ? t("{count} pasted texts", { count: pasted })
        : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

const iconButtonClass = cn(
  "grid size-7 shrink-0 place-items-center rounded-full text-chat-faint transition-colors",
  "hover:bg-chat-raised hover:text-foreground",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
);

function QueuedMessageRow({
  item,
  isReplying,
  onSteer,
  onEdit,
  onRemove,
}: {
  item: QueuedChatMessage;
  isReplying: boolean;
  onSteer: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const extras = describeExtras(item);

  return (
    <div className="flex items-start gap-2 px-3 py-1.5">
      <HugeiconsIcon
        icon={Clock01Icon}
        size={14}
        className="mt-[5px] shrink-0 text-chat-faint"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 py-0.5">
        <p
          dir="auto"
          className="line-clamp-2 whitespace-pre-wrap break-words text-sm leading-5 text-foreground"
        >
          {item.message}
        </p>
        {extras && (
          <p className="text-xs leading-4 text-chat-faint">{extras}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onSteer}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-foreground transition-colors",
            "hover:bg-chat-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          )}
          title={
            isReplying
              ? t("Stop the current reply and send this now")
              : undefined
          }
        >
          <HugeiconsIcon icon={ArrowUp02Icon} size={13} strokeWidth={1.8} />
          {t("Send now")}
        </button>
        <button
          type="button"
          onClick={onEdit}
          className={iconButtonClass}
          aria-label={t("Edit queued message")}
          title={t("Edit")}
        >
          <HugeiconsIcon icon={PencilEdit02Icon} size={14} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          className={iconButtonClass}
          aria-label={t("Remove queued message")}
          title={t("Remove")}
        >
          <HugeiconsIcon icon={Cancel01Icon} size={14} />
        </button>
      </div>
    </div>
  );
}

function QueuedMessageEditor({
  item,
  onSave,
  onCancel,
}: {
  item: QueuedChatMessage;
  onSave: (message: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(item.message);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const trimmed = draft.trim();

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, []);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [draft]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    // Keep Enter and Escape from reaching the composer below.
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (trimmed) onSave(trimmed);
    }
  };

  return (
    <div className="px-2 py-1.5">
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        aria-label={t("Edit queued message")}
        dir="auto"
        rows={1}
        className={cn(
          "block w-full resize-none rounded-[12px] border border-border bg-card px-2.5 py-1.5 text-sm leading-5 text-foreground",
          "focus:border-chat-border-strong focus:outline-none focus:ring-[3px] focus:ring-accent/14"
        )}
      />
      <div className="mt-1.5 flex justify-end gap-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-7 rounded-full px-3 text-xs text-muted-foreground transition-colors hover:bg-chat-raised hover:text-foreground"
        >
          {t("Cancel")}
        </button>
        <button
          type="button"
          onClick={() => onSave(trimmed)}
          disabled={!trimmed}
          className="h-7 rounded-full bg-foreground px-3 text-xs font-medium text-background transition-opacity hover:bg-foreground/85 disabled:cursor-not-allowed disabled:opacity-25"
        >
          {t("Save")}
        </button>
      </div>
    </div>
  );
}
