import { cn } from "../../lib/utils";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number | string;
}

interface TabsProps<T extends string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  className,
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

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("flex gap-1.5", className)}
      onKeyDown={handleKeyDown}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          tabIndex={activeTab === tab.id ? 0 : -1}
          onClick={() => onChange(tab.id)}
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            activeTab === tab.id
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
          )}
        >
          {tab.icon && (
            <span className="[&>svg]:w-3.5 [&>svg]:h-3.5 shrink-0">
              {tab.icon}
            </span>
          )}
          {tab.label}
          {tab.badge != null && (
            <span className="ml-0.5 px-1 py-0.5 text-[9px] rounded-full bg-primary text-primary-foreground font-medium min-w-[1rem] text-center">
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
