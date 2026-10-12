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
import { t, getIntlLocale } from "@renderer/lib/i18n";
import { useFolders } from "@renderer/features/folders/hooks/use-folder-queries";
import { useInboxUnreadCount } from "@renderer/features/inbox/hooks/use-inbox-queries";
import { SearchDropdown } from "./search-dropdown";
import { SidebarUpdateButton } from "./sidebar-update-button";
import { SidebarVersionFooter } from "./sidebar-version-footer";
import {
  SETTINGS_ABOUT_TAB,
  SETTINGS_HELP_ITEM,
  SETTINGS_NAV_GROUPS,
  type SettingsNavItem,
} from "@renderer/features/settings/lib/settings-nav";
import { trackSearchAction } from "@renderer/lib/analytics/helpers";
import type {
  AuthUser,
  Folder,
  RecordingState,
  PermissionState,
  SettingsTabId,
} from "@shared/types";
import { folderDisplayColor } from "@renderer/features/folders/lib/folder-colors";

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
  activeSettingsTab?: SettingsTabId;
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: (tab?: SettingsTabId) => void;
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

  // TanStack Query - no props needed
  const { data: folders = [], isLoading: foldersLoading } = useFolders();
  const { data: inboxUnreadCount = 0 } = useInboxUnreadCount();

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  if (activeView === "settings") {
    const renderSettingsNavItem = ({ label, tabs }: SettingsNavItem) => (
      <button
        key={label}
        onClick={() => onSettingsClick(tabs[0].id)}
        className={cn(
          "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
          tabs.some((tab) => tab.id === activeSettingsTab)
            ? "bg-primary/15 text-primary"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        {label}
      </button>
    );

    return (
      <aside className="sidebar-glass w-[220px] flex flex-col h-full">
        <div className="h-8 drag-region shrink-0" />
        <div className="px-3 py-2 border-b border-sidebar-border">
          <button
            onClick={() => onViewChange("home")}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-base text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
          >
            <HugeiconsIcon icon={Home01Icon} className="w-4 h-4" />
            {t("Back to home")}
          </button>
        </div>
        <nav className="px-3 py-2 space-y-4">
          {SETTINGS_NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {group.label}
              </p>
              {group.items.map(renderSettingsNavItem)}
            </div>
          ))}
        </nav>
        <div className="mt-auto px-3 py-2 space-y-1">
          {renderSettingsNavItem(SETTINGS_HELP_ITEM)}
          <SidebarVersionFooter
            isCompact={false}
            isActive={activeSettingsTab === SETTINGS_ABOUT_TAB}
            onClick={() => onSettingsClick(SETTINGS_ABOUT_TAB)}
          />
        </div>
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
                className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={14}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setTimeout(() => setIsSearchFocused(false), 150)}
                placeholder={t("Search")}
                className="w-full h-8 ps-9 pe-8 rounded-lg bg-sidebar-accent/60 text-base text-sidebar-foreground placeholder:text-muted-foreground focus:outline-none focus:bg-sidebar-accent focus:ring-1 focus:ring-sidebar-border transition-colors"
              />
              <kbd className="absolute end-3 top-1/2 -translate-y-1/2 text-meta text-muted-foreground font-mono">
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
          <div className="px-3 mb-2 text-small font-medium text-muted-foreground uppercase tracking-wide">
            {t("Main")}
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
            {t("Home")}
            {activeView === "home" && (
              <div className="ms-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onViewChange("documents")}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-base transition-colors",
              activeView === "documents"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HugeiconsIcon icon={File01Icon} className="w-4 h-4" />
            {t("Documents")}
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
            {t("Meetings")}
            {activeView === "meetings" && (
              <div className="ms-auto w-1.5 h-1.5 rounded-full bg-primary" />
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
            {t("Tasks")}
            {activeView === "tasks" && (
              <div className="ms-auto w-1.5 h-1.5 rounded-full bg-primary" />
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
            {t("Routines")}
            {activeView === "schedules" && (
              <div className="ms-auto w-1.5 h-1.5 rounded-full bg-primary" />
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
            {t("Inbox")}
            {inboxUnreadCount > 0 && (
              <span className="ms-auto text-small text-muted-foreground tabular-nums">
                {inboxUnreadCount > 99
                  ? t("{count}+", { count: 99 })
                  : inboxUnreadCount.toLocaleString(getIntlLocale())}
              </span>
            )}
            {activeView === "inbox" && inboxUnreadCount === 0 && (
              <div className="ms-auto w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
        </nav>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Folders */}
        <div className="px-3 py-2 border-t border-sidebar-border">
          <button
            onClick={() => setFoldersExpanded(!foldersExpanded)}
            className="w-full flex items-center justify-between px-3 py-1.5 text-small font-medium text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
          >
            <span>{t("Folders")}</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              className={cn(
                "w-3 h-3 transition-transform",
                foldersExpanded ? "rotate-90" : "rtl:-scale-x-100"
              )}
            />
          </button>
          {foldersExpanded && (
            <div className="mt-1 space-y-1 max-h-40 overflow-auto">
              {foldersLoading ? (
                <div className="px-3 py-2 text-base text-muted-foreground/60">
                  {t("Loading…")}
                </div>
              ) : folders.length === 0 ? (
                <div className="px-3 py-2 text-base text-muted-foreground/60">
                  {t("No folders yet")}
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
                        style={{ color: folderDisplayColor(folder.color) }}
                      />
                      <span className="truncate" dir="auto">
                        {folder.name}
                      </span>
                    </div>
                    <span className="text-sm text-muted-foreground/60">
                      {getTotalCount(folder).toLocaleString(getIntlLocale())}
                    </span>
                  </button>
                ))
              )}
              <button
                onClick={onCreateFolder}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-base text-muted-foreground hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={Plug01Icon} className="w-3 h-3" />
                {t("Add folder")}
              </button>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-sidebar-border">
          <SidebarUpdateButton />
          <div className="space-y-3">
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
                  {user?.name || t("User")}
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
              {t("Support")}
            </button>

            <button
              type="button"
              onClick={() => onSettingsClick()}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-base text-muted-foreground hover:text-foreground rounded-lg transition-colors"
            >
              <HugeiconsIcon icon={GearsIcon} className="w-4 h-4" />
              {t("Settings")}
            </button>

            {/* AI Credits */}
            <div className="bg-sidebar-accent rounded-lg p-3">
              <div className="flex items-center gap-2 mb-1">
                <HugeiconsIcon
                  icon={Chat01Icon}
                  className="w-4 h-4 text-muted-foreground"
                />
                <span className="text-sm text-muted-foreground">
                  {t("AI credits")}
                </span>
              </div>
              <div className="text-2xl font-semibold text-foreground">
                {aiCredits.toLocaleString(getIntlLocale())}
              </div>
              <p className="text-sm text-muted-foreground">
                {t("credits remaining today")}
              </p>
              <div className="mt-2 h-1.5 bg-sidebar-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, (aiCredits / 500) * 100)}%`,
                  }}
                />
              </div>
              <button className="text-sm text-primary hover:underline mt-2">
                {t("Invite team to refill")}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
