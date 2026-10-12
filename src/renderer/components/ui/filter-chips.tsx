import { t } from "@renderer/lib/i18n";
import type { RefObject } from "react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";

/** Pill chip used by list toolbars for quick filters, sort and filter triggers. */
const CHIP_BASE =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-medium outline-none transition-colors duration-[var(--motion-fast)] focus-visible:ring-2 focus-visible:ring-ring/50";
const CHIP_IDLE =
  "border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground";
const CHIP_ACTIVE = "border-transparent bg-primary text-primary-foreground";
/** A trigger with applied filters: outlined, not filled. */
const CHIP_ENGAGED = "border-foreground/30 text-foreground";

export function chipClassName(
  state: "idle" | "active" | "engaged" = "idle",
  className?: string
): string {
  return cn(
    CHIP_BASE,
    state === "active"
      ? CHIP_ACTIVE
      : state === "engaged"
        ? CHIP_ENGAGED
        : CHIP_IDLE,
    className
  );
}

/** Count bubble that sits inside a chip. */
export function ChipCount({ count }: { count: number }) {
  return (
    <span className="-me-1 flex size-[18px] items-center justify-center rounded-full bg-primary font-mono text-micro text-primary-foreground">
      {count}
    </span>
  );
}

export function ToolbarSearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  inputRef,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  inputRef?: RefObject<HTMLInputElement>;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex h-8 min-w-0 items-center gap-2 rounded-full border border-border px-3.5 transition-colors duration-[var(--motion-fast)] focus-within:border-foreground/30 hover:border-foreground/20",
        className
      )}
    >
      <MagnifyingGlassIcon
        size={14}
        className="shrink-0 text-muted-foreground"
      />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/80"
        aria-label={ariaLabel}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("Clear search")}
          className="-me-1.5 flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={11} />
        </button>
      ) : null}
    </label>
  );
}

export interface FilterPill {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Removable pills for applied filters, with Clear all. */
export function FilterPillRow({
  pills,
  onClearAll,
}: {
  pills: FilterPill[];
  onClearAll: () => void;
}) {
  if (pills.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {pills.map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={pill.onRemove}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-muted/60 ps-3 pe-2 text-[11.5px] text-foreground transition-colors hover:border-foreground/25"
            aria-label={t("Remove {name} filter", { name: pill.label })}
          >
            <span>{pill.label}</span>
            <HugeiconsIcon icon={Cancel01Icon} size={10} />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onClearAll}
        className="text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {t("Clear all")}
      </button>
    </div>
  );
}

/** Checkbox row inside a filter popover. */
export function FilterCheckboxRow({
  id,
  label,
  checked,
  onChange,
  count,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: () => void;
  count?: number;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between rounded-[8px] px-2 py-1.5 hover:bg-muted"
    >
      <span className="text-xs text-foreground">{label}</span>
      <span className="ms-3 flex items-center gap-2">
        {typeof count === "number" && (
          <span className="font-mono text-[10.5px] text-muted-foreground">
            {count}
          </span>
        )}
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="h-3.5 w-3.5 rounded border-border bg-transparent accent-[var(--accent)]"
        />
      </span>
    </label>
  );
}
