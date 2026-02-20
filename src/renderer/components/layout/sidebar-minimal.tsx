import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  HouseIcon,
  VideoCameraIcon,
  ListChecksIcon,
  UserIcon,
  UsersIcon,
  PlugIcon,
  BuildingsIcon,
  GiftIcon,
  CreditCardIcon,
  InfoIcon,
  FolderIcon,
  CaretDownIcon,
  CaretRightIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrayIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
  ArrowSquareOutIcon,
  ArrowUpIcon,
  ArrowLeftIcon,
  GearIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { EmptyState } from "../ui/empty-state";
import { useFolders } from "../../hooks/use-folder-queries";
import { usePendingSuggestionCount } from "../../hooks/use-suggestion-queries";
import { useInboxUnreadCount } from "../../hooks/use-inbox-queries";
import { useLinearStatus } from "../../hooks/use-external-task-queries";
import { useSlackStatus } from "../../hooks/use-slack-queries";
import { useVercelStatus } from "../../hooks/use-vercel-queries";
import { useMyPermissions } from "../../hooks/use-org-settings";
import { useBillingEntitlement } from "../../hooks/use-billing-queries";
import { trackEvent } from "../../lib/analytics/tracker";
import { SETTINGS_EVENTS } from "../../lib/analytics/events";
import { OrgProfileDropdown } from "./org-profile-dropdown";
import { OrgLogo } from "./org-logo";
import { SearchCommandDialog } from "./search-command-dialog";
import { formatRecordingDuration } from "../../lib/recording-format";
import { OrgPermission, type AuthUser, type Folder, type RecordingState } from "../../../shared/types";

type ActiveView =
  | "home"
  | "meetings"
  | "tasks"
  | "inbox"
  | "insights"
  | "settings";
type SettingsTab =
  | "profile"
  | "team"
  | "refer"
  | "billing"
  | "organization"
  | "integrations"
  | "about";

interface SidebarMinimalProps {
  user: AuthUser | null;
  activeView: ActiveView;
  activeSettingsTab?: SettingsTab;
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: (
    tab?: "profile" | "integrations" | "team" | "refer" | "billing" | "organization" | "about"
  ) => void;
  onInviteClick?: () => void;
  onNewChat?: () => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  selectedFolderId?: string | null;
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
}

const SIDEBAR_WIDTH = { expanded: 216, compact: 56 };
const SIDEBAR_TRANSITION = {
  type: "spring" as const,
  stiffness: 400,
  damping: 35,
};

export function SidebarMinimal({
  user,
  activeView,
  activeSettingsTab = "profile",
  onViewChange,
  onSettingsClick,
  onInviteClick,
  onCreateFolder,
  onSelectFolder,
  selectedFolderId,
  onSelectMeeting,
  onViewAllResults,
  isCompact = false,
  recording,
  onStopRecording,
  onPauseRecording,
  onResumeRecording,
  onOpenCurrentMeeting,
}: SidebarMinimalProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true); 
  const [showOrgDropdown, setShowOrgDropdown] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState<{
    loaded: boolean;
    connected: boolean;
  }>({ loaded: false, connected: false });
  const orgButtonRef = useRef<HTMLButtonElement>(null);
  const billingCardTrackedRef = useRef(false);
  const { data: folders = [] } = useFolders();
  const { data: pendingCount = 0 } = usePendingSuggestionCount();
  const { data: inboxUnreadCount = 0 } = useInboxUnreadCount();
  const { data: linearStatus, isFetched: linearFetched } = useLinearStatus();
  const { isFetched: slackFetched } = useSlackStatus();
  const { data: vercelStatus, isFetched: vercelFetched } = useVercelStatus();
  const { data: permissions } = useMyPermissions();
  const { data: entitlement } = useBillingEntitlement();
  const isGoogleMaintenanceMode = !import.meta.env.DEV;
  const isSettingsView = activeView === "settings";
  const isOrgUser = Boolean(
    user?.organizationId || permissions?.organizationId
  );
  const canViewOrg =
    permissions?.permissions?.includes(OrgPermission.ORG_VIEW) ?? false;
  const canManageOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";
  // Linear available on free tier while Google integrations are under maintenance
  const canUsePremiumIntegrations = true;
  const showBillingCard = isOrgUser && canManageOrgIntegrations;
  const showUpgradeCard = showBillingCard && Boolean(entitlement && !entitlement.subscribed);
  // Org-managed integrations should not show connect prompts for members.
  const showOrgIntegrationCards =
    canUsePremiumIntegrations && (!isOrgUser || canManageOrgIntegrations);

  useEffect(() => {
    if (!onSelectMeeting || !onViewAllResults) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setShowSearchModal(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSelectMeeting, onViewAllResults]);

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
        setCalendarStatus({ loaded: true, connected: status.connected });
      } catch (error) {
        console.error("Failed to check calendar status:", error);
        setCalendarStatus({ loaded: true, connected: false });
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
    icon: React.ElementType;
    label: string;
    badge?: number;
  }[] = [
    { id: "home", icon: HouseIcon, label: "Home" },
    { id: "meetings", icon: VideoCameraIcon, label: "Meetings" },
    { id: "tasks", icon: ListChecksIcon, label: "Tasks", badge: pendingCount },
    { id: "inbox", icon: TrayIcon, label: "Inbox", badge: inboxUnreadCount },
    // { id: "insights", icon: LightbulbIcon, label: "Insights" }, // TODO: Re-enable after fixing backend issues
  ];
  const settingsNavItems: Array<{
    id: SettingsTab;
    icon: React.ElementType;
    label: string;
  }> = [
    { id: "profile", icon: UserIcon, label: "Profile" },
    { id: "integrations", icon: PlugIcon, label: "Integrations" },
    { id: "team", icon: UsersIcon, label: "Team" },
    { id: "refer", icon: GiftIcon, label: "Refer" },
    { id: "billing", icon: CreditCardIcon, label: "Billing" },
    ...(canViewOrg
      ? [{ id: "organization", icon: BuildingsIcon, label: "Organization" } as const]
      : []),
    { id: "about", icon: InfoIcon, label: "About" },
  ];

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  // Integration badges - only show when NOT connected
  // Wait for all integration statuses to load before showing any cards
  const integrationsLoaded =
    calendarStatus.loaded && linearFetched && slackFetched && vercelFetched;

  const missingIntegrations: Array<{
    name: string;
    logo: string;
    onClick: () => void;
    disabled?: boolean;
    buttonLabel?: string;
  }> = [];
  if (integrationsLoaded) {
    if (!calendarStatus.connected) {
      missingIntegrations.push({
        name: "Calendar",
        logo: "/google-calendar-logo.png",
        onClick: () => onSettingsClick("integrations"),
        disabled: isGoogleMaintenanceMode,
        buttonLabel: isGoogleMaintenanceMode ? "Soon" : undefined,
      });
    }
    if (showOrgIntegrationCards && !linearStatus?.connected) {
      missingIntegrations.push({
        name: "Linear",
        logo: "/linear-icon.png",
        onClick: () => onSettingsClick("integrations"),
      });
    }
    if (showOrgIntegrationCards && !vercelStatus?.connected) {
      missingIntegrations.push({
        name: "Vercel",
        logo: "/vercel-logo.svg",
        onClick: () => onSettingsClick("integrations"),
      });
    }
    // Slack commented out for now
    // if (showOrgIntegrationCards && !slackStatus?.connected) {
    //   missingIntegrations.push({
    //     name: "Slack",
    //     logo: "/slack-logo.png",
    //     onClick: () => onSettingsClick("integrations"),
    //   });
    // }
  }

  const orgName = user?.organizationName || "Collabute";
  const recordingStatus = recording?.status ?? "idle";
  const isRecordingActive = ["starting", "recording", "paused", "stopping"].includes(
    recordingStatus
  );
  const canPause = recordingStatus === "recording" && Boolean(onPauseRecording);
  const canResume = recordingStatus === "paused" && Boolean(onResumeRecording);
  const canStop = ["recording", "paused", "starting", "stopping"].includes(
    recordingStatus
  );
  const statusLabel =
    recordingStatus === "paused"
      ? "Paused"
      : recordingStatus === "starting"
        ? "Starting"
        : recordingStatus === "stopping"
          ? "Stopping"
          : "Recording";

  useEffect(() => {
    if (!showUpgradeCard || !entitlement || billingCardTrackedRef.current) return;
    billingCardTrackedRef.current = true;
    trackEvent(SETTINGS_EVENTS.SIDEBAR_BILLING_CARD_VIEWED, {
      subscribed: entitlement.subscribed,
      memberCount: entitlement.memberCount,
      meetingsUsed: entitlement.usage.meetingsUsed,
      aiActionsUsed: entitlement.usage.aiActionsUsed,
      requiresSubscription: entitlement.requiresSubscription,
    });
  }, [showUpgradeCard, entitlement]);

  const navButtonClass = (id: ActiveView) =>
    cn(
      "flex items-center rounded-md font-medium transition-colors",
      isCompact ? "justify-center p-2" : "w-full gap-2.5 px-2.5 py-1.5",
      activeView === id && !selectedFolderId
        ? "bg-muted text-foreground"
        : "text-muted-foreground hover:text-foreground"
    );

  return (
    <>
      <motion.aside
        className="bg-background border-r border-border flex flex-col h-full text-[13px] shrink-0 overflow-hidden"
        initial={false}
        animate={{
          width: isCompact ? SIDEBAR_WIDTH.compact : SIDEBAR_WIDTH.expanded,
        }}
        transition={SIDEBAR_TRANSITION}
      >
        {/* Traffic lights spacer - drag region for macOS window controls */}
        <div className="h-8 drag-region shrink-0" />

        {isSettingsView ? (
          <div
            className={cn(
              "relative flex shrink-0 gap-1 px-2 py-2",
              isCompact ? "justify-center" : "items-center"
            )}
          >
            <button
              type="button"
              onClick={() => onViewChange("home")}
              className={cn(
                "flex items-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors",
                isCompact ? "justify-center w-full p-2" : "gap-2 px-2.5 py-1.5"
              )}
              title={isCompact ? "Back to home" : undefined}
              aria-label="Back to home"
            >
              <ArrowLeftIcon size={16} />
              {!isCompact && <span>Back to home</span>}
            </button>
          </div>
        ) : (
          <div
            className={cn(
              "relative flex shrink-0 gap-1",
              isCompact
                ? "justify-center px-2 py-2"
                : "items-center justify-between px-2 py-2"
            )}
          >
            <button
              ref={orgButtonRef}
              type="button"
              onClick={() => setShowOrgDropdown(!showOrgDropdown)}
              className={cn(
                "flex items-center rounded-lg hover:bg-muted transition-colors",
                isCompact ? "p-1.5" : "flex-1 min-w-0 gap-2 py-1 px-2 text-left"
              )}
            >
              <OrgLogo user={user} alt="" />
              {!isCompact && (
                <div className="flex items-center justify-between w-full">
                  <span className="font-medium text-foreground truncate">
                    {orgName}
                  </span>
                  <CaretDownIcon
                    size={12}
                    className="text-muted-foreground shrink-0"
                  />
                </div>
              )}
            </button>
            <OrgProfileDropdown
              user={user}
              isOpen={showOrgDropdown}
              onClose={() => setShowOrgDropdown(false)}
              onSettingsClick={onSettingsClick}
              onInviteClick={onInviteClick}
              onLogout={handleLogout}
              anchorRef={orgButtonRef}
            />
            {onSelectMeeting && onViewAllResults && (
              <button
                type="button"
                onClick={() => setShowSearchModal(true)}
                className={cn(
                  "text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors shrink-0",
                  isCompact ? "p-2" : "p-1.5"
                )}
                aria-label="Search"
              >
                <MagnifyingGlassIcon size={16} />
              </button>
            )}
          </div>
        )}

        {/* Main Navigation */}
        <nav className={cn("pt-1 space-y-0.5", isCompact ? "px-2" : "px-2")}>
          {isSettingsView
            ? settingsNavItems.map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSettingsClick(id)}
                  className={cn(
                    "flex items-center rounded-md font-medium transition-colors",
                    isCompact ? "justify-center p-2" : "w-full gap-2.5 px-2.5 py-1.5",
                    activeSettingsTab === id
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title={isCompact ? label : undefined}
                >
                  <Icon size={16} />
                  {!isCompact && <span className="flex-1 text-left">{label}</span>}
                </button>
              ))
            : navItems.map(({ id, icon: Icon, label, badge }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onViewChange(id)}
                  className={navButtonClass(id)}
                  title={isCompact ? label : undefined}
                >
                  <Icon size={16} />
                  {!isCompact && (
                    <>
                      <span className="flex-1 text-left">{label}</span>
                      {badge !== undefined && badge > 0 && (
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </button>
              ))}
        </nav>

        {/* Folders Section */}
        {!isSettingsView && (
          <div
            className={cn(
              "flex-1 overflow-hidden flex flex-col",
              isCompact ? "px-2 py-2" : "px-2 py-3"
            )}
          >
            {!isCompact && (
              <div className="flex items-center justify-between mb-1.5 px-1 gap-1">
                <button
                  type="button"
                  onClick={() => setFoldersExpanded(!foldersExpanded)}
                  className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wide"
                >
                  Folders
                  <CaretRightIcon
                    size={12}
                    className={cn(
                      "transition-transform",
                      foldersExpanded && "rotate-90"
                    )}
                  />
                </button>
                {onCreateFolder && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateFolder();
                    }}
                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label="New folder"
                  >
                    <PlusIcon size={12} />
                  </button>
                )}
              </div>
            )}
            {(foldersExpanded || isCompact) && (
              <div className="flex-1 overflow-y-auto space-y-0.5">
                {folders.length === 0 ? (
                  isCompact ? (
                    <button
                      type="button"
                      onClick={onCreateFolder}
                      className="flex justify-center p-2 mx-auto text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      title="New folder"
                    >
                      <FolderIcon size={16} />
                    </button>
                  ) : (
                    <EmptyState
                      icon={FolderIcon}
                      title="Use folders to organize your meetings."
                      action={{
                        label: "New folder",
                        onClick: onCreateFolder ?? (() => {}),
                      }}
                      variant="compact"
                    />
                  )
                ) : (
                  folders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => onSelectFolder?.(folder)}
                      className={cn(
                        "flex rounded-md transition-colors",
                        isCompact
                          ? "justify-center p-2 mx-auto"
                          : "w-full gap-2 px-2.5 py-1.5",
                        selectedFolderId === folder.id
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                      title={isCompact ? folder.name : undefined}
                    >
                      <FolderIcon size={16} style={{ color: folder.color }} />
                      {!isCompact && (
                        <>
                          <span className="flex-1 truncate text-left">
                            {folder.name}
                          </span>
                          <span className="text-[11px] text-muted-foreground/70">
                            {getTotalCount(folder)}
                          </span>
                        </>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {!isSettingsView && showUpgradeCard && entitlement && (
          <div className="shrink-0 px-2 py-2 ">
            <button
              type="button"
              onClick={() => {
                trackEvent(SETTINGS_EVENTS.SIDEBAR_BILLING_CTA_CLICKED, {
                  subscribed: entitlement.subscribed,
                  memberCount: entitlement.memberCount,
                  meetingsUsed: entitlement.usage.meetingsUsed,
                  aiActionsUsed: entitlement.usage.aiActionsUsed,
                  requiresSubscription: entitlement.requiresSubscription,
                });
                onSettingsClick("billing");
              }}
              className={cn(
                "w-full rounded-lg border border-border bg-card/70 hover:bg-muted transition-colors",
                isCompact
                  ? "px-1.5 py-1.5 flex items-center justify-center text-[9px] font-medium text-foreground"
                  : "px-2.5 py-2 flex items-center justify-between"
              )}
              title={entitlement.subscribed ? "Manage plan" : "Upgrade"}
            >
              {isCompact ? (
                <span>{entitlement.subscribed ? "Plan" : "Upgrade"}</span>
              ) : (
                <>
                  <div className="flex flex-col text-left leading-tight">
                    <span className="text-[11px] font-medium text-foreground">
                      {entitlement.subscribed ? "Manage plan" : "Upgrade"}
                    </span>
                    <span className="text-[9px] text-muted-foreground">
                      {entitlement.subscribed ? "currently pro tier" : "currently free tier"}
                    </span>
                  </div>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-primary">
                    <ArrowUpIcon size={10} weight="bold" />
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Connect section */}
        {!isSettingsView && missingIntegrations.length > 0 && (
          <div className="shrink-0">
            <div className={cn("space-y-1", isCompact ? "p-2" : "px-2 py-2")}>
              {missingIntegrations.map((integration) => (
                <button
                  key={integration.name}
                  type="button"
                  onClick={integration.disabled ? undefined : integration.onClick}
                  disabled={integration.disabled}
                  className={cn(
                    "flex items-center gap-2 w-full bg-card/70 rounded-lg transition-colors group text-left",
                    !integration.disabled && "hover:bg-muted",
                    integration.disabled && "cursor-not-allowed opacity-70",
                    isCompact ? "justify-center py-3 px-2" : "py-3 px-3"
                  )}
                  title={
                    isCompact
                      ? integration.disabled
                        ? undefined
                        : `Connect ${integration.name}`
                      : undefined
                  }
                >
                  <div
                    className={cn(
                      "w-5 h-5 rounded flex items-center justify-center shrink-0 opacity-90 transition-opacity border border-border/50",
                      !integration.disabled && "group-hover:opacity-100",
                      integration.name === "Linear"
                        ? "bg-neutral-800 dark:bg-white"
                        : integration.name === "Vercel"
                          ? "bg-white"
                          : "bg-background"
                    )}
                  >
                    <img
                      src={integration.logo}
                      alt=""
                      className="h-3.5 w-3.5 object-contain"
                    />
                  </div>
                  <span className="flex-1 text-[12px] font-medium text-foreground truncate min-w-0">
                    {integration.name}
                  </span>
                  <div
                    className={cn(
                      "flex items-center shrink-0 px-2.5 py-1 rounded-md border text-[11px] font-medium",
                      integration.disabled
                        ? "border-border bg-muted/50 text-muted-foreground"
                        : "border-border bg-background/50 text-foreground group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary"
                    )}
                  >
                    <span>{integration.buttonLabel ?? "Connect"}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {!isSettingsView && !isCompact && isRecordingActive && (
          <div className="shrink-0 border-t border-border/80 px-3 py-3">
            <div className="rounded-xl bg-muted/35 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full shrink-0",
                      recordingStatus === "paused"
                        ? "bg-amber-400"
                        : recordingStatus === "stopping"
                          ? "bg-muted-foreground"
                          : "bg-destructive animate-pulse"
                    )}
                  />
                  <span className="text-[10px] text-muted-foreground uppercase tracking-[0.12em]">
                    {statusLabel}
                  </span>
                </div>
                <span className="text-[11px] text-foreground/90 tabular-nums">
                  {formatRecordingDuration(recording?.elapsedSeconds ?? 0)}
                </span>
              </div>

              <div className="mt-2 text-[12px] text-foreground truncate">
                {recording?.meetingName ?? "Current meeting"}
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                {canPause && (
                  <button
                    type="button"
                    onClick={onPauseRecording}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-background transition-colors"
                    aria-label="Pause recording"
                    title="Pause recording"
                  >
                    <PauseIcon size={14} />
                  </button>
                )}
                {canResume && (
                  <button
                    type="button"
                    onClick={onResumeRecording}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-background transition-colors"
                    aria-label="Resume recording"
                    title="Resume recording"
                  >
                    <PlayIcon size={14} weight="fill" />
                  </button>
                )}
                {canStop && (
                  <button
                    type="button"
                    onClick={onStopRecording}
                    disabled={!onStopRecording}
                    className="p-1.5 rounded-md text-destructive hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Stop recording"
                    title="Stop recording"
                  >
                    <StopIcon size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCurrentMeeting}
                  disabled={!recording?.meetingId || !onOpenCurrentMeeting}
                  className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-background transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ArrowSquareOutIcon size={12} />
                  View current
                </button>
              </div>
            </div>
          </div>
        )}

        {!isSettingsView && (
          <div className="shrink-0 px-2 py-2">
            <button
              type="button"
              onClick={() => onSettingsClick()}
              className={cn(
                "flex items-center rounded-md font-medium transition-colors text-muted-foreground hover:text-foreground",
                isCompact ? "justify-center w-full p-2" : "w-full gap-2.5 px-2.5 py-1.5"
              )}
              title={isCompact ? "Settings" : undefined}
              aria-label="Settings"
            >
              <GearIcon size={16} />
              {!isCompact && <span className="flex-1 text-left">Settings</span>}
            </button>
          </div>
        )}
      </motion.aside>

      {onSelectMeeting && onViewAllResults && (
        <SearchCommandDialog
          open={showSearchModal}
          onOpenChange={setShowSearchModal}
          onSelectMeeting={onSelectMeeting}
          onViewAll={onViewAllResults}
        />
      )}
    </>
  );
}
