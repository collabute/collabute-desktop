import { useState } from "react";
import {
  HouseIcon,
  PlusIcon,
  GearIcon,
  ChatIcon,
  VideoIcon,
  FolderIcon,
  CaretRightIcon,
  ListChecksIcon,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { cn } from "../../lib/utils";
import { useFolders } from "../../hooks/use-folder-queries";
import { usePendingSuggestionCount } from "../../hooks/use-suggestion-queries";
import { useUpdateStatus } from "../../hooks/use-update-status";
import type { AuthUser, Folder } from "../../../shared/types";

type ActiveView = "home" | "meetings" | "tasks" | "insights" | "settings";

interface SidebarProps {
  user: AuthUser | null;
  activeView: ActiveView;
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: (
    tab?: "profile" | "integrations" | "team" | "organization" | "about",
  ) => void;
  onNewChat: () => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  selectedFolderId?: string | null;
  inboxCount?: number;
  aiCredits?: number;
}

export function Sidebar({
  user,
  activeView,
  onViewChange,
  onSettingsClick,
  onCreateFolder,
  onSelectFolder,
  aiCredits = 247,
}: SidebarProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const { status: updateStatus, download, install } = useUpdateStatus();

  // TanStack Query - no props needed
  const { data: folders = [], isLoading: foldersLoading } = useFolders();
  const { data: pendingCount = 0 } = usePendingSuggestionCount();

  const showUpdateBanner = ["available", "downloading", "downloaded"].includes(
    updateStatus.status,
  );
  const updateProgress = Math.min(100, Math.max(0, updateStatus.progress ?? 0));

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  return (
    <aside className="w-[220px] bg-sidebar border-r border-sidebar-border flex flex-col h-full">
      {/* Traffic lights spacer - drag region for macOS window controls */}
      <div className="h-8 drag-region shrink-0" />

      {/* Logo */}
      <div className="px-4 pb-4 flex items-center gap-2">
        <img
          src="/logo.png"
          alt="Collabute"
          className="w-8 h-8 rounded-lg object-contain"
        />
        <span className="font-semibold text-sidebar-foreground">Collabute</span>
      </div>

      {/* Main Navigation */}
      <nav className="px-3 py-2 space-y-1">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide px-3 mb-2">
          Main
        </div>
        <button
          onClick={() => onViewChange("home")}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors",
            activeView === "home"
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-sidebar-accent",
          )}
        >
          <HouseIcon weight="fill" className="w-4 h-4" />
          Home
          {activeView === "home" && (
            <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </button>
        <button
          onClick={() => onViewChange("meetings")}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors",
            activeView === "meetings"
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-sidebar-accent",
          )}
        >
          <VideoIcon weight="fill" className="w-4 h-4" />
          Meetings
          {activeView === "meetings" && (
            <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </button>
        <button
          onClick={() => onViewChange("tasks")}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors",
            activeView === "tasks"
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-sidebar-accent",
          )}
        >
          <ListChecksIcon weight="fill" className="w-4 h-4" />
          Tasks
          {pendingCount > 0 && (
            <span className="ml-auto px-1.5 py-0.5 text-[10px] rounded-full bg-primary text-primary-foreground font-medium">
              {pendingCount}
            </span>
          )}
          {activeView === "tasks" && pendingCount === 0 && (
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
          className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
        >
          <span>Folders</span>
          <CaretRightIcon
            weight="fill"
            className={cn(
              "w-3 h-3 transition-transform",
              foldersExpanded && "rotate-90"
            )}
          />
        </button>
        {foldersExpanded && (
          <div className="mt-1 space-y-1 max-h-40 overflow-auto">
            {foldersLoading ? (
              <div className="px-3 py-2 text-sm text-muted-foreground/60">
                Loading...
              </div>
            ) : folders.length === 0 ? (
              <div className="px-3 py-2 text-sm text-muted-foreground/60">
                No folders yet
              </div>
            ) : (
              folders.map((folder) => (
                <button
                  key={folder.id}
                  onClick={() => onSelectFolder?.(folder)}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-sm text-muted-foreground hover:bg-sidebar-accent transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <FolderIcon
                      weight="fill"
                      className="w-4 h-4"
                      style={{ color: folder.color }}
                    />
                    <span className="truncate">{folder.name}</span>
                  </div>
                  <span className="text-xs text-muted-foreground/60">
                    {getTotalCount(folder)}
                  </span>
                </button>
              ))
            )}
            <button
              onClick={onCreateFolder}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <PlusIcon weight="fill" className="w-3 h-3" />
              Add Folder
            </button>
          </div>
        )}
      </div>

      {/* User Profile & Settings */}
      {showUpdateBanner && (
        <div className="px-3 py-2 border-t border-sidebar-border">
          <div className="bg-sidebar-accent rounded-lg p-3 space-y-2">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Update
            </div>
            {updateStatus.status === "available" && (
              <>
                <p className="text-sm font-medium text-sidebar-foreground">
                  Version {updateStatus.version ?? "new"} available
                </p>
                <button
                  onClick={download}
                  className="w-full flex items-center justify-center px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Download update
                </button>
              </>
            )}
            {updateStatus.status === "downloading" && (
              <>
                <p className="text-sm font-medium text-sidebar-foreground">
                  Downloading update...
                </p>
                <div className="h-1.5 bg-sidebar-border rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${updateProgress}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {updateProgress.toFixed(0)}% complete
                </p>
              </>
            )}
            {updateStatus.status === "downloaded" && (
              <>
                <p className="text-sm font-medium text-sidebar-foreground">
                  Update ready to install
                </p>
                <button
                  onClick={install}
                  className="w-full flex items-center justify-center px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Restart now
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="p-4 border-t border-sidebar-border space-y-3">
        <div className="flex items-center gap-2">
          <Avatar className="w-8 h-8">
            {user?.name && (
              <AvatarFallback className="bg-gradient-to-br from-primary to-accent text-primary-foreground">
                {user.name[0]?.toUpperCase() || user.email[0].toUpperCase()}
              </AvatarFallback>
            )}
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-sidebar-foreground truncate">
              {user?.name || "User"}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {user?.email}
            </p>
          </div>
        </div>

        <button
          onClick={() => onSettingsClick()}
          className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-sidebar-accent rounded-lg transition-colors"
        >
          <GearIcon weight="fill" className="w-4 h-4" />
          Settings
        </button>

        {/* AI Credits */}
        <div className="bg-sidebar-accent rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <ChatIcon weight="fill" className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">AI Credits</span>
          </div>
          <div className="text-2xl font-semibold text-foreground">
            {aiCredits}
          </div>
          <p className="text-xs text-muted-foreground">
            credits remaining today
          </p>
          <div className="mt-2 h-1.5 bg-sidebar-border rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{ width: `${Math.min(100, (aiCredits / 500) * 100)}%` }}
            />
          </div>
          <button className="text-xs text-primary hover:underline mt-2">
            Invite team to refill
          </button>
        </div>
      </div>
    </aside>
  );
}
