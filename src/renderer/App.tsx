import { useEffect, useState, useCallback, useRef } from "react";
import type {
  PermissionState,
  RecordingState,
  AuthUser,
  Folder,
} from "../shared/types";
import type { RecentMeetingData } from "./components/chat/recent-meeting-card";
import { SettingsView } from "./components/settings";
import {
  Sidebar,
  SidebarMinimal,
  HomeView,
  HomeViewMinimal,
  TopBar,
} from "./components/layout";
import {
  MeetingsView,
  MeetingsViewMinimal,
  MeetingDetailView,
  MeetingDetailMinimal,
} from "./components/meetings";
import { TasksView } from "./components/tasks";
import { CreateFolderModal } from "./components/folders";
import { FolderDetailView } from "./components/folder-items/folder-detail-view";
import { OnboardingView } from "./components/onboarding";
import { PersonalOnboardingView } from "./components/onboarding/personal-onboarding-view";
import { InviteModal } from "./components/settings/invite-modal";
import { MeetingShareModal } from "./components/meetings/meeting-share-modal";
import { useChat, useMeetingInvalidation } from "./hooks";
import type { MeetingShareReadyPayload } from "../shared/types";

// Feature flag for new minimal UI
const USE_MINIMAL_UI = true;

type ActiveView = "home" | "meetings" | "tasks" | "settings";

export function App() {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>("home");
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(
    null,
  );
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [needsPersonalOnboarding, setNeedsPersonalOnboarding] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<Folder | null>(null);
  const [lastCompletedMeeting, setLastCompletedMeeting] =
    useState<RecentMeetingData | null>(null);
  const [chatMeetingId, setChatMeetingId] = useState<string | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [sharePayload, setSharePayload] =
    useState<MeetingShareReadyPayload | null>(null);
  const prevRecordingStatus = useRef<string | null>(null);

  // Use chatMeetingId if set (for "Ask AI" on recent meeting), otherwise use active recording
  const meetingId = chatMeetingId ?? recording?.meetingId ?? null;
  const {
    messages,
    isLoading: isChatLoading,
    sendMessage,
    clearMessages,
  } = useChat({ meetingId });

  // Keep meeting cache in sync with recording/transcript events
  useMeetingInvalidation();

  useEffect(() => {
    async function initialize() {
      try {
        const [permState, authenticated] = await Promise.all([
          window.collabute.permissions.check(),
          window.collabute.auth.isAuthenticated(),
        ]);
        setPermissions(permState);

        if (authenticated) {
          // Validate session to get fresh user data (including needsOnboarding)
          await window.collabute.auth.validateSession();
          const freshUser = await window.collabute.auth.getUser();
          setUser(freshUser);
          setIsAuthenticated(true);
          setNeedsOnboarding(freshUser?.needsOnboarding ?? false);
          setNeedsPersonalOnboarding(
            freshUser?.needsPersonalOnboarding ?? false,
          );
        } else {
          setIsAuthenticated(false);
        }
      } catch (error) {
        console.error("Failed to initialize:", error);
      } finally {
        setLoading(false);
      }
    }

    initialize();

    // Store the last meeting ID when recording to track it after stop
    let lastRecordingMeetingId: string | null = null;

    const unsubRecording = window.collabute.recording.onStateChanged(
      async (state) => {
        const previousStatus = prevRecordingStatus.current;
        prevRecordingStatus.current = state.status;

        // Track the meeting ID while recording
        if (state.status === "recording" && state.meetingId) {
          lastRecordingMeetingId = state.meetingId;
        }

        setRecording(state);

        // When recording stops (transitions from 'recording' or 'stopping' to 'idle'), fetch meeting details
        if (
          (previousStatus === "recording" || previousStatus === "stopping") &&
          state.status === "idle" &&
          lastRecordingMeetingId
        ) {
          const meetingIdToFetch = lastRecordingMeetingId;
          lastRecordingMeetingId = null;

          // Fetch details in background for RecentMeetingCard
          try {
            console.log(
              "[App] Recording stopped, fetching meeting details:",
              meetingIdToFetch,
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

            setLastCompletedMeeting(recentMeeting);
            console.log("[App] Set last completed meeting:", recentMeeting);
          } catch (error) {
            console.error("[App] Failed to fetch meeting details:", error);
          }
        }
      },
    );

    // Listen for transcript completion to update UI
    const unsubTranscriptComplete = window.collabute.transcription.onComplete(
      (completedMeetingId) => {
        console.log(
          "[App] Transcript complete for meeting:",
          completedMeetingId,
        );

        // Update recent meeting card if it matches
        setLastCompletedMeeting((prev) => {
          if (prev?.id === completedMeetingId) {
            return { ...prev, status: "COMPLETED", hasTranscription: true };
          }
          return prev;
        });
      },
    );

    // Listen for post-meeting share ready events
    const unsubShareReady = window.collabute.meetingShare.onShareReady(
      (payload) => {
        console.log("[App] Meeting share ready:", payload.meetingId);
        setSharePayload(payload);
      },
    );

    // Listen for notification clicks to navigate
    const unsubNotificationClick = window.collabute.notifications.onClicked(
      (data) => {
        if (data.type === "transcript-ready" && data.meetingId) {
          setSelectedMeetingId(data.meetingId);
          setActiveView("meetings");
        }
      },
    );

    const unsubLogin = window.collabute.auth.onLogin(({ user: authUser }) => {
      setUser(authUser);
      setIsAuthenticated(true);
      setNeedsOnboarding(authUser?.needsOnboarding ?? false);
      setNeedsPersonalOnboarding(authUser?.needsPersonalOnboarding ?? false);
      setAuthError(null);
    });

    const unsubLogout = window.collabute.auth.onLogout(() => {
      setUser(null);
      setIsAuthenticated(false);
    });

    const unsubAuthError = window.collabute.auth.onError((error) => {
      setAuthError(error.message);
    });

    return () => {
      unsubRecording();
      unsubTranscriptComplete();
      unsubShareReady();
      unsubNotificationClick();
      unsubLogin();
      unsubLogout();
      unsubAuthError();
    };
  }, []);

  const handleStartRecording = useCallback(
    async (microphoneDeviceId?: string) => {
      const currentPermissions = await window.collabute.permissions.check();

      if (currentPermissions.microphone !== "granted") {
        const micStatus =
          await window.collabute.permissions.request("microphone");
        if (micStatus !== "granted") {
          console.error("Microphone permission denied");
          return;
        }
      }

      if (currentPermissions.screen !== "granted") {
        await window.collabute.permissions.request("screen");
      }

      const result = await window.collabute.recording.start({
        enableStreaming: true,
        captureConfig: {
          captureSystemAudio: true,
          captureMicrophone: true,
          ...(microphoneDeviceId && { microphoneDeviceId }),
        },
      });

      if (!result.success) {
        console.error("Failed to start recording:", result.error);
      }
    },
    [],
  );

  const handleStopRecording = useCallback(async () => {
    await window.collabute.recording.stop();
  }, []);

  const handleNewChat = useCallback(() => {
    setActiveView("home");
  }, []);

  const handleSelectMeeting = useCallback((id: string) => {
    setSelectedMeetingId(id);
  }, []);

  const handleViewChange = useCallback((view: ActiveView) => {
    setActiveView(view);
    setSelectedFolder(null);
    setSelectedMeetingId(null);
  }, []);

  const handleSendMessage = useCallback(
    (message: string) => {
      sendMessage(message);
    },
    [sendMessage],
  );

  const handleSelectFolder = useCallback((folder: Folder) => {
    setSelectedFolder(folder);
    setSelectedMeetingId(null);
  }, []);

  const handleBackFromFolder = useCallback(() => {
    setSelectedFolder(null);
  }, []);

  const handleSelectMeetingFromFolder = useCallback((meetingId: string) => {
    setSelectedMeetingId(meetingId);
  }, []);

  // Handler for viewing a meeting from chat artifacts or recent meeting card
  const handleViewMeeting = useCallback((id: string) => {
    setSelectedMeetingId(id);
    setActiveView("meetings");
  }, []);

  // Handler for "Ask AI about this meeting" from recent meeting card
  const handleAskAboutMeeting = useCallback(
    (id: string) => {
      setChatMeetingId(id);
      clearMessages(); // Clear previous messages when switching to a new meeting
      sendMessage("Summarize this meeting"); // Pre-fill with a helpful prompt
    },
    [clearMessages, sendMessage],
  );

  // Handler for dismissing the recent meeting card
  const handleDismissLastMeeting = useCallback(() => {
    setLastCompletedMeeting(null);
    setChatMeetingId(null); // Also clear the chat meeting context
  }, []);

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev);
  }, []);

  // Determine if we can go back
  const canGoBack =
    selectedMeetingId !== null ||
    selectedFolder !== null ||
    activeView === "settings";

  const handleGlobalBack = useCallback(() => {
    if (selectedMeetingId) {
      setSelectedMeetingId(null);
    } else if (selectedFolder) {
      setSelectedFolder(null);
    } else if (activeView === "settings") {
      setActiveView("home");
    }
  }, [selectedMeetingId, selectedFolder, activeView]);

  // OS back button support (Cmd+[ and mouse back button)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+[ (Mac) or Ctrl+[ for back navigation
      if ((e.metaKey || e.ctrlKey) && e.key === "[" && canGoBack) {
        e.preventDefault();
        handleGlobalBack();
      }
    };

    const handleMouseBack = (e: MouseEvent) => {
      // Mouse back button (button 3 or 4 depending on browser)
      if ((e.button === 3 || e.button === 4) && canGoBack) {
        e.preventDefault();
        handleGlobalBack();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mouseup", handleMouseBack);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mouseup", handleMouseBack);
    };
  }, [canGoBack, handleGlobalBack]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen authError={authError} />;
  }

  if (needsOnboarding) {
    return (
      <OnboardingView
        userName={user?.name ?? undefined}
        onComplete={() => setNeedsOnboarding(false)}
      />
    );
  }

  if (needsPersonalOnboarding) {
    return (
      <PersonalOnboardingView
        userName={user?.name ?? undefined}
        organizationName={user?.organizationName ?? undefined}
        onComplete={() => setNeedsPersonalOnboarding(false)}
      />
    );
  }

  // Choose components based on feature flag
  const SidebarComponent = USE_MINIMAL_UI ? SidebarMinimal : Sidebar;
  const HomeComponent = USE_MINIMAL_UI ? HomeViewMinimal : HomeView;
  const MeetingsComponent = USE_MINIMAL_UI ? MeetingsViewMinimal : MeetingsView;
  const MeetingDetailComponent = USE_MINIMAL_UI
    ? MeetingDetailMinimal
    : MeetingDetailView;

  return (
    <div className="flex flex-col h-screen bg-background text-neutral-100">
      {/* Global Top Bar */}
      <TopBar
        activeView={activeView}
        canGoBack={canGoBack}
        onBack={handleGlobalBack}
        onToggleSidebar={handleToggleSidebar}
        isSidebarCollapsed={isSidebarCollapsed}
        searchQuery={globalSearchQuery}
        onSearchChange={setGlobalSearchQuery}
        onStartRecording={
          recording?.status !== "recording" ? handleStartRecording : undefined
        }
        onSelectMeeting={handleViewMeeting}
        onViewAllResults={() => setActiveView("meetings")}
      />

      {/* Main content area with sidebar */}
      <div className="flex flex-1 overflow-hidden">
        {!isSidebarCollapsed && (
          <SidebarComponent
            user={user}
            activeView={activeView}
            onViewChange={handleViewChange}
            onSettingsClick={() => setActiveView("settings")}
            onInviteClick={() => setIsInviteModalOpen(true)}
            onNewChat={handleNewChat}
            onCreateFolder={() => setIsCreateFolderOpen(true)}
            onSelectFolder={handleSelectFolder}
            selectedFolderId={selectedFolder?.id}
          />
        )}

        <main className="flex-1 flex flex-col overflow-hidden relative">
          {activeView === "settings" ? (
            <SettingsView user={user} onBack={() => setActiveView("home")} />
          ) : selectedFolder ? (
            selectedMeetingId ? (
              <MeetingDetailComponent meetingId={selectedMeetingId} />
            ) : (
              <FolderDetailView
                folder={selectedFolder}
                onBack={handleBackFromFolder}
                onSelectMeeting={handleSelectMeetingFromFolder}
              />
            )
          ) : (
            <>
              {activeView === "home" && (
                <HomeComponent
                  user={user}
                  recording={recording}
                  messages={messages}
                  isLoading={isChatLoading}
                  onSendMessage={handleSendMessage}
                  onStartRecording={handleStartRecording}
                  onStopRecording={handleStopRecording}
                  lastCompletedMeeting={lastCompletedMeeting}
                  onViewMeeting={handleViewMeeting}
                  onAskAboutMeeting={handleAskAboutMeeting}
                  onDismissLastMeeting={handleDismissLastMeeting}
                  onOpenSettings={() => setActiveView("settings")}
                />
              )}
              {activeView === "meetings" &&
                (selectedMeetingId ? (
                  <MeetingDetailComponent meetingId={selectedMeetingId} />
                ) : (
                  <MeetingsComponent
                    onSelectMeeting={handleSelectMeeting}
                    searchQuery={globalSearchQuery}
                  />
                ))}
              {activeView === "tasks" && <TasksView />}
            </>
          )}
        </main>
      </div>

      <CreateFolderModal
        isOpen={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
      />
      <InviteModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
      />
      <MeetingShareModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
}

function LoginScreen({ authError }: { authError: string | null }) {
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await window.collabute.auth.login();
    } catch (error) {
      console.error("Login failed:", error);
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-6 bg-background">
      <div className="flex flex-col items-center gap-2">
        <div className="h-16 w-16 rounded-full bg-gradient-to-br from-primary to-accent" />
        <h1 className="text-2xl font-semibold text-foreground">
          Welcome to Collabute
        </h1>
        <p className="text-muted-foreground">
          Sign in to start recording meetings
        </p>
      </div>

      {authError && (
        <div className="rounded-lg bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {authError}
        </div>
      )}

      <button
        onClick={handleLogin}
        disabled={isLoggingIn}
        className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoggingIn ? (
          <>
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
            Opening browser...
          </>
        ) : (
          "Sign in with WorkOS"
        )}
      </button>

      <p className="text-xs text-muted-foreground">
        Your browser will open to complete authentication
      </p>
    </div>
  );
}
