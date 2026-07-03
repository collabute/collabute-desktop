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
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-muted/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            )}
          >
            <span>{option.label}</span>
            <span className={cn(isActive ? "opacity-80" : "opacity-70")}>
              {option.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
