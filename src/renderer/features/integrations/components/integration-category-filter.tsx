import { cn } from "@renderer/lib/utils";

export type IntegrationCategoryFilterOption = {
  id: string;
  label: string;
  count: number;
};

type IntegrationCategoryFilterProps = {
  options: IntegrationCategoryFilterOption[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
};

export function IntegrationCategoryFilter({
  options,
  value,
  onChange,
  className,
}: IntegrationCategoryFilterProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        className
      )}
    >
      {options.map((option) => {
        const isActive = value === option.id;

        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={isActive}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "bg-foreground/[0.09] text-foreground"
                : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
            )}
          >
            <span>{option.label}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-60">
              {option.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
