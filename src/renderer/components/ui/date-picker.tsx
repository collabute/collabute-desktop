import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import * as React from "react";
import { format } from "date-fns";
import { cn } from "@renderer/lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const DISPLAY_DATE = new Intl.DateTimeFormat(getIntlLocale(), {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "UTC",
});

interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  /** date-fns pattern. Omit to format for the app language. */
  displayFormat?: string;
  clearLabel?: string;
  className?: string;
  disabled?: boolean;
}

/** Date picker with calendar popover. Value/onChange use ISO date string (YYYY-MM-DD). */
export function DatePicker({
  value,
  onChange,
  onClear,
  placeholder = t("Pick a date"),
  displayFormat,
  clearLabel = t("Clear date"),
  className,
  disabled,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const date = value?.trim()
    ? new Date(value.trim() + "T12:00:00.000Z")
    : undefined;

  const handleSelect = (d: Date | undefined) => {
    if (!d) return;
    onChange(format(d, "yyyy-MM-dd"));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        disabled={disabled}
        className={cn(
          "inline-flex h-7 w-full items-center justify-start gap-2 rounded-md border border-border bg-transparent px-2.5 py-1 text-xs font-normal",
          "hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          "disabled:pointer-events-none disabled:opacity-50",
          !date && "text-muted-foreground",
          className
        )}
      >
        <HugeiconsIcon icon={Calendar01Icon} className="h-4 w-4 shrink-0" />
        {date ? (
          displayFormat ? (
            format(date, displayFormat)
          ) : (
            DISPLAY_DATE.format(date)
          )
        ) : (
          <span>{placeholder}</span>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="overflow-hidden rounded-[inherit]">
          <Calendar mode="single" selected={date} onSelect={handleSelect} />
          {date && onClear ? (
            <div className="border-t border-border/70 p-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="w-full justify-center"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
              >
                {clearLabel}
              </Button>
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
