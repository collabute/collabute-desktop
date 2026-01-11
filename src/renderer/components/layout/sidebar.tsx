import { useState } from "react";
import {
  Home,
  Inbox,
  Plus,
  Settings,
  MessageSquare,
  Video,
  Folder as FolderIcon,
  ChevronRight,
} from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { cn } from "../../lib/utils";
import { useFolders } from "../../hooks/use-folder-queries";
import type { AuthUser, Folder } from "../../../shared/types";

interface SidebarProps {
  user: AuthUser | null;
  activeView: "home" | "inbox" | "meetings";
  onViewChange: (view: "home" | "inbox" | "meetings") => void;
  onSettingsClick: () => void;
  onNewChat: () => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  inboxCount?: number;
  aiCredits?: number;
}

export function Sidebar({
  user,
  activeView,
  onViewChange,
  onSettingsClick,
  onNewChat,
  onCreateFolder,
  onSelectFolder,
  inboxCount = 3,
  aiCredits = 247,
}: SidebarProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true);

  // TanStack Query - no props needed
  const { data: folders = [], isLoading: foldersLoading } = useFolders();

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  return (
    <aside className="w-[220px] bg-sidebar border-r border-sidebar-border flex flex-col h-full">
      {/* Traffic lights spacer - drag region for macOS window controls */}
      <div className="h-8 drag-region shrink-0" />

      {/* Logo */}
      <div className="px-4 pb-4 flex items-center gap-2">
        <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-primary-foreground font-semibold text-sm">
          C
        </div>
        <span className="font-semibold text-sidebar-foreground">Collabute</span>
      </div>

      {/* New Chat Button */}
      <div className="px-3 mb-2">
        <Button
          onClick={onNewChat}
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </Button>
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
          <Home className="w-4 h-4" />
          Home
          {activeView === "home" && (
            <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </button>
        <button
          onClick={() => onViewChange("inbox")}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors",
            activeView === "inbox"
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-sidebar-accent",
          )}
        >
          <Inbox className="w-4 h-4" />
          Inbox
          {inboxCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-auto bg-primary/20 text-primary hover:bg-primary/30 border-0 text-xs"
            >
              {inboxCount}
            </Badge>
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
          <Video className="w-4 h-4" />
          Meetings
          {activeView === "meetings" && (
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
          <ChevronRight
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
                      className="w-4 h-4"
                      style={{ color: folder.color }}
                      fill={folder.color}
                      fillOpacity={0.2}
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
              <Plus className="w-3 h-3" />
              Add Folder
            </button>
          </div>
        )}
      </div>

      {/* User Profile & Settings */}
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
          onClick={onSettingsClick}
          className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-sidebar-accent rounded-lg transition-colors"
        >
          <Settings className="w-4 h-4" />
          Settings
        </button>

        {/* AI Credits */}
        <div className="bg-sidebar-accent rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare className="w-4 h-4 text-muted-foreground" />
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
