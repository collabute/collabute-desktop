import { useState, useEffect } from "react";
import {
  HouseIcon,
  VideoCameraIcon,
  ListChecksIcon,
  PlusIcon,
  FolderIcon,
  CaretDownIcon,
  CaretRightIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { useFolders } from "../../hooks/use-folder-queries";
import { usePendingSuggestionCount } from "../../hooks/use-suggestion-queries";
import { useLinearStatus } from "../../hooks/use-external-task-queries";
import { useSlackStatus } from "../../hooks/use-slack-queries";
import { ProfileDropdown } from "./profile-dropdown";
import type { AuthUser, Folder } from "../../../shared/types";

type ActiveView = "home" | "meetings" | "tasks" | "insights" | "settings";

interface SidebarMinimalProps {
  user: AuthUser | null;
  activeView: ActiveView;
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: (
    tab?: "profile" | "integrations" | "team" | "organization" | "about"
  ) => void;
  onInviteClick?: () => void;
  onNewChat?: () => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  selectedFolderId?: string | null;
}

export function SidebarMinimal({
  user,
  activeView,
  onViewChange,
  onSettingsClick,
  onInviteClick,
  onCreateFolder,
  onSelectFolder,
  selectedFolderId,
}: SidebarMinimalProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const { data: folders = [] } = useFolders();
  const { data: pendingCount = 0 } = usePendingSuggestionCount();
  const { data: linearStatus } = useLinearStatus();
  const { data: slackStatus } = useSlackStatus();

  const handleLogout = async () => {
    try {
      await window.collabute.auth.logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  // Check Google Calendar connection status
  useEffect(() => {
    const checkCalendar = async () => {
      try {
        const status = await window.collabute.googleCalendar.getStatus();
        setCalendarConnected(status.connected);
      } catch (error) {
        console.error("Failed to check calendar status:", error);
        setCalendarConnected(false);
      }
    };
    checkCalendar();

    // Refresh calendar status when window regains focus (e.g., after OAuth callback)
    const handleFocus = () => {
      setTimeout(() => {
        checkCalendar();
      }, 500);
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, []);

  const navItems: {
    id: ActiveView;
    icon: typeof HouseIcon;
    label: string;
    badge?: number;
  }[] = [
    { id: "home", icon: HouseIcon, label: "Home" },
    { id: "meetings", icon: VideoCameraIcon, label: "Meetings" },
    { id: "tasks", icon: ListChecksIcon, label: "Tasks", badge: pendingCount },
    // { id: "insights", icon: LightbulbIcon, label: "Insights" }, // TODO: Re-enable after fixing backend issues
  ];

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  // Integration badges - only show when NOT connected
  const missingIntegrations: Array<{
    name: string;
    logo: string;
    onClick: () => void;
  }> = [];
  if (!calendarConnected) {
    missingIntegrations.push({
      name: "Calendar",
      logo: "/google-calendar-logo.png",
      onClick: () => onSettingsClick("integrations"),
    });
  }
  if (!linearStatus?.connected) {
    missingIntegrations.push({
      name: "Linear",
      logo: "/linear-icon.png",
      onClick: () => onSettingsClick("integrations"),
    });
  }
  if (!slackStatus?.connected) {
    missingIntegrations.push({
      name: "Slack",
      logo: "/slack-logo.png",
      onClick: () => onSettingsClick("integrations"),
    });
  }

  return (
    <aside className="w-[200px] bg-background border-r border-border flex flex-col h-full text-[13px]">
      {/* Main Navigation */}
      <nav className="px-2 pt-3 space-y-0.5">
        {navItems.map(({ id, icon: Icon, label, badge }) => (
          <button
            key={id}
            type="button"
            onClick={() => onViewChange(id)}
            className={cn(
              "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md font-medium transition-colors",
              activeView === id && !selectedFolderId
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
          >
            <Icon size={16} weight="fill" />
            <span className="flex-1 text-left">{label}</span>
            {badge !== undefined && badge > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-primary text-primary-foreground font-medium">
                {badge}
              </span>
            )}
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
            className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wide"
          >
            Folders
            <CaretRightIcon
              size={12}
              weight="bold"
              className={cn(
                "transition-transform",
                foldersExpanded && "rotate-90"
              )}
            />
          </button>
          <button
            type="button"
            onClick={onCreateFolder}
            className="p-0.5 text-muted-foreground hover:text-foreground transition-colors"
          >
            <PlusIcon size={14} weight="bold" />
          </button>
        </div>

        {/* Folders list */}
        {foldersExpanded && (
          <div className="flex-1 overflow-y-auto space-y-0.5">
            {folders.length === 0 ? (
              <div className="flex flex-col items-center py-4 text-center px-2">
                <FolderIcon
                  size={32}
                  weight="fill"
                  className="text-muted-foreground/60 mb-2"
                />
                <p className="text-[11px] text-muted-foreground mb-3 leading-relaxed">
                  Use folders to organize
                  <br />
                  your meetings.
                </p>
                <button
                  type="button"
                  onClick={onCreateFolder}
                  className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground text-[12px] font-medium rounded-md transition-colors"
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
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  <FolderIcon
                    size={16}
                    weight="fill"
                    style={{ color: folder.color }}
                  />
                  <span className="flex-1 truncate text-left">
                    {folder.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground/70">
                    {getTotalCount(folder)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Bottom section */}
      <div className="relative border-t border-border p-2">
        {/* Integration badges - minimal design */}
        {missingIntegrations.length > 0 && (
          <div className="mb-2 space-y-1">
            {missingIntegrations.map((integration) => (
              <div
                key={integration.name}
                className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded-md transition-colors group"
              >
                <button
                  type="button"
                  onClick={integration.onClick}
                  className="flex items-center gap-2 flex-1 min-w-0"
                >
                  <div className="w-5 h-5 rounded bg-background flex items-center justify-center shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                    <img
                      src={integration.logo}
                      alt={integration.name}
                      className="h-3.5 w-3.5 object-contain"
                    />
                  </div>
                  <span className="flex-1 text-left text-muted-foreground text-[11px] group-hover:text-foreground transition-colors">
                    {integration.name}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={integration.onClick}
                  className="shrink-0 p-0.5 text-muted-foreground hover:text-accent transition-colors opacity-0 group-hover:opacity-100"
                  title={`Connect ${integration.name}`}
                >
                  <PlusCircleIcon size={14} weight="fill" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Profile dropdown button */}
        <button
          type="button"
          onClick={() => setShowProfileDropdown(!showProfileDropdown)}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 hover:bg-muted rounded-md transition-colors"
        >
          <div className="w-6 h-6 rounded-md bg-muted flex items-center justify-center shrink-0">
            <span className="text-foreground font-semibold text-[10px]">C</span>
          </div>
          <span className="flex-1 text-left text-foreground font-medium truncate">
            {user?.name || "User"}
          </span>
          <CaretDownIcon
            size={14}
            weight="bold"
            className="text-muted-foreground"
          />
        </button>

        <ProfileDropdown
          user={user}
          isOpen={showProfileDropdown}
          onClose={() => setShowProfileDropdown(false)}
          onSettingsClick={onSettingsClick}
          onInviteClick={onInviteClick}
          onLogout={handleLogout}
        />
      </div>
    </aside>
  );
}
