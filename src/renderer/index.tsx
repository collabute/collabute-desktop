import { Component, StrictMode, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { createRoot } from "react-dom/client";
import { RecordingPillOverlay } from "@renderer/features/recording/components/recording-pill-overlay";
import { MeetingDetectedOverlay } from "@renderer/features/recording/components/meeting-detected-overlay";
import { MeetingEndedOverlay } from "@renderer/features/recording/components/meeting-ended-overlay";
import { DictationOverlay } from "@renderer/features/dictation/components/dictation-overlay";
import {
  initPostHog,
  isAbortError,
  shutdownPostHog,
} from "@renderer/lib/posthog";
import { trackEvent, trackFatalError } from "@renderer/lib/analytics/tracker";
import { APP_EVENTS } from "@renderer/lib/analytics/events";
import {
  applyInitialTheme,
  ThemeProvider,
} from "@renderer/lib/theme/theme-provider";
import {
  applyInitialLanguage,
  syncLanguageWithMain,
  t,
} from "@renderer/lib/i18n";
import { getRendererPlatform } from "@renderer/lib/platform";
import "streamdown/styles.css";
import "./fonts";
import "./index.css";

const overlayMode = new URLSearchParams(window.location.search).get("overlay");
const isOverlayMode =
  overlayMode === "recording-pill" ||
  overlayMode === "meeting-detected" ||
  overlayMode === "meeting-ended" ||
  overlayMode === "dictation" ||
  overlayMode === "year-in-review-poster";
const isRecordingPillOverlay = overlayMode === "recording-pill";
const isMeetingDetectedOverlay = overlayMode === "meeting-detected";
const isMeetingEndedOverlay = overlayMode === "meeting-ended";
const isDictationOverlay = overlayMode === "dictation";
const isYearInReviewPoster = overlayMode === "year-in-review-poster";

if (isOverlayMode) {
  document.getElementById("boot-composer")?.remove();
}

document.documentElement.style.background = "transparent";
// Platform-specific chrome in CSS, e.g. native overlay scrollbars on macOS.
document.documentElement.dataset.platform = getRendererPlatform();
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
            background: "var(--background, #1c1b19)",
            color: "var(--foreground, #eeeae3)",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <h1 style={{ fontSize: "1.125rem", fontWeight: 600, margin: 0 }}>
            {t("Something went wrong")}
          </h1>
          <p
            style={{
              maxWidth: "28rem",
              textAlign: "center",
              fontSize: "0.875rem",
              color: "var(--muted-foreground, #b3aba0)",
              margin: 0,
            }}
            dir="auto"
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
              background: "var(--muted, #322e29)",
              color: "var(--foreground, #eeeae3)",
              border: "1px solid var(--border, #403b34)",
              borderRadius: "0.5rem",
              cursor: "pointer",
            }}
          >
            {t("Reload app")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function RethrowError({ error }: { error: Error }): never {
  throw error;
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
  // Ignore benign aborted-request rejections (AbortController) — not crashes.
  if (isAbortError(event.reason)) {
    return;
  }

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
applyInitialLanguage();
if (!isOverlayMode) {
  void syncLanguageWithMain();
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

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root element not found");
}

const root = createRoot(container);

if (isRecordingPillOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <RecordingPillOverlay />
          </ThemeProvider>
        </MotionConfig>
      </RootErrorBoundary>
    </StrictMode>
  );
} else if (isMeetingDetectedOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <MeetingDetectedOverlay />
          </ThemeProvider>
        </MotionConfig>
      </RootErrorBoundary>
    </StrictMode>
  );
} else if (isMeetingEndedOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <MeetingEndedOverlay />
          </ThemeProvider>
        </MotionConfig>
      </RootErrorBoundary>
    </StrictMode>
  );
} else if (isYearInReviewPoster) {
  // The offscreen window the main process draws a year-in-review share poster in.
  import("@renderer/features/year-in-review/components/poster-capture")
    .then(({ PosterCapture }) => {
      root.render(
        <StrictMode>
          <RootErrorBoundary>
            <MotionConfig reducedMotion="always">
              <PosterCapture />
            </MotionConfig>
          </RootErrorBoundary>
        </StrictMode>
      );
    })
    .catch((error: unknown) => console.error("[YearInReview] Poster failed to load", error));
} else if (isDictationOverlay) {
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <DictationOverlay />
          </ThemeProvider>
        </MotionConfig>
      </RootErrorBoundary>
    </StrictMode>
  );
} else {
  // The main window loads App in its own chunk, so the overlay windows above
  // never fetch it. The boot composer from index.html stays on screen until
  // App mounts, and the chunk is preloaded from index.html in builds (see
  // mainWindowPreload in vite.renderer.config.ts), so nothing waits on it.
  import("./main-window")
    .then(({ MainWindowRoot }) => {
      root.render(
        <StrictMode>
          <RootErrorBoundary>
            <MainWindowRoot />
          </RootErrorBoundary>
        </StrictMode>
      );
    })
    .catch((error: unknown) => {
      // Show the error screen rather than a blank window. App never mounted,
      // so take down the boot composer from index.html here.
      document.getElementById("boot-composer")?.remove();
      const failure =
        error instanceof Error ? error : new Error(String(error));
      root.render(
        <StrictMode>
          <RootErrorBoundary>
            <RethrowError error={failure} />
          </RootErrorBoundary>
        </StrictMode>
      );
    });
}
