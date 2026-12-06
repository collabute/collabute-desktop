import { useEffect, useRef, useState } from "react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";

/** Copies `text`; the icon turns into a tick for a moment. */
export function DictationCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    []
  );

  const label = copied ? t("Copied") : t("Copy");
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] duration-200 ease-out hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
      onClick={() => {
        void window.collabute.clipboard.writeText(text).then(() => {
          setCopied(true);
          if (timer.current !== null) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <span className="relative grid size-3.5 place-items-center">
        <HugeiconsIcon
          icon={Copy01Icon}
          className={cn(
            "col-start-1 row-start-1 size-3.5 transition-[opacity,scale] duration-200 ease-[var(--ease-out-strong)]",
            copied ? "scale-75 opacity-0" : "scale-100 opacity-100"
          )}
        />
        <HugeiconsIcon
          icon={Tick02Icon}
          className={cn(
            "col-start-1 row-start-1 size-3.5 text-[var(--tone-mint)] transition-[opacity,scale] duration-200 ease-[var(--ease-out-strong)]",
            copied ? "scale-100 opacity-100" : "scale-75 opacity-0"
          )}
        />
      </span>
    </button>
  );
}
