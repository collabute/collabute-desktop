import React, { type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import { installIpcMock } from "../home-redesign/mock-ipc";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { RecordingPillOverlay } from "../../src/renderer/features/recording/components/recording-pill-overlay";
import { DictationOverlay } from "../../src/renderer/features/dictation/components/dictation-overlay";
import { MeetingDetectedOverlay } from "../../src/renderer/features/recording/components/meeting-detected-overlay";
import { MeetingEndedOverlay } from "../../src/renderer/features/recording/components/meeting-ended-overlay";
import { RecordingConflictDialog } from "../../src/renderer/features/recording/components/recording-conflict-dialog";
import { FeatureIntroModal } from "../../src/renderer/features/feature-intro/components/feature-intro-modal";
import { FEATURE_INTROS } from "../../src/renderer/features/feature-intro/catalog/intros";
import desktop from "../../src/renderer/assets/home/home-evening.webp";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

// ?view=pill (&edge=top|left|right)|pill-left|pill-paused|pill-cue|dictation|dictation-saved|prompts|conflict|intro
// &theme=light  &bounds=1 (outline each overlay window)  &transcript=…
const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "light" ? "light" : "dark";
localStorage.setItem("collabute.theme", theme);
document.documentElement.dataset.theme = theme;
const view = params.get("view") ?? "pill";
const showBounds = params.get("bounds") === "1";

const recording = {
  status: view === "pill-paused" ? "paused" : "recording",
  meetingId: "m1",
  meetingName: "Standup",
  startTime: Date.now() - 1663_000,
  elapsedSeconds: 1663,
  isPaused: view === "pill-paused",
  audioLevel: 0.4,
  mode: "STANDARD",
  modeConfidence: 1,
  lastMicSpeechAt: null,
  lastSystemSpeechAt: null,
  scheduledStart: null,
  scheduledEnd: null,
  twoAttendeeSpeakerAttribution: false,
};
const edge = params.get("edge") ?? (view === "pill-left" ? "left" : "bottom");
const cue =
  view === "pill-cue"
    ? {
        id: "c1",
        kind: "coach",
        title: "Review COL-184 before Thursday",
        quote: "Behrooz, can you look at the redirect PR today?",
        verb: null,
        action: null,
        holdsUntilAction: true,
      }
    : null;

/** A transparent overlay window: sized like main sizes it, outlined on request. */
function OverlayWindow({
  id,
  style,
  children,
}: {
  id: string;
  style: React.CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      style={{
        position: "absolute",
        outline: showBounds ? "1px dashed rgb(255 255 255 / 0.7)" : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

let dictationHandler: ((command: unknown) => void) | null = null;

installIpcMock({
  recording: {
    getState: async () => recording,
    onStateChanged: () => () => {},
  },
  liveCues: {
    getState: async () => ({
      cue,
      canRequestCatchUp: true,
      feedback: null,
      edge,
    }),
    onChanged: () => () => {},
  },
  ui: {
    setRecordingPillBounds: async ({
      width,
      height,
    }: {
      width: number;
      height: number;
    }) => {
      const el = document.getElementById("pill-window");
      if (el) {
        el.style.width = `${width}px`;
        el.style.height = `${height}px`;
      }
    },
  },
  dictation: {
    onCommand: (handler: (command: unknown) => void) => {
      dictationHandler = handler;
      return () => {};
    },
    ready: async () => {
      dictationHandler?.(
        view === "dictation-saved"
          ? { type: "notice", message: "Saved to memory" }
          : { type: "start", finishHint: "Tap ⌘ once to finish" }
      );
    },
  },
  meetingPrompt: {
    onShow: (cb: (payload: unknown) => void) => {
      setTimeout(() =>
        cb({
          eventId: "e1",
          title: "Engineering standup",
          meetingUrl: "https://meet.google.com/abc",
          sourceLabel: "Google Meet · Engineering standup",
          sourceApp: "Google Meet · Engineering standup",
          detectedAt: new Date().toISOString(),
        })
      );
      return () => {};
    },
    onHide: () => () => {},
  },
  meetingEndPrompt: {
    onShow: (cb: (payload: unknown) => void) => {
      setTimeout(() =>
        cb({
          detectionId: "d1",
          title: "Engineering standup",
          meetingUrl: null,
          sourceApp: "Google Meet",
          reason: "left_signal",
          endsAt: new Date(Date.now() + 9_000).toISOString(),
        })
      );
      return () => {};
    },
    onHide: () => () => {},
  },
});

function Desktop({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundImage: `url(${desktop})`,
        backgroundSize: "cover",
        backgroundPosition: "50% 70%",
      }}
    >
      {children}
    </div>
  );
}

function Preview() {
  if (view.startsWith("pill")) {
    const size = { width: 20, height: 20 };
    const style: React.CSSProperties =
      edge === "left"
        ? { left: 10, top: "50%", transform: "translateY(-50%)", ...size }
        : edge === "right"
          ? { right: 10, top: "50%", transform: "translateY(-50%)", ...size }
          : edge === "top"
            ? { top: 10, left: "50%", transform: "translateX(-50%)", ...size }
            : {
                bottom: 10,
                left: "50%",
                transform: "translateX(-50%)",
                ...size,
              };
    return (
      <Desktop>
        <OverlayWindow id="pill-window" style={style}>
          <RecordingPillOverlay />
        </OverlayWindow>
      </Desktop>
    );
  }
  if (view.startsWith("dictation")) {
    return (
      <Desktop>
        <OverlayWindow
          id="dictation-window"
          style={{
            bottom: 8,
            left: "50%",
            transform: "translateX(-50%)",
            width: 460,
            height: 200,
          }}
        >
          <DictationOverlay />
        </OverlayWindow>
      </Desktop>
    );
  }
  if (view === "prompts") {
    return (
      <Desktop>
        <OverlayWindow
          id="detected-window"
          style={{ top: 14, right: 16, width: 400, height: 64 }}
        >
          <MeetingDetectedOverlay />
        </OverlayWindow>
        <OverlayWindow
          id="ended-window"
          style={{ top: 96, right: 16, width: 400, height: 64 }}
        >
          <MeetingEndedOverlay />
        </OverlayWindow>
      </Desktop>
    );
  }
  if (view === "conflict") {
    return (
      <div className="fixed inset-0 bg-background">
        <RecordingConflictDialog
          open
          meetingName="Engineering standup"
          elapsedSeconds={1663}
          onContinueCurrent={() => {}}
          onStopAndStartNew={() => {}}
          onOpenChange={() => {}}
        />
      </div>
    );
  }
  return (
    <div className="fixed inset-0 bg-background">
      <FeatureIntroModal
        intro={FEATURE_INTROS[FEATURE_INTROS.length - 1]}
        onDismiss={() => {}}
        onComplete={() => {}}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <ThemeProvider>
      <Preview />
    </ThemeProvider>
  </MotionConfig>
);
