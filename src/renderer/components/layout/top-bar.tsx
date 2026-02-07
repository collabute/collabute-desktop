import { useState, useRef, useEffect } from "react";
import { ArrowLeftIcon, SidebarSimpleIcon, MagnifyingGlassIcon, BellIcon, PlusIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { InboxDropdown } from "./inbox-dropdown";
import { SearchDropdown } from "./search-dropdown";
import { MemoryPopover } from "../memory";
import { trackSearchAction } from "../../lib/analytics/helpers";

type ActiveView = "home" | "meetings" | "tasks" | "insights" | "settings";

interface TopBarProps {
  activeView: ActiveView;
  canGoBack: boolean;
  onBack: () => void;
  onToggleSidebar: () => void;
  isSidebarCollapsed: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onStartRecording?: () => void;
  onNewConversation?: () => void;
  onSelectMeeting: (meetingId: string) => void;
  onViewAllResults: () => void;
}

function getSearchPlaceholder(view: ActiveView): string {
  switch (view) {
    case "meetings":
      return "Search meetings...";
    case "home":
      return "Search...";
    default:
      return "Search...";
  }
}

export function TopBar({
  activeView,
  canGoBack,
  onBack,
  onToggleSidebar,
  isSidebarCollapsed: _isSidebarCollapsed,
  searchQuery,
  onSearchChange,
  onStartRecording,
  onNewConversation,
  onSelectMeeting,
  onViewAllResults,
}: TopBarProps) {
  const [showInbox, setShowInbox] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [unreadCount, _setUnreadCount] = useState(0);
  const inboxButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isSearchOpen = isSearchFocused && searchQuery.trim().length > 0;

  // Track search opened
  useEffect(() => {
    if (isSearchFocused) {
      trackSearchAction("OPENED_FROM_DASHBOARD", {
        trigger: "search_input_focus",
      });
    }
  }, [isSearchFocused]);

  return (
    <header className="h-11 bg-background border-b border-border flex items-center shrink-0">
      {/* Left section - traffic lights space + navigation */}
      <div className="flex items-center h-full drag-region">
        {/* Traffic lights space (macOS) */}
        <div className="w-[78px] h-full" />

        {/* Navigation buttons */}
        <div className="flex items-center gap-0.5 pr-3 no-drag">
          {canGoBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors"
            >
              <ArrowLeftIcon size={16} weight="bold" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSidebar}
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors"
          >
            <SidebarSimpleIcon size={16} weight="fill" />
          </button>
        </div>
      </div>

      {/* Center - Search */}
      <div className="flex-1 flex justify-center px-4 drag-region">
        <div className="w-full max-w-md relative no-drag">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10" size={16} weight="bold" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => {
              // Delay to allow click on dropdown items
              setTimeout(() => setIsSearchFocused(false), 150);
            }}
            placeholder={getSearchPlaceholder(activeView)}
            className="w-full h-8 pl-9 pr-4 rounded-md bg-muted/60 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:bg-card focus:ring-1 focus:ring-ring transition-colors"
          />
          <SearchDropdown
            query={searchQuery}
            isOpen={isSearchOpen}
            onClose={() => setIsSearchFocused(false)}
            onSelectMeeting={onSelectMeeting}
            onViewAll={onViewAllResults}
            inputRef={searchInputRef}
          />
        </div>
      </div>

      {/* Right section - Actions */}
      <div className="flex items-center gap-1 pr-3 drag-region">
        <div className="no-drag flex items-center gap-1">
          <MemoryPopover />

          {/* Inbox button */}
          <div className="relative">
            <button
              ref={inboxButtonRef}
              type="button"
              onClick={() => setShowInbox(!showInbox)}
              className={cn(
                "p-1.5 rounded transition-colors relative",
                showInbox
                  ? "text-accent bg-muted"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
            >
              <BellIcon size={16} weight="fill" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-accent text-[10px] font-medium text-white rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            <InboxDropdown
              isOpen={showInbox}
              onClose={() => setShowInbox(false)}
              anchorRef={inboxButtonRef}
            />
          </div>

          {/* Quick action button */}
          {(onNewConversation || onStartRecording) && (
            <button
              type="button"
              onClick={
                activeView === "home" && onNewConversation
                  ? onNewConversation
                  : onStartRecording
              }
            className="flex items-center gap-1.5 h-8 px-3 bg-muted hover:bg-muted/80 text-foreground text-sm font-medium rounded-md transition-colors"
            >
              <PlusIcon size={16} weight="bold" />
              <span>New</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
