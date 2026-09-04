import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Chat01Icon,
  CheckmarkCircle01Icon,
  CustomerSupportIcon,
  Folder01Icon,
  File01Icon,
  GearsIcon,
  Home01Icon,
  Plug01Icon,
  RotateClockwiseIcon,
  TramIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useRef, useEffect } from "react";
import { UserAvatar } from "@renderer/components/user-avatar";
import { cn } from "@renderer/lib/utils";
import { useFolders } from "@renderer/features/folders/hooks/use-folder-queries";
import { useInboxUnreadCount } from "@renderer/features/inbox/hooks/use-inbox-queries";
import { useUpdateStatus } from "@renderer/features/settings/hooks/use-update-status";
import { SearchDropdown } from "./search-dropdown";
import { SidebarUpdateCard } from "./sidebar-update-card";
import { trackSearchAction } from "@renderer/lib/analytics/helpers";
import type {
  AuthUser,
  Folder,
  RecordingState,
  PermissionState,
} from "@shared/types";

type ActiveView =
  | "home"
  | "documents"
  | "meetings"
  | "tasks"
  | "schedules"
  | "inbox"
  | "insights"
  | "settings";

interface SidebarProps {
  user: AuthUser | null;
  accounts?: unknown;
  onSwitchAccount?: (userId: string) => void;
  onAddAccount?: () => void;
  onLogout?: () => void;
  activeView: ActiveView;
  activeSettingsTab?:
    | "profile"
    | "ai-behavior"
    | "notifications"
    | "team"
    | "refer"
    | "billing"
    | "organization"
    | "integrations"
    | "communication-agent"
    | "mcp"
    | "about"
    | "support"
    | "support-requests";
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: (
    tab?:
      | "profile"
      | "ai-behavior"
      | "notifications"
      | "integrations"
      | "communication-agent"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
      | "support"
      | "support-requests"
  ) => void;
  onNewChat: () => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  selectedFolderId?: string | null;
  inboxCount?: number;
  aiCredits?: number;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onSelectMeeting?: (meetingId: string) => void;
  onViewAllResults?: () => void;
  isCompact?: boolean;
  recording?: RecordingState | null;
  onStopRecording?: () => void;
  onPauseRecording?: () => void;
  onResumeRecording?: () => void;
  onOpenCurrentMeeting?: () => void;
  permissions?: PermissionState | null;
  onOpenPermissionsSetup?: () => void;
  onCreateFirstTaskWithAI?: () => void;
  showOnboardingChecklist?: boolean;
  onOnboardingChecklistComplete?: () => void;
}

export function Sidebar({
  user,
  activeView,
  activeSettingsTab = "profile",
  onViewChange,
  onSettingsClick,
  onCreateFolder,
  onSelectFolder,
  aiCredits = 247,
  searchQuery = "",
  onSearchChange,
  onSelectMeeting,
  onViewAllResults,
}: SidebarProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isSearchOpen = isSearchFocused && searchQuery.trim().length > 0;

  useEffect(() => {
    if (isSearchFocused && onSearchChange) {
      trackSearchAction("OPENED_FROM_DASHBOARD", {
        trigger: "search_input_focus",
      });
    }
  }, [isSearchFocused, onSearchChange]);

  useEffect(() => {
    if (!onSearchChange) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSearchChange]);

  const { status: updateStatus, download, install } = useUpdateStatus();

  // TanStack Query - no props needed
  const { data: folders = [], isLoading: foldersLoading } = useFolders();
  const { data: inboxUnreadCount = 0 } = useInboxUnreadCount();

  const showUpdateBanner = ["available", "downloading", "downloaded"].includes(
    updateStatus.status
  );

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  if (activeView === "settings") {
    const settingsTabs: Array<{
      id:
        | "profile"
        | "ai-behavior"
        | "notifications"
        | "team"
        | "refer"
        | "billing"
        | "organization"
        | "integrations"
        | "communication-agent"
        | "mcp"
        | "about"
        | "support"
        | "support-requests";
      label: string;
    }> = [
      { id: "profile", label: "Profile" },
      { id: "ai-behavior", label: "AI Behavior" },
      { id: "notifications", label: "Notifications" },
      { id: "integrations", label: "Integrations" },
      { id: "communication-agent", label: "Sidekick" },
      { id: "mcp", label: "MCP" },
      { id: "team", label: "Team" },
      { id: "refer", label: "Refer" },
      { id: "billing", label: "Billing" },
      { id: "organization", label: "Organization" },
      { id: "about", label: "Update" },
      { id: "support", label: "Support" },
      { id: "support-requests", label: "My requests" },
    ];

    return (
      <aside className="sidebar-glass w-[220px] flex flex-col h-full">
        <div className="h-8 drag-region shrink-0" />
        <div className="px-3 py-2 border-b border-sidebar-border">
          <button
            onClick={() => onViewChange("home")}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-base text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
          >
            <HugeiconsIcon icon={Home01Icon} className="w-4 h-4" />
            Back to Home
          </button>
        </div>
        <nav className="px-3 py-2 space-y-1">
          {settingsTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onSettingsClick(tab.id)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
                activeSettingsTab === tab.id
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </aside>
    );
  }

  return (
    <>
      <aside className="sidebar-glass w-[220px] flex flex-col h-full">
        {/* Traffic lights spacer - drag region for macOS window controls */}
        <div className="h-8 drag-region shrink-0" />

        {/* Search - Granola-style at top */}
        {onSearchChange && onSelectMeeting && onViewAllResults && (
          <div className="px-3 pb-3">
            <div className="relative">
              <MagnifyingGlassIcon
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={14}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setTimeout(() => setIsSearchFocused(false), 150)}
                placeholder="Search"
                className="w-full h-8 pl-9 pr-8 rounded-lg bg-sidebar-accent/60 text-base text-sidebar-foreground placeholder:text-muted-foreground focus:outline-none focus:bg-sidebar-accent focus:ring-1 focus:ring-sidebar-border transition-colors"
              />
              <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-muted-foreground font-mono">
                ⌘K
              </kbd>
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
        )}

        {/* Logo */}
        <div className="px-4 pb-4 flex items-center gap-2">
          <img
            src="/logo.png"
            alt="Collabute"
            className="w-8 h-8 rounded-lg object-contain"
          />
          <span className="font-semibold text-sidebar-foreground">
            Collabute
          </span>
        </div>

        {/* Main Navigation */}
        <nav className="px-3 py-2 space-y-1">
          <div className="px-3 mb-2 text-[13px] font-medium text-muted-foreground uppercase tracking-wide">
            Main
          </div>
          <button
            onClick={() => onViewChange("home")}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
              activeView === "home"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon icon={Home01Icon} className="w-4 h-4" />
            Home
            {activeView === "home" && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onViewChange("documents")}
            className={cn("w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors", activeView === "documents" ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}
          >
            <HugeiconsIcon icon={File01Icon} className="w-4 h-4" />
            Documents
          </button>
          <button
            onClick={() => onViewChange("meetings")}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
              activeView === "meetings"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon icon={Video01Icon} className="w-4 h-4" />
            Meetings
            {activeView === "meetings" && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
          <button
            onClick={() => onViewChange("tasks")}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
              activeView === "tasks"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon icon={CheckmarkCircle01Icon} className="w-4 h-4" />
            Tasks
            {activeView === "tasks" && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
          <button
            onClick={() => onViewChange("schedules")}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
              activeView === "schedules"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon icon={RotateClockwiseIcon} className="w-4 h-4" />
            Routines
            {activeView === "schedules" && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
          <button
            onClick={() => onViewChange("inbox")}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
              activeView === "inbox"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon icon={TramIcon} className="w-4 h-4" />
            Inbox
            {inboxUnreadCount > 0 && (
              <span className="ml-auto text-[13px] text-muted-foreground tabular-nums">
                {inboxUnreadCount > 99 ? "99+" : inboxUnreadCount}
              </span>
            )}
            {activeView === "inbox" && inboxUnreadCount === 0 && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
        </nav>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Folders */}
        <div className="px-3 py-2 border-t border-sidebar-border">
          <button
            onClick={() => setFoldersExpanded(!foldersExpanded)}
            className="w-full flex items-center justify-between px-3 py-1.5 text-[13px] font-medium text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
          >
            <span>Folders</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              className={cn(
                "w-3 h-3 transition-transform",
                foldersExpanded && "rotate-90"
              )}
            />
          </button>
          {foldersExpanded && (
            <div className="mt-1 space-y-1 max-h-40 overflow-auto">
              {foldersLoading ? (
                <div className="px-3 py-2 text-base text-muted-foreground/60">
                  Loading...
                </div>
              ) : folders.length === 0 ? (
                <div className="px-3 py-2 text-base text-muted-foreground/60">
                  No folders yet
                </div>
              ) : (
                folders.map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => onSelectFolder?.(folder)}
                    className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-base text-muted-foreground hover:bg-sidebar-accent transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <HugeiconsIcon
                        icon={Folder01Icon}
                        className="w-4 h-4"
                        style={{ color: folder.color }}
                      />
                      <span className="truncate">{folder.name}</span>
                    </div>
                    <span className="text-sm text-muted-foreground/60">
                      {getTotalCount(folder)}
                    </span>
                  </button>
                ))
              )}
              <button
                onClick={onCreateFolder}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-base text-muted-foreground hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={Plug01Icon} className="w-3 h-3" />
                Add Folder
              </button>
            </div>
          )}
        </div>

        {/* Update card — distinct from integration cards (left accent bar, gradient, update icon) */}
        {showUpdateBanner && (
          <div className="px-3 py-2 border-t border-sidebar-border">
            <SidebarUpdateCard
              status={updateStatus}
              onDownload={download}
              onInstall={install}
            />
          </div>
        )}

        <div className="p-4 border-t border-sidebar-border space-y-3">
          <div className="flex items-center gap-2">
            <UserAvatar
              name={user?.name}
              email={user?.email ?? ""}
              image={user?.image}
              className="h-8 w-8"
              fallbackClassName="bg-gradient-to-br from-primary to-accent text-primary-foreground"
            />
            <div className="flex-1 min-w-0">
              <p className="text-base font-medium text-sidebar-foreground truncate">
                {user?.name || "User"}
              </p>
              <p className="text-sm text-muted-foreground truncate">
                {user?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSettingsClick("support")}
            className="w-full flex items-center gap-2 px-2 py-1.5 text-base text-muted-foreground hover:text-foreground rounded-lg transition-colors"
          >
            <HugeiconsIcon icon={CustomerSupportIcon} className="w-4 h-4" />
            Support
          </button>

          <button
            type="button"
            onClick={() => onSettingsClick()}
            className="w-full flex items-center gap-2 px-2 py-1.5 text-base text-muted-foreground hover:text-foreground rounded-lg transition-colors"
          >
            <HugeiconsIcon icon={GearsIcon} className="w-4 h-4" />
            Settings
          </button>

          {/* AI Credits */}
          <div className="bg-sidebar-accent rounded-lg p-3">
            <div className="flex items-center gap-2 mb-1">
              <HugeiconsIcon
                icon={Chat01Icon}
                className="w-4 h-4 text-muted-foreground"
              />
              <span className="text-sm text-muted-foreground">AI Credits</span>
            </div>
            <div className="text-2xl font-semibold text-foreground">
              {aiCredits}
            </div>
            <p className="text-sm text-muted-foreground">
              credits remaining today
            </p>
            <div className="mt-2 h-1.5 bg-sidebar-border rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{ width: `${Math.min(100, (aiCredits / 500) * 100)}%` }}
              />
            </div>
            <button className="text-sm text-primary hover:underline mt-2">
              Invite team to refill
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
