import { useAppShortcuts } from "@renderer/hooks/use-app-shortcuts";
import { KeyboardShortcutsDialog } from "@renderer/components/layout/keyboard-shortcuts-dialog";
import {
  hasOpenShortcutOverlay,
  usesMacShortcuts,
} from "@renderer/lib/ui/shortcuts";
import { useMediaQuery } from "@renderer/hooks/use-media-query";
import { LoadingState } from "@renderer/components/ui/loading-state";
import { DocumentCitationPreview } from "@renderer/features/documents/components/document-citation-preview";
import { DocumentsView } from "@renderer/features/documents/components/documents-view";
import { selectDocuments } from "@renderer/features/documents/lib/document-state";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  File01Icon,
  Home01Icon,
  InboxIcon,
  TaskDaily02Icon,
  Video02Icon,
  RotateClockwiseIcon,
} from "@hugeicons/core-free-icons";
import {
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
  startTransition,
  useDeferredValue,
  lazy,
  Suspense,
} from "react";
import type {
  PermissionState,
  RecordingState,
  RecordingStartResponse,
  RecordingStartOptions,
  AuthUser,
  StoredAccountSnapshot,
  Folder,
  MeetingShareReadyPayload,
  BillingEntitlement,
  BillingTier,
  NativeNotificationEvent,
  TrayAnalyticsEvent,
  SettingsTabId,
  TrayNavigationEvent,
  TaskSuggestion,
  ChatHistoryItem,
} from "@shared/types";
import type { RecentMeetingData } from "@renderer/features/chat/components/recent-meeting-card";
import { resolveJobChatSession } from "@renderer/features/jobs/lib/job-deep-link";
import { resolveScheduleDeepLink } from "@renderer/features/schedules/lib/schedule-deep-link";
import type { ChatSendOptions } from "@renderer/features/chat/components/integration-mentions";
import {
  BrowserToggleButton,
  startFillReviewSync,
} from "@renderer/features/browser";
import type {
  PendingHomeChatSend,
  RedirectHomeChatContext,
} from "@renderer/features/chat/lib/redirect-home-chat";
import {
  Sidebar,
  SidebarMinimal,
  HomeView,
  HomeViewMinimal,
  MainContentHeader,
  ConnectionStatusBanner,
  OfflineOverlay,
} from "@renderer/components/layout";
import {
  DeleteFolderDialog,
  FolderGlyph,
  FolderModal,
} from "@renderer/features/folders/components";
import { FolderDetailView } from "@renderer/features/folders/components/folder-detail-view";
import {
  LoginScreen,
  OnboardingShell,
  OnboardingView,
  PermissionsSetupStep,
  SceneNote,
} from "@renderer/features/onboarding/components";
import { ProductOnboardingTour } from "@renderer/features/onboarding/components/product-onboarding-tour";
import {
  useChat,
  useInvalidateHomeChatSessions,
  useMessageQueue,
  useMeetingInvalidation,
  useMeetingModeSync,
  usePostHogPageview,
  usePostHogSessionSync,
  useConnectivity,
  meetingKeys,
  calendarKeys,
  inboxKeys,
  slackKeys,
  teamsKeys,
  externalTaskKeys,
  linearKeys,
  integrationsStatusKeys,
  fetchIntegrationsStatus,
  useIntegrationsStatus,
} from "@renderer/hooks";
import { jiraKeys } from "@renderer/features/integrations/hooks/use-jira-queries";
import { ExternalTaskSyncManager } from "@renderer/features/tasks/components/external-task-sync-manager";
import { identifyUser, resetUser } from "@renderer/lib/posthog";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  trackMouseInteraction,
  trackRecordingAction,
  trackShortcutUsage,
} from "@renderer/lib/analytics/helpers";
import {
  getNotificationAnalyticsProperties,
  mapNotificationEventToAnalytics,
} from "@renderer/lib/analytics/notifications";
import {
  SESSION_EVENTS,
  AUTH_EVENTS,
  TRANSCRIPT_EVENTS,
  DASHBOARD_EVENTS,
  MEETING_LIBRARY_EVENTS,
  MENU_BAR_EVENTS,
  NOTIFICATION_EVENTS,
  ONBOARDING_EVENTS,
} from "@renderer/lib/analytics/events";
import {
  recordAnalyticsHeuristicSignal,
  setAnalyticsHeuristicIdentity,
} from "@renderer/lib/analytics/heuristics";
import { useQueryClient } from "@tanstack/react-query";
import { flushSync } from "react-dom";
import { performanceMetrics } from "@renderer/lib/performance/metrics";
import { ORG_QUERY_KEYS } from "@renderer/features/settings/hooks/use-org-settings";
import { useActiveTaskProvider } from "@renderer/features/tasks/hooks/use-active-task-provider";
import {
  buildTranscriptFocusFromSuggestion,
  type TranscriptFocus,
} from "@renderer/features/meetings/lib/transcript-focus";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { clearPersistedQueryCache } from "@renderer/lib/cache-keys";
import { RecordingConflictDialog } from "@renderer/features/recording/components/recording-conflict-dialog";
import {
  advanceActiveRecordingNavigation,
  type ActiveRecordingNavigationState,
} from "@renderer/features/recording/lib/active-recording-navigation";
import { isLiveRecordingForMeeting } from "@renderer/features/recording/lib/is-live-recording-session";
import { seedOptimisticLiveMeeting } from "@renderer/features/meetings/lib/optimistic-live-meeting";
import { isMacPlatform } from "@renderer/lib/platform";
import type { UpcomingMeetingContext } from "@renderer/features/meetings/lib/upcoming-meeting";
import {
  getDefaultPaidTier,
  isBillingEntitlementUnavailable,
} from "@shared/lib/billing";
import { getSubscriptionGateFromCode } from "@renderer/lib/subscription-gate";
import { openPaywall, PaywallHost } from "@renderer/features/paywall";
import { FeatureIntroHost } from "@renderer/features/feature-intro";
import {
  applyOrganizationOnboardingResult,
  applyPersonalOnboardingResult,
  type OnboardingCompletionResult,
} from "@shared/lib/onboarding";
import {
  PRODUCT_ONBOARDING_TOUR_STEPS,
  activateProductOnboardingTour,
  canRunProductOnboardingTour,
  completeProductOnboardingTourStep,
  readProductOnboardingTourState,
  writeProductOnboardingTourState,
  type ProductOnboardingTourState,
  type ProductOnboardingTourStep,
} from "@renderer/features/onboarding/lib/product-onboarding-tour";

// Lazy load heavy views for code splitting
const SettingsView = lazy(() =>
  import("@renderer/features/settings/components").then((module) => ({
    default: module.SettingsView,
  }))
);
const MeetingsView = lazy(() =>
  import("@renderer/features/meetings/components").then((module) => ({
    default: module.MeetingsView,
  }))
);
const MeetingsViewMinimal = lazy(() =>
  import("@renderer/features/meetings/components").then((module) => ({
    default: module.MeetingsViewMinimal,
  }))
);
const MeetingDetail = lazy(() =>
  import("@renderer/features/meetings/components").then((module) => ({
    default: module.MeetingDetail,
  }))
);
const TasksView = lazy(() =>
  import("@renderer/features/tasks/components").then((module) => ({
    default: module.TasksView,
  }))
);
const TaskDetail = lazy(() =>
  import("@renderer/features/tasks/components").then((module) => ({
    default: module.TaskDetail,
  }))
);
const InboxView = lazy(() =>
  import("@renderer/features/inbox/components").then((module) => ({
    default: module.InboxView,
  }))
);
const SchedulesView = lazy(() =>
  import("@renderer/features/schedules/components").then((module) => ({
    default: module.SchedulesView,
  }))
);
const ScheduleDetail = lazy(() =>
  import("@renderer/features/schedules/components").then((module) => ({
    default: module.ScheduleDetail,
  }))
);
const ScheduleCreateView = lazy(() =>
  import("@renderer/features/schedules/components").then((module) => ({
    default: module.ScheduleCreateView,
  }))
);
const InviteModal = lazy(() =>
  import("@renderer/features/settings/components/invite-modal").then(
    (module) => ({
      default: module.InviteModal,
    })
  )
);
// const InsightsContainerView = lazy(() =>
//   import("@renderer/features/insights/components/insights-container-view").then((module) => ({
//     default: module.InsightsContainerView,
//   })),
// );

// Feature flag for new minimal UI
const USE_MINIMAL_UI = true;

type ActiveView =
  | "documents"
  | "home"
  | "meetings"
  | "tasks"
  | "schedules"
  | "inbox"
  | "insights"
  | "settings";

// The auth methods the bootstrap flow relies on. If the preload `collabute`
// bridge is exposed only partially (e.g. a renderer/preload version skew where
// a stale renderer bundle mounts against a newer preload, or vice versa), one
// of these can resolve to `undefined` and throw
// "window.collabute.auth.getToken is not a function", breaking the whole
// authenticated bootstrap. We detect that up front and recover gracefully
// instead of letting a raw TypeError escape.
const REQUIRED_AUTH_BRIDGE_METHODS = [
  "validateSession",
  "getUser",
  "getToken",
] as const;

// Session-scoped flag so the one-time self-healing reload cannot loop.
const AUTH_BRIDGE_RELOAD_FLAG = "collabute:auth-bridge-reload-attempted";

function getMissingAuthBridgeMethods(): string[] {
  const auth = (
    window.collabute as { auth?: Record<string, unknown> } | undefined
  )?.auth;
  if (!auth) {
    return [...REQUIRED_AUTH_BRIDGE_METHODS];
  }
  return REQUIRED_AUTH_BRIDGE_METHODS.filter(
    (method) => typeof auth[method] !== "function"
  );
}

export function App() {
  const queryClient = useQueryClient();
  const { providerType: activeProviderType } = useActiveTaskProvider();
  const { data: integrationsStatus } = useIntegrationsStatus();

  // Fill reviews can arrive before the browser pane mounts.
  useEffect(startFillReviewSync, []);

  // Track app-level performance
  useEffect(() => {
    performanceMetrics.markRenderStart("App");
    return () => {
      performanceMetrics.markRenderEnd("App");
    };
  }, []);
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accounts, setAccounts] = useState<StoredAccountSnapshot[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [needsPermissions, setNeedsPermissions] = useState(false);
  const [entitlement, setEntitlement] = useState<BillingEntitlement | null>(
    null
  );
  const entitlementRef = useRef<BillingEntitlement | null>(null);
  const [permissionsContext, setPermissionsContext] = useState<
    "recording" | "initial"
  >("initial");
  const [authError, setAuthError] = useState<string | null>(null);
  const compactSidebar = useMediaQuery("(max-width: 1023px)");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>("home");
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(
    null
  );
  const [upcomingMeetingContext, setUpcomingMeetingContext] =
    useState<UpcomingMeetingContext | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(
    null
  );
  const [highlightScheduleRunId, setHighlightScheduleRunId] = useState<
    string | null
  >(null);
  const [isCreatingSchedule, setIsCreatingSchedule] = useState(false);
  const [tasksProjectFilterId, setTasksProjectFilterId] = useState<
    string | null
  >(null);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [needsPersonalOnboarding, setNeedsPersonalOnboarding] = useState(false);
  const [showOnboardingChecklist, setShowOnboardingChecklist] = useState(false);
  const [productOnboardingTourState, setProductOnboardingTourState] =
    useState<ProductOnboardingTourState | null>(null);
  const [productOnboardingTourStepIndex, setProductOnboardingTourStepIndex] =
    useState(0);
  const [selectedFolder, setSelectedFolder] = useState<Folder | null>(null);
  // Kept after the dialogs close so their exit animations still show the folder.
  const [folderToEdit, setFolderToEdit] = useState<Folder | null>(null);
  const [isEditFolderOpen, setIsEditFolderOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const [isDeleteFolderOpen, setIsDeleteFolderOpen] = useState(false);
  const [lastCompletedMeeting, setLastCompletedMeeting] =
    useState<RecentMeetingData | null>(null);
  const [chatMeetingId, setChatMeetingId] = useState<string | null>(null);
  const [chatScheduleId, setChatScheduleId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(globalSearchQuery); // Defer search query for non-critical updates
  // Latest meeting share-ready payload for prefilled Slack share UX.
  const [sharePayload, setSharePayload] =
    useState<MeetingShareReadyPayload | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>("profile");
  const [recordingConflict, setRecordingConflict] = useState<{
    meetingId: string | null;
    meetingName: string | null;
    elapsedSeconds: number;
  } | null>(null);
  const [recordingConflictNotice, setRecordingConflictNotice] = useState<
    string | null
  >(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [isRestartingRecording, setIsRestartingRecording] = useState(false);
  const [homeInputPrefill, setHomeInputPrefill] = useState<string | null>(null);
  const [homeInputPrefillNonce, setHomeInputPrefillNonce] = useState(0);
  const [pendingHomeChatSend, setPendingHomeChatSend] =
    useState<PendingHomeChatSend | null>(null);
  const [pendingMeetingChatOpen, setPendingMeetingChatOpen] = useState(false);
  const [pendingTranscriptFocus, setPendingTranscriptFocus] =
    useState<TranscriptFocus | null>(null);
  const prevRecordingStatus = useRef<string | null>(null);
  const recordingStateRef = useRef<RecordingState | null>(null);
  const activeRecordingNavigationRef = useRef<ActiveRecordingNavigationState>({
    handledMeetingId: null,
  });
  const userRef = useRef<AuthUser | null>(null);
  const currentContextTargetRef = useRef<"meeting" | "task" | null>(null);
  const previousMeetingSelectionRef = useRef<string | null>(null);
  const previousTaskSelectionRef = useRef<string | null>(null);
  const hasRecordedHeuristicSessionRef = useRef(false);
  const slackSuggestionEventTimestampsRef = useRef<Map<string, number>>(
    new Map()
  );

  const checkSubscriptionRequired = useCallback(async (): Promise<boolean> => {
    try {
      const nextEntitlement = await window.collabute.billing.getEntitlement();
      setEntitlement(nextEntitlement);
      if (isBillingEntitlementUnavailable(nextEntitlement)) {
        return false;
      }
      return nextEntitlement.requiresPlanUpgrade;
    } catch (error) {
      console.error("[App] Failed to check billing entitlement:", error);
      return entitlementRef.current?.requiresPlanUpgrade ?? false;
    }
  }, []);

  const showSubscriptionGate = useCallback(
    (reason?: string, requiredTier?: BillingTier) => {
      console.warn("[App] Subscription gate triggered:", reason ?? "unknown");
      const gate = getSubscriptionGateFromCode(reason, requiredTier) ?? {
        reason: reason ?? "SUBSCRIPTION_REQUIRED",
        requiredTier: getDefaultPaidTier(requiredTier),
        variant: "upgrade" as const,
      };
      openPaywall({ ...gate, source: "app-gate" });
    },
    []
  );

  const getOnboardingChecklistStorageKey = useCallback(
    (userId: string) => `collabute:onboarding-checklist:${userId}`,
    []
  );

  const markOnboardingChecklistEligible = useCallback(
    (userId: string) => {
      localStorage.setItem(getOnboardingChecklistStorageKey(userId), "active");
    },
    [getOnboardingChecklistStorageKey]
  );

  const isOnboardingChecklistEligible = useCallback(
    (userId: string) =>
      localStorage.getItem(getOnboardingChecklistStorageKey(userId)) ===
      "active",
    [getOnboardingChecklistStorageKey]
  );

  const markOnboardingChecklistComplete = useCallback(
    (userId: string) => {
      localStorage.setItem(getOnboardingChecklistStorageKey(userId), "done");
    },
    [getOnboardingChecklistStorageKey]
  );

  const getFirstIncompleteProductTourStepIndex = useCallback(
    (state: ProductOnboardingTourState | null) => {
      if (!state || state.status !== "active") return 0;
      const nextIndex = PRODUCT_ONBOARDING_TOUR_STEPS.findIndex(
        (step) => !state.completedSteps.includes(step)
      );
      return nextIndex === -1
        ? PRODUCT_ONBOARDING_TOUR_STEPS.length - 1
        : nextIndex;
    },
    []
  );

  const navigateToProductTourStep = useCallback((_stepIndex: number) => {
    setActiveView("home");
    setSelectedMeetingId(null);
    setUpcomingMeetingContext(null);
    setSelectedTaskId(null);
    setSelectedScheduleId(null);
    setHighlightScheduleRunId(null);
    setIsCreatingSchedule(false);
    setSelectedFolder(null);
    setChatMeetingId(null);
    setChatScheduleId(null);
  }, []);

  const persistProductTourState = useCallback(
    (state: ProductOnboardingTourState | null) => {
      const userId = userRef.current?.id;
      if (!userId || !state) return;
      writeProductOnboardingTourState(localStorage, userId, state);
    },
    []
  );

  const completeProductTourStep = useCallback(
    (step: ProductOnboardingTourStep) => {
      setProductOnboardingTourState((current) => {
        if (!current || current.status !== "active") return current;

        const next = completeProductOnboardingTourStep(current, step);
        if (next === current) return current;

        persistProductTourState(next);
        trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, {
          flowId: "mvp-gap-onboarding-v1",
          stepId: step,
          completedSteps: next.completedSteps,
        });

        if (next.status === "done") {
          trackEvent(ONBOARDING_EVENTS.COMPLETED_FLOW, {
            flowId: "mvp-gap-onboarding-v1",
            completedSteps: next.completedSteps,
          });
        }

        return next;
      });
    },
    [persistProductTourState]
  );

  const dismissProductTour = useCallback(
    (_reason: "finished" | "skipped") => {
      setProductOnboardingTourState((current) => {
        if (!current) return current;

        const next: ProductOnboardingTourState = {
          ...current,
          status: "done",
          completedAt: current.completedAt ?? Date.now(),
        };
        persistProductTourState(next);
        return next;
      });
    },
    [persistProductTourState]
  );

  // Keep userRef in sync with user state for use in event handlers
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Keep entitlementRef in sync so stable callbacks can read latest value.
  useEffect(() => {
    entitlementRef.current = entitlement;
  }, [entitlement]);

  const selectMeeting = useCallback(
    (
      meetingId: string,
      options?: {
        activateMeetings?: boolean;
        upcomingContext?: UpcomingMeetingContext | null;
        transcriptFocus?: TranscriptFocus | null;
        /** Skip startTransition so live recording nav paints immediately. */
        urgent?: boolean;
      }
    ) => {
      const apply = () => {
        setUpcomingMeetingContext(options?.upcomingContext ?? null);
        setSelectedMeetingId(meetingId);
        setPendingTranscriptFocus(options?.transcriptFocus ?? null);
        if (options?.activateMeetings) {
          setActiveView("meetings");
        }
      };

      if (options?.urgent) {
        apply();
        return;
      }

      startTransition(apply);
    },
    []
  );

  const selectSchedule = useCallback(
    (
      scheduleId: string,
      options?: {
        runId?: string | null;
        activateSchedules?: boolean;
        openCreate?: boolean;
      }
    ) => {
      startTransition(() => {
        setIsCreatingSchedule(Boolean(options?.openCreate));
        setSelectedScheduleId(scheduleId);
        setHighlightScheduleRunId(options?.runId ?? null);
        if (options?.activateSchedules !== false) {
          setActiveView("schedules");
        }
      });
    },
    []
  );

  const openLiveMeetingTranscript = useCallback(
    (meetingId: string, meetingName?: string | null) => {
      seedOptimisticLiveMeeting(queryClient, meetingId, meetingName ?? null);
      selectMeeting(meetingId, { activateMeetings: true, urgent: true });
    },
    [queryClient, selectMeeting]
  );

  const openCurrentMeeting = useCallback(
    (meetingId?: string | null) => {
      const targetMeetingId = meetingId ?? recordingStateRef.current?.meetingId;
      if (!targetMeetingId) {
        return false;
      }
      openLiveMeetingTranscript(
        targetMeetingId,
        recordingStateRef.current?.meetingName
      );
      return true;
    },
    [openLiveMeetingTranscript]
  );

  // Open the canonical detail once when a recording starts or hydrates. Keep
  // that decision separate from activeView so an explicit Home click is not
  // immediately overridden while the same recording remains active.
  useEffect(() => {
    const update = advanceActiveRecordingNavigation(
      activeRecordingNavigationRef.current,
      {
        status: recording?.status ?? "idle",
        meetingId: recording?.meetingId ?? null,
      }
    );
    activeRecordingNavigationRef.current = update.state;

    if (update.meetingIdToOpen) {
      openLiveMeetingTranscript(
        update.meetingIdToOpen,
        recording?.meetingName ?? null
      );
    }
  }, [
    openLiveMeetingTranscript,
    recording?.meetingId,
    recording?.meetingName,
    recording?.status,
  ]);

  // Prefetch MeetingDetail chunk so Start → transcript does not hit Suspense.
  useEffect(() => {
    void import("@renderer/features/meetings/components");
  }, []);

  const hydrateRecordingState = useCallback(async () => {
    try {
      const currentState = await window.collabute.recording.getState();
      setRecording(currentState);
      recordingStateRef.current = currentState;
      prevRecordingStatus.current = currentState.status;
    } catch (error) {
      console.error("[App] Failed to hydrate recording state:", error);
    }
  }, []);

  const buildRecordingConflictPayload = useCallback(
    (result?: RecordingStartResponse) => {
      const activeState = recordingStateRef.current;
      return {
        meetingId: result?.activeMeetingId ?? activeState?.meetingId ?? null,
        meetingName:
          result?.activeMeetingName ??
          activeState?.meetingName ??
          t("Current recording session"),
        elapsedSeconds: activeState?.elapsedSeconds ?? 0,
      };
    },
    []
  );

  // Homepage chat should not inherit an active recording's meetingId.
  const meetingIdForChat = useMemo(() => {
    if (activeView === "home") {
      return chatMeetingId;
    }
    if (activeView === "meetings" && selectedMeetingId) {
      return selectedMeetingId;
    }
    return chatMeetingId ?? recording?.meetingId ?? null;
  }, [activeView, chatMeetingId, selectedMeetingId, recording?.meetingId]);

  const {
    messages,
    activeHomeSessionId,
    isLoading: isChatLoading,
    completedTurns: completedChatTurns,
    threadKey: chatThreadKey,
    sendMessage,
    confirmAction,
    submitSelection,
    stopGenerating,
    clearMessages,
    resetSessionState,
    loadHomeSession,
    finalizeHomeChatSession,
  } = useChat({
    meetingId: meetingIdForChat,
    scheduleId: chatScheduleId,
    providerType: activeProviderType ?? null,
  });
  const resetSessionStateRef = useRef(resetSessionState);
  useEffect(() => {
    resetSessionStateRef.current = resetSessionState;
  }, [resetSessionState]);
  const invalidateHomeChatSessions = useInvalidateHomeChatSessions();

  const {
    isConnected,
    isMachineOnline,
    isChecking: isConnectivityChecking,
    retry: retryConnectivity,
  } = useConnectivity();

  const resetRendererSessionState = useCallback(
    async (options?: { preserveAuth?: boolean }) => {
      try {
        await queryClient.cancelQueries();
      } catch (error) {
        console.warn(
          "[App] Failed to cancel queries during logout reset:",
          error
        );
      }
      queryClient.clear();
      clearPersistedQueryCache();
      resetSessionStateRef.current();

      setActiveView("home");
      setSelectedMeetingId(null);
      setUpcomingMeetingContext(null);
      setSelectedTaskId(null);
      setSelectedScheduleId(null);
      setHighlightScheduleRunId(null);
      setIsCreatingSchedule(false);
      setSelectedFolder(null);
      setChatMeetingId(null);
      setChatScheduleId(null);
      setLastCompletedMeeting(null);
      setSharePayload(null);
      setGlobalSearchQuery("");
      setHomeInputPrefill(null);
      setRecordingConflict(null);
      setRecordingConflictNotice(null);
      setRecordingError(null);

      if (!options?.preserveAuth) {
        setUser(null);
        setIsAuthenticated(false);
        setEntitlement(null);
        setShowOnboardingChecklist(false);
        setProductOnboardingTourState(null);
        setProductOnboardingTourStepIndex(0);
        setNeedsOnboarding(false);
        setNeedsPersonalOnboarding(false);
        setNeedsPermissions(false);
      }
    },
    [queryClient]
  );

  const refreshAccounts = useCallback(async () => {
    try {
      const next = await window.collabute.auth.listAccounts();
      setAccounts(next);
    } catch (error) {
      console.warn("[App] Failed to list saved accounts:", error);
    }
  }, []);

  const applyAuthenticatedUser = useCallback(
    async (authUser: AuthUser) => {
      setUser(authUser);
      setIsAuthenticated(true);
      setNeedsOnboarding(authUser?.needsOnboarding ?? false);
      setNeedsPersonalOnboarding(authUser?.needsPersonalOnboarding ?? false);
      if (authUser?.needsOnboarding || authUser?.needsPersonalOnboarding) {
        markOnboardingChecklistEligible(authUser.id);
      }
      setShowOnboardingChecklist(isOnboardingChecklistEligible(authUser.id));
      const persistedProductTourState = readProductOnboardingTourState(
        localStorage,
        authUser.id
      );
      setProductOnboardingTourState(persistedProductTourState);
      setProductOnboardingTourStepIndex(
        getFirstIncompleteProductTourStepIndex(persistedProductTourState)
      );
      setAuthError(null);

      if (!authUser?.needsOnboarding && !authUser?.needsPersonalOnboarding) {
        setNeedsPermissions(false);
        await checkSubscriptionRequired();
      }

      await refreshAccounts();
    },
    [
      checkSubscriptionRequired,
      markOnboardingChecklistEligible,
      refreshAccounts,
    ]
  );

  // Keep meeting cache in sync with recording/transcript events
  useMeetingInvalidation();
  useMeetingModeSync();

  // Track pageviews for analytics
  // Compute current page name based on view state
  const getCurrentPageName = (): string => {
    if (selectedFolder) {
      if (selectedMeetingId) {
        return `meeting_detail`;
      }
      return `folder_detail`;
    }
    if (activeView === "meetings" && selectedMeetingId) {
      return `meeting_detail`;
    }
    if (activeView === "tasks" && selectedTaskId) {
      return `task_detail`;
    }
    if (activeView === "schedules") {
      if (isCreatingSchedule) return `schedule_create`;
      if (selectedScheduleId) return `schedule_detail`;
      return `schedules`;
    }
    if (activeView === "settings") {
      return `settings_${settingsTab}`;
    }
    return activeView;
  };

  const currentPageName = getCurrentPageName();
  usePostHogPageview(currentPageName, {
    view: activeView,
    hasSelectedMeeting: selectedMeetingId !== null,
    hasSelectedFolder: selectedFolder !== null,
    settingsTab: activeView === "settings" ? settingsTab : undefined,
  });

  // Identify user in PostHog when authenticated
  useEffect(() => {
    if (user && isAuthenticated) {
      identifyUser(user.id, {
        email: user.email,
        name: user.name,
        organizationId: user.organizationId,
        organizationName: user.organizationName,
      });
      setAnalyticsHeuristicIdentity({
        userId: user.id,
        organizationId: user.organizationId,
      });
      if (!hasRecordedHeuristicSessionRef.current) {
        recordAnalyticsHeuristicSignal({
          type: "session",
          timestamp: Date.now(),
        });
        hasRecordedHeuristicSessionRef.current = true;
      }
    } else if (!isAuthenticated) {
      resetUser();
      setAnalyticsHeuristicIdentity({ userId: null, organizationId: null });
      hasRecordedHeuristicSessionRef.current = false;
    }
  }, [user, isAuthenticated]);

  // Sync PostHog session context to main process for log linking
  usePostHogSessionSync(isAuthenticated);

  useEffect(() => {
    // Track session start
    trackEvent(SESSION_EVENTS.STARTED, {
      timestamp: Date.now(),
    });

    async function initialize() {
      try {
        // Guard against a partially-exposed preload bridge. When the
        // `collabute.auth` bridge is missing methods the bootstrap would
        // otherwise call `auth.getToken()` and throw a fatal TypeError. This
        // shows up in production as a renderer/preload version skew. Attempt a
        // single, bounded reload to re-run the preload and re-expose the
        // bridge; if it is still broken after that, degrade to a recoverable
        // unauthenticated state instead of crashing the flow.
        const missingAuthMethods = getMissingAuthBridgeMethods();
        if (missingAuthMethods.length > 0) {
          const alreadyReloaded =
            sessionStorage.getItem(AUTH_BRIDGE_RELOAD_FLAG) === "1";
          console.error(
            `[App] collabute.auth bridge is incomplete (missing: ${missingAuthMethods.join(
              ", "
            )}). This usually indicates a renderer/preload version skew.` +
              (alreadyReloaded
                ? " Reload already attempted; degrading to unauthenticated state."
                : " Attempting a one-time reload to re-expose the bridge.")
          );
          trackEvent(AUTH_EVENTS.BRIDGE_UNAVAILABLE, {
            missingMethods: missingAuthMethods,
            recovered: !alreadyReloaded,
            timestamp: Date.now(),
          });

          if (!alreadyReloaded) {
            sessionStorage.setItem(AUTH_BRIDGE_RELOAD_FLAG, "1");
            window.location.reload();
            return;
          }

          // Recovery failed - keep the app usable and let the user re-auth
          // instead of surfacing a fatal error.
          setIsAuthenticated(false);
          setUser(null);
          setShowOnboardingChecklist(false);
          return;
        }

        // Bridge is healthy - clear any prior recovery marker so a future skew
        // can trigger a fresh reload attempt.
        sessionStorage.removeItem(AUTH_BRIDGE_RELOAD_FLAG);

        const [permState] = await Promise.all([
          window.collabute.permissions.check(),
        ]);
        setPermissions(permState);
        await hydrateRecordingState();

        // Always validate session on startup - this ensures we check with WorkOS and database
        // even if tokens exist in storage, they might be expired or invalid
        const hasValidSession = await window.collabute.auth.validateSession();

        if (hasValidSession) {
          const freshUser = await window.collabute.auth.getUser();
          if (freshUser) {
            setUser(freshUser);
            setIsAuthenticated(true);
            setNeedsOnboarding(freshUser?.needsOnboarding ?? false);
            setNeedsPersonalOnboarding(
              freshUser?.needsPersonalOnboarding ?? false
            );
            if (
              freshUser?.needsOnboarding ||
              freshUser?.needsPersonalOnboarding
            ) {
              markOnboardingChecklistEligible(freshUser.id);
            }
            setShowOnboardingChecklist(
              isOnboardingChecklistEligible(freshUser.id)
            );
            const persistedProductTourState = readProductOnboardingTourState(
              localStorage,
              freshUser.id
            );
            setProductOnboardingTourState(persistedProductTourState);
            setProductOnboardingTourStepIndex(
              getFirstIncompleteProductTourStepIndex(persistedProductTourState)
            );

            // Permissions are requested contextually (recording/onboarding checklist click),
            // not as an app-entry blocker.
            setNeedsPermissions(false);

            // Prefetch org permissions so settings tab renders instantly.
            // Runs only after subscription check passes.
            const prefetchCoreQueries = async () => {
              await Promise.allSettled([
                queryClient.prefetchQuery({
                  queryKey: ORG_QUERY_KEYS.orgPermissions,
                  queryFn: () => window.collabute.org.getMyPermissions(),
                  staleTime: 5 * 60 * 1000,
                }),
                queryClient.prefetchQuery({
                  queryKey: meetingKeys.list(),
                  queryFn: () =>
                    window.collabute.meetings.list({ page: 1, limit: 100 }),
                  staleTime: 2 * 60 * 1000,
                }),
                queryClient.prefetchQuery({
                  queryKey: inboxKeys.unreadCount(),
                  queryFn: () => window.collabute.inbox.getUnreadCount(),
                  staleTime: 30 * 1000,
                }),
                queryClient.prefetchQuery({
                  queryKey: calendarKeys.events(24),
                  queryFn: () => window.collabute.calendar.getEvents(24),
                  staleTime: 1 * 60 * 1000,
                }),
                queryClient.prefetchQuery({
                  queryKey: integrationsStatusKeys.snapshot(),
                  queryFn: fetchIntegrationsStatus,
                  staleTime: 3 * 60 * 1000,
                }),
              ]);

              const integrations = await fetchIntegrationsStatus();
              // Seed dedicated Linear/Jira status caches so Tasks/sidebar
              // don't race a cold status fetch against a stale disconnected value.
              queryClient.setQueryData(
                linearKeys.status(),
                integrations.linear
              );
              queryClient.setQueryData(jiraKeys.status(), integrations.jira);

              const providerType = integrations.linear.connected
                ? ("LINEAR" as const)
                : integrations.jira.connected
                  ? ("JIRA" as const)
                  : undefined;

              if (providerType) {
                await Promise.allSettled([
                  queryClient.prefetchQuery({
                    queryKey: externalTaskKeys.list({
                      providerType,
                      excludeCompleted: true,
                      limit: 100,
                    }),
                    queryFn: () =>
                      window.collabute.externalTasks.list({
                        providerType,
                        excludeCompleted: true,
                        limit: 100,
                      }),
                    staleTime: 2 * 60 * 1000,
                  }),
                  queryClient.prefetchQuery({
                    queryKey: externalTaskKeys.syncStatus(providerType),
                    queryFn: () =>
                      window.collabute.externalTasks.getSyncStatus(
                        providerType
                      ),
                    staleTime: 30 * 1000,
                  }),
                ]);
              }
            };

            const onboardingRequired =
              freshUser?.needsOnboarding || freshUser?.needsPersonalOnboarding;
            if (!onboardingRequired) {
              const subscriptionRequired = await checkSubscriptionRequired();
              if (!subscriptionRequired) {
                void prefetchCoreQueries();
              }
            }

            // Track login for existing session
            trackEvent(AUTH_EVENTS.LOGGED_IN, {
              userId: freshUser.id,
              organizationId: freshUser.organizationId ?? undefined,
              timestamp: Date.now(),
            });
            void refreshAccounts();
          } else {
            // Session validated but no user data - clear auth state
            setIsAuthenticated(false);
            setUser(null);
            setShowOnboardingChecklist(false);
          }
        } else {
          const [storedUser, storedTokens] = await Promise.all([
            window.collabute.auth.getUser(),
            window.collabute.auth.getToken(),
          ]);

          if (storedUser && storedTokens?.accessToken) {
            console.warn(
              "[App] Session validation deferred; keeping stored auth state until auth service emits logout."
            );
            setUser(storedUser);
            setIsAuthenticated(true);
            setNeedsOnboarding(storedUser?.needsOnboarding ?? false);
            setNeedsPersonalOnboarding(
              storedUser?.needsPersonalOnboarding ?? false
            );
            setShowOnboardingChecklist(
              isOnboardingChecklistEligible(storedUser.id)
            );
            const persistedProductTourState = readProductOnboardingTourState(
              localStorage,
              storedUser.id
            );
            setProductOnboardingTourState(persistedProductTourState);
            setProductOnboardingTourStepIndex(
              getFirstIncompleteProductTourStepIndex(persistedProductTourState)
            );
            setNeedsPermissions(false);
            void refreshAccounts();
          } else {
            // No stored session remains - clear auth state
            setIsAuthenticated(false);
            setUser(null);
            setShowOnboardingChecklist(false);
          }
        }
      } catch (error) {
        console.error("Failed to initialize:", error);
        const [storedUser, storedTokens] = await Promise.all([
          window.collabute.auth.getUser(),
          window.collabute.auth.getToken(),
        ]).catch(() => [null, null] as const);

        if (storedUser && storedTokens?.accessToken) {
          console.warn(
            "[App] Startup hit a transient error; keeping stored auth state until auth service emits logout."
          );
          setUser(storedUser);
          setIsAuthenticated(true);
          setNeedsOnboarding(storedUser?.needsOnboarding ?? false);
          setNeedsPersonalOnboarding(
            storedUser?.needsPersonalOnboarding ?? false
          );
          setShowOnboardingChecklist(
            isOnboardingChecklistEligible(storedUser.id)
          );
          const persistedProductTourState = readProductOnboardingTourState(
            localStorage,
            storedUser.id
          );
          setProductOnboardingTourState(persistedProductTourState);
          setProductOnboardingTourStepIndex(
            getFirstIncompleteProductTourStepIndex(persistedProductTourState)
          );
          setNeedsPermissions(false);
        } else {
          setIsAuthenticated(false);
          setUser(null);
          setShowOnboardingChecklist(false);
        }
      } finally {
        setLoading(false);
      }
    }

    initialize();

    // Store the last meeting ID when recording to track it after stop
    let lastRecordingMeetingId: string | null = null;

    // Initialize ref with current recording state
    recordingStateRef.current = recording;

    const unsubRecording = window.collabute.recording.onStateChanged(
      async (state) => {
        const previousStatus = prevRecordingStatus.current;
        const previousRecordingState = recordingStateRef.current;

        // Capture meeting ID when it becomes available (only log once)
        // Priority: current state > previous state > already captured value
        if (state.meetingId && state.meetingId !== lastRecordingMeetingId) {
          // New meeting ID from current state - capture it
          lastRecordingMeetingId = state.meetingId;
          console.log(
            "[App] Captured meeting ID:",
            lastRecordingMeetingId,
            "status:",
            state.status
          );
        } else if (
          !state.meetingId &&
          (state.status === "stopping" || state.status === "idle") &&
          previousRecordingState?.meetingId &&
          previousRecordingState.meetingId !== lastRecordingMeetingId
        ) {
          // Capture from previous state before it's cleared
          lastRecordingMeetingId = previousRecordingState.meetingId;
          console.log(
            "[App] Captured meeting ID from previous state:",
            lastRecordingMeetingId,
            "currentStatus:",
            state.status
          );
        }
        // If neither has it, keep the already captured value (lastRecordingMeetingId)

        prevRecordingStatus.current = state.status;

        // Track recording state transitions
        if (previousStatus !== state.status) {
          if (state.status === "recording" && previousStatus === "idle") {
            // Recording started (auto-detected or from state change)
            trackRecordingAction("STARTED_AUTO", {
              meetingId: state.meetingId ?? undefined,
              meetingName: state.meetingName ?? undefined,
            });
          } else if (
            state.status === "idle" &&
            previousStatus === "recording"
          ) {
            // Recording stopped
            trackRecordingAction("STOPPED_MEETING_ENDED", {
              meetingId: lastRecordingMeetingId ?? undefined,
              recordingDuration: state.elapsedSeconds,
            });
          } else if (state.status === "paused") {
            trackRecordingAction("PAUSED", {
              meetingId: state.meetingId ?? undefined,
            });
          } else if (
            state.status === "recording" &&
            previousStatus === "paused"
          ) {
            trackRecordingAction("RESUMED", {
              meetingId: state.meetingId ?? undefined,
            });
          }
        }

        // Open live transcript as soon as meetingId exists (including mid-start).
        // Uses the same dedupe helper as the recording-state effect.
        const navigationUpdate = advanceActiveRecordingNavigation(
          activeRecordingNavigationRef.current,
          {
            status: state.status,
            meetingId: state.meetingId,
          }
        );
        activeRecordingNavigationRef.current = navigationUpdate.state;
        if (navigationUpdate.meetingIdToOpen) {
          openLiveMeetingTranscript(
            navigationUpdate.meetingIdToOpen,
            state.meetingName
          );
        }

        setRecording(state);
        // Update ref so next state change can access previous state
        recordingStateRef.current = state;

        // When recording stops (transitions from 'recording' or 'stopping' to 'idle'), fetch meeting details
        if (
          (previousStatus === "recording" || previousStatus === "stopping") &&
          state.status === "idle"
        ) {
          // Try to get meeting ID from tracked variable (captured before state cleared)
          // The meetingId is cleared when status becomes "idle", so we rely on lastRecordingMeetingId
          const meetingIdToFetch = lastRecordingMeetingId;

          if (meetingIdToFetch) {
            lastRecordingMeetingId = null;

            // Fetch details in the background for the briefing meeting row.
            const fetchMeetingDetails = async (retryCount = 0) => {
              try {
                console.log(
                  `[App] Recording stopped, fetching meeting details (attempt ${retryCount + 1}):`,
                  meetingIdToFetch
                );
                const meetingDetail =
                  await window.collabute.meetings.getDetail(meetingIdToFetch);

                const recentMeeting: RecentMeetingData = {
                  id: meetingDetail.id,
                  title: meetingDetail.title,
                  status: meetingDetail.status as
                    | "PROCESSING"
                    | "COMPLETED"
                    | "FAILED",
                  actualStart: meetingDetail.actualStart,
                  actualEnd: meetingDetail.actualEnd,
                  participantCount: meetingDetail.participantCount,
                  hasTranscription: meetingDetail.hasTranscription,
                };

                // Use startTransition for non-critical UI update
                startTransition(() => {
                  setLastCompletedMeeting(recentMeeting);
                });
                console.log("[App] Set last completed meeting:", recentMeeting);
              } catch (error) {
                console.error("[App] Failed to fetch meeting details:", error);
                // If first attempt fails and meeting might not be ready yet, retry after delay
                if (retryCount === 0) {
                  console.log(
                    "[App] Retrying meeting detail fetch after delay..."
                  );
                  setTimeout(() => fetchMeetingDetails(1), 2000);
                } else {
                  // After retry fails, show card with partial data from what we know
                  console.log(
                    "[App] Showing meeting card with partial data after retry failure"
                  );
                  const partialMeeting: RecentMeetingData = {
                    id: meetingIdToFetch,
                    title: null,
                    status: "PROCESSING",
                    actualStart: state.startTime
                      ? new Date(state.startTime).toISOString()
                      : null,
                    actualEnd: null,
                    participantCount: 0,
                    hasTranscription: false,
                  };
                  startTransition(() => {
                    setLastCompletedMeeting(partialMeeting);
                  });
                }
              }
            };

            fetchMeetingDetails();
          } else {
            console.warn(
              "[App] Recording stopped but no meeting ID available to fetch"
            );
          }
        }
      }
    );

    // Overview completion is the user-facing "ready" moment. Final COMPLETED
    // may arrive later after background enrichment/share/graph work.
    const unsubTranscriptComplete = window.collabute.transcription.onComplete(
      (completedMeetingId, title) => {
        console.log(
          "[App] Transcript complete for meeting:",
          completedMeetingId,
          "title:",
          title
        );

        // Track transcript completion
        trackEvent(TRANSCRIPT_EVENTS.COMPLETED, {
          meetingId: completedMeetingId,
        });

        // Update recent meeting card if it matches (non-critical update)
        startTransition(() => {
          setLastCompletedMeeting((prev) => {
            if (prev?.id === completedMeetingId) {
              return {
                ...prev,
                status:
                  prev.status === "COMPLETED"
                    ? "COMPLETED"
                    : "TRANSCRIPT_READY",
                hasTranscription: true,
                title: title ?? prev.title,
              };
            }
            return prev;
          });
        });
      }
    );

    // Listen for post-meeting share ready events
    const unsubShareReady = window.collabute.meetingShare.onShareReady(
      (payload) => {
        console.log("[App] Meeting share ready:", payload.meetingId);
        // Non-critical UI update
        startTransition(() => {
          setSharePayload(payload);
        });
      }
    );

    const unsubCalendarWatchSyncCompleted =
      window.collabute.calendar.onWatchSyncCompleted((event) => {
        console.log("[App] Calendar watch sync completed:", {
          reason: event.reason,
          created: event.created,
          updated: event.updated,
          deleted: event.deleted,
        });
        queryClient.invalidateQueries({ queryKey: calendarKeys.all });
      });

    const unsubSlackSuggestionReady =
      window.collabute.slack.suggestions.onSuggestionReady((payload) => {
        const now = Date.now();
        const seenAt = slackSuggestionEventTimestampsRef.current.get(
          payload.id
        );
        if (seenAt && now - seenAt < 3000) {
          return;
        }

        slackSuggestionEventTimestampsRef.current.set(payload.id, now);
        for (const [
          suggestionId,
          timestamp,
        ] of slackSuggestionEventTimestampsRef.current) {
          if (now - timestamp > 15000) {
            slackSuggestionEventTimestampsRef.current.delete(suggestionId);
          }
        }

        queryClient.invalidateQueries({
          queryKey: slackKeys.suggestions.all(),
        });
        queryClient.invalidateQueries({
          queryKey: slackKeys.suggestions.pendingCount(),
        });
        queryClient.invalidateQueries({ queryKey: inboxKeys.all });
        queryClient.invalidateQueries({ queryKey: inboxKeys.unreadCount() });
      });

    const unsubTeamsSuggestionReady =
      window.collabute.teams.suggestions.onSuggestionReady(() => {
        queryClient.invalidateQueries({
          queryKey: teamsKeys.suggestions.all(),
        });
        queryClient.invalidateQueries({
          queryKey: teamsKeys.suggestions.pendingCount(),
        });
        queryClient.invalidateQueries({ queryKey: inboxKeys.all });
        queryClient.invalidateQueries({ queryKey: inboxKeys.unreadCount() });
      });

    // Listen for notification clicks to navigate
    const unsubNotificationClick = window.collabute.notifications.onClicked(
      (data) => {
        if (data.type === "transcript-ready" && data.meetingId) {
          selectMeeting(data.meetingId, { activateMeetings: true });
        }
      }
    );

    const trackNotificationLifecycleEvent = (
      name: string,
      event: NativeNotificationEvent
    ) => {
      trackEvent(name, getNotificationAnalyticsProperties(event));
    };

    const unsubNotificationEvent = window.collabute.notifications.onEvent(
      (event) => {
        const properties = getNotificationAnalyticsProperties(event);

        if (event.type === "shown") {
          for (const analyticsEvent of mapNotificationEventToAnalytics(event)) {
            trackEvent(analyticsEvent, properties);
          }
          return;
        }

        if (event.type === "clicked") {
          trackNotificationLifecycleEvent(NOTIFICATION_EVENTS.CLICKED, event);
          return;
        }

        if (event.type === "dismissed") {
          trackNotificationLifecycleEvent(NOTIFICATION_EVENTS.DISMISSED, event);
          return;
        }

        if (event.type === "snoozed") {
          trackNotificationLifecycleEvent(NOTIFICATION_EVENTS.SNOOZED, event);
          return;
        }

        if (event.type === "action-clicked") {
          trackNotificationLifecycleEvent(
            NOTIFICATION_EVENTS.ACTION_CLICKED,
            event
          );
        }
      }
    );

    const unsubTrayEvent = window.collabute.tray.onEvent(
      (event: TrayAnalyticsEvent) => {
        if (event.type === "clicked") {
          trackEvent(MENU_BAR_EVENTS.CLICKED, {
            source: "tray",
          });
          return;
        }

        if (event.type === "menu-opened") {
          trackEvent(MENU_BAR_EVENTS.OPENED, {
            source: "tray",
          });
          return;
        }

        if (event.type === "menu-closed") {
          trackEvent(MENU_BAR_EVENTS.CLOSED, {
            source: "tray",
          });
          return;
        }

        if (event.type === "start-recording") {
          trackEvent(MENU_BAR_EVENTS.SELECTED_START_RECORDING, {
            source: "tray",
          });
          return;
        }

        if (event.type === "quit-requested") {
          trackEvent(MENU_BAR_EVENTS.SELECTED_QUIT, {
            source: "tray",
          });
          return;
        }

        if (event.type === "state-changed") {
          trackEvent(MENU_BAR_EVENTS.STATUS_UPDATED, {
            source: "tray",
            state: event.state,
            tooltip: event.tooltip,
            meetingName: event.meetingName,
          });

          if (event.state === "meeting-soon") {
            trackEvent(NOTIFICATION_EVENTS.DISPLAYED_MENU_BAR, {
              source: "tray",
              state: event.state,
              tooltip: event.tooltip,
              meetingName: event.meetingName,
            });
          }
        }
      }
    );

    const unsubLogin = window.collabute.auth.onLogin(
      async ({ user: authUser }) => {
        await applyAuthenticatedUser(authUser);

        // Track login event
        trackEvent(AUTH_EVENTS.LOGGED_IN, {
          userId: authUser.id,
          organizationId: authUser.organizationId ?? undefined,
          timestamp: Date.now(),
        });
      }
    );

    const unsubUserUpdated = window.collabute.auth.onUserUpdated(
      ({ user: authUser }) => {
        setUser(authUser);
        setIsAuthenticated(true);
        setNeedsOnboarding(authUser?.needsOnboarding ?? false);
        setNeedsPersonalOnboarding(authUser?.needsPersonalOnboarding ?? false);
        if (authUser?.needsOnboarding || authUser?.needsPersonalOnboarding) {
          markOnboardingChecklistEligible(authUser.id);
        }
        setShowOnboardingChecklist(isOnboardingChecklistEligible(authUser.id));
      }
    );

    const unsubLogout = window.collabute.auth.onLogout(() => {
      // Use ref to get current user ID (avoids stale closure and dependency issues)
      const userId = userRef.current?.id;
      void resetRendererSessionState();
      setAccounts([]);
      // Track logout event
      trackEvent(AUTH_EVENTS.LOGGED_OUT, {
        userId,
        timestamp: Date.now(),
      });
    });

    const unsubAccountSwitched = window.collabute.auth.onAccountSwitched(
      ({ user: authUser }) => {
        void (async () => {
          resetUser();
          hasRecordedHeuristicSessionRef.current = false;
          await resetRendererSessionState({ preserveAuth: true });
          await applyAuthenticatedUser(authUser);
        })();
      }
    );

    const unsubAuthError = window.collabute.auth.onError((error) => {
      setAuthError(error.message);
    });

    // Keep permissions state current via monitoring
    window.collabute.permissions.startMonitoring();
    const unsubPermissions = window.collabute.permissions.onChanged((state) => {
      setPermissions(state);
    });

    return () => {
      // Track session end
      trackEvent(SESSION_EVENTS.ENDED, {
        timestamp: Date.now(),
      });
      unsubRecording();
      unsubTranscriptComplete();
      unsubShareReady();
      unsubCalendarWatchSyncCompleted();
      unsubSlackSuggestionReady();
      unsubTeamsSuggestionReady();
      unsubNotificationClick();
      unsubNotificationEvent();
      unsubTrayEvent();
      unsubLogin();
      unsubUserUpdated();
      unsubLogout();
      unsubAccountSwitched();
      unsubAuthError();
      unsubPermissions();
      window.collabute.permissions.stopMonitoring();
    };
  }, [
    checkSubscriptionRequired,
    hydrateRecordingState,
    getFirstIncompleteProductTourStepIndex,
    isOnboardingChecklistEligible,
    markOnboardingChecklistEligible,
    queryClient,
    resetRendererSessionState,
    applyAuthenticatedUser,
    refreshAccounts,
  ]); // Run only on mount lifecycle; stable callback dependency

  useEffect(() => {
    if (
      !isAuthenticated ||
      needsOnboarding ||
      needsPersonalOnboarding ||
      needsPermissions
    ) {
      return;
    }

    const handleVisibility = async () => {
      if (document.visibilityState === "visible") {
        await checkSubscriptionRequired();
      }
    };

    const handleFocus = () => {
      void checkSubscriptionRequired();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [
    checkSubscriptionRequired,
    isAuthenticated,
    needsOnboarding,
    needsPersonalOnboarding,
    needsPermissions,
  ]);

  const shouldRunProductOnboardingTour = canRunProductOnboardingTour({
    isAuthenticated,
    isLoading: loading,
    needsOnboarding,
    needsPersonalOnboarding,
    needsPermissions,
    isConnected,
    tourStatus: productOnboardingTourState?.status,
    activeView,
  });

  useEffect(() => {
    if (!shouldRunProductOnboardingTour) return;

    const firstIncompleteIndex = getFirstIncompleteProductTourStepIndex(
      productOnboardingTourState
    );
    setProductOnboardingTourStepIndex(firstIncompleteIndex);
    navigateToProductTourStep(firstIncompleteIndex);
  }, [
    getFirstIncompleteProductTourStepIndex,
    navigateToProductTourStep,
    productOnboardingTourState,
    shouldRunProductOnboardingTour,
  ]);

  useEffect(() => {
    if (!shouldRunProductOnboardingTour) return;
    if (
      integrationsStatus?.linear?.connected ||
      integrationsStatus?.slack?.connected
    ) {
      completeProductTourStep("connect_integration");
    }
  }, [
    completeProductTourStep,
    integrationsStatus?.linear?.connected,
    integrationsStatus?.slack?.connected,
    shouldRunProductOnboardingTour,
  ]);

  useEffect(() => {
    if (!shouldRunProductOnboardingTour) return;
    if (recording?.status === "recording" || lastCompletedMeeting) {
      completeProductTourStep("capture_meeting");
    }
  }, [
    completeProductTourStep,
    lastCompletedMeeting,
    recording?.status,
    shouldRunProductOnboardingTour,
  ]);

  useEffect(() => {
    if (!shouldRunProductOnboardingTour) return;
    if (messages.some((message) => message.role === "user")) {
      completeProductTourStep("ask_chat");
    }
  }, [completeProductTourStep, messages, shouldRunProductOnboardingTour]);

  useEffect(() => {
    const handleWindowFocus = () => {
      void hydrateRecordingState();
    };
    window.addEventListener("focus", handleWindowFocus);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [hydrateRecordingState]);

  const startRecordingIntent = useCallback(
    async (
      recordingOptions?: Pick<
        RecordingStartOptions,
        | "title"
        | "calendarEventId"
        | "meetingUrl"
        | "calendarAttendees"
        | "calendarAttendeeDetails"
        | "calendarCounterpartEmail"
        | "twoAttendeeSpeakerAttribution"
        | "captureMode"
      >
    ) => {
      setRecordingError(null);
      // Only gate recording on a genuine plan limit from a valid entitlement.
      // When the entitlement is unavailable (auth/offline/error fallback, e.g. a
      // 401 from /api/billing/entitlement), its canRecord defaults to false — do
      // not redirect to billing in that case. Mirrors the canUseAI gate below.
      if (
        entitlement &&
        !isBillingEntitlementUnavailable(entitlement) &&
        !entitlement.gates.canRecord
      ) {
        showSubscriptionGate(
          entitlement.gates.reason,
          entitlement.requiredTier
        );
        return false;
      }

      // Meeting bots do not use the device's microphone or screen recording
      // permission. Resolve this before the local capture permission gate so an
      // eligible calendar event can send a notetaker from its Capture action.
      const botAutomation =
        recordingOptions?.meetingUrl && recordingOptions.captureMode !== "BOT"
          ? await window.collabute.meetingCapture.getAutomation()
          : null;
      const useMeetingBot =
        recordingOptions?.captureMode === "BOT" ||
        botAutomation?.enabled === true;

      // Use cached permissions (updated every 2s by monitoring service) only
      // for local system-audio capture.
      const requiresScreenPermission = isMacPlatform();
      const missingRequired =
        !useMeetingBot &&
        (permissions?.microphone !== "granted" ||
          (requiresScreenPermission && permissions?.screen !== "granted"));

      if (missingRequired) {
        setPermissionsContext("recording");
        setNeedsPermissions(true);
        trackRecordingAction("STARTED_MANUAL", {
          errorType: "permission_missing",
          errorMessage: "Required permissions not granted - showing setup",
        });
        return false;
      }

      const startTime = Date.now();
      const result = await window.collabute.recording.start({
        ...recordingOptions,
        captureMode: useMeetingBot ? "BOT" : undefined,
        enableStreaming: true,
        captureConfig: useMeetingBot
          ? undefined
          : {
              captureSystemAudio: true,
              captureMicrophone: true,
            },
      });

      if (result.success) {
        recordAnalyticsHeuristicSignal({
          type: "action",
          kind: "meeting",
          feature: "recording",
          timestamp: Date.now(),
        });
        if (result.meetingId) {
          openLiveMeetingTranscript(result.meetingId, recordingOptions?.title);
        }
        trackRecordingAction("STARTED_MANUAL", {
          meetingId: result.meetingId,
          audioSource: "both",
          calendarEventId: recordingOptions?.calendarEventId,
          meetingUrl: recordingOptions?.meetingUrl,
          captureConfig: {
            captureSystemAudio: true,
            captureMicrophone: true,
          },
          duration: Date.now() - startTime,
        });
        return true;
      } else {
        // Expected preconditions (e.g. no supported meeting link, or local
        // capture disabled because auto-notetaker is on) are surfaced to the
        // user as validation. They are not application faults, so we must not
        // log them via console.error — console-error autocapture would turn
        // them into misleading error-tracking exceptions.
        const EXPECTED_PRECONDITION_CODES = [
          "LOCAL_CAPTURE_DISABLED",
          "BOT_MEETING_URL_REQUIRED",
        ];
        if (result.code && EXPECTED_PRECONDITION_CODES.includes(result.code)) {
          setRecordingError(
            result.error ||
              t("Add a Google Meet or Zoom link to send the meeting notetaker.")
          );
          trackRecordingAction("STOPPED_ERROR", {
            errorType: "precondition_not_met",
            errorMessage: result.error,
          });
          return false;
        }
        console.error("Failed to start recording:", result.error);
        if (result.code === "UNSUPPORTED_PLATFORM") {
          trackRecordingAction("STOPPED_ERROR", {
            errorType: "unsupported_platform",
            errorMessage: result.error,
          });
          setRecordingError(
            result.error ||
              t(
                "Recording is not supported on this platform in the current build."
              )
          );
          return false;
        }
        if (result.code === "WINDOWS_SYSTEM_AUDIO_UNAVAILABLE") {
          trackRecordingAction("STOPPED_ERROR", {
            errorType: "windows_system_audio_unavailable",
            errorMessage: result.error,
          });
          setRecordingError(
            result.error ||
              t(
                "Windows system audio source is unavailable. Check display/audio settings."
              )
          );
          return false;
        }
        if (result.code === "WINDOWS_CAPTURE_INIT_FAILED") {
          trackRecordingAction("STOPPED_ERROR", {
            errorType: "windows_capture_init_failed",
            errorMessage: result.error,
          });
          setRecordingError(
            result.error ||
              t(
                "Windows capture could not start. Check permissions and try again."
              )
          );
          return false;
        }
        if (
          result.code === "ALREADY_RECORDING" ||
          result.code === "AUDIO_CAPTURE_RUNNING"
        ) {
          setRecordingConflictNotice(null);
          setRecordingConflict(buildRecordingConflictPayload(result));
          return false;
        }
        setRecordingError(
          result.error ||
            t("Recording state is syncing. Try again in a moment.")
        );
        trackRecordingAction("STOPPED_ERROR", {
          errorType: "recording_start_failed",
          errorMessage: result.error,
        });
        return false;
      }
    },
    [
      entitlement,
      permissions,
      showSubscriptionGate,
      buildRecordingConflictPayload,
      openLiveMeetingTranscript,
    ]
  );

  const stopRecordingIntent = useCallback(async () => {
    setRecordingError(null);
    const recordingDuration = recording?.elapsedSeconds;
    trackRecordingAction("STOPPED_MANUAL", {
      meetingId: recording?.meetingId ?? undefined,
      recordingDuration,
    });
    const result = await window.collabute.recording.stop();
    if (!result.success) {
      setRecordingError(
        result.error || t("Couldn't stop recording. Please try again.")
      );
      return false;
    }

    try {
      const currentState = await window.collabute.recording.getState();
      setRecording(currentState);
      recordingStateRef.current = currentState;
    } catch (error) {
      console.error(
        "[App] Failed to reconcile recording state after stop:",
        error
      );
    }

    return true;
  }, [recording]);

  const pauseRecordingIntent = useCallback(async () => {
    setRecordingError(null);
    const result = await window.collabute.recording.pause();
    if (!result.success) {
      setRecordingError(
        result.error || t("Recording state is syncing. Try again in a moment.")
      );
      return false;
    }
    return true;
  }, []);

  const resumeRecordingIntent = useCallback(async () => {
    setRecordingError(null);
    const result = await window.collabute.recording.resume();
    if (!result.success) {
      setRecordingError(
        result.error || t("Recording state is syncing. Try again in a moment.")
      );
      return false;
    }
    return true;
  }, []);

  // Tray menu: Start meeting / Stop recording
  useEffect(() => {
    const unsubStart = window.collabute.tray.onStartRecording(() => {
      void startRecordingIntent();
    });
    const unsubStop = window.collabute.tray.onStopRecording(() => {
      void stopRecordingIntent();
    });
    return () => {
      unsubStart();
      unsubStop();
    };
  }, [startRecordingIntent, stopRecordingIntent]);

  useEffect(() => {
    const unsubNavigate = window.collabute.tray.onNavigate(
      (event: TrayNavigationEvent) => {
        if (event.type === "open-settings") {
          setSettingsTab(event.tab ?? "profile");
          setActiveView("settings");
          return;
        }

        if (event.type === "open-meeting") {
          selectMeeting(event.meetingId, {
            activateMeetings: true,
            upcomingContext: event.upcomingContext ?? null,
          });
          return;
        }

        if (event.type === "open-schedule") {
          selectSchedule(event.scheduleId, {
            runId: event.runId,
            activateSchedules: true,
          });
        }
      }
    );

    return () => {
      unsubNavigate();
    };
  }, [selectMeeting, selectSchedule]);

  useEffect(() => {
    if (!selectedMeetingId) {
      previousMeetingSelectionRef.current = null;
      return;
    }

    if (previousMeetingSelectionRef.current === selectedMeetingId) {
      return;
    }

    previousMeetingSelectionRef.current = selectedMeetingId;
    recordAnalyticsHeuristicSignal({
      type: "action",
      kind: "meeting",
      feature: "meeting",
      timestamp: Date.now(),
    });
  }, [selectedMeetingId]);

  useEffect(() => {
    if (!selectedTaskId) {
      previousTaskSelectionRef.current = null;
      return;
    }

    if (previousTaskSelectionRef.current === selectedTaskId) {
      return;
    }

    previousTaskSelectionRef.current = selectedTaskId;
    recordAnalyticsHeuristicSignal({
      type: "action",
      kind: "ticket",
      feature: "ticket",
      timestamp: Date.now(),
    });
  }, [selectedTaskId]);

  useEffect(() => {
    const nextContextTarget =
      selectedTaskId || activeView === "tasks"
        ? "task"
        : selectedMeetingId || activeView === "meetings"
          ? "meeting"
          : null;

    if (currentContextTargetRef.current === nextContextTarget) {
      return;
    }

    currentContextTargetRef.current = nextContextTarget;
    if (!nextContextTarget) {
      return;
    }

    recordAnalyticsHeuristicSignal({
      type: "action",
      kind: "context",
      contextTarget: nextContextTarget,
      timestamp: Date.now(),
    });
  }, [activeView, selectedMeetingId, selectedTaskId]);

  const handleContinueCurrentRecording = useCallback(() => {
    if (recordingConflict?.meetingId) {
      openCurrentMeeting(recordingConflict.meetingId);
    } else {
      const opened = openCurrentMeeting();
      if (!opened) {
        setRecordingConflictNotice(
          t("Use “Stop & start new” to reset the recorder and continue.")
        );
        return;
      }
    }
    setRecordingConflictNotice(null);
    setRecordingConflict(null);
  }, [openCurrentMeeting, recordingConflict?.meetingId]);

  const handleStopAndStartNewRecording = useCallback(async () => {
    if (isRestartingRecording) {
      return;
    }
    setIsRestartingRecording(true);
    setRecordingConflict(null);
    const stopped = await stopRecordingIntent();
    if (!stopped) {
      setIsRestartingRecording(false);
      return;
    }
    await startRecordingIntent();
    setIsRestartingRecording(false);
  }, [isRestartingRecording, startRecordingIntent, stopRecordingIntent]);

  const handleNewChat = useCallback(async () => {
    await finalizeHomeChatSession();
    setActiveView("home");
    setSelectedFolder(null);
    setSelectedMeetingId(null);
    setUpcomingMeetingContext(null);
    setSelectedTaskId(null);
    setSelectedScheduleId(null);
    setChatMeetingId(null);
    setChatScheduleId(null);
    clearMessages();
    invalidateHomeChatSessions();
    setPendingHomeChatSend(null);
  }, [clearMessages, finalizeHomeChatSession, invalidateHomeChatSessions]);

  const handleSwitchAccount = useCallback(async (userId: string) => {
    const result = await window.collabute.auth.switchAccount(userId);
    if (!result.success && result.error === "recording_active") {
      setRecordingError(t("Finish recording before switching accounts."));
    }
  }, []);

  const handleAddAccount = useCallback(async () => {
    const result = await window.collabute.auth.addAccount();
    if (!result.success && result.error === "recording_active") {
      setRecordingError(t("Finish recording before adding another account."));
    }
  }, []);

  const handleSignOutAccount = useCallback(async () => {
    await window.collabute.auth.logout();
  }, []);

  const handleRedirectToHomeChat = useCallback(
    async (
      message: string,
      attachments?: File[],
      options?: ChatSendOptions,
      context?: RedirectHomeChatContext
    ) => {
      const trimmedMessage = message.trim();
      if (!trimmedMessage && (!attachments || attachments.length === 0)) {
        return;
      }

      await finalizeHomeChatSession();
      clearMessages();
      setActiveView("home");
      setSelectedFolder(null);
      setSelectedMeetingId(null);
      setUpcomingMeetingContext(null);
      setSelectedTaskId(null);
      setSelectedScheduleId(null);
      setChatMeetingId(context?.meetingId ?? null);
      setChatScheduleId(context?.scheduleId ?? null);
      setHomeInputPrefill(null);
      invalidateHomeChatSessions();
      setPendingHomeChatSend({ message, attachments, options });
    },
    [clearMessages, finalizeHomeChatSession, invalidateHomeChatSessions]
  );

  const handleOpenHomeChatSession = useCallback(
    async (sessionId: string) => {
      await finalizeHomeChatSession();
      setActiveView("home");
      setSelectedFolder(null);
      setSelectedMeetingId(null);
      setUpcomingMeetingContext(null);
      setSelectedTaskId(null);
      setSelectedScheduleId(null);
      setChatMeetingId(null);
      setChatScheduleId(null);
      await loadHomeSession(sessionId);
    },
    [finalizeHomeChatSession, loadHomeSession]
  );

  // The notch tray and job notifications open a background job's chat.
  useEffect(() => {
    return window.collabute.tray.onNavigate((event: TrayNavigationEvent) => {
      if (event.type === "open-home-chat") {
        void handleOpenHomeChatSession(event.sessionId);
      }
    });
  }, [handleOpenHomeChatSession]);

  const handleHomeChatSessionDeleted = useCallback(
    (item: ChatHistoryItem) => {
      if (item.kind !== "home" || activeHomeSessionId !== item.id) return;
      // Clear without finalizing: syncing would recreate the deleted chat.
      clearMessages();
      setPendingHomeChatSend(null);
    },
    [activeHomeSessionId, clearMessages]
  );

  const handleOpenMeetingChat = useCallback(
    async (meetingId: string) => {
      if (activeView === "home") {
        await finalizeHomeChatSession();
      }
      setSelectedFolder(null);
      setSelectedTaskId(null);
      setSelectedScheduleId(null);
      setPendingMeetingChatOpen(true);
      selectMeeting(meetingId, { activateMeetings: true, urgent: true });
    },
    [activeView, finalizeHomeChatSession, selectMeeting]
  );

  const handleMeetingChatOpenConsumed = useCallback(() => {
    setPendingMeetingChatOpen(false);
  }, []);

  const handleSelectMeeting = useCallback(
    (id: string) => {
      trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
        meetingId: id,
      });
      selectMeeting(id);
    },
    [selectMeeting]
  );

  const handleMeetingDeleted = useCallback(() => {
    setSelectedMeetingId(null);
    setUpcomingMeetingContext(null);
    setPendingTranscriptFocus(null);
    setSharePayload(null);
  }, []);

  const handleViewChange = useCallback(
    async (view: ActiveView) => {
      if (activeView === "home" && view !== "home") {
        await finalizeHomeChatSession();
        invalidateHomeChatSessions();
      }

      setActiveView(view);
      setSelectedFolder(null);
      setSelectedMeetingId(null);
      setUpcomingMeetingContext(null);
      setSelectedTaskId(null);
      setSelectedScheduleId(null);
      setHighlightScheduleRunId(null);
      setIsCreatingSchedule(false);
      if (view !== "home") {
        setHomeInputPrefill(null);
      }
      trackEvent(DASHBOARD_EVENTS.VIEWED, {
        view,
        contextType: "dashboard",
      });
    },
    [activeView, finalizeHomeChatSession, invalidateHomeChatSessions]
  );

  const handleSendMessage = useCallback(
    (message: string, attachments?: File[], options?: ChatSendOptions) => {
      if (
        entitlement &&
        !isBillingEntitlementUnavailable(entitlement) &&
        !entitlement.gates.canUseAI
      ) {
        showSubscriptionGate(
          entitlement.gates.reason,
          entitlement.requiredTier
        );
        return;
      }
      sendMessage(message, attachments, options);
    },
    [entitlement, sendMessage, showSubscriptionGate]
  );

  const homeMessageQueue = useMessageQueue({
    send: handleSendMessage,
    isBusy: isChatLoading,
    completedTurns: completedChatTurns,
    resetKey: `${chatThreadKey}:${meetingIdForChat ?? ""}:${chatScheduleId ?? ""}`,
  });

  useEffect(() => {
    if (activeView !== "home" || !pendingHomeChatSend) {
      return;
    }

    const payload = pendingHomeChatSend;
    setPendingHomeChatSend(null);
    handleSendMessage(payload.message, payload.attachments, payload.options);
  }, [activeView, handleSendMessage, pendingHomeChatSend]);

  const refreshPostOnboardingState = useCallback(async () => {
    try {
      const freshUser = await window.collabute.auth.getUser();
      setUser(freshUser);
      if (freshUser) {
        setShowOnboardingChecklist(isOnboardingChecklistEligible(freshUser.id));
      } else {
        setShowOnboardingChecklist(false);
      }

      void window.collabute.auth.validateSession().catch((error) => {
        console.error(
          "[App] Failed to validate session after onboarding:",
          error
        );
      });
      await checkSubscriptionRequired();
    } catch (error) {
      console.error("[App] Failed to refresh post-onboarding state:", error);
    }
  }, [checkSubscriptionRequired, isOnboardingChecklistEligible]);

  const handleCompleteOnboarding = useCallback(
    (
      activeGate: "organization" | "personal",
      result: OnboardingCompletionResult,
      data: { name: string; companyName: string; role: string }
    ) => {
      const currentUser = userRef.current;
      const completedUser = "user" in result ? result.user : undefined;
      const onboardingUserId = currentUser?.id ?? completedUser?.id;
      const nextProductTourState = onboardingUserId
        ? activateProductOnboardingTour(localStorage, onboardingUserId)
        : null;
      const nextUser =
        currentUser && activeGate === "organization"
          ? applyOrganizationOnboardingResult(currentUser, result)
          : currentUser && activeGate === "personal"
            ? applyPersonalOnboardingResult(currentUser, data.name)
            : currentUser;

      flushSync(() => {
        if (activeGate === "organization") {
          setNeedsOnboarding(false);
          setNeedsPersonalOnboarding(false);
        } else {
          setNeedsPersonalOnboarding(false);
        }

        if (nextUser) {
          setUser(nextUser);
        }

        if (onboardingUserId) {
          markOnboardingChecklistEligible(onboardingUserId);
        }
        if (nextProductTourState?.status === "active") {
          setProductOnboardingTourState(nextProductTourState);
          setProductOnboardingTourStepIndex(0);
        }
        setShowOnboardingChecklist(true);
        setNeedsPermissions(true);
        setPermissionsContext("initial");
        setActiveView("home");
        setSelectedMeetingId(null);
        setUpcomingMeetingContext(null);
        setSelectedTaskId(null);
        setSelectedScheduleId(null);
        setSelectedFolder(null);
        setChatMeetingId(null);
        setChatScheduleId(null);
      });

      void refreshPostOnboardingState();
    },
    [markOnboardingChecklistEligible, refreshPostOnboardingState]
  );

  const handleOpenPermissionsSetup = useCallback(() => {
    setPermissionsContext("initial");
    setNeedsPermissions(true);
  }, []);

  const handleStartFirstTaskOnboarding = useCallback(() => {
    setActiveView("home");
    setSelectedFolder(null);
    setSelectedMeetingId(null);
    setUpcomingMeetingContext(null);
    setSelectedTaskId(null);
    setSelectedScheduleId(null);
    setChatMeetingId(null);
    setChatScheduleId(null);
    setHomeInputPrefill(
      t(
        "Create my first task in Linear from my most recent meeting and assign it to me."
      )
    );
    setHomeInputPrefillNonce((current) => current + 1);
  }, []);

  const handleHomeInputPrefillApplied = useCallback(() => {
    setHomeInputPrefill(null);
  }, []);

  const handleOnboardingChecklistComplete = useCallback(() => {
    const currentUserId = userRef.current?.id;
    if (currentUserId) {
      markOnboardingChecklistComplete(currentUserId);
    }
    setShowOnboardingChecklist(false);
  }, [markOnboardingChecklistComplete]);

  const handleSelectFolder = useCallback((folder: Folder) => {
    setSelectedFolder(folder);
    setSelectedMeetingId(null);
    setUpcomingMeetingContext(null);
  }, []);

  const handleSelectMeetingFromFolder = useCallback(
    (meetingId: string) => {
      selectMeeting(meetingId);
    },
    [selectMeeting]
  );

  // Handler for viewing a meeting from chat artifacts or the briefing.
  const handleViewMeeting = useCallback(
    (id: string, transcriptFocus?: TranscriptFocus | null) => {
      selectMeeting(id, {
        activateMeetings: true,
        transcriptFocus: transcriptFocus ?? null,
      });
    },
    [selectMeeting]
  );

  const handleOpenTaskSuggestionSource = useCallback(
    (suggestion: TaskSuggestion) => {
      if (!suggestion.sourceMeetingId) return;

      selectMeeting(suggestion.sourceMeetingId, {
        activateMeetings: true,
        transcriptFocus: buildTranscriptFocusFromSuggestion({
          suggestionId: suggestion.id,
          sourceSegmentId: suggestion.sourceSegmentId,
          sourceStartTime: suggestion.sourceStartTime,
          sourceEndTime: suggestion.sourceEndTime,
          sourceContext: suggestion.sourceContext,
        }),
      });
    },
    [selectMeeting]
  );

  const handleTranscriptFocusConsumed = useCallback(() => {
    setPendingTranscriptFocus(null);
  }, []);

  const handleViewTask = useCallback((taskId: string) => {
    setTasksProjectFilterId(null);
    setSelectedTaskId(taskId);
    setSelectedMeetingId(null);
    setSelectedScheduleId(null);
    setUpcomingMeetingContext(null);
    setSelectedFolder(null);
    setActiveView("tasks");
  }, []);

  const handleViewProjectTasks = useCallback((projectId: string) => {
    setTasksProjectFilterId(projectId);
    setSelectedTaskId(null);
    setSelectedMeetingId(null);
    setSelectedScheduleId(null);
    setUpcomingMeetingContext(null);
    setSelectedFolder(null);
    setActiveView("tasks");
  }, []);

  const handleViewUpcomingMeeting = useCallback(
    (context: UpcomingMeetingContext) => {
      selectMeeting(context.meetingId, {
        activateMeetings: true,
        upcomingContext: context,
      });
    },
    [selectMeeting]
  );

  const handleGlobalBack = useCallback(() => {
    if (selectedTaskId) {
      setSelectedTaskId(null);
    } else if (isCreatingSchedule) {
      setIsCreatingSchedule(false);
    } else if (selectedScheduleId) {
      setSelectedScheduleId(null);
      setHighlightScheduleRunId(null);
    } else if (selectedMeetingId) {
      setSelectedMeetingId(null);
      setUpcomingMeetingContext(null);
    } else if (selectedFolder) {
      setSelectedFolder(null);
    } else if (activeView === "settings") {
      setActiveView("home");
    }
  }, [
    selectedTaskId,
    isCreatingSchedule,
    selectedScheduleId,
    selectedMeetingId,
    selectedFolder,
    activeView,
  ]);

  const handleHeaderBack = useCallback(() => {
    trackMouseInteraction("CLICKED", {
      feature:
        selectedTaskId !== null
          ? "ticket"
          : selectedScheduleId !== null || isCreatingSchedule
            ? "schedule"
            : selectedMeetingId !== null
              ? "meeting"
              : undefined,
      target: "header-back-button",
    });
    handleGlobalBack();
  }, [
    handleGlobalBack,
    selectedMeetingId,
    selectedTaskId,
    selectedScheduleId,
    isCreatingSchedule,
  ]);

  // Determine if we can go back
  const canGoBack =
    selectedTaskId !== null ||
    selectedScheduleId !== null ||
    isCreatingSchedule ||
    selectedMeetingId !== null ||
    selectedFolder !== null ||
    activeView === "settings";

  // Page header: title + icon in topbar (computed from view state)
  const pageHeader = useMemo(() => {
    const iconSize = 16;
    if (selectedTaskId) {
      return {
        title: t("Task"),
        icon: (
          <HugeiconsIcon
            icon={TaskDaily02Icon}
            size={iconSize}
            weight="regular"
          />
        ),
        onBack: handleHeaderBack,
      };
    }
    if (isCreatingSchedule) {
      return {
        title: t("New routine"),
        icon: (
          <HugeiconsIcon
            icon={RotateClockwiseIcon}
            size={iconSize}
            weight="regular"
          />
        ),
        onBack: handleHeaderBack,
      };
    }
    if (selectedScheduleId) {
      return {
        title: t("Routine"),
        icon: (
          <HugeiconsIcon
            icon={RotateClockwiseIcon}
            size={iconSize}
            weight="regular"
          />
        ),
        onBack: handleHeaderBack,
      };
    }
    if (selectedMeetingId) {
      return {
        title: t("Meeting"),
        icon: (
          <HugeiconsIcon icon={Video02Icon} size={iconSize} weight="regular" />
        ),
        onBack: handleHeaderBack,
      };
    }
    if (selectedFolder) {
      return {
        title: selectedFolder.name,
        icon: (
          <FolderGlyph
            icon={selectedFolder.icon}
            color={selectedFolder.color}
            size={iconSize}
          />
        ),
        onBack: handleHeaderBack,
      };
    }
    switch (activeView) {
      case "home":
        return {
          title: t("Home"),
          icon: (
            <HugeiconsIcon icon={Home01Icon} size={iconSize} weight="regular" />
          ),
          onBack: undefined,
        };
      case "documents":
        return {
          title: t("Documents"),
          icon: (
            <HugeiconsIcon icon={File01Icon} size={iconSize} weight="regular" />
          ),
          onBack: undefined,
        };
      case "meetings":
        return {
          title: t("Meetings"),
          icon: (
            <HugeiconsIcon
              icon={Video02Icon}
              size={iconSize}
              weight="regular"
            />
          ),
          onBack: undefined,
        };
      case "tasks":
        return {
          title: t("Tasks"),
          icon: (
            <HugeiconsIcon
              icon={TaskDaily02Icon}
              size={iconSize}
              weight="regular"
            />
          ),
          onBack: undefined,
        };
      case "schedules":
        return {
          title: t("Routines"),
          icon: (
            <HugeiconsIcon
              icon={RotateClockwiseIcon}
              size={iconSize}
              weight="regular"
            />
          ),
          onBack: undefined,
        };
      case "inbox":
        return {
          title: t("Inbox"),
          icon: (
            <HugeiconsIcon icon={InboxIcon} size={iconSize} weight="regular" />
          ),
          onBack: undefined,
        };
      case "settings":
        // No title/icon chrome, but keep a visible way back to the app.
        return {
          title: undefined,
          icon: undefined,
          onBack: handleHeaderBack,
        };
      default:
        return {
          title: t("Home"),
          icon: (
            <HugeiconsIcon icon={Home01Icon} size={iconSize} weight="regular" />
          ),
          onBack: undefined,
        };
    }
  }, [
    activeView,
    selectedFolder,
    selectedTaskId,
    selectedScheduleId,
    isCreatingSchedule,
    selectedMeetingId,
    handleHeaderBack,
  ]);

  useAppShortcuts({
    enabled: isAuthenticated && !needsOnboarding && !needsPersonalOnboarding,
    canGoBack,
    onBack: handleGlobalBack,
    onNewChat: handleNewChat,
    onOpenSettings: () => setActiveView("settings"),
    onOpenHelp: () => setShortcutsOpen(true),
    onUsed: (command, key) =>
      trackShortcutUsage("USED", {
        target: command,
        shortcut: `${usesMacShortcuts() ? "meta" : "ctrl"}+${key.toLowerCase()}`,
      }),
  });

  // Native mouse back navigation shares the same overlay boundary as shortcuts.
  useEffect(() => {
    const handleMouseBack = (e: MouseEvent) => {
      // Browser button 3 is Back; button 4 is Forward.
      if (e.button === 3 && canGoBack && !hasOpenShortcutOverlay()) {
        e.preventDefault();
        trackMouseInteraction("CLICKED", {
          feature:
            selectedTaskId !== null
              ? "ticket"
              : selectedMeetingId !== null
                ? "meeting"
                : undefined,
          target: "mouse-back-button",
        });
        handleGlobalBack();
      }
    };

    window.addEventListener("mouseup", handleMouseBack);

    return () => {
      window.removeEventListener("mouseup", handleMouseBack);
    };
  }, [canGoBack, handleGlobalBack, selectedMeetingId, selectedTaskId]);

  // Loading fallback component for Suspense
  const LoadingFallback = ({
    message = t("Opening…"),
  }: {
    message?: string;
  }) => (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <LoadingState label={message} />
    </div>
  );

  const LiveMeetingSuspenseFallback = ({
    title,
    isLive,
  }: {
    title?: string | null;
    isLive: boolean;
  }) => {
    if (!isLive) {
      return <LoadingFallback message={t("Opening meeting…")} />;
    }

    return (
      <div className="flex h-full flex-col motion-safe:animate-live-meeting-enter">
        <div className="flex-1 overflow-hidden px-6 py-5">
          <div className="mx-auto w-full max-w-3xl">
            <header className="mb-6">
              {title?.trim() ? (
                <h1
                  dir="auto"
                  className="truncate text-xl font-semibold tracking-tight text-foreground"
                >
                  {title.trim()}
                </h1>
              ) : (
                <div className="h-6 w-3/4 animate-pulse rounded bg-muted/60" />
              )}
            </header>
            <div className="mb-5 flex border-b border-border/60">
              <div className="border-b-2 border-transparent px-4 py-3 text-sm text-muted-foreground">
                {t("Overview")}
              </div>
              <div className="border-b-2 border-primary px-4 py-3 text-sm font-medium text-foreground">
                {t("Transcript")}
              </div>
            </div>
            <div className="flex flex-col items-center justify-center py-16">
              <div className="relative mb-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/40">
                  <HugeiconsIcon
                    icon={Video02Icon}
                    className="h-5 w-5 text-muted-foreground/70 motion-safe:animate-pulse"
                  />
                </div>
              </div>
              <p className="text-sm text-muted-foreground/80">
                {t("Getting your meeting ready…")}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Only the genuine "no internet" case (per the main-process NetworkMonitor)
  // hard-blocks the UI. An unreachable API while the machine is online degrades
  // to the non-blocking ConnectionStatusBanner instead of a full-screen lockout.
  const handleSidebarSettingsClick = useCallback((tab?: SettingsTabId) => {
    if (tab) {
      setSettingsTab(tab);
    }
    setActiveView("settings");
  }, []);

  const handleInviteClick = useCallback(() => {
    setIsInviteModalOpen(true);
  }, []);

  const handleCreateFolderClick = useCallback(() => {
    setIsCreateFolderOpen(true);
  }, []);

  const handleEditFolder = useCallback((folder: Folder) => {
    setFolderToEdit(folder);
    setIsEditFolderOpen(true);
  }, []);

  const handleDeleteFolder = useCallback((folder: Folder) => {
    setFolderToDelete(folder);
    setIsDeleteFolderOpen(true);
  }, []);

  const handleFolderSaved = useCallback((folder: Folder) => {
    setSelectedFolder((current) =>
      current?.id === folder.id ? folder : current
    );
  }, []);

  const handleFolderDeleted = useCallback((folder: Folder) => {
    setSelectedFolder((current) =>
      current?.id === folder.id ? null : current
    );
  }, []);

  const handleSidebarSearchChange = useCallback((query: string) => {
    setGlobalSearchQuery(query);
  }, []);

  const handleViewAllMeetings = useCallback(() => {
    setActiveView("meetings");
  }, []);

  const handleOpenCurrentMeetingClick = useCallback(() => {
    openCurrentMeeting();
  }, [openCurrentMeeting]);

  useLayoutEffect(() => {
    if (loading) return;
    const homeComposerVisible =
      isAuthenticated &&
      !needsOnboarding &&
      !needsPersonalOnboarding &&
      activeView === "home";
    if (!homeComposerVisible) {
      document.getElementById("boot-composer")?.remove();
    }
  }, [
    loading,
    isAuthenticated,
    needsOnboarding,
    needsPersonalOnboarding,
    activeView,
  ]);

  const withOfflineOverlay = (content: React.ReactNode) => (
    <div
      className={cn(
        "relative h-screen w-full",
        !isMachineOnline && "pointer-events-none select-none"
      )}
      aria-hidden={!isMachineOnline}
    >
      {content}
      <ConnectionStatusBanner isOnline={isConnected} />
      <OfflineOverlay
        isVisible={!isMachineOnline}
        isRetrying={isConnectivityChecking}
        onRetry={retryConnectivity}
      />
    </div>
  );

  if (loading) {
    return withOfflineOverlay(
      <LoadingFallback message={t("Opening your workspace…")} />
    );
  }

  if (!isAuthenticated) {
    return withOfflineOverlay(<LoginScreen authError={authError} />);
  }

  if (needsOnboarding) {
    return withOfflineOverlay(
      <OnboardingView
        key="organization-onboarding"
        userName={user?.name ?? undefined}
        onComplete={(result, data) => {
          handleCompleteOnboarding("organization", result, data);
        }}
      />
    );
  }

  if (needsPersonalOnboarding) {
    return withOfflineOverlay(
      <OnboardingView
        key="personal-onboarding"
        userName={user?.name ?? undefined}
        organizationName={user?.organizationName ?? undefined}
        isPersonalOnboarding
        onComplete={(result, data) => {
          handleCompleteOnboarding("personal", result, data);
        }}
      />
    );
  }

  if (needsPermissions) {
    return withOfflineOverlay(
      <OnboardingShell
        step="permissions"
        aside={
          <SceneNote
            eyebrow={t("How it listens")}
            className="mt-auto max-w-[360px]"
          >
            <p className="font-display text-[22px] font-light italic leading-snug tracking-[-0.01em]">
              {t("No bot joins your calls.")}
            </p>
            <p className="mt-2 text-small leading-5 text-white/75">
              {t(
                "Collabute listens on your Mac while you record, and you can stop it any time from the menu bar."
              )}
            </p>
          </SceneNote>
        }
      >
        <PermissionsSetupStep
          context={permissionsContext}
          onComplete={async () => {
            setNeedsPermissions(false);
            setPermissionsContext("initial"); // Reset for next time
            await checkSubscriptionRequired();
          }}
        />
      </OnboardingShell>
    );
  }

  // Choose components based on feature flag
  const SidebarComponent = USE_MINIMAL_UI ? SidebarMinimal : Sidebar;
  const HomeComponent = USE_MINIMAL_UI ? HomeViewMinimal : HomeView;
  const MeetingsComponent = USE_MINIMAL_UI ? MeetingsViewMinimal : MeetingsView;

  return (
    <div className="flex flex-col h-screen min-h-0 bg-sidebar text-foreground">
      <ConnectionStatusBanner isOnline={isConnected} />
      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
      />
      <PaywallHost />
      <FeatureIntroHost
        userId={user?.id}
        enabled={!shouldRunProductOnboardingTour}
      />
      <ExternalTaskSyncManager
        enabled={integrationsStatus?.linear?.connected ?? false}
        providerType="LINEAR"
      />
      <ExternalTaskSyncManager
        enabled={integrationsStatus?.jira?.connected ?? false}
        providerType="JIRA"
      />
      <div
        className={cn(
          "flex flex-col min-h-0 flex-1",
          !isMachineOnline && "pointer-events-none select-none"
        )}
        aria-hidden={!isMachineOnline}
      >
        {/* Main content area with sidebar */}
        <div className="flex flex-1 overflow-hidden">
          <SidebarComponent
            isCompact={compactSidebar}
            user={user}
            accounts={accounts}
            onSwitchAccount={handleSwitchAccount}
            onAddAccount={handleAddAccount}
            onLogout={handleSignOutAccount}
            activeView={activeView}
            activeSettingsTab={settingsTab}
            onViewChange={handleViewChange}
            onSettingsClick={handleSidebarSettingsClick}
            onInviteClick={handleInviteClick}
            activeHomeSessionId={activeHomeSessionId}
            onNewChat={handleNewChat}
            onOpenHomeChatSession={handleOpenHomeChatSession}
            onHomeChatSessionDeleted={handleHomeChatSessionDeleted}
            onOpenMeetingChat={handleOpenMeetingChat}
            onCreateFolder={handleCreateFolderClick}
            onSelectFolder={handleSelectFolder}
            onEditFolder={handleEditFolder}
            onDeleteFolder={handleDeleteFolder}
            selectedFolderId={selectedFolder?.id}
            searchQuery={globalSearchQuery}
            onSearchChange={handleSidebarSearchChange}
            onSelectMeeting={handleViewMeeting}
            onViewAllResults={handleViewAllMeetings}
            recording={recording}
            onStartRecording={
              !recording || recording.status === "idle"
                ? startRecordingIntent
                : undefined
            }
            onStopRecording={stopRecordingIntent}
            onPauseRecording={pauseRecordingIntent}
            onResumeRecording={resumeRecordingIntent}
            onOpenCurrentMeeting={handleOpenCurrentMeetingClick}
            permissions={permissions}
            onOpenPermissionsSetup={handleOpenPermissionsSetup}
            onCreateFirstTaskWithAI={handleStartFirstTaskOnboarding}
            showOnboardingChecklist={showOnboardingChecklist}
            onOnboardingChecklistComplete={handleOnboardingChecklistComplete}
          />

          <div className="flex min-w-0 flex-1 min-h-0 flex-col overflow-hidden">
            <MainContentHeader
              recording={recording}
              onStopRecording={stopRecordingIntent}
              pageTitle={pageHeader.title}
              pageIcon={pageHeader.icon}
              onBack={pageHeader.onBack}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              actions={
                activeView === "home" && !selectedFolder ? (
                  <BrowserToggleButton />
                ) : undefined
              }
            />
            {recordingError ? (
              <div className="border-b border-border bg-background px-3 py-2">
                <InlineNotice tone="error">
                  <div className="flex items-start justify-between gap-3">
                    <span>{recordingError}</span>
                    <button
                      type="button"
                      onClick={() => setRecordingError(null)}
                      className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline"
                    >
                      {t("Dismiss")}
                    </button>
                  </div>
                </InlineNotice>
              </div>
            ) : null}
            <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-ss-[var(--radius)] bg-background p-2">
              {activeView === "settings" ? (
                <Suspense
                  fallback={
                    <LoadingFallback message={t("Opening settings…")} />
                  }
                >
                  <SettingsView
                    user={user}
                    initialTab={settingsTab}
                    onTabChange={(tab) => setSettingsTab(tab)}
                  />
                </Suspense>
              ) : selectedFolder ? (
                selectedMeetingId ? (
                  <Suspense
                    fallback={
                      <LiveMeetingSuspenseFallback
                        title={
                          isLiveRecordingForMeeting(
                            recording,
                            selectedMeetingId
                          )
                            ? recording?.meetingName
                            : null
                        }
                        isLive={isLiveRecordingForMeeting(
                          recording,
                          selectedMeetingId
                        )}
                      />
                    }
                  >
                    <MeetingDetail
                      meetingId={selectedMeetingId}
                      onDeleted={handleMeetingDeleted}
                      upcomingContext={upcomingMeetingContext}
                      transcriptFocus={pendingTranscriptFocus}
                      onTranscriptFocusConsumed={handleTranscriptFocusConsumed}
                      openChat={pendingMeetingChatOpen}
                      onOpenChatConsumed={handleMeetingChatOpenConsumed}
                      onViewMeeting={handleViewMeeting}
                      isLiveRecording={isLiveRecordingForMeeting(
                        recording,
                        selectedMeetingId
                      )}
                      userName={user?.name}
                      recording={recording}
                      onStartRecording={startRecordingIntent}
                      onStopRecording={stopRecordingIntent}
                      onConnectIntegration={() => {
                        setSettingsTab("integrations");
                        setActiveView("settings");
                      }}
                      shareReadyPayload={
                        sharePayload?.meetingId === selectedMeetingId
                          ? sharePayload
                          : null
                      }
                      onViewTask={handleViewTask}
                    />
                  </Suspense>
                ) : (
                  <FolderDetailView
                    folder={selectedFolder}
                    onSelectMeeting={handleSelectMeetingFromFolder}
                  />
                )
              ) : (
                <>
                  <DocumentCitationPreview />
                  {activeView === "documents" && user && (
                    <DocumentsView
                      userId={user.id}
                      onAsk={async (documents) => {
                        await handleNewChat();
                        selectDocuments(documents);
                      }}
                    />
                  )}
                  {activeView === "home" && (
                    <HomeComponent
                      user={user}
                      recording={recording}
                      messages={messages}
                      isLoading={isChatLoading}
                      onSendMessage={handleSendMessage}
                      onStopGenerating={stopGenerating}
                      messageQueue={homeMessageQueue}
                      onConfirmAction={confirmAction}
                      onSubmitSelection={submitSelection}
                      onStartRecording={startRecordingIntent}
                      onStopRecording={stopRecordingIntent}
                      lastCompletedMeeting={lastCompletedMeeting}
                      onViewMeeting={handleViewMeeting}
                      onViewSchedule={(scheduleId) =>
                        selectSchedule(scheduleId, {
                          activateSchedules: true,
                        })
                      }
                      onViewTask={handleViewTask}
                      onViewProjectTasks={handleViewProjectTasks}
                      onViewUpcomingMeeting={handleViewUpcomingMeeting}
                      onOpenSettings={() => setActiveView("settings")}
                      onConnectIntegration={() => {
                        setSettingsTab("integrations");
                        setActiveView("settings");
                      }}
                      onOpenMcpSettings={() => {
                        setSettingsTab("mcp");
                        setActiveView("settings");
                      }}
                      prefillMessage={homeInputPrefill ?? undefined}
                      prefillNonce={homeInputPrefillNonce}
                      onPrefillApplied={handleHomeInputPrefillApplied}
                      draftKey={activeHomeSessionId ?? "new"}
                    />
                  )}
                  {activeView === "meetings" &&
                    (selectedMeetingId ? (
                      <Suspense
                        fallback={
                          <LiveMeetingSuspenseFallback
                            title={
                              isLiveRecordingForMeeting(
                                recording,
                                selectedMeetingId
                              )
                                ? recording?.meetingName
                                : null
                            }
                            isLive={isLiveRecordingForMeeting(
                              recording,
                              selectedMeetingId
                            )}
                          />
                        }
                      >
                        <MeetingDetail
                          meetingId={selectedMeetingId}
                          onDeleted={handleMeetingDeleted}
                          upcomingContext={upcomingMeetingContext}
                          transcriptFocus={pendingTranscriptFocus}
                          onTranscriptFocusConsumed={
                            handleTranscriptFocusConsumed
                          }
                          openChat={pendingMeetingChatOpen}
                          onOpenChatConsumed={handleMeetingChatOpenConsumed}
                          onViewMeeting={handleViewMeeting}
                          isLiveRecording={isLiveRecordingForMeeting(
                            recording,
                            selectedMeetingId
                          )}
                          userName={user?.name}
                          recording={recording}
                          onStartRecording={startRecordingIntent}
                          onStopRecording={stopRecordingIntent}
                          onConnectIntegration={() => {
                            setSettingsTab("integrations");
                            setActiveView("settings");
                          }}
                          shareReadyPayload={
                            sharePayload?.meetingId === selectedMeetingId
                              ? sharePayload
                              : null
                          }
                          onViewTask={handleViewTask}
                        />
                      </Suspense>
                    ) : (
                      <Suspense
                        fallback={
                          <LoadingFallback
                            message={t("Loading your meetings…")}
                          />
                        }
                      >
                        <MeetingsComponent
                          onSelectMeeting={handleSelectMeeting}
                          searchQuery={deferredSearchQuery}
                        />
                      </Suspense>
                    ))}
                  {activeView === "tasks" && (
                    <Suspense
                      fallback={
                        <LoadingFallback message={t("Loading your tasks…")} />
                      }
                    >
                      {selectedTaskId ? (
                        <TaskDetail
                          taskId={selectedTaskId}
                          onOpenSettings={() => {
                            setSettingsTab("integrations");
                            setActiveView("settings");
                          }}
                          onBackToTasks={() => setSelectedTaskId(null)}
                          onViewProjectTasks={handleViewProjectTasks}
                          onRedirectToHomeChat={handleRedirectToHomeChat}
                          recording={recording}
                          onStartRecording={startRecordingIntent}
                          onStopRecording={stopRecordingIntent}
                        />
                      ) : (
                        <TasksView
                          onSettingsClick={(tab) => {
                            if (tab) setSettingsTab(tab);
                            setActiveView("settings");
                          }}
                          onSelectTask={(taskId) => setSelectedTaskId(taskId)}
                          onOpenMeetingSource={handleOpenTaskSuggestionSource}
                          projectFilterId={tasksProjectFilterId}
                          onClearProjectFilter={() =>
                            setTasksProjectFilterId(null)
                          }
                          onRedirectToHomeChat={handleRedirectToHomeChat}
                          recording={recording}
                          onStartRecording={startRecordingIntent}
                          onStopRecording={stopRecordingIntent}
                        />
                      )}
                    </Suspense>
                  )}
                  {activeView === "schedules" && (
                    <Suspense
                      fallback={
                        <LoadingFallback
                          message={t("Loading your routines…")}
                        />
                      }
                    >
                      {isCreatingSchedule ? (
                        <ScheduleCreateView
                          onCreated={(scheduleId) => {
                            setIsCreatingSchedule(false);
                            selectSchedule(scheduleId, {
                              activateSchedules: true,
                            });
                          }}
                          onCancel={() => setIsCreatingSchedule(false)}
                        />
                      ) : selectedScheduleId ? (
                        <ScheduleDetail
                          scheduleId={selectedScheduleId}
                          highlightRunId={highlightScheduleRunId}
                          onBack={() => {
                            setSelectedScheduleId(null);
                            setHighlightScheduleRunId(null);
                          }}
                          onDeleted={() => {
                            setSelectedScheduleId(null);
                            setHighlightScheduleRunId(null);
                          }}
                          onOpenMeeting={(meetingId) =>
                            selectMeeting(meetingId, {
                              activateMeetings: true,
                            })
                          }
                          onOpenInbox={() => setActiveView("inbox")}
                          onRedirectToHomeChat={handleRedirectToHomeChat}
                          recording={recording}
                          onStartRecording={startRecordingIntent}
                          onStopRecording={stopRecordingIntent}
                        />
                      ) : (
                        <SchedulesView
                          onSelectSchedule={(scheduleId) =>
                            selectSchedule(scheduleId)
                          }
                          onCreateSchedule={() => {
                            setSelectedScheduleId(null);
                            setHighlightScheduleRunId(null);
                            setIsCreatingSchedule(true);
                          }}
                          onAskInChat={(prompt) => {
                            void handleRedirectToHomeChat(prompt);
                          }}
                          onRedirectToHomeChat={handleRedirectToHomeChat}
                          recording={recording}
                          onStartRecording={startRecordingIntent}
                          onStopRecording={stopRecordingIntent}
                          searchQuery={deferredSearchQuery}
                        />
                      )}
                    </Suspense>
                  )}
                  {activeView === "inbox" && (
                    <Suspense
                      fallback={
                        <LoadingFallback message={t("Loading inbox…")} />
                      }
                    >
                      <InboxView
                        onNotificationAction={(notification) => {
                          const jobChat = resolveJobChatSession(notification);
                          if (jobChat) {
                            void handleOpenHomeChatSession(jobChat);
                            return;
                          }
                          const scheduleLink =
                            resolveScheduleDeepLink(notification);
                          if (scheduleLink) {
                            selectSchedule(scheduleLink.scheduleId, {
                              runId: scheduleLink.runId,
                              activateSchedules: true,
                            });
                            return;
                          }

                          if (
                            notification.sourceType === "MEETING" &&
                            notification.sourceId
                          ) {
                            selectMeeting(notification.sourceId, {
                              activateMeetings: true,
                            });
                          }
                        }}
                      />
                    </Suspense>
                  )}
                  {/* TODO: Re-enable after fixing backend issues
                {activeView === "insights" && (
                  <Suspense
                    fallback={<LoadingFallback message={t("Loading insights…")} />}
                  >
                    <InsightsContainerView />
                  </Suspense>
                )}
                */}
                </>
              )}
            </main>
          </div>
        </div>
      </div>

      <FolderModal
        isOpen={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
      />
      <FolderModal
        isOpen={isEditFolderOpen}
        folder={folderToEdit}
        onClose={() => setIsEditFolderOpen(false)}
        onSaved={handleFolderSaved}
      />
      <DeleteFolderDialog
        folder={folderToDelete}
        open={isDeleteFolderOpen}
        onOpenChange={setIsDeleteFolderOpen}
        onDeleted={handleFolderDeleted}
      />
      {isInviteModalOpen && (
        <Suspense fallback={null}>
          <InviteModal
            isOpen={isInviteModalOpen}
            onClose={() => setIsInviteModalOpen(false)}
          />
        </Suspense>
      )}
      <RecordingConflictDialog
        open={recordingConflict !== null}
        meetingName={recordingConflict?.meetingName}
        elapsedSeconds={recordingConflict?.elapsedSeconds ?? 0}
        notice={recordingConflictNotice}
        onContinueCurrent={handleContinueCurrentRecording}
        onStopAndStartNew={handleStopAndStartNewRecording}
        onOpenChange={(open) => {
          if (!open) {
            setRecordingConflict(null);
            setRecordingConflictNotice(null);
          }
        }}
      />
      <ProductOnboardingTour
        run={shouldRunProductOnboardingTour}
        stepIndex={productOnboardingTourStepIndex}
        completedSteps={productOnboardingTourState?.completedSteps ?? []}
        onStepIndexChange={setProductOnboardingTourStepIndex}
        onNavigateToStep={navigateToProductTourStep}
        onDismiss={dismissProductTour}
      />
      <OfflineOverlay
        isVisible={!isMachineOnline}
        isRetrying={isConnectivityChecking}
        onRetry={retryConnectivity}
      />
    </div>
  );
}
