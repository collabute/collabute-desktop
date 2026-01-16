import { useState } from "react";
import {
  Home,
  Inbox,
  Video,
  Plus,
  Folder as FolderIcon,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  PanelRight,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useFolders } from "../../hooks/use-folder-queries";
import { ProfileDropdown } from "./profile-dropdown";
import type { AuthUser, Folder } from "../../../shared/types";

type ActiveView = "home" | "inbox" | "meetings" | "settings";

interface SidebarMinimalProps {
  user: AuthUser | null;
  activeView: ActiveView;
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: () => void;
  onNewChat?: () => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  selectedFolderId?: string | null;
  onBack?: () => void;
  showBackButton?: boolean;
}

export function SidebarMinimal({
  user,
  activeView,
  onViewChange,
  onSettingsClick,
  onCreateFolder,
  onSelectFolder,
  selectedFolderId,
  onBack,
  showBackButton = false,
}: SidebarMinimalProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const { data: folders = [] } = useFolders();

  const handleLogout = async () => {
    try {
      await window.collabute.auth.logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const navItems: { id: ActiveView; icon: typeof Home; label: string }[] = [
    { id: "home", icon: Home, label: "Home" },
    { id: "inbox", icon: Inbox, label: "Inbox" },
    { id: "meetings", icon: Video, label: "Meetings" },
  ];

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  return (
    <aside className="w-[200px] bg-neutral-950 border-r border-neutral-900 flex flex-col h-full text-[13px]">
      {/* Header row - traffic lights space + actions */}
      <div className="h-11 flex items-center justify-between px-2.5 drag-region shrink-0">
        <div className="flex items-center gap-1.5 pl-[68px]">
          {showBackButton && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1 text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900 rounded transition-colors no-drag"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          className="p-1 text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900 rounded transition-colors no-drag"
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav className="px-2 space-y-0.5">
        {navItems.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => onViewChange(id)}
            className={cn(
              "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md font-medium transition-colors",
              activeView === id && !selectedFolderId
                ? "bg-neutral-800 text-white"
                : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900"
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </nav>

      {/* Folders Section */}
      <div className="px-2 py-3 flex-1 overflow-hidden flex flex-col">
        {/* Folders header */}
        <div className="flex items-center justify-between mb-1.5 px-1">
          <button
            type="button"
            onClick={() => setFoldersExpanded(!foldersExpanded)}
            className="flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-neutral-300 transition-colors uppercase tracking-wide"
          >
            Folders
            <ChevronRight
              className={cn(
                "w-3 h-3 transition-transform",
                foldersExpanded && "rotate-90"
              )}
            />
          </button>
          <button
            type="button"
            onClick={onCreateFolder}
            className="p-0.5 text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Folders list */}
        {foldersExpanded && (
          <div className="flex-1 overflow-y-auto space-y-0.5">
            {folders.length === 0 ? (
              <div className="flex flex-col items-center py-4 text-center px-2">
                <FolderIcon className="w-8 h-8 text-neutral-700 mb-2" />
                <p className="text-[11px] text-neutral-500 mb-3 leading-relaxed">
                  Use folders to organize<br />your meetings.
                </p>
                <button
                  type="button"
                  onClick={onCreateFolder}
                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white text-[12px] font-medium rounded-md transition-colors"
                >
                  New folder
                </button>
              </div>
            ) : (
              folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => onSelectFolder?.(folder)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md transition-colors",
                    selectedFolderId === folder.id
                      ? "bg-neutral-800 text-white"
                      : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900"
                  )}
                >
                  <FolderIcon
                    className="w-4 h-4"
                    style={{ color: folder.color }}
                  />
                  <span className="flex-1 truncate text-left">{folder.name}</span>
                  <span className="text-[11px] text-neutral-600">
                    {getTotalCount(folder)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Bottom section */}
      <div className="relative border-t border-neutral-900 p-2">
        <button
          type="button"
          onClick={() => setShowProfileDropdown(!showProfileDropdown)}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 hover:bg-neutral-900 rounded-md transition-colors"
        >
          <div className="w-6 h-6 rounded-md bg-neutral-800 flex items-center justify-center shrink-0">
            <span className="text-white font-semibold text-[10px]">C</span>
          </div>
          <span className="flex-1 text-left text-white font-medium truncate">
            {user?.name || "User"}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
        </button>

        <ProfileDropdown
          user={user}
          isOpen={showProfileDropdown}
          onClose={() => setShowProfileDropdown(false)}
          onSettingsClick={onSettingsClick}
          onLogout={handleLogout}
        />
      </div>
    </aside>
  );
}
