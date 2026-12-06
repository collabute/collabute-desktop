import { isRtl } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number | string;
}

type TabsVariant = "segmented" | "underline" | "pill";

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
    if (e.altKey || e.ctrlKey || e.metaKey || !tabs.length) return;
    let nextIndex: number;
    // Left/right follow reading direction: in RTL the previous tab is on the right.
    const previousKey = isRtl() ? "ArrowRight" : "ArrowLeft";
    const nextKey = isRtl() ? "ArrowLeft" : "ArrowRight";
    if (e.key === previousKey || e.key === "ArrowUp")
      nextIndex = (activeIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === nextKey || e.key === "ArrowDown")
      nextIndex = (activeIndex + 1) % tabs.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = tabs.length - 1;
    else return;
    e.preventDefault();
    onChange(tabs[nextIndex].id);
    const tabButtons =
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabButtons[nextIndex]?.focus();
  };

  const isSegmented = variant === "segmented";
  const isPill = variant === "pill";

  return (
    <div
      className={cn(
        isSegmented
          ? "inline-flex max-w-full rounded-xl bg-muted/70 p-1"
          : "min-w-0 max-w-full overflow-x-auto overflow-y-hidden",
        !isSegmented && !isPill && showTrack && "border-b border-border",
        className
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn(
          "flex select-none",
          isSegmented
            ? "gap-0.5 overflow-x-auto overflow-y-hidden"
            : isPill
              ? "gap-1"
              : "gap-4 sm:gap-6"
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
                "relative flex shrink-0 items-center gap-1.5 whitespace-nowrap text-small font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isPill
                  ? cn(
                      "h-8 rounded-full px-3.5",
                      isActive
                        ? "bg-foreground/[0.08] text-foreground"
                        : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
                    )
                  : isSegmented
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
