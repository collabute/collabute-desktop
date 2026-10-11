import "./fake-time";
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { HomeViewMinimal } from "../../src/renderer/components/layout/home-view-minimal";
import { Home01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { installIpcMock } from "./mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const state = params.get("state");
document.documentElement.dataset.theme = params.get("theme") === "light" ? "light" : "dark";

const at = (h: number, m = 0, dayOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const person = (name: string) => ({ email: `${name.toLowerCase()}@acme.com`, displayName: name, avatarUrl: null });
const allEvents = [
  { id: "e1", title: "Engineering standup", startTime: at(8, 30), endTime: at(9), meetingUrl: "https://meet.google.com/abc", attendees: ["sara@acme.com", "leo@acme.com"] },
  { id: "e2", title: "Design review: onboarding", startTime: at(9, 30), endTime: at(10, 15), meetingUrl: "https://teams.microsoft.com/x", attendees: [] },
  { id: "e3", title: "Launch sync", startTime: at(11), endTime: at(11, 30), meetingUrl: "https://meet.google.com/xyz", attendees: [], prep: { mode: "report" } },
  { id: "e4", title: "Acme renewal", startTime: at(14, 30), endTime: at(15, 15), meetingUrl: "https://acme.zoom.us/j/1", attendees: [] },
  { id: "e5", title: "1:1 with Sara", startTime: at(16), endTime: at(16, 30), meetingUrl: "https://teams.microsoft.com/y", attendees: [] },
  { id: "e6", title: "Hiring sync", startTime: at(15), endTime: at(15, 45), meetingUrl: "https://meet.google.com/q", attendees: [] },
  { id: "e7", title: "Weekly planning", startTime: at(9, 30, 1), endTime: at(10, 30, 1), meetingUrl: "https://meet.google.com/p", attendees: [] },
];
const events = state === "empty" ? [] : allEvents.filter((e) => new Date(e.endTime).getTime() > Date.now());

const card = (id: string, extra: Record<string, unknown>) => ({
  id, kind: "action", body: "", priority: "normal", confidence: 0.9, sourceTypes: ["memory"], sources: [],
  clickTarget: { targetType: "chat", prompt: "x" }, ...extra,
});
const deck = {
  id: "d1", profile: "founder", profileLabel: "Founder", localDate: "2026-10-07", timezone: "UTC", slot: "morning",
  generatedAt: new Date().toISOString(), freshness: "fresh",
  featuredCard: card("c1", { kind: "decision", priority: "high", sourceTypes: ["meeting"], title: "Sara and Leo left Standup with two versions of the redirect plan", body: "Sara: after login. Leo: after the session is set.", cta: { label: "Settle it", targetType: "chat", prompt: "x" } }),
  cards: [
    card("c2", { sourceTypes: ["linear"], title: "COL-184 is waiting on your review", body: "Let signed-in users through · PR #212 opened by Cursor", cta: { label: "Review", targetType: "task", targetId: "t1" } }),
    card("c3", { sourceTypes: ["slack"], title: "Maya asked in #launch whether pricing ships Thursday", body: "You said Thursday in Launch sync. A reply is drafted.", cta: { label: "Send reply", targetType: "chat", prompt: "x" } }),
    card("c5", { kind: "meeting_prep", sourceTypes: ["calendar"], title: "Prep for Acme renewal", body: "Dana raised SSO last time. Renewal closes in three weeks.", cta: { label: "Prep me", targetType: "calendar", targetId: "e4" } }),
  ],
  projectTaskCards: [
    card("c4", { kind: "project_task", sourceTypes: ["linear"], title: "Onboarding revamp", body: "3 overdue · 2 unassigned", cta: { label: "View project", targetType: "task", targetId: "p1" }, richContent: { projectTask: { projectId: "p1", projectName: "Onboarding revamp", provider: "linear", health: "at_risk", sprintStatus: "", overdueCount: 3, openTaskCount: 12, noDueCount: 1, unassignedCount: 2 } } }),
  ],
};

installIpcMock({
  calendar: { getEvents: async () => events },
  proactiveDeck: {
    get: async () =>
      state === "loading" ? new Promise(() => {}) : state === "empty" ? null : deck,
  },
});

const user = { id: "u1", email: "behrooz@collabute.com", name: "Behrooz Evans", organizationId: "o1", organizationName: "Collabute", briefingProfile: "founder" };
const lastCompletedMeeting = state === "empty" ? null : { id: "m9", title: "Weekly product review", status: "TRANSCRIPT_READY", actualStart: at(7, 30), actualEnd: at(8, 10), participantCount: 6, hasTranscription: true };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Preview() {
  return (
    <div className="flex h-screen w-full bg-background">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 overflow-hidden">
          <SidebarMinimal user={user as never} activeView={"home" as never} onViewChange={noop} onSettingsClick={noop} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <MainContentHeader pageTitle="Home" pageIcon={<HugeiconsIcon icon={Home01Icon} size={16} />} onOpenShortcuts={noop} />
            <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
              <HomeViewMinimal
                user={user as never}
                recording={null}
                messages={[]}
                isLoading={false}
                onSendMessage={noop}
                onStopGenerating={noop}
                onStartRecording={async () => false}
                onStopRecording={noop}
                lastCompletedMeeting={lastCompletedMeeting as never}
                onViewMeeting={noop}
              />
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}><Preview /></QueryClientProvider>
);
