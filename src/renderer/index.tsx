import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { Toaster } from "sonner";
import { App } from "./App";
import { RecordingPillOverlay } from "@renderer/features/recording/components/recording-pill-overlay";
import { MeetingDetectedOverlay } from "@renderer/features/recording/components/meeting-detected-overlay";
import { TrayPopoverOverlay } from "@renderer/features/tray/components/tray-popover-overlay";
import { initPostHog, shutdownPostHog } from "@renderer/lib/posthog";
import { trackEvent, trackFatalError } from "@renderer/lib/analytics/tracker";
import { APP_EVENTS } from "@renderer/lib/analytics/events";
import {
  applyInitialTheme,
  ThemeProvider,
  useTheme,
} from "@renderer/lib/theme/theme-provider";
import { NetworkOfflineError } from "@renderer/lib/api";
import { QUERY_CACHE_STORAGE_KEY } from "@renderer/lib/cache-keys";
import "streamdown/styles.css";
import "./index.css";

const overlayMode = new URLSearchParams(window.location.search).get("overlay");
const isOverlayMode =
  overlayMode === "recording-pill" ||
  overlayMode === "meeting-detected" ||
  overlayMode === "tray-popover";
const isRecordingPillOverlay = overlayMode === "recording-pill";
const isMeetingDetectedOverlay = overlayMode === "meeting-detected";
const isTrayPopoverOverlay = overlayMode === "tray-popover";

document.documentElement.style.background = "transparent";
document.body.style.background = "transparent";

// Root error boundary: prevents black screen in packaged app when renderer throws
class RootErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[RootErrorBoundary]", error);
    // Use fatal severity for errors that crash the React tree
    trackFatalError(error, {
      component: "RootErrorBoundary",
      action: "componentDidCatch",
    });
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1rem",
            padding: "2rem",
            background: "#1a1a1a",
            color: "#e7e7e7",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <h1 style={{ fontSize: "1.125rem", fontWeight: 600, margin: 0 }}>
            Something went wrong
          </h1>
          <p
            style={{
              maxWidth: "28rem",
              textAlign: "center",
              fontSize: "0.875rem",
              color: "#a8a8a8",
              margin: 0,
            }}
          >
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "0.5rem 1rem",
              fontSize: "0.875rem",
              fontWeight: 500,
              background: "#262626",
              color: "#e7e7e7",
              border: "1px solid #333333",
              borderRadius: "0.5rem",
              cursor: "pointer",
            }}
          >
            Reload app
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Global error handler - captures unhandled errors with fatal severity
window.addEventListener("error", (event) => {
  trackFatalError(event.error || new Error(event.message), {
    component: "global",
    action: "unhandled_error",
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
});

// Unhandled promise rejections - also fatal since they indicate unhandled async errors
window.addEventListener("unhandledrejection", (event) => {
  trackFatalError(
    event.reason instanceof Error
      ? event.reason
      : new Error(String(event.reason)),
    {
      component: "global",
      action: "unhandled_promise_rejection",
    }
  );
});

// Flush pending PostHog events before the renderer unloads
window.addEventListener("beforeunload", () => {
  shutdownPostHog();
});

// Bootstrap: never throw so packaged app always mounts React (avoids black screen)
if (!isOverlayMode) {
  try {
    initPostHog();
  } catch (e) {
    console.warn("[bootstrap] PostHog init failed:", e);
  }
}
try {
  applyInitialTheme();
} catch (e) {
  console.warn("[bootstrap] Theme init failed:", e);
}
if (!isOverlayMode) {
  try {
    trackEvent(APP_EVENTS.LAUNCHED, {
      launchType: "normal",
      timestamp: Date.now(),
    });
  } catch (e) {
    console.warn("[bootstrap] Launch track failed:", e);
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minute
      gcTime: 1000 * 60 * 60 * 24, // 24 hours — required for cache persistence
      networkMode: "online",
      retry: (failureCount, error) => {
        if (error instanceof NetworkOfflineError) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

// Persist React Query cache to localStorage so app restarts are instant
const persister = createSyncStoragePersister({
  storage: localStorage,
  key: QUERY_CACHE_STORAGE_KEY,
});

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root element not found");
}

const root = createRoot(container);

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      position="bottom-right"
      theme={resolvedTheme}
      richColors
      closeButton
    />
  );
}

if (isRecordingPillOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <ThemeProvider>
          <RecordingPillOverlay />
        </ThemeProvider>
      </RootErrorBoundary>
    </StrictMode>
  );
} else if (isMeetingDetectedOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <ThemeProvider>
          <MeetingDetectedOverlay />
        </ThemeProvider>
      </RootErrorBoundary>
    </StrictMode>
  );
} else if (isTrayPopoverOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
          <TrayPopoverOverlay />
      </RootErrorBoundary>
    </StrictMode>
  );
} else {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister,
            maxAge: 1000 * 60 * 60 * 12, // 12 hours
            dehydrateOptions: {
              shouldDehydrateQuery: (query) =>
                // Only persist successful queries with positive gcTime
                query.state.status === "success" && query.gcTime > 0,
            },
          }}
        >
          <ThemeProvider>
            <App />
            <ThemedToaster />
          </ThemeProvider>
        </PersistQueryClientProvider>
      </RootErrorBoundary>
    </StrictMode>
  );
}
