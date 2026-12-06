import { SidebarChats } from "./sidebar-chats";
import {
  resolveAppShortcut,
  hasOpenShortcutOverlay,
  usesMacShortcuts,
} from "@renderer/lib/ui/shortcuts";
import {
  HugeiconsIcon,
  MagnifyingGlassIcon,
  type IconSvgElement,
} from "@renderer/lib/hugeicons";
import {
  Activity01Icon,
  Add01Icon,
  AiVoiceIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  CustomerSupportIcon,
  Folder01Icon,
  Mic02Icon,
  PauseIcon,
  PlayIcon,
  SquareArrowUp01Icon,
  StopIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { memo, useState, useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { useFolders } from "@renderer/features/folders/hooks/use-folder-queries";
import { useAgentJobs } from "@renderer/features/activity/hooks/use-agent-jobs";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import { useMyPermissions } from "@renderer/features/settings/hooks/use-org-settings";
import { useBillingEntitlement } from "@renderer/features/settings/hooks/use-billing-queries";
import {
  trackMouseInteraction,
  trackShortcutUsage,
} from "@renderer/lib/analytics/helpers";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import { UserAvatar } from "@renderer/components/user-avatar";
import { SearchCommandDialog } from "./search-command-dialog";
import { SidebarUpdateButton } from "./sidebar-update-button";
import { SidebarVersionFooter } from "./sidebar-version-footer";
import {
  SETTINGS_ABOUT_TAB,
  SETTINGS_HELP_ITEM,
  visibleSettingsNavGroups,
  type SettingsNavItem,
} from "@renderer/features/settings/lib/settings-nav";
import { AccountMenu } from "./account-menu";
import { tourAnchor } from "@renderer/features/tour";
import { RecordingElapsedTime } from "@renderer/features/recording/components/recording-elapsed-time";
import {
  type AuthUser,
  type ChatHistoryItem,
  type Folder,
  type RecordingState,
  type SettingsTabId,
} from "@shared/types";
import {
  canStartPersonalTrial,
  getBillingTierLabel,
  getDefaultPaidTier,
} from "@shared/lib/billing";
import {
  formatTrialOffer,
  getPersonalPlanName,
} from "@renderer/features/paywall/lib/personal-plans";
import {
  shouldShowAppEnvironmentBadge,
  type AppEnvironmentInfo,
} from "@shared/lib/release-environment";
import { useHomeChatSessions } from "@renderer/features/chat/hooks/use-home-chat-sessions";
import { SidebarFolderList } from "@renderer/features/folders/components/sidebar-folder-list";
import { FlowChromeSidebarPrompt } from "@renderer/features/flow-chrome";

type ActiveView = "home" | "activity" | "meetings" | "dictation" | "settings";

interface SidebarMinimalProps {
  user: AuthUser | null;
  onLogout?: () => void;
  /** Replays the app tour from the account menu. */
  onTakeTour?: () => void;
  activeView: ActiveView;
  activeSettingsTab?: SettingsTabId;
  onViewChange: (view: ActiveView) => void;
  onSettingsClick: (tab?: SettingsTabId) => void;
  activeHomeSessionId?: string | null;
  onNewChat?: () => void;
  onOpenHomeChatSession?: (sessionId: string) => void;
  onHomeChatSessionDeleted?: (item: ChatHistoryItem) => void;
  onOpenMeetingChat?: (meetingId: string) => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
  onEditFolder?: (folder: Folder) => void;
  onDeleteFolder?: (folder: Folder) => void;
  selectedFolderId?: string | null;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onSelectMeeting?: (meetingId: string) => void;
  onViewAllResults?: () => void;
  isCompact?: boolean;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  onPauseRecording?: () => void;
  onResumeRecording?: () => void;
  onOpenCurrentMeeting?: () => void;
}

const SIDEBAR_WIDTH = { expanded: 264, compact: 56 };
const NAV_TOUR_ANCHORS: Partial<Record<ActiveView, string>> = {
  meetings: "sidebar.meetings",
  dictation: "sidebar.dictation",
};
const SIDEBAR_TRANSITION = {
  type: "spring" as const,
  stiffness: 400,
  damping: 35,
};
const SIDEBAR_SURFACE_CARD_CLASS = "rounded-2xl bg-card";

export const SidebarMinimal = memo(function SidebarMinimal({
  user,
  onLogout,
  onTakeTour,
  activeView,
  activeSettingsTab = "profile",
  onViewChange,
  onSettingsClick,
  onNewChat,
  activeHomeSessionId,
  onOpenHomeChatSession,
  onHomeChatSessionDeleted,
  onOpenMeetingChat,
  onCreateFolder,
  onSelectFolder,
  onEditFolder,
  onDeleteFolder,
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
  const [recentChatsOpen, setRecentChatsOpen] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [appEnvironment, setAppEnvironment] =
    useState<AppEnvironmentInfo | null>(null);
  const billingCardTrackedRef = useRef(false);
  const { data: folders = [] } = useFolders();
  const { data: permissions } = useMyPermissions();
  const { jobs } = useAgentJobs();
  const needsYouCount = jobs.filter((job) => job.status === "needs_you").length;
  const { data: entitlement } = useBillingEntitlement();
  const { data: homeChatSessions = [], refetch: refetchHomeChatSessions } =
    useHomeChatSessions({ enabled: Boolean(onOpenHomeChatSession) });
  const isSettingsView = activeView === "settings";
  const isOrgUser = Boolean(
    user?.organizationId || permissions?.organizationId
  );
  const canManageOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";
  const showBillingCard = isOrgUser && canManageOrgIntegrations;
  const targetBillingTier = entitlement
    ? entitlement.currentTier === "starter"
      ? getDefaultPaidTier(entitlement.requiredTier)
      : entitlement.requiredTier
    : "teams";
  // Per-user plans (personal_v2): everyone owns their plan, so the card is
  // for anyone on Free, and it offers the paid trial, never a free one.
  const personalBilling = entitlement?.personal ?? null;
  const personalUpgradeTier = personalBilling
    ? ((["lite", "pro"] as const).find((tier) =>
        canStartPersonalTrial(personalBilling, tier)
      ) ?? "lite")
    : null;
  const personalUpgradeLabel =
    personalBilling && personalUpgradeTier
      ? canStartPersonalTrial(personalBilling, personalUpgradeTier)
        ? t("Try {plan} for {offer}", {
            plan: getPersonalPlanName(personalUpgradeTier),
            offer: formatTrialOffer(personalBilling.trial),
          })
        : t("Upgrade to {plan}", {
            plan: getPersonalPlanName(personalUpgradeTier),
          })
      : null;
  const showUpgradeCard = personalBilling
    ? personalBilling.tier === "free"
    : showBillingCard &&
      Boolean(
        entitlement &&
        (entitlement.currentTier === "starter" ||
          entitlement.requiresPlanUpgrade)
      );
  const reduceMotion = useReducedMotion();
  // Only for the profile picture when the account has none of its own.
  const { data: teamMembers = [] } = useTeamMembers({
    enabled: isOrgUser && !user?.image && !isSettingsView,
  });

  useEffect(() => {
    let cancelled = false;

    void window.collabute.app
      .getEnvironment()
      .then((environment) => {
        if (!cancelled) setAppEnvironment(environment);
      })
      .catch((error) => {
        console.error("Failed to resolve app environment:", error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSearchOpen = () => {
    trackMouseInteraction("CLICKED", {
      feature: "search",
      target: "sidebar-search-button",
    });
    setShowSearchModal(true);
  };

  const handleNavClick = (view: ActiveView) => {
    trackMouseInteraction("CLICKED", {
      feature:
        view === "meetings"
          ? "meeting"
          : view === "activity"
            ? "inbox"
            : undefined,
      target: `sidebar-nav-${view}`,
    });
    onViewChange(view);
  };

  const handleSettingsNavClick = (tab: SettingsTabId) => {
    trackMouseInteraction("CLICKED", {
      feature: "settings",
      target: `settings-nav-${tab}`,
    });
    onSettingsClick(tab);
  };

  useEffect(() => {
    if (!onSelectMeeting || !onViewAllResults) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        resolveAppShortcut(e, usesMacShortcuts()) === "search" &&
        !hasOpenShortcutOverlay()
      ) {
        e.preventDefault();
        trackShortcutUsage("USED_OPEN_SEARCH", {
          feature: "search",
          shortcut: e.metaKey ? "meta+k" : "ctrl+k",
          trigger: "keyboard",
        });
        setShowSearchModal(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSelectMeeting, onViewAllResults]);

  const navItems: {
    id: ActiveView;
    icon: IconSvgElement;
    label: string;
    badge?: number;
  }[] = [
    { id: "home", icon: AiVoiceIcon, label: t("Flow") },
    {
      id: "activity",
      icon: Activity01Icon,
      label: t("Activity"),
      badge: needsYouCount,
    },
    { id: "meetings", icon: Video02Icon, label: t("Meetings") },
    { id: "dictation", icon: Mic02Icon, label: t("Dictation") },
  ];

  const recordingStatus = recording?.status ?? "idle";
  const isRecordingActive = [
    "starting",
    "recording",
    "paused",
    "stopping",
  ].includes(recordingStatus);
  const canPause = recordingStatus === "recording" && Boolean(onPauseRecording);
  const canResume = recordingStatus === "paused" && Boolean(onResumeRecording);
  const canStop = ["recording", "paused", "starting", "stopping"].includes(
    recordingStatus
  );
  const statusLabel =
    recordingStatus === "paused"
      ? t("Paused")
      : recordingStatus === "starting"
        ? t("Starting")
        : recordingStatus === "stopping"
          ? t("Stopping")
          : t("Recording");

  useEffect(() => {
    if (!showUpgradeCard || !entitlement || billingCardTrackedRef.current)
      return;
    billingCardTrackedRef.current = true;
    trackEvent(SETTINGS_EVENTS.SIDEBAR_BILLING_CARD_VIEWED, {
      subscribed: entitlement.subscribed,
      currentTier: entitlement.currentTier,
      requiredTier: entitlement.requiredTier,
      memberCount: entitlement.memberCount,
      meetingsUsed: entitlement.usage.meetingsUsed,
      aiActionsUsed: entitlement.usage.aiActionsUsed,
      requiresPlanUpgrade: entitlement.requiresPlanUpgrade,
    });
  }, [showUpgradeCard, entitlement]);

  useEffect(() => {
    if (!recentChatsOpen) return;
    void refetchHomeChatSessions();
  }, [recentChatsOpen, refetchHomeChatSessions]);

  const sidebarRowClass = cn(
    "group sidebar-row-hover flex items-center rounded-md font-medium",
    isCompact ? "justify-center p-2" : "w-full gap-2.5 px-3 py-2"
  );

  const sidebarHoverTextClass =
    "text-muted-foreground transition-colors group-hover:text-foreground";

  const profileImage =
    user?.image ??
    teamMembers.find((member) => member.userId === user?.id)?.image ??
    null;
  const planLabel = t("{plan} Plan", {
    plan: personalBilling
      ? getPersonalPlanName(personalBilling.tier)
      : getBillingTierLabel(entitlement?.currentTier ?? "starter"),
  });
  const upgradeCardTitle =
    personalUpgradeLabel ??
    (entitlement?.currentTier === "starter"
      ? t("Start {plan} trial", {
          plan: getBillingTierLabel(targetBillingTier),
        })
      : t("Upgrade to {plan}", {
          plan: getBillingTierLabel(targetBillingTier),
        }));

  const sidebarItemTextClass = (isActive: boolean) =>
    isActive ? "text-foreground" : sidebarHoverTextClass;

  const navButtonClass = (id: ActiveView) =>
    cn(
      sidebarRowClass,
      activeView === id && !selectedFolderId && "sidebar-glass-active"
    );

  const showUtilityActions =
    !isSettingsView && (onNewChat || onOpenHomeChatSession);

  const renderSettingsNavItem = ({ label, icon, tabs }: SettingsNavItem) => {
    const isActive = tabs.some((tab) => tab.id === activeSettingsTab);
    return (
      <button
        key={label}
        type="button"
        onClick={() => handleSettingsNavClick(tabs[0].id)}
        className={cn(sidebarRowClass, isActive && "sidebar-glass-active")}
        title={isCompact ? label : undefined}
      >
        <HugeiconsIcon
          icon={icon}
          size={16}
          className={sidebarItemTextClass(isActive)}
        />
        {!isCompact && (
          <span
            className={cn("flex-1 text-start", sidebarItemTextClass(isActive))}
          >
            {label}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <motion.aside
        className="sidebar-glass flex flex-col h-full text-[15px] shrink-0 overflow-hidden select-none"
        initial={false}
        animate={{
          width: isCompact ? SIDEBAR_WIDTH.compact : SIDEBAR_WIDTH.expanded,
        }}
        transition={reduceMotion ? { duration: 0 } : SIDEBAR_TRANSITION}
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
              onClick={() => handleNavClick("home")}
              className={cn(
                sidebarRowClass,
                isCompact ? "w-full" : "gap-2 px-2.5 py-1.5"
              )}
              title={isCompact ? t("Back to home") : undefined}
              aria-label={t("Back to home")}
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                size={16}
                className={cn(sidebarHoverTextClass, "rtl:-scale-x-100")}
              />
              {!isCompact && (
                <span className={sidebarHoverTextClass}>
                  {t("Back to home")}
                </span>
              )}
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
              type="button"
              onClick={() => handleNavClick("home")}
              className={cn(
                "group flex items-center rounded-lg transition-colors",
                isCompact
                  ? "p-1.5"
                  : "flex-1 min-w-0 gap-2 py-1 px-2 text-start"
              )}
              title={isCompact ? "Collabute" : t("Go to Flow")}
              aria-label={t("Go to Flow")}
            >
              <img
                src="/logo.png"
                alt=""
                className="h-6 w-6 shrink-0 rounded-md object-contain"
              />
              {!isCompact && (
                <>
                  <span className="truncate font-medium text-foreground">
                    Collabute
                  </span>
                  {appEnvironment &&
                    shouldShowAppEnvironmentBadge(appEnvironment) && (
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em]",
                          appEnvironment.isConfigurationConsistent
                            ? "bg-[var(--tone-sand)]/15 text-[var(--tone-sand)]"
                            : "bg-destructive/15 text-destructive"
                        )}
                        title={
                          appEnvironment.isConfigurationConsistent
                            ? `${appEnvironment.productName} · ${appEnvironment.apiOrigin}`
                            : t(
                                "Configuration mismatch: {product} is connected to {origin}",
                                {
                                  product: appEnvironment.productName,
                                  origin: appEnvironment.apiOrigin,
                                }
                              )
                        }
                      >
                        {appEnvironment.isConfigurationConsistent
                          ? appEnvironment.label
                          : t("{label} MISMATCH", {
                              label: appEnvironment.label,
                            })}
                      </span>
                    )}
                </>
              )}
            </button>
            <div className="flex shrink-0 items-center gap-0.5">
              {onSelectMeeting && onViewAllResults && (
                <button
                  type="button"
                  onClick={handleSearchOpen}
                  className={cn(
                    "group rounded-md sidebar-row-hover shrink-0",
                    isCompact ? "p-2" : "p-1.5"
                  )}
                  aria-label={t("Search")}
                  title={t("Search")}
                >
                  <MagnifyingGlassIcon
                    size={16}
                    className={sidebarHoverTextClass}
                  />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Navigation */}
        <nav className={cn("pt-1 space-y-0.5", isCompact ? "px-2" : "px-2")}>
          {!isSettingsView && showUtilityActions && (
            <SidebarChats
              compact={isCompact}
              open={recentChatsOpen}
              onOpenChange={setRecentChatsOpen}
              sessions={homeChatSessions}
              activeSessionId={
                activeView === "home" && !selectedFolderId
                  ? activeHomeSessionId
                  : null
              }
              onNewChat={onNewChat}
              onOpenSession={onOpenHomeChatSession}
              onSessionDeleted={onHomeChatSessionDeleted}
              onOpenMeetingChat={onOpenMeetingChat}
            />
          )}
          {isSettingsView
            ? visibleSettingsNavGroups(isOrgUser).map((group, index) => (
                <div key={group.label} className={cn(index > 0 && "pt-5")}>
                  {!isCompact && (
                    <p className="mb-1.5 px-3 text-caption font-semibold uppercase tracking-[0.08em] text-muted-foreground/70">
                      {group.label}
                    </p>
                  )}
                  <div className={cn("space-y-0.5", !isCompact && "ps-3")}>
                    {group.items.map(renderSettingsNavItem)}
                  </div>
                </div>
              ))
            : navItems.map(({ id, icon, label, badge }) => {
                const isActive = activeView === id && !selectedFolderId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavClick(id)}
                    className={navButtonClass(id)}
                    title={isCompact ? label : undefined}
                    {...(NAV_TOUR_ANCHORS[id]
                      ? tourAnchor(NAV_TOUR_ANCHORS[id])
                      : {})}
                  >
                    <HugeiconsIcon
                      icon={icon}
                      size={16}
                      className={sidebarItemTextClass(isActive)}
                    />
                    {!isCompact && (
                      <>
                        <span
                          className={cn(
                            "flex-1 text-start",
                            sidebarItemTextClass(isActive)
                          )}
                        >
                          {label}
                        </span>
                        {badge !== undefined && badge > 0 && (
                          <span className="text-small text-muted-foreground tabular-nums">
                            {badge}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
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
                  className="flex items-center gap-1 text-small font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  {t("Folders")}
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={12}
                    className={cn(
                      "transition-transform",
                      foldersExpanded ? "rotate-90" : "rtl:-scale-x-100"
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
                    className="group rounded p-1 transition-colors"
                    aria-label={t("New folder")}
                  >
                    <HugeiconsIcon
                      icon={Add01Icon}
                      size={12}
                      className={sidebarHoverTextClass}
                    />
                  </button>
                )}
              </div>
            )}
            {(foldersExpanded || isCompact) && (
              <motion.div
                layoutScroll
                className="flex-1 overflow-y-auto"
                // A click on the empty space below the folders starts a new one.
                onClick={(event) => {
                  if (event.target === event.currentTarget) onCreateFolder?.();
                }}
              >
                {folders.length === 0 ? (
                  isCompact ? (
                    <button
                      type="button"
                      onClick={onCreateFolder}
                      className="group flex justify-center p-2 mx-auto rounded-md transition-colors"
                      title={t("New folder")}
                    >
                      <HugeiconsIcon
                        icon={Folder01Icon}
                        size={16}
                        className={sidebarHoverTextClass}
                      />
                    </button>
                  ) : (
                    <EmptyState
                      icon={Folder01Icon}
                      title={t("Use folders to organize your meetings.")}
                      action={{
                        label: t("New folder"),
                        onClick: onCreateFolder ?? (() => {}),
                      }}
                      variant="compact"
                    />
                  )
                ) : (
                  <SidebarFolderList
                    folders={folders}
                    isCompact={isCompact}
                    selectedFolderId={selectedFolderId}
                    onSelectFolder={onSelectFolder}
                    onEditFolder={onEditFolder}
                    onDeleteFolder={onDeleteFolder}
                  />
                )}
              </motion.div>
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
                  currentTier: entitlement.currentTier,
                  requiredTier: entitlement.requiredTier,
                  memberCount: entitlement.memberCount,
                  meetingsUsed: entitlement.usage.meetingsUsed,
                  aiActionsUsed: entitlement.usage.aiActionsUsed,
                  requiresPlanUpgrade: entitlement.requiresPlanUpgrade,
                });
                onSettingsClick("billing");
              }}
              className={cn(
                "w-full transition-colors",
                SIDEBAR_SURFACE_CARD_CLASS,
                isCompact
                  ? "px-1.5 py-1.5 flex items-center justify-center text-caption font-medium text-foreground"
                  : "px-4 py-3 flex items-center justify-between"
              )}
              title={upgradeCardTitle}
            >
              {isCompact ? (
                <span>{t("Upgrade")}</span>
              ) : (
                <>
                  <div className="flex flex-col text-start leading-tight">
                    <span className="text-small font-medium text-foreground">
                      {upgradeCardTitle}
                    </span>
                    <span className="text-caption text-muted-foreground">
                      {personalBilling || entitlement.currentTier === "starter"
                        ? t("Free plan")
                        : t("{plan} required for current team size", {
                            plan: getBillingTierLabel(targetBillingTier),
                          })}
                    </span>
                  </div>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-background text-foreground">
                    <HugeiconsIcon
                      icon={ArrowUp01Icon}
                      size={10}
                      weight="bold"
                    />
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Never stacked on the upgrade card, the recording card, or a compact
            sidebar: the Chrome prompt is the one that waits its turn. */}
        {!isSettingsView &&
          !isCompact &&
          !isRecordingActive &&
          !(showUpgradeCard && entitlement) && (
            <FlowChromeSidebarPrompt userId={user?.id} />
          )}

        {!isSettingsView && !isCompact && isRecordingActive && (
          <div className="shrink-0 border-t border-border/80 px-3 py-3">
            <div className={cn(SIDEBAR_SURFACE_CARD_CLASS, "px-4 py-3")}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full shrink-0",
                      recordingStatus === "paused"
                        ? "bg-[var(--tone-sand)]"
                        : recordingStatus === "stopping"
                          ? "bg-muted-foreground"
                          : "bg-destructive animate-pulse"
                    )}
                  />
                  <span className="text-meta text-muted-foreground uppercase tracking-[0.12em]">
                    {statusLabel}
                  </span>
                </div>
                <span className="text-small text-foreground/90 tabular-nums">
                  <RecordingElapsedTime
                    fallbackSeconds={recording?.elapsedSeconds ?? 0}
                  />
                </span>
              </div>

              <div className="mt-2 text-[14px] text-foreground truncate">
                {recording?.meetingName ?? t("Current meeting")}
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                {canPause && (
                  <button
                    type="button"
                    onClick={onPauseRecording}
                    className="group p-1.5 rounded-md transition-colors"
                    aria-label={t("Pause recording")}
                    title={t("Pause recording")}
                  >
                    <HugeiconsIcon
                      icon={PauseIcon}
                      size={14}
                      className={sidebarHoverTextClass}
                    />
                  </button>
                )}
                {canResume && (
                  <button
                    type="button"
                    onClick={onResumeRecording}
                    className="group p-1.5 rounded-md transition-colors"
                    aria-label={t("Resume recording")}
                    title={t("Resume recording")}
                  >
                    <HugeiconsIcon
                      icon={PlayIcon}
                      size={14}
                      weight="fill"
                      className={sidebarHoverTextClass}
                    />
                  </button>
                )}
                {canStop && (
                  <button
                    type="button"
                    onClick={onStopRecording}
                    disabled={!onStopRecording}
                    className="group p-1.5 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label={t("Stop recording")}
                    title={t("Stop recording")}
                  >
                    <HugeiconsIcon
                      icon={StopIcon}
                      size={14}
                      className="text-destructive/80 transition-colors group-hover:text-destructive"
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    trackMouseInteraction("CLICKED", {
                      feature: "meeting",
                      target: "recording-view-current",
                    });
                    onOpenCurrentMeeting?.();
                  }}
                  disabled={!recording?.meetingId || !onOpenCurrentMeeting}
                  className="group ms-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-small transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <HugeiconsIcon
                    icon={SquareArrowUp01Icon}
                    size={12}
                    className={sidebarHoverTextClass}
                  />
                  <span className={sidebarHoverTextClass}>
                    {t("View current")}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {isSettingsView && (
          <div className="mt-auto shrink-0 space-y-0.5 px-2 py-2">
            <div className="mx-3 mb-2 border-t border-sidebar-border" />
            {renderSettingsNavItem(SETTINGS_HELP_ITEM)}
            <SidebarVersionFooter
              isCompact={isCompact}
              isActive={activeSettingsTab === SETTINGS_ABOUT_TAB}
              onClick={() => handleSettingsNavClick(SETTINGS_ABOUT_TAB)}
            />
          </div>
        )}

        {!isSettingsView && (
          <div className="relative z-20 shrink-0 px-2 py-2">
            <SidebarUpdateButton isCompact={isCompact} />
            <div
              className={cn(
                "flex items-center",
                isCompact ? "flex-col gap-1 py-1" : "gap-1 px-0.5"
              )}
            >
              <div className="relative min-w-0 flex-1" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    trackMouseInteraction("CLICKED", {
                      feature: "settings",
                      target: "sidebar-profile-account-menu",
                    });
                    setAccountMenuOpen((open) => !open);
                  }}
                  className={cn(
                    "sidebar-row-hover flex min-w-0 items-center rounded-md text-start",
                    isCompact ? "p-1" : "w-full min-w-0 flex-1 gap-2 py-1"
                  )}
                  title={isCompact ? planLabel : undefined}
                  aria-haspopup="menu"
                  aria-expanded={accountMenuOpen}
                  {...tourAnchor("sidebar.account")}
                  // Identity reads left to right (avatar, then name), like
                  // the profile card, whatever the app language.
                  dir="ltr"
                  aria-label={t("{name} · {plan}. Account menu", {
                    name: user?.name || t("User"),
                    plan: planLabel,
                  })}
                >
                  <UserAvatar
                    name={user?.name}
                    email={user?.email ?? ""}
                    image={profileImage}
                    className={cn(
                      "shrink-0",
                      isCompact ? "h-7 w-7" : "h-8 w-8"
                    )}
                    fallbackClassName="bg-gradient-to-br from-primary to-accent text-primary-foreground text-xs"
                  />
                  {!isCompact && (
                    <div className="min-w-0 flex-1">
                      <p
                        dir="auto"
                        className="truncate text-small font-medium text-foreground"
                      >
                        {user?.name || t("User")}
                      </p>
                      <p
                        dir="auto"
                        className="truncate text-caption text-muted-foreground"
                      >
                        {user?.organizationName || planLabel}
                      </p>
                    </div>
                  )}
                </button>
                <AccountMenu
                  isOpen={accountMenuOpen}
                  onClose={() => setAccountMenuOpen(false)}
                  onSettingsClick={() => onSettingsClick("profile")}
                  onLogout={() => onLogout?.()}
                  onTakeTour={onTakeTour}
                  closeRootRef={accountMenuRef}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  trackMouseInteraction("CLICKED", {
                    feature: "settings",
                    target: "sidebar-support-button",
                  });
                  onSettingsClick("support");
                }}
                className={cn(
                  "shrink-0 rounded-md p-1.5 text-muted-foreground sidebar-row-hover hover:text-foreground",
                  isCompact && "p-1"
                )}
                title={t("Support")}
                aria-label={t("Support")}
              >
                <HugeiconsIcon icon={CustomerSupportIcon} size={16} />
              </button>
            </div>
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
});
