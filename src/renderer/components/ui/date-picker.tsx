import * as React from "react";
import { format } from "date-fns";
import { CalendarIcon } from "@phosphor-icons/react";

import { cn } from "../../lib/utils";
import { Calendar } from "./calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./popover";

interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

/** Date picker with calendar popover. Value/onChange use ISO date string (YYYY-MM-DD). */
export function DatePicker({
  value,
  onChange,
  placeholder = "mm/dd/yyyy",
  className,
  disabled,
}: DatePickerProps) {
  const date = value?.trim()
    ? new Date(value.trim() + "T12:00:00.000Z")
    : undefined;

  const handleSelect = (d: Date | undefined) => {
    if (!d) return;
    onChange(format(d, "yyyy-MM-dd"));
  };

  return (
    <Popover>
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
        <CalendarIcon className="h-4 w-4 shrink-0" />
        {date ? format(date, "MM/dd/yyyy") : <span>{placeholder}</span>}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={handleSelect}
        />
      </PopoverContent>
    </Popover>
  );
}
