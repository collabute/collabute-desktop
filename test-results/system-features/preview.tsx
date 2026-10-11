import "./fake-date";
import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Home01Icon } from "@hugeicons/core-free-icons";
import type { SettingsTabId } from "../../src/shared/types";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { HomeViewMinimal } from "../../src/renderer/components/layout/home-view-minimal";
import { SearchDropdown } from "../../src/renderer/components/layout/search-dropdown";
import { EmptyState } from "../../src/renderer/components/ui/empty-state";
import { MeetingsView } from "../../src/renderer/features/meetings/components/meetings-view";
import { ScheduleRunHistory } from "../../src/renderer/features/schedules/components/schedule-run-history";
import { SettingsView } from "../../src/renderer/features/settings/components/settings-view";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { installIpcMock } from "../home-redesign/mock-ipc";
import { settingsMocks } from "../settings-redesign/mocks";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "home";
const state = params.get("state");
const theme = params.get("theme") === "light" ? "light" : "dark";
localStorage.setItem("collabute.theme", theme);
document.documentElement.dataset.theme = theme;
localStorage.removeItem("collabute.weeklyReceipt.dismissedWeek");
if (params.get("receipt") === "preview") localStorage.setItem("collabute.weeklyReceipt.preview", "1");
else localStorage.removeItem("collabute.weeklyReceipt.preview");

// "now" is pinned by fake-date; build this week's data around it.
const now = new Date();
const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
const day = (offset: number, h: number, m = 0) => {
  const d = new Date(monday);
  d.setDate(d.getDate() + offset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const meeting = (id: string, title: string, start: string, end: string) => ({
  id, title, source: "desktop", status: "COMPLETED", scheduledStart: start, actualStart: start, actualEnd: end,
  createdAt: start, participantCount: 4, taskCount: 1, hasTranscription: true, mode: "personal", viewerAccess: {},
});
const weekMeetings = state === "empty" ? [] : [
  meeting("m1", "Engineering standup", day(0, 9), day(0, 9, 25)),
  meeting("m2", "Launch sync", day(0, 11), day(0, 11, 50)),
  meeting("m3", "Design review: onboarding", day(1, 14), day(1, 15, 10)),
  meeting("m4", "Acme renewal", day(2, 15, 30), day(2, 16, 15)),
  meeting("m5", "1:1 with Sara", day(3, 16), day(3, 16, 30)),
  meeting("m6", "Weekly product review", day(4, 10), day(4, 11, 5)),
];
const origin = (kind: string, id: string) => ({ kind, sourceId: id, title: id, quote: null, speaker: null, segmentId: null, startTime: null });
const ticket = (taskId: string, at: string) => ({ type: "ticket", at, taskId, provider: "LINEAR", key: taskId, title: taskId, url: null, status: "Todo", assignee: null });
const message = (target: string, at: string, channel = "slack") => ({ type: "message", at, channel, target, url: null });
const trails: Record<string, unknown> = {
  m2: { meetingId: "m2", decisionsAvailable: true, generatedAt: day(0, 12), meetingSteps: [message("#launch", day(0, 12))], threads: [
    { id: "d1", origin: origin("decision", "d1"), steps: [ticket("COL-184", day(0, 12)), message("#launch", day(0, 12, 5)),
      { type: "pull_request", at: day(1, 10), runId: "r1", number: 212, url: "https://github.com/acme/app/pull/212", state: "merged", mergedAt: day(1, 10), additions: 40, deletions: 8, changedFiles: 3 }] },
    { id: "d2", origin: origin("decision", "d2"), steps: [] },
  ] },
  m3: { meetingId: "m3", decisionsAvailable: true, generatedAt: day(1, 16), meetingSteps: [], threads: [
    { id: "d3", origin: origin("decision", "d3"), steps: [ticket("COL-190", day(1, 16))] },
    { id: "f1", origin: origin("follow_up", "f1"), steps: [ticket("COL-191", day(1, 16)), message("Maya Ross", day(1, 16, 10))] },
  ] },
  m4: { meetingId: "m4", decisionsAvailable: true, generatedAt: day(2, 17), meetingSteps: [message("dana@acme.com", day(2, 17), "email")], threads: [
    { id: "d4", origin: origin("decision", "d4"), steps: [] },
  ] },
  m6: { meetingId: "m6", decisionsAvailable: true, generatedAt: day(4, 12), meetingSteps: [], threads: [
    { id: "d5", origin: origin("decision", "d5"), steps: [ticket("COL-201", day(4, 12))] },
  ] },
};
const run = (id: string, at: string) => ({ id, scheduleId: "s1", organizationId: "o1", userId: "u1", scheduledFor: at, status: "completed", startedAt: at, completedAt: at, deadlineAt: null, output: null, steps: [], error: null, createdAt: at, updatedAt: at });

installIpcMock({
  ...settingsMocks,
  calendar: { getEvents: async () => [] },
  proactiveDeck: { get: async () => null },
  meetings: { list: async () => ({ meetings: view === "empty" ? [] : weekMeetings, total: 6, page: 1, limit: 100, totalPages: 1 }) },
  meetingTrail: { get: async (id: string) => trails[id] ?? null },
  schedules: {
    list: async () => ({ schedules: state === "empty" ? [] : [{ id: "s1" }, { id: "s2" }] }),
    listRuns: async (id: string) => ({ runs: id === "s1" ? [run("r1", day(0, 8)), run("r2", day(2, 8)), run("r3", day(4, 8))] : [run("r4", day(4, 17))] }),
  },
});

const user = { id: "u1", email: "behrooz@collabute.com", name: "Behrooz Evans", image: null, organizationId: "o1", organizationName: "Collabute", role: "owner", briefingProfile: "founder" };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Shell({ children, active = "home" }: { children: React.ReactNode; active?: string }) {
  return (
    <div className="flex h-screen w-full bg-background">
      <SidebarMinimal user={user as never} activeView={active as never} onViewChange={noop} onSettingsClick={noop} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
    </div>
  );
}

function HomePreview() {
  return (
    <Shell>
      <MainContentHeader pageTitle="Home" pageIcon={<HugeiconsIcon icon={Home01Icon} size={16} />} onOpenShortcuts={noop} />
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
        <HomeViewMinimal user={user as never} recording={null} messages={[]} isLoading={false} onSendMessage={noop}
          onStopGenerating={noop} onStartRecording={async () => false} onStopRecording={noop} lastCompletedMeeting={null} onViewMeeting={noop} />
      </main>
    </Shell>
  );
}

function SettingsPreview() {
  const [tab, setTab] = useState<SettingsTabId>((params.get("tab") as SettingsTabId) ?? "profile");
  return (
    <Shell active="settings">
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
        <SettingsView user={user as never} initialTab={tab} onTabChange={setTab} />
      </main>
    </Shell>
  );
}

/** Real hosts of EmptyState: sidebar folders, MeetingsView, run history, search, folder detail. */
function EmptyPreview() {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Shell active="meetings">
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] gap-4 overflow-auto bg-background p-6">
        <div className="rounded-[18px] border border-border bg-card">
          <MeetingsView onSelectMeeting={noop} />
        </div>
        <div className="space-y-4">
          <div className="rounded-[18px] border border-border bg-card p-4">
            <p className="text-eyebrow mb-1">Run history (compact)</p>
            <ScheduleRunHistory runs={[]} timezone="UTC" />
          </div>
          <div className="relative h-[190px]">
            <p className="text-eyebrow mb-2">Search dropdown (compact)</p>
            <input ref={inputRef} className="hidden" />
            <div className="relative">
              <SearchDropdown query="pricing deck" isOpen onClose={noop} onSelectMeeting={noop} onViewAll={noop} inputRef={inputRef} />
            </div>
          </div>
          <div className="rounded-[18px] border border-border bg-card">
            <EmptyState title="Empty folder" description="No items in this folder yet." />
          </div>
        </div>
      </main>
    </Shell>
  );
}

function TilesPreview() {
  const scenes = ["orb", "horizon", "rock", "field"] as const;
  return (
    <div className="grid h-screen grid-cols-4 gap-4 overflow-auto bg-background p-6">
      {scenes.map((scene) => (
        <div key={scene} className="rounded-[18px] border border-border bg-card">
          <EmptyState scene={scene} title={`Scene: ${scene}`} description="Default variant." />
          <EmptyState scene={scene} variant="compact" title="Compact title" description="Compact variant." />
        </div>
      ))}
    </div>
  );
}

const Preview = view === "settings" ? SettingsPreview : view === "empty" ? EmptyPreview : view === "tiles" ? TilesPreview : HomePreview;

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <Preview />
    </QueryClientProvider>
  </ThemeProvider>
);
