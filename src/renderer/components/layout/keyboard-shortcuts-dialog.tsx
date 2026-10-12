import { t } from "@renderer/lib/i18n";
import { useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@renderer/components/ui/dialog";
import { APP_SHORTCUTS, usesMacShortcuts } from "@renderer/lib/ui/shortcuts";

export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const modifier = usesMacShortcuts() ? "⌘" : "Ctrl";
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={() => {
          returnFocus.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          if (returnFocus.current?.isConnected) {
            event.preventDefault();
            returnFocus.current.focus();
          }
        }}
      >
        <DialogTitle>{t("Keyboard shortcuts")}</DialogTitle>
        <DialogDescription>
          {t("Move around Collabute without leaving the keyboard.")}
        </DialogDescription>
        <dl className="mt-5 divide-y divide-border/60">
          {APP_SHORTCUTS.map((shortcut) => (
            <div
              key={shortcut.label}
              className="flex items-center justify-between gap-4 py-3"
            >
              <dt className="text-sm">{shortcut.label}</dt>
              <dd
                dir="ltr"
                className="flex shrink-0 gap-1 text-xs text-muted-foreground"
              >
                {[
                  modifier,
                  ...("shift" in shortcut ? ["⇧"] : []),
                  shortcut.key,
                ].map((key) => (
                  <kbd
                    key={key}
                    className="min-w-6 rounded-[6px] border border-border bg-muted/50 px-1.5 py-1 text-center font-sans"
                  >
                    {key}
                  </kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          {t(
            "In a message, Enter sends and Shift + Enter adds a new line. Escape closes the current menu or dialog. Workspace shortcuts pause while a dialog is open."
          )}
          {usesMacShortcuts()
            ? ` ${t("Double-tap the dictation shortcut to start, then tap it once to finish and paste. Change it in Settings → Dictation.")}`
            : ""}
        </p>
      </DialogContent>
    </Dialog>
  );
}
