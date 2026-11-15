import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Home01Icon } from "@hugeicons/core-free-icons";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { HomeViewMinimal } from "../../src/renderer/components/layout/home-view-minimal";
import { FirstRunTour } from "../../src/renderer/features/onboarding/components/first-run-tour";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { applyInitialLanguage } from "../../src/renderer/lib/i18n";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

/**
 * The real first-run tour (FirstRunTour and its step catalog) over the real
 * SidebarMinimal and Home (FlowHome).
 *
 * ?step=<1-5>&theme=light|dark&lang=en|fa|ar&compact=1
 *
 * body[data-tour-done] holds "finished" once the tour ends.
 */

const params = new URLSearchParams(location.search);
const compact = params.get("compact") === "1";
const targetStep = Math.max(0, Number(params.get("step") ?? "1") - 1);
applyInitialLanguage();

const at = (h: number, m = 0) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
installIpcMock({
  agentJobs: { list: async () => [] },
  voice: { getState: async () => ({ kind: "idle" }) },
  dictation: {
    getShortcut: async () => ({ kind: "modifier", modifier: "control" }),
    getAgentShortcut: async () => ({ kind: "modifier", modifier: "command" }),
  },
  calendar: {
    getEvents: async () => [
      {
        id: "e1",
        title: "Design review",
        startTime: at(23, 0),
        endTime: at(23, 30),
        meetingUrl: "https://meet.google.com/abc",
        attendees: [],
      },
    ],
  },
});

const user = {
  id: "u1",
  email: "behrooz@collabute.com",
  name: "Behrooz Evans",
  organizationId: "o1",
  organizationName: "Collabute",
};
const noop = () => {};
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

let advanced = 0;
function advance() {
  const timer = window.setInterval(() => {
    if (advanced >= targetStep) {
      document.body.dataset.advanced = String(advanced);
      return window.clearInterval(timer);
    }
    const buttons = document.querySelectorAll<HTMLButtonElement>(
      "[role=dialog] button"
    );
    const next = buttons[buttons.length - 1];
    if (!next) return;
    advanced += 1;
    document.body.dataset.advanced = String(advanced);
    next.click();
  }, 700);
}

function Preview() {
  const [run, setRun] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRun(true);
      advance();
    }, 800);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="flex h-screen w-full bg-sidebar text-foreground">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 overflow-hidden">
          <SidebarMinimal
            isCompact={compact}
            user={user as never}
            activeView={"home" as never}
            onViewChange={noop}
            onSettingsClick={noop}
            onTakeTour={noop}
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <MainContentHeader
              pageTitle="Home"
              pageIcon={<HugeiconsIcon icon={Home01Icon} size={16} />}
              onOpenShortcuts={noop}
            />
            <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-ss-[var(--radius)] bg-background p-2">
              <HomeViewMinimal
                user={user as never}
                recording={null}
                messages={[]}
                isLoading={false}
                onSendMessage={noop}
                onStopGenerating={noop}
                onStartRecording={async () => false}
                onStopRecording={noop}
                onViewMeeting={noop}
              />
            </main>
          </div>
        </div>
      </div>
      <FirstRunTour
        run={run}
        replay={false}
        onConnectTools={() => {
          document.body.dataset.connectTools = "1";
        }}
        onFinish={() => {
          document.body.dataset.tourDone = "finished";
          setRun(false);
        }}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <Preview />
      </MotionConfig>
    </ThemeProvider>
  </QueryClientProvider>
);
