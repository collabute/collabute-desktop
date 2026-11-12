import { createNumberFormat, getIntlLocale, t } from "@renderer/lib/i18n";
import { ClockIcon } from "@renderer/lib/hugeicons";
import * as React from "react";
import { cn } from "@renderer/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const PERIODS = ["AM", "PM"] as const;

type Period = (typeof PERIODS)[number];

interface TimePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}

interface ClockParts {
  hour12: number;
  minute: number;
  period: Period;
}

function parseClock(value: string): ClockParts {
  const [hourRaw, minuteRaw] = value.split(":");
  const hour24 = Number.parseInt(hourRaw ?? "9", 10);
  const minute = Number.parseInt(minuteRaw ?? "0", 10);
  const safeHour = Number.isFinite(hour24) ? ((hour24 % 24) + 24) % 24 : 9;
  const safeMinute = Number.isFinite(minute)
    ? Math.min(59, Math.max(0, minute))
    : 0;
  return {
    hour12: safeHour % 12 === 0 ? 12 : safeHour % 12,
    minute: safeMinute,
    period: safeHour >= 12 ? "PM" : "AM",
  };
}

function toHHmm(hour12: number, minute: number, period: Period): string {
  const hour24 = (hour12 % 12) + (period === "PM" ? 12 : 0);
  return `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const CLOCK_FORMAT = new Intl.DateTimeFormat(getIntlLocale(), {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function formatClock(value: string): string {
  const { hour12, minute, period } = parseClock(value);
  const date = new Date();
  date.setHours((hour12 % 12) + (period === "PM" ? 12 : 0), minute, 0, 0);
  return CLOCK_FORMAT.format(date);
}

/** "AM"/"PM" as the app language writes them ("ق.ظ."/"ب.ظ.", "ص"/"م"). */
function periodLabel(period: Period): string {
  const date = new Date(2000, 0, 1, period === "PM" ? 15 : 9);
  return (
    CLOCK_FORMAT.formatToParts(date).find((part) => part.type === "dayPeriod")
      ?.value ?? period
  );
}

const NUMBER_FORMAT = createNumberFormat({
  useGrouping: false,
});

function TimeColumn<T extends string | number>({
  label,
  labelledBy,
  items,
  value,
  onChange,
  formatItem,
  active,
}: {
  label: string;
  labelledBy: string;
  items: readonly T[];
  value: T;
  onChange: (value: T) => void;
  formatItem?: (value: T) => string;
  active: boolean;
}) {
  const selectedRef = React.useRef<HTMLButtonElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!active || !selectedRef.current || !listRef.current) return;
    const list = listRef.current;
    const selected = selectedRef.current;
    list.scrollTop =
      selected.offsetTop - list.clientHeight / 2 + selected.clientHeight / 2;
  }, [active, value]);

  const move = (delta: number) => {
    const index = items.indexOf(value);
    const next = items[index + delta];
    if (next !== undefined) onChange(next);
  };

  return (
    <div className="flex min-w-12 flex-col">
      <p id={labelledBy} className="px-2 pb-1.5 text-xs text-muted-foreground">
        {label}
      </p>
      <div
        ref={listRef}
        role="listbox"
        aria-labelledby={labelledBy}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            move(1);
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            move(-1);
          }
        }}
        className="flex max-h-48 flex-col gap-0.5 overflow-y-auto outline-none [scrollbar-gutter:stable] focus-visible:ring-1 focus-visible:ring-ring/50"
      >
        {items.map((item) => {
          const selected = item === value;
          return (
            <button
              key={String(item)}
              ref={selected ? selectedRef : undefined}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={-1}
              onClick={() => onChange(item)}
              className={cn(
                "rounded-[10px] px-2.5 py-1.5 text-center text-small tabular-nums transition-colors",
                selected
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
              )}
            >
              {formatItem ? formatItem(item) : String(item)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Time picker with hour / minute / period popover. Value/onChange use 24h `HH:mm`. */
export function TimePicker({
  id,
  value,
  onChange,
  className,
  disabled,
}: TimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const labelId = React.useId();
  const clock = parseClock(value);

  const commit = (next: Partial<ClockParts>) => {
    onChange(
      toHHmm(
        next.hour12 ?? clock.hour12,
        next.minute ?? clock.minute,
        next.period ?? clock.period
      )
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        type="button"
        disabled={disabled}
        aria-label={t("Time")}
        className={cn(
          "group flex h-8 w-full min-w-0 items-center justify-between rounded-[var(--radius)] border border-field bg-input/30 px-2.5 py-1 pe-3 text-xs text-foreground outline-none transition-colors",
          "hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
          "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
      >
        <span className="tabular-nums">{formatClock(value)}</span>
        <ClockIcon
          aria-hidden
          className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground"
          weight="bold"
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <div className="flex gap-1.5">
          <TimeColumn
            label={t("Hour")}
            labelledBy={`${labelId}-hour`}
            items={HOURS}
            value={clock.hour12}
            active={open}
            formatItem={(hour) => NUMBER_FORMAT.format(hour)}
            onChange={(hour12) => commit({ hour12 })}
          />
          <TimeColumn
            label={t("Minute")}
            labelledBy={`${labelId}-minute`}
            items={MINUTES}
            value={clock.minute}
            active={open}
            formatItem={(minute) =>
              NUMBER_FORMAT.format(minute).padStart(2, NUMBER_FORMAT.format(0))
            }
            onChange={(minute) => commit({ minute })}
          />
          <TimeColumn
            label={t("Period")}
            labelledBy={`${labelId}-period`}
            items={PERIODS}
            value={clock.period}
            active={open}
            formatItem={periodLabel}
            onChange={(period) => commit({ period })}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
