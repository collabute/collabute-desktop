import * as React from "react";
import { DayPicker, DayFlag, SelectionState, UI } from "react-day-picker";
import { DayPicker as PersianDayPicker } from "react-day-picker/persian";
import { ar } from "react-day-picker/locale";
import { getAppLanguage, getTextDirection } from "@renderer/lib/i18n";

import { cn } from "@renderer/lib/utils";
import { buttonVariants } from "./button";
import { CaretLeftIcon, CaretRightIcon } from "@renderer/lib/hugeicons";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

// Persian gets the Jalali (Solar Hijri) calendar, matching how fa-IR formats
// dates everywhere else; Arabic keeps Gregorian with Arabic labels.
const language = getAppLanguage();
const LocalizedDayPicker = (
  language === "fa" ? PersianDayPicker : DayPicker
) as typeof DayPicker;
const calendarLocale = language === "ar" ? ar : undefined;
const calendarDir = getTextDirection();

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <LocalizedDayPicker
      locale={calendarLocale}
      dir={calendarDir}
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        [UI.Root]: "rdp-root",
        [UI.Months]: "flex flex-col sm:flex-row gap-2",
        [UI.Month]: "flex flex-col gap-4",
        [UI.MonthCaption]: "flex justify-center pt-1 relative items-center",
        [UI.CaptionLabel]: "text-sm font-medium",
        [UI.Nav]: "flex items-center gap-1",
        [UI.PreviousMonthButton]: cn(
          buttonVariants({ variant: "ghost" }),
          "absolute start-1 h-7 w-7 p-0 opacity-70 hover:opacity-100"
        ),
        [UI.NextMonthButton]: cn(
          buttonVariants({ variant: "ghost" }),
          "absolute end-1 h-7 w-7 p-0 opacity-70 hover:opacity-100"
        ),
        [UI.MonthGrid]: "w-full border-collapse space-y-1",
        [UI.Weekdays]: "flex",
        [UI.Weekday]:
          "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
        [UI.Week]: "flex w-full mt-2",
        [UI.Day]:
          "relative p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent/50 first:[&:has([aria-selected])]:rounded-s-md last:[&:has([aria-selected])]:rounded-e-md",
        [UI.DayButton]: cn(
          buttonVariants({ variant: "ghost" }),
          "h-8 w-8 p-0 font-normal aria-selected:opacity-100 rounded-md"
        ),
        [SelectionState.selected]:
          "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground rounded-md",
        [DayFlag.today]: "bg-accent/20 text-accent-foreground rounded-md",
        [DayFlag.outside]:
          "text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground",
        [DayFlag.disabled]: "text-muted-foreground opacity-50",
        [SelectionState.range_middle]:
          "aria-selected:bg-accent/50 aria-selected:text-accent-foreground",
        [DayFlag.hidden]: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: chevronClassName, ...rest }) => {
          const Icon = orientation === "left" ? CaretLeftIcon : CaretRightIcon;
          return (
            <Icon
              className={cn("h-4 w-4 rtl:-scale-x-100", chevronClassName)}
              weight="bold"
              {...rest}
            />
          );
        },
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
