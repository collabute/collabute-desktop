import { useState, useRef, useEffect } from "react";
import {
  ArrowLeftIcon,
  SidebarSimpleIcon,
  MagnifyingGlassIcon,
  BellIcon,
  PlusIcon,
  RecordIcon,
  StopIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { InboxDropdown } from "./inbox-dropdown";
import { SearchDropdown } from "./search-dropdown";
import { MemoryPopover } from "../memory";
import { trackSearchAction } from "../../lib/analytics/helpers";
import { formatRecordingDuration } from "../../lib/recording-format";
import type { RecordingState } from "../../../shared/types";

type ActiveView = "home" | "meetings" | "tasks" | "insights" | "settings";

interface TopBarProps {
  activeView: ActiveView;
  canGoBack: boolean;
  onBack: () => void;
  onToggleSidebar: () => void;
  isSidebarCollapsed: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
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
  recording,
  onStartRecording,
  onStopRecording,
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
  const isRecording = recording?.status === "recording";
  const recordingDuration = formatRecordingDuration(
    recording?.elapsedSeconds ?? 0
  );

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
          <MagnifyingGlassIcon
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10"
            size={16}
            weight="bold"
          />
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

          {/* Recording indicator */}
          {isRecording && (
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-muted/70 text-xs text-muted-foreground">
              <LiveWaveform />
              <span className="tabular-nums text-foreground/90">
                {recordingDuration}
              </span>
              {recording?.meetingName && (
                <span className="max-w-[160px] truncate">
                  {recording.meetingName}
                </span>
              )}
              {onStopRecording && (
                <div className="relative group/tooltip no-drag">
                  <button
                    type="button"
                    onClick={onStopRecording}
                    title="Stop recording"
                    aria-label="Stop recording"
                    className="p-1 rounded-full text-red-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <StopIcon size={12} weight="fill" />
                  </button>
                  <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity z-50">
                    Stop recording
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Quick action buttons */}
          {onNewConversation && (
            <div className="relative group/tooltip no-drag">
              <button
                type="button"
                onClick={onNewConversation}
                title="Start a new chat"
                aria-label="Start a new chat"
                className="p-1.5 rounded transition-colors text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <PlusIcon size={16} weight="bold" />
              </button>
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity z-50">
                Start a new chat
              </span>
            </div>
          )}
          {onStartRecording && (
            <div className="relative group/tooltip no-drag">
              <button
                type="button"
                onClick={onStartRecording}
                disabled={isRecording}
                title="Start a new meeting"
                aria-label="Start a new meeting"
                className={cn(
                  "p-1.5 rounded transition-colors",
                  isRecording
                    ? "text-muted-foreground cursor-not-allowed"
                    : "text-red-500 hover:text-red-400 hover:bg-red-500/10"
                )}
              >
                <RecordIcon size={16} weight="fill" />
              </button>
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 text-[10px] font-medium text-popover-foreground bg-popover border border-border rounded shadow-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity z-50">
                Start a new meeting
              </span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function LiveWaveform() {
  return (
    <span className="flex items-end gap-0.5 h-3">
      {["0ms", "120ms", "240ms"].map((delay, index) => (
        <span
          key={`wave-${index}`}
          className="w-0.5 bg-accent/80 rounded-full animate-pulse"
          style={{
            height: `${6 + index * 3}px`,
            animationDelay: delay,
          }}
        />
      ))}
    </span>
  );
}
