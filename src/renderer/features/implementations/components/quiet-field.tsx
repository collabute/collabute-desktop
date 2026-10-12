import { t } from "@renderer/lib/i18n";
import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CaretDownIcon } from "@renderer/lib/hugeicons";
import { Input } from "@renderer/components/ui/input";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@renderer/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@renderer/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@renderer/components/ui/select";
import { cn } from "@renderer/lib/utils";

const quietControlClassName =
  "h-7 min-w-0 max-w-[14rem] rounded-sm border-border/50 bg-transparent px-2 text-meta shadow-none";

const quietItemClassName =
  "min-h-7 rounded-sm border-transparent px-2 py-1 text-meta shadow-none hover:border-transparent hover:bg-muted hover:shadow-none focus:border-transparent focus:bg-muted focus:shadow-none data-[highlighted]:border-transparent data-[highlighted]:bg-muted data-[highlighted]:shadow-none data-[state=checked]:border-transparent data-[state=checked]:bg-muted/80 data-[state=checked]:shadow-none";

export function QuietSelect({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  "aria-label": string;
  className?: string;
}) {
  const selected = options.find((option) => option.value === value);

  return (
    <Select
      value={value || undefined}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          quietControlClassName,
          "w-auto gap-1 [&_svg]:size-3",
          className
        )}
      >
        {selected?.label ??
          (value || (
            <span className="text-muted-foreground">
              {placeholder ?? t("Choose")}
            </span>
          ))}
      </SelectTrigger>
      <SelectContent className="rounded-md border-border/50 bg-popover shadow-sm backdrop-blur-none">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            className={quietItemClassName}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export type QuietSearchOption = {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
};

export function QuietSearchSelect({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  loading = false,
  loadingMessage = t("Loading…"),
  errorMessage,
  onRetry,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  options: QuietSearchOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  loading?: boolean;
  loadingMessage?: string;
  errorMessage?: string;
  onRetry?: () => void;
  "aria-label": string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const deferredQuery = useDeferredValue(searchQuery.trim().toLowerCase());
  const selected = options.find((option) => option.value === value);

  const filtered = deferredQuery
    ? options.filter((option) => {
        const haystack =
          `${option.label} ${option.value} ${option.hint ?? ""}`.toLowerCase();
        return haystack.includes(deferredQuery);
      })
    : options;

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const emptyCopy = errorMessage
    ? errorMessage
    : loading
      ? loadingMessage
      : deferredQuery
        ? t("No matches.")
        : (emptyMessage ?? t("Nothing to choose."));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="listbox"
          disabled={disabled}
          className={cn(
            quietControlClassName,
            "inline-flex w-44 items-center justify-between gap-1 text-start disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        >
          <span
            className={cn(
              "min-w-0 truncate",
              selected ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {selected?.label ??
              (loading ? loadingMessage : (placeholder ?? t("Choose")))}
          </span>
          <CaretDownIcon
            className="h-3 w-3 shrink-0 text-muted-foreground"
            weight="bold"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-64 max-w-[calc(100vw-2rem)] overflow-hidden p-0 backdrop-blur-none"
      >
        <Command shouldFilter={false} className="rounded-md bg-popover">
          <CommandInput
            ref={inputRef}
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder={searchPlaceholder ?? t("Search…")}
            className="h-9 py-2 text-meta"
          />
          <CommandList className="min-h-0 max-h-56 p-1">
            {loading && options.length === 0 ? (
              <div className="px-2 py-3 text-meta text-muted-foreground">
                {loadingMessage}
              </div>
            ) : filtered.length === 0 ? (
              <CommandEmpty className="py-4 text-meta">
                <span>{emptyCopy}</span>
                {errorMessage && onRetry ? (
                  <button
                    type="button"
                    onClick={() => {
                      onRetry();
                    }}
                    className="mt-1 block w-full text-meta font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    {t("Retry")}
                  </button>
                ) : null}
              </CommandEmpty>
            ) : (
              filtered.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={cn(
                    quietItemClassName,
                    "min-h-8 justify-between gap-2 py-1.5"
                  )}
                >
                  <span className="min-w-0 truncate">{option.label}</span>
                  {option.hint ? (
                    <span className="shrink-0 text-micro text-muted-foreground">
                      {option.hint}
                    </span>
                  ) : null}
                </CommandItem>
              ))
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function QuietInput({
  value,
  onChange,
  onEnter,
  disabled,
  placeholder,
  invalid,
  describedBy,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  disabled?: boolean;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  "aria-label": string;
  className?: string;
}) {
  return (
    <Input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        onEnter?.();
      }}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      className={cn(quietControlClassName, className)}
    />
  );
}

export function QuietFieldRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
  );
}
