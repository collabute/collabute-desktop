import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import type { BrowserTabState } from "@shared/types/browser";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { hostLabel } from "../lib/address-input";

interface BrowserTabStripProps {
  tabs: BrowserTabState[];
  activeTabId: string | null;
  agentTabId: string | null;
  onActivate: (tabId: string) => void;
  onClose: (tabId: string) => void;
  onNewTab: () => void;
  onClosePane: () => void;
}

function tabTitle(tab: BrowserTabState): string {
  if (tab.title.trim()) return tab.title.trim();
  if (!tab.url || tab.url === "about:blank") return t("New tab");
  return hostLabel(tab.url);
}

export function BrowserTabStrip({
  tabs,
  activeTabId,
  agentTabId,
  onActivate,
  onClose,
  onNewTab,
  onClosePane,
}: BrowserTabStripProps) {
  return (
    <div className="flex h-9 items-center gap-1 px-1.5">
      <div
        role="tablist"
        aria-label={t("Browser tabs")}
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
      >
        {tabs.map((tab) => {
          const active = tab.tabId === activeTabId;
          const title = tabTitle(tab);
          return (
            <div
              key={tab.tabId}
              className={cn(
                "group/tab flex h-7 min-w-[72px] max-w-[200px] flex-1 items-center rounded-[10px] ps-2.5 pe-1 transition-colors",
                active
                  ? "border border-border bg-card text-foreground shadow-sm"
                  : "border border-transparent text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                title={tab.url || title}
                onClick={() => onActivate(tab.tabId)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-start text-meta outline-none focus-visible:underline"
              >
                {tab.loading || tab.tabId === agentTabId ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      tab.tabId === agentTabId
                        ? "bg-lavender animate-pulse"
                        : "bg-muted-foreground/60 animate-pulse"
                    )}
                  />
                ) : null}
                <span dir="auto" className="truncate">
                  {title}
                </span>
              </button>
              <button
                type="button"
                aria-label={t("Close {title}", { title })}
                onClick={() => onClose(tab.tabId)}
                className={cn(
                  "ms-0.5 grid size-5 shrink-0 place-items-center rounded-md text-muted-foreground transition-opacity hover:bg-foreground/[0.06] hover:text-foreground",
                  active
                    ? "opacity-100"
                    : "opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100"
                )}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={12} />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          aria-label={t("New tab")}
          title={t("New tab")}
          onClick={onNewTab}
          className="grid size-7 shrink-0 place-items-center rounded-[10px] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
        >
          <HugeiconsIcon icon={Add01Icon} size={14} />
        </button>
      </div>
      <button
        type="button"
        aria-label={t("Close browser")}
        title={t("Close browser")}
        onClick={onClosePane}
        className="grid size-7 shrink-0 place-items-center rounded-[10px] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </button>
    </div>
  );
}
