import { useEffect, useState, useCallback } from "react";
import type {
  PermissionState,
  RecordingState,
  AuthUser,
} from "../shared/types";
import { ChatInterface } from "./components/chat";

export function App() {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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

    const unsubRecording = window.collabute.recording.onStateChanged(
      (state) => {
        setRecording(state);
      },
    );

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
      // Check and request microphone permission before starting
      const currentPermissions = await window.collabute.permissions.check();

      if (currentPermissions.microphone !== "granted") {
        const micStatus =
          await window.collabute.permissions.request("microphone");
        if (micStatus !== "granted") {
          console.error("Microphone permission denied");
          return;
        }
      }

      // Optionally check screen recording permission for system audio
      if (currentPermissions.screen !== "granted") {
        await window.collabute.permissions.request("screen");
      }

      const result = await window.collabute.recording.start({
        enableStreaming: true,
        captureConfig: microphoneDeviceId ? { microphoneDeviceId } : undefined,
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

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-neutral-950">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-700 border-t-white" />
          <p className="text-sm text-neutral-400">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-white">
      <Header
        recording={recording}
        isAuthenticated={isAuthenticated}
        user={user}
        permissions={permissions}
      />

      <main className="flex flex-1 flex-col overflow-hidden">
        {!isAuthenticated ? (
          <LoginScreen authError={authError} />
        ) : (
          <ChatInterface
            recording={recording}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
          />
        )}
      </main>
    </div>
  );
}

interface HeaderProps {
  recording: RecordingState | null;
  isAuthenticated: boolean;
  user: AuthUser | null;
  permissions: PermissionState | null;
}

function Header({
  recording,
  isAuthenticated,
  user,
  permissions,
}: HeaderProps) {
  const isRecording = recording?.status === "recording";

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <header className="drag-region flex h-12 flex-shrink-0 items-center justify-end border-b border-neutral-800 px-4">
      {/* Left side intentionally empty - macOS traffic lights occupy this space */}

      <div className="no-drag flex items-center gap-4">
        {/* Recording status */}
        {isRecording && recording && (
          <div className="flex items-center gap-2 rounded-full bg-red-500/10 px-3 py-1">
            <div className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            <span className="font-mono text-xs text-red-400">
              {formatTime(recording.elapsedSeconds)}
            </span>
            {recording.meetingName && (
              <span className="max-w-32 truncate text-xs text-neutral-400">
                {recording.meetingName}
              </span>
            )}
          </div>
        )}

        {/* Permission indicators */}
        {isAuthenticated && permissions && (
          <div className="flex items-center gap-2">
            <PermissionDot
              label="Mic"
              granted={permissions.microphone === "granted"}
            />
            <PermissionDot
              label="Screen"
              granted={permissions.screen === "granted"}
            />
          </div>
        )}

        {/* User info */}
        {isAuthenticated && user && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">{user.email}</span>
            <button
              onClick={() => window.collabute.auth.logout()}
              className="text-xs text-neutral-500 hover:text-neutral-300"
            >
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

function PermissionDot({
  label,
  granted,
}: {
  label: string;
  granted: boolean;
}) {
  return (
    <div
      className="flex items-center gap-1"
      title={`${label}: ${granted ? "Granted" : "Not granted"}`}
    >
      <div
        className={`h-1.5 w-1.5 rounded-full ${granted ? "bg-green-500" : "bg-amber-500"}`}
      />
      <span className="text-xs text-neutral-500">{label}</span>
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
    <div className="flex flex-1 flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <div className="h-16 w-16 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500" />
        <h1 className="text-2xl font-semibold">Welcome to Collabute</h1>
        <p className="text-neutral-400">Sign in to start recording meetings</p>
      </div>

      {authError && (
        <div className="rounded-lg bg-red-900/30 px-4 py-2 text-sm text-red-400">
          {authError}
        </div>
      )}

      <button
        onClick={handleLogin}
        disabled={isLoggingIn}
        className="flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-sm font-medium transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoggingIn ? (
          <>
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            Opening browser...
          </>
        ) : (
          "Sign in with WorkOS"
        )}
      </button>

      <p className="text-xs text-neutral-500">
        Your browser will open to complete authentication
      </p>
    </div>
  );
}
