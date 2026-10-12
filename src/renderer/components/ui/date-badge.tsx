import { getIntlLocale } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

export type DateBadgeVariant = "default" | "accent";

interface DateBadgeProps {
  date: string | Date;
  className?: string;
  variant?: "default" | "upcoming";
}

function getDateParts(date: string | Date): { month: string; day: string } {
  const d = date instanceof Date ? date : new Date(date);
  return {
    month: d
      .toLocaleDateString(getIntlLocale(), { month: "short" })
      .toUpperCase(),
    day: d.getDate().toString(),
  };
}

export function DateBadge({
  date,
  className,
  variant = "default",
}: DateBadgeProps) {
  const { month, day } = getDateParts(date);
  const isUpcoming = variant === "upcoming";

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center w-10 h-10 rounded-3xl border shrink-0",
        isUpcoming ? "bg-accent border-accent/70" : "bg-muted/80 border-border",
        className
      )}
    >
      <span
        className={cn(
          "text-[9px] font-medium leading-none tracking-wide",
          isUpcoming ? "text-black" : "text-accent/90"
        )}
      >
        {month}
      </span>
      <span
        className={cn(
          "text-[15px] font-semibold leading-none mt-0.5",
          isUpcoming ? "text-black" : "text-accent"
        )}
      >
        {day}
      </span>
    </div>
  );
}
