import { useEffect, useState, useCallback } from "react";
import type {
  PermissionState,
  RecordingState,
  AuthUser,
  Folder,
} from "../shared/types";
import { SettingsPanel } from "./components/settings";
import { Sidebar, HomeView } from "./components/layout";
import { MeetingsView, MeetingDetailView } from "./components/meetings";
import { CreateFolderModal } from "./components/folders";
import { FolderDetailView } from "./components/folder-items/folder-detail-view";
import { useChat } from "./hooks/use-chat";

type ActiveView = "home" | "inbox" | "meetings";

export function App() {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>("home");
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<Folder | null>(null);

  const meetingId = recording?.meetingId ?? null;
  const { sendMessage } = useChat({ meetingId });

  useEffect(() => {
    async function initialize() {
      try {
        const [permState, authUser, authenticated] = await Promise.all([
          window.collabute.permissions.check(),
          window.collabute.auth.getUser(),
          window.collabute.auth.isAuthenticated(),
        ]);
        setPermissions(permState);
        setUser(authUser);
        setIsAuthenticated(authenticated);
      } catch (error) {
        console.error("Failed to initialize:", error);
      } finally {
        setLoading(false);
      }
    }

    initialize();

    const unsubRecording = window.collabute.recording.onStateChanged((state) => {
      setRecording(state);
    });

    const unsubLogin = window.collabute.auth.onLogin(({ user: authUser }) => {
      setUser(authUser);
      setIsAuthenticated(true);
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
    []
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

  const handleBackToMeetingsList = useCallback(() => {
    setSelectedMeetingId(null);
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
    [sendMessage]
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

  return (
    <div className="flex h-screen bg-background text-foreground">
      <Sidebar
        user={user}
        activeView={activeView}
        onViewChange={handleViewChange}
        onSettingsClick={() => setIsSettingsOpen(true)}
        onNewChat={handleNewChat}
        onCreateFolder={() => setIsCreateFolderOpen(true)}
        onSelectFolder={handleSelectFolder}
      />

      <main className="flex-1 flex flex-col overflow-hidden">
        {selectedFolder ? (
          selectedMeetingId ? (
            <MeetingDetailView
              meetingId={selectedMeetingId}
              onBack={() => setSelectedMeetingId(null)}
            />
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
              <HomeView
                user={user}
                recording={recording}
                onSendMessage={handleSendMessage}
                onStartRecording={handleStartRecording}
                onStopRecording={handleStopRecording}
              />
            )}
            {activeView === "inbox" && <InboxView />}
            {activeView === "meetings" &&
              (selectedMeetingId ? (
                <MeetingDetailView
                  meetingId={selectedMeetingId}
                  onBack={handleBackToMeetingsList}
                />
              ) : (
                <MeetingsView onSelectMeeting={handleSelectMeeting} />
              ))}
          </>
        )}
      </main>

      <SettingsPanel
        user={user}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <CreateFolderModal
        isOpen={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
      />
    </div>
  );
}

function InboxView() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center">
        <h2 className="text-xl font-semibold text-foreground">Inbox</h2>
        <p className="text-muted-foreground mt-2">
          Your notifications and messages will appear here.
        </p>
      </div>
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
