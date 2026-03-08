import { cn } from "../../lib/utils";

export type DateBadgeVariant = "default" | "accent";

interface DateBadgeProps {
  date: string | Date;
  className?: string;
  variant?: DateBadgeVariant;
}

function getDateParts(date: string | Date): { month: string; day: string } {
  const d = date instanceof Date ? date : new Date(date);
  return {
    month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
    day: d.getDate().toString(),
  };
}

export function DateBadge({
  date,
  className,
  variant = "default",
}: DateBadgeProps) {
  const { month, day } = getDateParts(date);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center w-10 h-10 rounded-md shrink-0",
        variant === "default" && "bg-muted/80 border border-border",
        variant === "accent" && "bg-accent border border-accent",
        className
      )}
    >
      <span
        className={cn(
          "text-[9px] font-medium leading-none tracking-wide",
          variant === "default" && "text-accent/90",
          variant === "accent" && "text-black"
        )}
      >
        {month}
      </span>
      <span
        className={cn(
          "text-[15px] font-semibold leading-none mt-0.5",
          variant === "default" && "text-accent",
          variant === "accent" && "text-black"
        )}
      >
        {day}
      </span>
    </div>
  );
}
