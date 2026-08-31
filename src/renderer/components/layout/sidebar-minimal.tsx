import {
  HugeiconsIcon,
  MagnifyingGlassIcon,
  type IconSvgElement,
} from "@renderer/lib/hugeicons";
import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Building01Icon,
  BubbleChatQuestionIcon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  ChevronDown,
  CreditCardIcon,
  CustomerSupportIcon,
  DashedLineCircleIcon,
  Folder01Icon,
  GiftIcon,
  Home01Icon,
  InboxIcon,
  Notification01Icon,
  PauseIcon,
  PlayIcon,
  Plug01Icon,
  PlusSignIcon,
  RotateClockwiseIcon,
  Chat01Icon,
  SparklesIcon,
  SquareArrowUp01Icon,
  StopIcon,
  User02Icon,
  Video02Icon,
  TaskDaily02Icon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect, useRef, useMemo, useId } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { useFolders } from "@renderer/features/folders/hooks/use-folder-queries";
import { useInboxUnreadCount } from "@renderer/features/inbox/hooks/use-inbox-queries";
import {
  useLinearStatus,
  useExternalTasks,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import { useVercelStatus } from "@renderer/features/integrations/hooks/use-vercel-queries";
import { useSlackStatus } from "@renderer/features/integrations/hooks/use-slack-queries";
import { useTeamsStatus } from "@renderer/features/integrations/hooks/use-teams-queries";
import {
  useTeamInvitations,
  useTeamMembers,
} from "@renderer/features/settings/hooks/use-team-queries";
import {
  useMyPermissions,
  useIntegrationSettings,
} from "@renderer/features/settings/hooks/use-org-settings";
import { useBillingEntitlement } from "@renderer/features/settings/hooks/use-billing-queries";
import {
  trackMouseInteraction,
  trackShortcutUsage,
} from "@renderer/lib/analytics/helpers";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { SETTINGS_EVENTS } from "@renderer/lib/analytics/events";
import { OrgLogo } from "./org-logo";
import { UserAvatar } from "@renderer/components/user-avatar";
import { SearchCommandDialog } from "./search-command-dialog";
import { AccountSwitcher } from "./account-switcher";
import { isLiveRecordingSession } from "@renderer/features/recording/lib/is-live-recording-session";
import { formatRecordingDuration } from "@renderer/features/recording/lib/recording-format";
import { OrgPermission, type AuthUser, type Folder, type RecordingState, type PermissionState, type StoredAccountSnapshot } from "@shared/types";
import { getBillingTierLabel, getDefaultPaidTier } from "@shared/lib/billing";
import {
  shouldShowAppEnvironmentBadge,
  type AppEnvironmentInfo,
} from "@shared/lib/release-environment";
import { useHomeChatSessions } from "@renderer/features/chat/hooks/use-home-chat-sessions";

type ActiveView =
  | "home"
  | "meetings"
  | "tasks"
  | "schedules"
  | "inbox"
  | "insights"
  | "settings";
type SettingsTab =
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

interface SidebarMinimalProps {
  user: AuthUser | null;
  accounts?: StoredAccountSnapshot[];
  onSwitchAccount?: (userId: string) => void;
  onAddAccount?: () => void;
  onLogout?: () => void;
  activeView: ActiveView;
  activeSettingsTab?: SettingsTab;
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
  onInviteClick?: () => void;
  onNewChat?: () => void;
  onOpenHomeChatSession?: (sessionId: string) => void;
  onCreateFolder?: () => void;
  onSelectFolder?: (folder: Folder) => void;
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
  permissions?: PermissionState | null;
  onOpenPermissionsSetup?: () => void;
  onCreateFirstTaskWithAI?: () => void;
  showOnboardingChecklist?: boolean;
  onOnboardingChecklistComplete?: () => void;
}

const SIDEBAR_WIDTH = { expanded: 264, compact: 56 };
const SIDEBAR_TRANSITION = {
  type: "spring" as const,
  stiffness: 400,
  damping: 35,
};
/* ─────────────────────────────────────────────────────────
 * INTEGRATIONS DROPDOWN MOTION
 *
 *    0ms   row shifts into its next layout
 *    0ms   caret rotates toward the next state
 *   20ms   panel springs open/closed
 * ───────────────────────────────────────────────────────── */
const INTEGRATIONS_DROPDOWN_MOTION = {
  layout: { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.9 },
  caret: { type: "spring" as const, stiffness: 520, damping: 34, mass: 0.7 },
  panel: { type: "spring" as const, stiffness: 360, damping: 34, mass: 0.9 },
  content: { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.82 },
};
const SIDEBAR_SURFACE_CARD_CLASS = "rounded-2xl bg-card";

export function SidebarMinimal({
  user,
  accounts = [],
  onSwitchAccount,
  onAddAccount,
  onLogout,
  activeView,
  activeSettingsTab = "profile",
  onViewChange,
  onSettingsClick,
  onNewChat,
  onOpenHomeChatSession,
  onCreateFolder,
  onSelectFolder,
  selectedFolderId,
  onSelectMeeting,
  onViewAllResults,
  isCompact = false,
  recording,
  onStartRecording,
  onStopRecording,
  onPauseRecording,
  onResumeRecording,
  onOpenCurrentMeeting,
  permissions: runtimePermissions,
  onOpenPermissionsSetup,
  onCreateFirstTaskWithAI,
  showOnboardingChecklist = false,
  onOnboardingChecklistComplete,
}: SidebarMinimalProps) {
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [integrationsStepExpanded, setIntegrationsStepExpanded] =
    useState(false);
  const [recentChatsOpen, setRecentChatsOpen] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [calendarStatus, setCalendarStatus] = useState<{
    connected: boolean;
  }>({ connected: false });
  const [appEnvironment, setAppEnvironment] =
    useState<AppEnvironmentInfo | null>(null);
  const integrationsPanelId = useId();
  const recentChatsPanelId = useId();
  const billingCardTrackedRef = useRef(false);
  const { data: folders = [] } = useFolders();
  const { data: inboxUnreadCount = 0 } = useInboxUnreadCount();
  const { data: linearStatus } = useLinearStatus();
  const { data: vercelStatus } = useVercelStatus();
  const { data: slackStatus } = useSlackStatus();
  const { data: teamsStatus } = useTeamsStatus();
  const { data: permissions } = useMyPermissions();
  const { data: integrationSettings = [] } = useIntegrationSettings();
  const { data: entitlement } = useBillingEntitlement();
  const { data: homeChatSessions = [], refetch: refetchHomeChatSessions } =
    useHomeChatSessions({ enabled: Boolean(onOpenHomeChatSession) });
  const isSettingsView = activeView === "settings";
  const isOrgUser = Boolean(
    user?.organizationId || permissions?.organizationId
  );
  const canViewOrg =
    permissions?.permissions?.includes(OrgPermission.ORG_VIEW) ?? false;
  const canManageOrgIntegrations =
    permissions?.role === "admin" || permissions?.role === "owner";
  // Linear is available on Starter.
  const canUsePremiumIntegrations = true;
  const showBillingCard = isOrgUser && canManageOrgIntegrations;
  const targetBillingTier = entitlement
    ? entitlement.currentTier === "starter"
      ? getDefaultPaidTier(entitlement.requiredTier)
      : entitlement.requiredTier
    : "teams";
  const showUpgradeCard =
    showBillingCard &&
    Boolean(
      entitlement &&
      (entitlement.currentTier === "starter" || entitlement.requiresPlanUpgrade)
    );
  // Org-managed integrations should not show connect prompts for members.
  const showOrgIntegrationCards =
    canUsePremiumIntegrations && (!isOrgUser || canManageOrgIntegrations);
  const reduceMotion = useReducedMotion();
  const shouldFetchOnboardingTaskCount =
    !isSettingsView && !isCompact && Boolean(linearStatus?.connected);
  const shouldFetchTeamOnboardingData =
    !isSettingsView && !isCompact && isOrgUser;
  const { data: onboardingTaskPage } = useExternalTasks(
    { providerType: "LINEAR", limit: 1 },
    shouldFetchOnboardingTaskCount
  );
  const { data: teamInvitations = [] } = useTeamInvitations({
    enabled: shouldFetchTeamOnboardingData,
  });
  const { data: teamMembers = [] } = useTeamMembers({
    enabled: shouldFetchTeamOnboardingData,
  });
  const onboardingDismissedStorageKey = useMemo(
    () => `onboarding-card-dismissed:${user?.id ?? "anonymous"}`,
    [user?.id]
  );

  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [onboardingHovered, setOnboardingHovered] = useState(false);

  const dismissOnboarding = () => {
    localStorage.setItem(onboardingDismissedStorageKey, "true");
    setOnboardingDismissed(true);
  };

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

  useEffect(() => {
    setOnboardingDismissed(
      localStorage.getItem(onboardingDismissedStorageKey) === "true"
    );
  }, [onboardingDismissedStorageKey]);

  useEffect(() => {
    if (!showOnboardingChecklist) return;

    localStorage.removeItem(onboardingDismissedStorageKey);
    setOnboardingDismissed(false);
  }, [showOnboardingChecklist, onboardingDismissedStorageKey]);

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
          : view === "tasks"
            ? "ticket"
            : view === "schedules"
              ? "schedule"
              : view === "inbox"
                ? "inbox"
                : undefined,
      target: `sidebar-nav-${view}`,
    });
    onViewChange(view);
  };

  const handleSettingsNavClick = (tab: SettingsTab) => {
    trackMouseInteraction("CLICKED", {
      feature: "settings",
      target: `settings-nav-${tab}`,
    });
    onSettingsClick(tab);
  };

  useEffect(() => {
    if (!onSelectMeeting || !onViewAllResults) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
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

  // Check Google Calendar connection status
  useEffect(() => {
    const checkCalendar = async () => {
      try {
        const status = await window.collabute.googleCalendar.getStatus();
        setCalendarStatus({ connected: status.connected });
      } catch (error) {
        console.error("Failed to check calendar status:", error);
        setCalendarStatus({ connected: false });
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
    icon: IconSvgElement;
    label: string;
    badge?: number;
  }[] = [
    { id: "home", icon: Home01Icon, label: "Home" },
    { id: "meetings", icon: Video02Icon, label: "Meetings" },
    { id: "tasks", icon: TaskDaily02Icon, label: "Tasks" },
    { id: "schedules", icon: RotateClockwiseIcon, label: "Routines" },
    // { id: "insights", icon: LightbulbIcon, label: "Insights" }, // TODO: Re-enable after fixing backend issues
  ];
  const settingsNavItems: Array<{
    id: SettingsTab;
    icon: IconSvgElement;
    label: string;
  }> = [
    { id: "profile", icon: User02Icon, label: "Profile" },
    { id: "ai-behavior", icon: SparklesIcon, label: "AI Behavior" },
    { id: "notifications", icon: Notification01Icon, label: "Notifications" },
    { id: "integrations", icon: Plug01Icon, label: "Integrations" },
    {
      id: "communication-agent",
      icon: Chat01Icon,
      label: "Sidekick",
    },
    { id: "mcp", icon: SquareArrowUp01Icon, label: "MCP" },
    { id: "team", icon: User02Icon, label: "Team" },
    { id: "refer", icon: GiftIcon, label: "Refer" },
    { id: "billing", icon: CreditCardIcon, label: "Billing" },
    ...(canViewOrg
      ? [
          {
            id: "organization",
            icon: Building01Icon,
            label: "Organization",
          } as const,
        ]
      : []),
    { id: "support", icon: CustomerSupportIcon, label: "Support" },
    { id: "support-requests", icon: BubbleChatQuestionIcon, label: "My requests" },
    { id: "about", icon: RotateClockwiseIcon, label: "Update" },
  ];

  const getTotalCount = (folder: Folder): number => {
    return folder.counts.meetings + folder.counts.tasks + folder.counts.events;
  };

  const integrationStatusItems = useMemo(() => {
    const items: Array<{
      name: string;
      logo: string;
      connected: boolean;
      requiredForStep: boolean;
    }> = [
      {
        name: "Calendar",
        logo: "/google-calendar-logo.png",
        connected: calendarStatus.connected,
        requiredForStep: true,
      },
    ];

    if (showOrgIntegrationCards) {
      const slackIntegrationSetting = integrationSettings.find(
        (setting) => setting.integrationType === "slack"
      );
      const slackEnabledForOrg = isOrgUser
        ? (slackIntegrationSetting?.enabled ?? true)
        : false;
      const teamsIntegrationSetting = integrationSettings.find(
        (setting) => setting.integrationType === "microsoft_teams"
      );
      const teamsEnabledForOrg = isOrgUser
        ? (teamsIntegrationSetting?.enabled ?? true)
        : false;

      items.push({
        name: "Linear",
        logo: "/linear-icon.png",
        connected: Boolean(linearStatus?.connected),
        requiredForStep: true,
      });
      items.push({
        name: "Slack",
        logo: "/slack-logo.png",
        connected: Boolean(slackStatus?.connected),
        requiredForStep: slackEnabledForOrg && canManageOrgIntegrations,
      });
      items.push({
        name: "Microsoft Teams",
        logo: "/teams-logo.png",
        connected: Boolean(teamsStatus?.connected),
        requiredForStep: teamsEnabledForOrg && canManageOrgIntegrations,
      });
      items.push({
        name: "Vercel",
        logo: "/vercel-logo.svg",
        connected: Boolean(vercelStatus?.connected),
        requiredForStep: false,
      });
    }

    return items;
  }, [
    calendarStatus.connected,
    showOrgIntegrationCards,
    linearStatus?.connected,
    slackStatus?.connected,
    teamsStatus?.connected,
    isOrgUser,
    canManageOrgIntegrations,
    integrationSettings,
    vercelStatus?.connected,
  ]);

  const hasAudioPermissions =
    runtimePermissions?.microphone === "granted" &&
    runtimePermissions?.screen === "granted";
  const hasConnectedIntegrations = integrationStatusItems
    .filter((item) => item.requiredForStep)
    .every((item) => item.connected);
  const hasConnectedMcp = showOrgIntegrationCards
    ? Boolean(vercelStatus?.connected)
    : true;
  const hasCreatedFirstTask = (onboardingTaskPage?.total ?? 0) > 0;
  const hasInvitedTeammate =
    teamInvitations.length > 0 || teamMembers.length > 1;

  const onboardingSteps = useMemo(
    (): Array<{
      id: string;
      label: string;
      complete: boolean;
      icon: IconSvgElement;
      onClick?: () => void;
    }> => [
      {
        id: "permissions",
        label: "Enable audio permissions",
        complete: hasAudioPermissions,
        icon: Video02Icon,
        onClick: () => onOpenPermissionsSetup?.(),
      },
      {
        id: "integrations",
        label: "Connect integrations",
        complete: hasConnectedIntegrations,
        icon: Plug01Icon,
        onClick: () => handleSettingsNavClick("integrations"),
      },
      {
        id: "mcp",
        label: "Connect MCP to your tools",
        complete: hasConnectedMcp,
        icon: SquareArrowUp01Icon,
        onClick: () => handleSettingsNavClick("mcp"),
      },
      {
        id: "first-task",
        label: "Create your first task with AI",
        complete: hasCreatedFirstTask,
        icon: SparklesIcon,
        onClick: () => onCreateFirstTaskWithAI?.(),
      },
      ...(isOrgUser
        ? [
            {
              id: "invite-teammate",
              label: "Invite your teammate",
              complete: hasInvitedTeammate,
              icon: User02Icon,
              onClick: () => handleSettingsNavClick("team"),
            },
          ]
        : []),
    ],
    [
      hasAudioPermissions,
      hasConnectedIntegrations,
      hasConnectedMcp,
      hasCreatedFirstTask,
      hasInvitedTeammate,
      isOrgUser,
      onOpenPermissionsSetup,
      handleSettingsNavClick,
      onCreateFirstTaskWithAI,
    ]
  );
  const completedOnboardingStepCount = onboardingSteps.filter(
    (step) => step.complete
  ).length;
  const remainingOnboardingSteps = onboardingSteps.filter(
    (step) => !step.complete
  );
  const onboardingProgress = Math.round(
    (completedOnboardingStepCount / onboardingSteps.length) * 100
  );
  const showOnboardingCard =
    showOnboardingChecklist &&
    !isSettingsView &&
    !isCompact &&
    !onboardingDismissed &&
    remainingOnboardingSteps.length > 0;

  useEffect(() => {
    if (!showOnboardingChecklist) return;
    if (completedOnboardingStepCount !== onboardingSteps.length) return;
    onOnboardingChecklistComplete?.();
  }, [
    showOnboardingChecklist,
    completedOnboardingStepCount,
    onboardingSteps.length,
    onOnboardingChecklistComplete,
  ]);

  const renderIntegrationStatusLogo = (integration: {
    name: string;
    logo: string;
  }) => {
    if (integration.name === "Linear") {
      return (
        <>
          <img
            src="/linear-dark.webp"
            alt=""
            className="h-2.5 w-2.5 object-contain block dark:hidden"
          />
          <img
            src="/linear-icon.png"
            alt=""
            className="h-2.5 w-2.5 object-contain hidden dark:block"
          />
        </>
      );
    }

    return (
      <img
        src={integration.logo}
        alt=""
        className={cn(
          "h-2.5 w-2.5 object-contain",
          integration.name === "Vercel" && "invert dark:invert-0"
        )}
      />
    );
  };

  const orgName = user?.organizationName || "Collabute";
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
      ? "Paused"
      : recordingStatus === "starting"
        ? "Starting"
        : recordingStatus === "stopping"
          ? "Stopping"
          : "Recording";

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
    isCompact ? "justify-center p-2" : "w-full gap-2.5 px-2.5 py-1.5"
  );

  const sidebarHoverTextClass =
    "text-muted-foreground transition-colors group-hover:text-foreground";

  const profileImage =
    user?.image ??
    teamMembers.find((member) => member.userId === user?.id)?.image ??
    null;
  const planLabel = `${getBillingTierLabel(entitlement?.currentTier ?? "starter")} Plan`;

  const sidebarItemTextClass = (isActive: boolean) =>
    isActive ? "text-foreground" : sidebarHoverTextClass;

  const navButtonClass = (id: ActiveView) =>
    cn(
      sidebarRowClass,
      activeView === id && !selectedFolderId && "sidebar-glass-active"
    );

  const showUtilityActions =
    !isSettingsView && (onNewChat || onOpenHomeChatSession);

  return (
    <>
      <motion.aside
        className="sidebar-glass flex flex-col h-full text-[15px] shrink-0 overflow-hidden "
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
              onClick={() => handleNavClick("home")}
              className={cn(
                sidebarRowClass,
                isCompact ? "w-full" : "gap-2 px-2.5 py-1.5"
              )}
              title={isCompact ? "Back to home" : undefined}
              aria-label="Back to home"
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                size={16}
                className={sidebarHoverTextClass}
              />
              {!isCompact && (
                <span className={sidebarHoverTextClass}>Back to home</span>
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
                isCompact ? "p-1.5" : "flex-1 min-w-0 gap-2 py-1 px-2 text-left"
              )}
              title={isCompact ? orgName : "Go to home"}
              aria-label="Go to home"
            >
              <OrgLogo user={user} alt="" />
              {!isCompact && (
                <>
                  <span className="truncate font-medium text-foreground">
                    {orgName}
                  </span>
                  {appEnvironment &&
                    shouldShowAppEnvironmentBadge(appEnvironment) && (
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em]",
                          appEnvironment.isConfigurationConsistent
                            ? "bg-amber-500/15 text-amber-500"
                            : "bg-destructive/15 text-destructive"
                        )}
                        title={
                          appEnvironment.isConfigurationConsistent
                            ? `${appEnvironment.productName} · ${appEnvironment.apiOrigin}`
                            : `Configuration mismatch: ${appEnvironment.productName} is connected to ${appEnvironment.apiOrigin}`
                        }
                      >
                        {appEnvironment.isConfigurationConsistent
                          ? appEnvironment.label
                          : `${appEnvironment.label} MISMATCH`}
                      </span>
                    )}
                </>
              )}
            </button>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleNavClick("inbox")}
                className={cn(
                  "group relative rounded-md sidebar-row-hover shrink-0",
                  isCompact ? "p-2" : "p-1.5",
                  activeView === "inbox" &&
                    !selectedFolderId &&
                    "sidebar-glass-active"
                )}
                title="Inbox"
                aria-label={
                  inboxUnreadCount > 0
                    ? `Inbox, ${inboxUnreadCount} unread`
                    : "Inbox"
                }
              >
                <HugeiconsIcon
                  icon={InboxIcon}
                  size={16}
                  className={sidebarItemTextClass(
                    activeView === "inbox" && !selectedFolderId
                  )}
                />
                {inboxUnreadCount > 0 && (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-primary" />
                )}
              </button>
              {onSelectMeeting && onViewAllResults && (
                <button
                  type="button"
                  onClick={handleSearchOpen}
                  className={cn(
                    "group rounded-md sidebar-row-hover shrink-0",
                    isCompact ? "p-2" : "p-1.5"
                  )}
                  aria-label="Search"
                  title="Search"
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
            <>
              {onNewChat && (
                <button
                  type="button"
                  onClick={onNewChat}
                  className={sidebarRowClass}
                  title={isCompact ? "New chat" : undefined}
                  aria-label="Start a new chat"
                >
                  <HugeiconsIcon
                    icon={PlusSignIcon}
                    size={16}
                    className={sidebarHoverTextClass}
                  />
                  {!isCompact && (
                    <span
                      className={cn("flex-1 text-left", sidebarHoverTextClass)}
                    >
                      New chat
                    </span>
                  )}
                </button>
              )}
              {onOpenHomeChatSession && (
                <div className="w-full">
                  <button
                    type="button"
                    onClick={() => setRecentChatsOpen((open) => !open)}
                    aria-expanded={recentChatsOpen}
                    aria-controls={recentChatsPanelId}
                    aria-label="Recent chats"
                    title={isCompact ? "Recent chats" : undefined}
                    className={sidebarRowClass}
                  >
                    <HugeiconsIcon
                      icon={Chat01Icon}
                      size={16}
                      className={sidebarHoverTextClass}
                    />
                    {!isCompact && (
                      <span
                        className={cn(
                          "flex-1 text-left",
                          sidebarHoverTextClass
                        )}
                      >
                        Recent chats
                      </span>
                    )}
                    <motion.span
                      animate={{ rotate: recentChatsOpen ? 180 : 0 }}
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : INTEGRATIONS_DROPDOWN_MOTION.caret
                      }
                      className={cn("flex shrink-0", sidebarHoverTextClass)}
                    >
                      <HugeiconsIcon icon={ChevronDown} size={12} />
                    </motion.span>
                  </button>
                  <motion.div
                    id={recentChatsPanelId}
                    initial={false}
                    aria-hidden={!recentChatsOpen}
                    animate={
                      recentChatsOpen
                        ? {
                            height: "auto",
                            opacity: 1,
                            marginTop: 0,
                            visibility: "visible",
                          }
                        : {
                            height: 0,
                            opacity: 0,
                            marginTop: 0,
                            transitionEnd: {
                              visibility: "hidden",
                            },
                          }
                    }
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : INTEGRATIONS_DROPDOWN_MOTION.panel
                    }
                    className="overflow-hidden"
                  >
                    <motion.div
                      initial={false}
                      animate={{
                        y: recentChatsOpen ? 0 : -6,
                        scale: recentChatsOpen ? 1 : 0.985,
                      }}
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : INTEGRATIONS_DROPDOWN_MOTION.content
                      }
                      className="space-y-0.5 pt-0.5"
                    >
                      {homeChatSessions.length === 0 ? (
                        <p
                          className={cn(
                            "text-[13px] text-muted-foreground",
                            isCompact
                              ? "px-2 py-1 text-center"
                              : "py-1 pl-9 pr-2.5"
                          )}
                        >
                          No recent chats
                        </p>
                      ) : (
                        homeChatSessions.map((session) => (
                          <button
                            key={session.id}
                            type="button"
                            tabIndex={recentChatsOpen ? 0 : -1}
                            onClick={() => {
                              onOpenHomeChatSession(session.id);
                              setRecentChatsOpen(false);
                            }}
                            className={cn(
                              "group sidebar-row-hover flex w-full items-center gap-2 rounded-md text-left",
                              isCompact ? "justify-center px-2 py-1.5" : "py-1.5 pl-9 pr-2.5"
                            )}
                            title={session.title.trim() || "Untitled chat"}
                          >
                            <span
                              className={cn(
                                "min-w-0 flex-1 truncate transition-colors",
                                sidebarHoverTextClass,
                                isCompact && "text-[11px]"
                              )}
                            >
                              {session.title.trim() || "Untitled chat"}
                            </span>
                            {!isCompact && (
                              <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                                {formatRelativeTime(session.updatedAt)}
                              </span>
                            )}
                          </button>
                        ))
                      )}
                    </motion.div>
                  </motion.div>
                </div>
              )}
            </>
          )}
          {isSettingsView
            ? settingsNavItems.map(({ id, icon, label }) => {
                const isActive = activeSettingsTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSettingsNavClick(id)}
                    className={cn(
                      sidebarRowClass,
                      isActive && "sidebar-glass-active"
                    )}
                    title={isCompact ? label : undefined}
                  >
                    <HugeiconsIcon
                      icon={icon}
                      size={16}
                      className={sidebarItemTextClass(isActive)}
                    />
                    {!isCompact && (
                      <span
                        className={cn(
                          "flex-1 text-left",
                          sidebarItemTextClass(isActive)
                        )}
                      >
                        {label}
                      </span>
                    )}
                  </button>
                );
              })
            : navItems.map(({ id, icon, label, badge }) => {
                const isActive = activeView === id && !selectedFolderId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavClick(id)}
                    className={navButtonClass(id)}
                    title={isCompact ? label : undefined}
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
                            "flex-1 text-left",
                            sidebarItemTextClass(isActive)
                          )}
                        >
                          {label}
                        </span>
                        {badge !== undefined && badge > 0 && (
                          <span className="text-[13px] text-muted-foreground tabular-nums">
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
                  className="flex items-center gap-1 text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wide"
                >
                  Folders
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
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
                    className="group rounded p-1 transition-colors"
                    aria-label="New folder"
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
              <div className="flex-1 overflow-y-auto space-y-0.5">
                {folders.length === 0 ? (
                  isCompact ? (
                    <button
                      type="button"
                      onClick={onCreateFolder}
                      className="group flex justify-center p-2 mx-auto rounded-md transition-colors"
                      title="New folder"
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
                      title="Use folders to organize your meetings."
                      action={{
                        label: "New folder",
                        onClick: onCreateFolder ?? (() => {}),
                      }}
                      variant="compact"
                    />
                  )
                ) : (
                  folders.map((folder) => {
                    const isSelected = selectedFolderId === folder.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => onSelectFolder?.(folder)}
                        className={cn(
                          "group sidebar-row-hover flex items-center rounded-md",
                          isCompact
                            ? "justify-center p-2 mx-auto"
                            : "w-full gap-2 px-2.5 py-1.5",
                          isSelected && "sidebar-glass-active"
                        )}
                        title={isCompact ? folder.name : undefined}
                      >
                        <HugeiconsIcon
                          icon={Folder01Icon}
                          size={16}
                          style={{ color: folder.color }}
                        />
                        {!isCompact && (
                          <>
                            <span
                              className={cn(
                                "flex-1 truncate text-left transition-colors",
                                isSelected
                                  ? "text-foreground"
                                  : "text-muted-foreground group-hover:text-foreground"
                              )}
                            >
                              {folder.name}
                            </span>
                            <span className="text-[13px] text-muted-foreground/70">
                              {getTotalCount(folder)}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        <AnimatePresence initial={false}>
          {showOnboardingCard && (
            <motion.div
              key="onboarding-card"
              initial={
                reduceMotion ? undefined : { opacity: 0, y: 14, scale: 0.98 }
              }
              animate={
                reduceMotion ? undefined : { opacity: 1, y: 0, scale: 1 }
              }
              exit={
                reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }
              }
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="shrink-0 px-2 pb-2 mx-1"
            >
              <div
                className={cn(SIDEBAR_SURFACE_CARD_CLASS, "p-4")}
                onMouseEnter={() => setOnboardingHovered(true)}
                onMouseLeave={() => setOnboardingHovered(false)}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-foreground">
                    Getting started
                  </h3>
                  {onboardingHovered ? (
                    <button
                      type="button"
                      onClick={dismissOnboarding}
                      className="flex h-5 w-5 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                      aria-label="Dismiss getting started"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={14} />
                    </button>
                  ) : (
                    <span className="text-[13px] text-muted-foreground tabular-nums">
                      {onboardingProgress}%
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {completedOnboardingStepCount} of {onboardingSteps.length}{" "}
                  complete
                </p>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full bg-sidebar-primary"
                    animate={{ width: `${onboardingProgress}%` }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { duration: 0.35, ease: "easeOut" }
                    }
                  />
                </div>

                <div className="mt-3 space-y-1.5">
                  <AnimatePresence initial={false}>
                    {remainingOnboardingSteps.map((step, index) => {
                      const icon = step.icon;
                      if (step.id === "integrations") {
                        return (
                          <motion.div
                            key={step.id}
                            layout
                            initial={
                              reduceMotion ? undefined : { opacity: 0, y: 8 }
                            }
                            animate={
                              reduceMotion ? undefined : { opacity: 1, y: 0 }
                            }
                            exit={
                              reduceMotion
                                ? undefined
                                : { opacity: 0, x: 14, scale: 0.98 }
                            }
                            transition={
                              reduceMotion
                                ? { duration: 0 }
                                : {
                                    layout: INTEGRATIONS_DROPDOWN_MOTION.layout,
                                    type: "spring",
                                    stiffness: 380,
                                    damping: 30,
                                    delay: index * 0.04,
                                  }
                            }
                            className="w-full"
                          >
                            <motion.button
                              type="button"
                              layout="position"
                              aria-expanded={integrationsStepExpanded}
                              aria-controls={integrationsPanelId}
                              onClick={() =>
                                setIntegrationsStepExpanded(
                                  (current) => !current
                                )
                              }
                              className="group flex w-full items-center gap-2 py-1 text-left transition-colors"
                              transition={
                                reduceMotion
                                  ? { duration: 0 }
                                  : {
                                      layout:
                                        INTEGRATIONS_DROPDOWN_MOTION.layout,
                                    }
                              }
                            >
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card text-muted-foreground group-hover:text-foreground">
                                <HugeiconsIcon icon={icon} size={13} />
                              </span>
                              <span className="flex-1 text-[12px] text-muted-foreground leading-tight transition-colors group-hover:text-foreground">
                                {step.label}
                              </span>
                              <motion.span
                                animate={{
                                  rotate: integrationsStepExpanded ? 90 : 0,
                                }}
                                transition={
                                  reduceMotion
                                    ? { duration: 0 }
                                    : INTEGRATIONS_DROPDOWN_MOTION.caret
                                }
                                className="flex shrink-0 text-muted-foreground"
                              >
                                <HugeiconsIcon
                                  icon={ArrowRight01Icon}
                                  size={12}
                                />
                              </motion.span>
                            </motion.button>
                            <motion.div
                              id={integrationsPanelId}
                              initial={false}
                              aria-hidden={!integrationsStepExpanded}
                              animate={
                                integrationsStepExpanded
                                  ? {
                                      height: "auto",
                                      opacity: 1,
                                      marginTop: 4,
                                      visibility: "visible",
                                    }
                                  : {
                                      height: 0,
                                      opacity: 0,
                                      marginTop: 0,
                                      transitionEnd: {
                                        visibility: "hidden",
                                      },
                                    }
                              }
                              transition={
                                reduceMotion
                                  ? { duration: 0 }
                                  : INTEGRATIONS_DROPDOWN_MOTION.panel
                              }
                              className="overflow-hidden"
                            >
                              <motion.div
                                initial={false}
                                animate={{
                                  y: integrationsStepExpanded ? 0 : -6,
                                  scale: integrationsStepExpanded ? 1 : 0.985,
                                }}
                                transition={
                                  reduceMotion
                                    ? { duration: 0 }
                                    : INTEGRATIONS_DROPDOWN_MOTION.content
                                }
                                className="space-y-0.5 w-full pt-1"
                              >
                                {integrationStatusItems.map((integration) => (
                                  <button
                                    key={integration.name}
                                    type="button"
                                    tabIndex={integrationsStepExpanded ? 0 : -1}
                                    onClick={() =>
                                      onSettingsClick("integrations")
                                    }
                                    className="group flex w-full items-center gap-2 py-1 text-left transition-colors"
                                  >
                                    <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-neutral-800 dark:bg-white">
                                      {renderIntegrationStatusLogo(integration)}
                                    </div>
                                    <span className="flex-1 text-[12px] text-muted-foreground transition-colors group-hover:text-foreground">
                                      {integration.name}
                                    </span>
                                    {integration.connected ? (
                                      <HugeiconsIcon
                                        icon={CheckmarkCircle01Icon}
                                        size={13}
                                        weight="fill"
                                        className="text-emerald-400"
                                      />
                                    ) : (
                                      <HugeiconsIcon
                                        icon={DashedLineCircleIcon}
                                        size={13}
                                        weight="bold"
                                        className="text-muted-foreground/80"
                                      />
                                    )}
                                  </button>
                                ))}
                              </motion.div>
                            </motion.div>
                          </motion.div>
                        );
                      }

                      return (
                        <motion.button
                          key={step.id}
                          type="button"
                          layout
                          onClick={step.onClick}
                          initial={
                            reduceMotion ? undefined : { opacity: 0, y: 8 }
                          }
                          animate={
                            reduceMotion ? undefined : { opacity: 1, y: 0 }
                          }
                          exit={
                            reduceMotion
                              ? undefined
                              : { opacity: 0, x: 14, scale: 0.98 }
                          }
                          transition={
                            reduceMotion
                              ? { duration: 0 }
                              : {
                                  layout: INTEGRATIONS_DROPDOWN_MOTION.layout,
                                  type: "spring",
                                  stiffness: 380,
                                  damping: 30,
                                  delay: index * 0.04,
                                }
                          }
                          className="group flex w-full items-center gap-2 py-1 text-left transition-colors"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card text-muted-foreground group-hover:text-foreground">
                            <HugeiconsIcon icon={icon} size={13} />
                          </span>
                          <span className="flex-1 text-[12px] text-muted-foreground leading-tight transition-colors group-hover:text-foreground">
                            {step.label}
                          </span>
                        </motion.button>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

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
                  ? "px-1.5 py-1.5 flex items-center justify-center text-[11px] font-medium text-foreground"
                  : "px-4 py-3 flex items-center justify-between"
              )}
              title={
                entitlement.currentTier === "starter"
                  ? `Start ${getBillingTierLabel(targetBillingTier)} trial`
                  : `Upgrade to ${getBillingTierLabel(targetBillingTier)}`
              }
            >
              {isCompact ? (
                <span>Upgrade</span>
              ) : (
                <>
                  <div className="flex flex-col text-left leading-tight">
                    <span className="text-[13px] font-medium text-foreground">
                      {entitlement.currentTier === "starter"
                        ? `Start ${getBillingTierLabel(targetBillingTier)} trial`
                        : `Upgrade to ${getBillingTierLabel(targetBillingTier)}`}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {entitlement.currentTier === "starter"
                        ? "Starter plan"
                        : `${getBillingTierLabel(targetBillingTier)} required for current team size`}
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

        {!isSettingsView && !isCompact && isRecordingActive && (
          <div className="shrink-0 border-t border-border/80 px-3 py-3">
            <div className={cn(SIDEBAR_SURFACE_CARD_CLASS, "px-4 py-3")}>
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
                  <span className="text-[12px] text-muted-foreground uppercase tracking-[0.12em]">
                    {statusLabel}
                  </span>
                </div>
                <span className="text-[13px] text-foreground/90 tabular-nums">
                  {formatRecordingDuration(recording?.elapsedSeconds ?? 0)}
                </span>
              </div>

              <div className="mt-2 text-[14px] text-foreground truncate">
                {recording?.meetingName ?? "Current meeting"}
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                {canPause && (
                  <button
                    type="button"
                    onClick={onPauseRecording}
                    className="group p-1.5 rounded-md transition-colors"
                    aria-label="Pause recording"
                    title="Pause recording"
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
                    aria-label="Resume recording"
                    title="Resume recording"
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
                    aria-label="Stop recording"
                    title="Stop recording"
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
                  className="group ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-[13px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <HugeiconsIcon
                    icon={SquareArrowUp01Icon}
                    size={12}
                    className={sidebarHoverTextClass}
                  />
                  <span className={sidebarHoverTextClass}>View current</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {!isSettingsView && (
          <div className="relative z-20 shrink-0 px-2 py-2">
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
                      target: "sidebar-profile-account-switcher",
                    });
                    setAccountMenuOpen((open) => !open);
                  }}
                  className={cn(
                    "sidebar-row-hover flex min-w-0 items-center rounded-md text-left",
                    isCompact ? "p-1" : "w-full min-w-0 flex-1 gap-2 py-1"
                  )}
                  title={isCompact ? planLabel : undefined}
                  aria-haspopup="menu"
                  aria-expanded={accountMenuOpen}
                  aria-label={`${user?.name || "User"} · ${planLabel}. Switch account`}
                >
                  <UserAvatar
                    name={user?.name}
                    email={user?.email ?? ""}
                    image={profileImage}
                    className={cn("shrink-0", isCompact ? "h-7 w-7" : "h-8 w-8")}
                    fallbackClassName="bg-gradient-to-br from-primary to-accent text-primary-foreground text-xs"
                  />
                  {!isCompact && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {user?.name || "User"}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {user?.organizationName || planLabel}
                      </p>
                    </div>
                  )}
                </button>
                <AccountSwitcher
                  user={user}
                  accounts={accounts}
                  isOpen={accountMenuOpen}
                  onClose={() => setAccountMenuOpen(false)}
                  onSwitchAccount={(userId) => onSwitchAccount?.(userId)}
                  onAddAccount={() => onAddAccount?.()}
                  onSettingsClick={() => onSettingsClick("profile")}
                  onLogout={() => onLogout?.()}
                  switchDisabled={isLiveRecordingSession(recording?.status)}
                  switchDisabledReason="Finish recording before switching accounts."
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
                title="Support"
                aria-label="Support"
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
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
