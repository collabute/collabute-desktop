import { useId } from "react";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  safeCalendarColor,
  withValidDefault,
  writableCalendars,
  type CalendarDraft,
} from "@renderer/features/integrations/lib/caldav-form";
import type { CaldavCalendar } from "@shared/types";

interface CaldavCalendarPickerProps {
  calendars: CaldavCalendar[];
  draft: CalendarDraft;
  onChange: (draft: CalendarDraft) => void;
  disabled?: boolean;
}

function calendarName(calendar: CaldavCalendar): string {
  return calendar.displayName?.trim() || t("Untitled calendar");
}

/** Step 3: which calendars sync, and where new events land. */
export function CaldavCalendarPicker({
  calendars,
  draft,
  onChange,
  disabled,
}: CaldavCalendarPickerProps) {
  const listLabelId = useId();
  const writeLabelId = useId();
  const writable = writableCalendars(calendars, draft);

  const toggle = (calendar: CaldavCalendar) => {
    const next: CalendarDraft = {
      ...draft,
      syncEnabled: {
        ...draft.syncEnabled,
        [calendar.id]: !draft.syncEnabled[calendar.id],
      },
    };
    onChange(withValidDefault(calendars, next));
  };

  if (calendars.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs leading-relaxed text-muted-foreground">
        {t(
          "We connected the account but didn't find any calendars yet. New calendars show up here once they exist."
        )}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p id={listLabelId} className="text-xs font-medium text-muted-foreground">
          {t("Calendars to sync")}
        </p>
        <ul
          aria-labelledby={listLabelId}
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          {calendars.map((calendar) => {
            const checked = Boolean(draft.syncEnabled[calendar.id]);
            const color = safeCalendarColor(calendar.color);
            const name = calendarName(calendar);
            return (
              <li
                key={calendar.id}
                className="border-t border-border first:border-t-0"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={disabled}
                  onClick={() => toggle(calendar)}
                  className="flex w-full items-center gap-3 px-3.5 py-2.5 text-start outline-none transition-colors duration-[var(--motion-fast)] hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.05] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-[var(--motion-fast)]",
                      checked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-field bg-background"
                    )}
                  >
                    {checked ? (
                      <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                    ) : null}
                  </span>
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                    style={{
                      backgroundColor: color ?? "var(--muted-foreground)",
                    }}
                  />
                  <span
                    dir="auto"
                    className={cn(
                      "min-w-0 flex-1 truncate text-[13px]",
                      checked ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {name}
                  </span>
                  {calendar.readOnly ? (
                    <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                      {t("Read-only")}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        <p id={writeLabelId} className="text-xs font-medium text-muted-foreground">
          {t("New events go to")}
        </p>
        {writable.length > 0 ? (
          <Select
            value={draft.defaultForWrites ?? undefined}
            onValueChange={(value) =>
              onChange({ ...draft, defaultForWrites: value })
            }
            disabled={disabled}
          >
            <SelectTrigger aria-labelledby={writeLabelId} className="h-9">
              <SelectValue placeholder={t("Choose a calendar")} />
            </SelectTrigger>
            <SelectContent>
              {writable.map((calendar) => (
                <SelectItem key={calendar.id} value={calendar.id}>
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          safeCalendarColor(calendar.color) ??
                          "var(--muted-foreground)",
                      }}
                    />
                    <span dir="auto">{calendarName(calendar)}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              "None of the selected calendars accept new events. Turn on a calendar that isn't read-only to pick one."
            )}
          </p>
        )}
      </div>
    </div>
  );
}
