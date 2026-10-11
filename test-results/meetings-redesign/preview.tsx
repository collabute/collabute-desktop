import "../home-redesign/fake-time";
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Video02Icon } from "@hugeicons/core-free-icons";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { MeetingsViewMinimal } from "../../src/renderer/features/meetings/components/meetings-view-minimal";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const state = params.get("state");
document.documentElement.dataset.theme =
  params.get("theme") === "light" ? "light" : "dark";

const at = (dayOffset: number, h: number, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const plus = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60000).toISOString();
const person = (displayName: string) => ({
  email: `${displayName.toLowerCase()}@acme.com`,
  displayName,
  avatarUrl: null,
  avatarSource: "fallback" as const,
});
const participant = { kind: "participant", sharedBy: null, canShare: true, canRegenerateSummary: true, canDelete: true };

type Seed = {
  id: string;
  title: string;
  source: "GOOGLE_MEET" | "ZOOM" | "MANUAL";
  status: string;
  start: string;
  minutes?: number;
  people: string[];
  externalId?: string;
  shared?: string;
};
const seeds: Seed[] = [
  { id: "u1", title: "Launch sync", source: "GOOGLE_MEET", status: "SCHEDULED", start: at(0, 11), people: ["Maya", "Sara", "Omar"], externalId: "e3" },
  { id: "u2", title: "Acme renewal", source: "ZOOM", status: "SCHEDULED", start: at(0, 14, 30), people: ["Dana", "Omar"] },
  { id: "u3", title: "1:1 with Sara", source: "MANUAL", status: "SCHEDULED", start: at(0, 16), people: ["Sara"] },
  { id: "r0", title: "Design review: onboarding", source: "GOOGLE_MEET", status: "PROCESSING", start: at(0, 8, 45), minutes: 28, people: ["Jo", "Behrooz"] },
  { id: "r1", title: "Engineering standup", source: "GOOGLE_MEET", status: "COMPLETED", start: at(0, 8), minutes: 31, people: ["Sara", "Leo", "Maya", "Behrooz"] },
  { id: "r2", title: "Acme — quarterly check-in", source: "ZOOM", status: "COMPLETED", start: at(-1, 15), minutes: 47, people: ["Dana", "Omar", "Behrooz"] },
  { id: "r3", title: "Pricing page review", source: "MANUAL", status: "TRANSCRIPT_READY", start: at(-1, 11), minutes: 22, people: [] },
  { id: "r4", title: "Hiring loop — staff engineer", source: "GOOGLE_MEET", status: "COMPLETED", start: at(-3, 13), minutes: 55, people: ["Riya", "Tom", "Behrooz"], shared: "Riya Shah" },
  { id: "r5", title: "Customer call: Northwind", source: "ZOOM", status: "FAILED", start: at(-3, 10), minutes: 12, people: ["Ana"] },
  { id: "r6", title: "Friday wrap", source: "GOOGLE_MEET", status: "COMPLETED", start: at(-4, 16), minutes: 25, people: ["Sara", "Leo", "Maya", "Omar", "Jo", "Behrooz"] },
  { id: "r7", title: "Roadmap planning, Q4", source: "GOOGLE_MEET", status: "COMPLETED", start: at(-5, 10), minutes: 82, people: ["Maya", "Leo"] },
  { id: "r8", title: "Investor update prep", source: "MANUAL", status: "COMPLETED", start: at(-6, 9), minutes: 38, people: ["Behrooz"] },
  { id: "r9", title: "Support escalations", source: "ZOOM", status: "COMPLETED", start: at(-7, 14), minutes: 19, people: ["Ana", "Tom"] },
  { id: "r10", title: "Design crit", source: "GOOGLE_MEET", status: "COMPLETED", start: at(-8, 15), minutes: 44, people: ["Jo"] },
];
const meetings =
  state === "empty"
    ? []
    : seeds.map((s) => ({
        id: s.id,
        title: s.title,
        source: s.source,
        status: s.status,
        externalId: s.externalId ?? null,
        scheduledStart: s.start,
        scheduledEnd: plus(s.start, 30),
        actualStart: s.status === "SCHEDULED" ? null : s.start,
        actualEnd: s.minutes && s.status !== "PROCESSING" ? plus(s.start, s.minutes) : s.status === "PROCESSING" ? plus(s.start, s.minutes ?? 20) : null,
        createdAt: s.start,
        participantCount: s.people.length,
        taskCount: 0,
        hasTranscription: true,
        mode: "STANDARD",
        participantsPreview: s.people.map(person),
        viewerAccess: s.shared
          ? { ...participant, kind: "shared", sharedBy: { userId: "x", name: s.shared, email: null, image: null } }
          : participant,
      }));
const pendingCounts: Record<string, number> = { r1: 2, r2: 3, r6: 1, r7: 4 };

installIpcMock({
  meetings: {
    list: async () =>
      state === "loading"
        ? new Promise(() => {})
        : { meetings, total: meetings.length, page: 1, limit: 100, totalPages: 1 },
  },
  suggestions: {
    getPendingCountsByMeeting: async () => pendingCounts,
    onCreated: () => () => {},
  },
  calendar: {
    getEvents: async () => [
      { id: "e3", title: "Launch sync", startTime: at(0, 11), endTime: at(0, 11, 30), meetingUrl: null, attendees: [], prep: { mode: "report" } },
    ],
  },
});

const user = { id: "u1", email: "behrooz@collabute.com", name: "Behrooz Evans", organizationId: "o1", organizationName: "Collabute" };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <div className="flex h-screen w-full bg-background">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SidebarMinimal user={user as never} activeView={"meetings" as never} onViewChange={noop} onSettingsClick={noop} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <MainContentHeader pageTitle="Meetings" pageIcon={<HugeiconsIcon icon={Video02Icon} size={16} />} onOpenShortcuts={noop} />
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
            <MeetingsViewMinimal onSelectMeeting={noop} />
          </main>
        </div>
      </div>
    </div>
  </QueryClientProvider>
);
