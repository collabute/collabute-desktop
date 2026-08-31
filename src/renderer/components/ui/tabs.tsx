import { cn } from "@renderer/lib/utils";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number | string;
}

type TabsVariant = "segmented" | "underline";

interface TabsProps<T extends string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  ariaLabel: string;
  className?: string;
  variant?: TabsVariant;
  /** Underline track under the tab row. Default true. */
  showTrack?: boolean;
}

export function Tabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  className,
  variant = "underline",
  showTrack = true,
}: TabsProps<T>) {
  const activeIndex = tabs.findIndex((t) => t.id === activeTab);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = tabs[Math.max(0, activeIndex - 1)];
      if (next) onChange(next.id);
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = tabs[Math.min(tabs.length - 1, activeIndex + 1)];
      if (next) onChange(next.id);
    } else if (e.key === "Home") {
      e.preventDefault();
      if (tabs[0]) onChange(tabs[0].id);
    } else if (e.key === "End") {
      e.preventDefault();
      const last = tabs[tabs.length - 1];
      if (last) onChange(last.id);
    }
  };

  const isSegmented = variant === "segmented";

  return (
    <div
      className={cn(
        isSegmented
          ? "inline-flex rounded-lg bg-muted p-1"
          : showTrack && "border-b border-border",
        className
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn(
          "flex",
          isSegmented ? "gap-0.5" : "-mb-px gap-6"
        )}
        onKeyDown={handleKeyDown}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                "relative flex items-center gap-1.5 text-sm font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isSegmented
                  ? cn(
                      "rounded-md px-3 py-1.5",
                      isActive
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )
                  : cn(
                      "border-b-2 pb-2.5 pt-1",
                      isActive
                        ? "border-foreground text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )
              )}
            >
              {tab.icon && (
                <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">
                  {tab.icon}
                </span>
              )}
              {tab.label}
              {tab.badge != null && (
                <span className="text-xs font-normal text-muted-foreground tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
