import "../home-redesign/fake-time";
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { File01Icon, RotateClockwiseIcon } from "@hugeicons/core-free-icons";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { SchedulesView } from "../../src/renderer/features/schedules/components/schedules-view";
import { ScheduleDetail } from "../../src/renderer/features/schedules/components/schedule-detail";
import { DocumentsView } from "../../src/renderer/features/documents/components/documents-view";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { installIpcMock } from "../home-redesign/mock-ipc";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "routines";
const state = params.get("state");
document.documentElement.dataset.theme = params.get("theme") === "light" ? "light" : "dark";

const iso = (dayOffset: number, h: number, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const run = (id: string, scheduleId: string, day: number, report: string, status = "completed") => ({
  id, scheduleId, organizationId: "o1", userId: "u1", scheduledFor: iso(day, 9), status,
  startedAt: iso(day, 9), completedAt: iso(day, 9, 2), deadlineAt: null,
  output: { report }, steps: [], error: status === "failed" ? "Slack is disconnected. Reconnect it in Connectors." : null,
  createdAt: iso(day, 9), updatedAt: iso(day, 9, 2),
});
const schedule = (id: string, name: string, routineId: string, expr: string, nextDay: number, lastRun: unknown) => ({
  id, organizationId: "o1", userId: "u1", kind: "RECURRING", name, prompt: name, iconUrl: null,
  status: "active", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  scheduleSpec: { type: "cron", expression: expr }, deadlineSpec: null, trustMode: "auto_execute",
  delivery: { inbox: true, slack: true }, context: { routineId }, nextRunAt: iso(nextDay, 9), lastRunAt: iso(-1, 9),
  lastRun, source: "manual", sourceMeetingId: null, createdAt: iso(-20, 9), updatedAt: iso(-1, 9),
});
const schedules = state === "empty" ? [] : [
  schedule("s1", "Monday team brief", "monday-team-brief", "0 9 * * 1", 2, run("r1", "s1", -5, "Pricing launch is on track for Thursday. The login redirect is the only blocker; Sara owns the fix. Two decisions are waiting on Behrooz.")),
  schedule("s2", "Friday wrap", "friday-wrap", "0 16 * * 5", 6, run("r2", "s2", -1, "6 meetings, 4 decisions, 9 tasks shipped. Nothing was retold this week.")),
  schedule("s3", "Waiting on", "waiting-on", "0 10 * * 1-5", 1, run("r3", "s3", -1, "", "failed")),
];
const runs = [run("r1", "s1", -5, "Pricing launch is on track for Thursday. The login redirect is the only blocker; Sara owns the fix."), run("r0", "s1", -12, "Onboarding revamp slipped a week. Design review moved to Tuesday.")];

const base = { ownerName: "You", ownerId: "me", status: "ready", access: "private", availableToAi: true, size: 84000, origin: "documents", createdAt: iso(-3, 10), updatedAt: iso(-1, 15), canManage: true, canShare: true };
let docs = state === "empty" ? [] : [
  { ...base, id: "d1", name: "Pricing strategy 2026.pdf", mediaType: "application/pdf" },
  { ...base, id: "d2", name: "Customer research — Acme.docx", mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", access: "workspace", ownerName: "Sara Chen", ownerId: "sara", updatedAt: iso(-2, 11) },
  { ...base, id: "d3", name: "Launch checklist.md", mediaType: "text/markdown", updatedAt: iso(-4, 9) },
  { ...base, id: "d4", name: "Onboarding interview notes.txt", mediaType: "text/plain", availableToAi: false, updatedAt: iso(-6, 9) },
  { ...base, id: "d5", name: "Q3 board update.pdf", mediaType: "application/pdf", status: "processing", updatedAt: iso(0, 9) },
];

installIpcMock({
  schedules: {
    list: async () => (state === "loading" ? new Promise(() => {}) : { schedules }),
    get: async () => schedules[0],
    listRuns: async () => ({ runs }),
  },
  documents: {
    list: async () => (state === "loading" ? new Promise(() => {}) : docs),
    capabilities: async () => ({ enabled: true, extensions: [".pdf", ".docx", ".txt", ".md"], maxBytes: 10485760, maxFiles: 5 }),
    get: async (id: string) => ({ ...docs.find((d) => d.id === id), sections: [{ index: 0, label: "Page 1", content: "Pricing strategy 2026\n\nOne seat is free. Pro and Business are per seat, added as you invite people. Annual plans save 31%." }] }),
    update: async (id: string, patch: Record<string, unknown>) => { docs = docs.map((d) => (d.id === id ? { ...d, ...patch } : d)); return docs.find((d) => d.id === id); },
    onUploadProgress: () => () => {},
  },
});

const user = { id: "me", email: "behrooz@collabute.com", name: "Behrooz Evans", organizationId: "o1", organizationName: "Collabute" };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const isDocs = view.startsWith("documents");

function Content() {
  if (view === "routine-detail") return <ScheduleDetail scheduleId="s1" onBack={noop} onRedirectToHomeChat={noop as never} />;
  if (isDocs) return <DocumentsView userId="me" onAsk={noop} />;
  return <SchedulesView onSelectSchedule={noop} onCreateSchedule={noop} onRedirectToHomeChat={noop as never} />;
}

localStorage.setItem("collabute.theme", document.documentElement.dataset.theme ?? "dark");
createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
  <QueryClientProvider client={queryClient}>
    <div className="flex h-screen w-full bg-background">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SidebarMinimal user={user as never} activeView={(isDocs ? "documents" : "schedules") as never} onViewChange={noop} onSettingsClick={noop} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <MainContentHeader pageTitle={isDocs ? "Documents" : "Routines"} pageIcon={<HugeiconsIcon icon={isDocs ? File01Icon : RotateClockwiseIcon} size={16} />} onOpenShortcuts={noop} />
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
            <Content />
          </main>
        </div>
      </div>
    </div>
  </QueryClientProvider>
  </ThemeProvider>
);
