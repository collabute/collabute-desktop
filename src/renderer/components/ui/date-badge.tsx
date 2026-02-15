import { cn } from "../../lib/utils";

interface DateBadgeProps {
  date: string | Date;
  className?: string;
}

function getDateParts(date: string | Date): { month: string; day: string } {
  const d = date instanceof Date ? date : new Date(date);
  return {
    month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
    day: d.getDate().toString(),
  };
}

export function DateBadge({ date, className }: DateBadgeProps) {
  const { month, day } = getDateParts(date);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center w-10 h-10 rounded-md bg-muted/80 border border-border shrink-0",
        className
      )}
    >
      <span className="text-[9px] font-medium text-accent/90 leading-none tracking-wide">
        {month}
      </span>
      <span className="text-[15px] font-semibold text-accent leading-none mt-0.5">
        {day}
      </span>
    </div>
  );
}
