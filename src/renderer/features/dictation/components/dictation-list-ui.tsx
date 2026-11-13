import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

/**
 * Dictionary, Snippets and Transforms share one quiet look: a display heading
 * with a text action, a one-line description, then hairline rows. Adding and
 * editing happen in a small sheet, never in forms left open on the page.
 */
export function ListSection({
  id,
  title,
  description,
  actionLabel,
  onAction,
  actionDisabled,
  notice,
  children,
}: {
  id: string;
  title: string;
  description: ReactNode;
  actionLabel: string;
  onAction: () => void;
  actionDisabled?: boolean;
  /** A line under the description: a save error or a limit note. */
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="font-display text-[22px] leading-tight text-foreground">
          {title}
        </h2>
        <button
          type="button"
          onClick={onAction}
          disabled={actionDisabled}
          className="shrink-0 rounded-sm text-small text-lavender transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
        >
          {actionLabel}
        </button>
      </div>
      <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">{description}</p>
      {notice ? <div className="mt-2">{notice}</div> : null}
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

/** One hairline row. */
export function ListRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "group flex min-h-11 items-center gap-3 border-b border-border py-2.5",
        className
      )}
    >
      {children}
    </div>
  );
}

/** The muted line shown when a list is empty. */
export function ListEmpty({ children }: { children: ReactNode }) {
  return <p className="border-b border-border py-3 text-small text-muted-foreground">{children}</p>;
}

/** A quiet tag on the end of a row ("Learned", "Built in"). */
export function RowTag({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className="shrink-0 rounded-full border border-border px-2 py-px text-meta text-muted-foreground"
    >
      {children}
    </span>
  );
}

/** Edit and delete, shown on hover or focus. */
export function RowActions({
  name,
  disabled,
  onEdit,
  onDelete,
}: {
  name: string;
  disabled?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="rounded-full"
        aria-label={t("Edit {word}", { word: name })}
        title={t("Edit")}
        disabled={disabled}
        onClick={onEdit}
      >
        <HugeiconsIcon icon={PencilEdit02Icon} size={14} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="rounded-full hover:text-destructive"
        aria-label={t("Delete {word}", { word: name })}
        title={t("Delete")}
        disabled={disabled}
        onClick={onDelete}
      >
        <HugeiconsIcon icon={Delete02Icon} size={14} />
      </Button>
    </div>
  );
}

/** A labelled field in a sheet. */
export function SheetField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-meta text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** The small sheet that adds or edits one item. */
export function EntrySheet({
  open,
  title,
  description,
  error,
  saving,
  onClose,
  onSubmit,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  error: string | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="space-y-3">{children}</div>
          {error ? (
            <InlineNotice tone="error" role="alert">
              {error}
            </InlineNotice>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {t("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** ⌘↩ / Ctrl↩ in a textarea submits its form. */
export function submitOnModEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
}
