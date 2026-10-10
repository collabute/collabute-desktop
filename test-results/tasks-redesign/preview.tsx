import "../home-redesign/fake-time";
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TaskDaily02Icon } from "@hugeicons/core-free-icons";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { TasksView } from "../../src/renderer/features/tasks/components/tasks-view";
import { TaskDetail } from "../../src/renderer/features/tasks/components/task-detail";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const state = params.get("state");
document.documentElement.dataset.theme =
  params.get("theme") === "light" ? "light" : "dark";

const daysAgo = (d: number, h = 10) => {
  const date = new Date();
  date.setDate(date.getDate() - d);
  date.setHours(h, 0, 0, 0);
  return date.toISOString();
};
const inDays = (d: number) => daysAgo(-d);

type Seed = [string, string, string, string, string, string | null, string | null, string | null];
const seeds: Seed[] = [
  ["COL-184", "Let signed-in users through after login", "Move the redirect after the session cookie is set so people land where they left off.", "IN_PROGRESS", "HIGH", "Sara Chen", "Onboarding revamp", inDays(1)],
  ["COL-191", "Pricing page: annual discount copy", "Ship Thursday with the 31% annual discount. Marketing to confirm wording.", "IN_PROGRESS", "MEDIUM", "Maya Ross", "Pricing launch", inDays(2)],
  ["COL-176", "Session refresh drops the workspace param", null, "IN_REVIEW", "URGENT", "Leo Park", "Onboarding revamp", null],
  ["COL-198", "Write the trial-length note for support", "Support needs the new 14-day trial details before launch.", "TODO", "MEDIUM", null, "Pricing launch", inDays(3)],
  ["COL-201", "Add a test for the post-login redirect", "Cover the redirect after session refresh.", "TODO", "LOW", "Leo Park", "Onboarding revamp", null],
  ["COL-203", "Acme: SSO requirements for renewal", "Dana raised SAML SSO as a renewal blocker.", "TODO", "HIGH", "Behrooz Evans", "Enterprise", inDays(5)],
  ["COL-160", "Audit unused feature flags", null, "BACKLOG", "NONE", null, null, null],
  ["COL-152", "Old checkout behind a flag for one more week", "Remove once pricing has been live for 7 days.", "DONE", "LOW", "Sara Chen", "Pricing launch", null],
];
const tasks =
  state === "empty"
    ? []
    : seeds.map(([key, title, description, status, priority, assignee, project, due], i) => ({
        id: `t${i}`,
        providerType: "LINEAR",
        externalId: key,
        externalKey: key,
        externalUrl: `https://linear.app/acme/issue/${key}`,
        title,
        description,
        status,
        priority,
        assigneeUserId: null,
        assigneeExternalId: assignee ? `u-${i}` : null,
        assigneeName: assignee,
        assigneeAvatarUrl: null,
        dueDate: due,
        projectId: project ? project.toLowerCase().replace(/\s+/g, "-") : null,
        projectName: project,
        lastSyncedAt: daysAgo(0, new Date().getHours() - 1),
        createdAt: daysAgo(i),
      }));

const suggestion = (id: string, title: string, desc: string, priority: string, assignee: string | null, ctx: string) => ({
  id, type: "CREATE_TASK", status: "PENDING", title, description: desc, sourceType: "MEETING", sourceMeetingId: "m1",
  sourceContext: ctx, suggestedTitle: title, suggestedDescription: desc, suggestedPriority: priority, suggestedDueDate: inDays(2),
  targetExternalTaskId: null, proposedChanges: null, providerType: "LINEAR", connectionId: null, targetProjectId: null,
  expiresAt: null, createdAt: daysAgo(0, 9), suggestedAssigneeName: assignee ?? undefined,
});
const suggestions =
  state === "empty"
    ? []
    : [
        suggestion("s1", "Fix the post-login redirect", "Move the redirect after the session cookie is set so signed-in users land where they left off.", "high", "Sara Chen", "Behrooz: signed-in users skip the login screen. Sara, can you own it?"),
        suggestion("s2", "Confirm annual discount copy with marketing", "Pricing page ships Thursday with a 31% annual discount.", "medium", "Maya Ross", "Maya: I need a yes or no on the annual discount by Wednesday."),
        suggestion("s3", "Tell support about the new trial length", "Support needs the 14-day trial details before launch.", "low", null, "Who tells support about the new trial length?"),
      ];

const detailDescription = `Signed-in users still land on the login screen after the session refresh.

## What we agreed
Move the redirect after the session cookie is set, so people land where they left off.

> Signed-in users skip the login screen and land where they left off.

- [x] Reproduce on staging
- [ ] Move redirect after the session is set
- [ ] Add a regression test`;
const detailTask = tasks[0] ? { ...tasks[0], description: detailDescription } : null;

installIpcMock({
  org: { getSettings: async () => ({ defaultTaskDestination: "LINEAR" }) },
  integrations: { getAllStatuses: async () => ({ linear: { connected: true }, jira: { connected: false } }) },
  linear: {
    getStatus: async () => ({ connected: true }),
    getTeamMembers: async () => [
      { id: "u-0", name: "Sara Chen", displayName: "Sara Chen", email: "sara@acme.com", avatarUrl: null },
      { id: "u-2", name: "Leo Park", displayName: "Leo Park", email: "leo@acme.com", avatarUrl: null },
    ],
  },
  jira: { getStatus: async () => ({ connected: false }) },
  externalTasks: {
    get: async () => detailTask,
    update: async (_id: string, data: Record<string, unknown>) => ({ ...detailTask, ...data }),
    list: async () => (state === "loading" ? new Promise(() => {}) : { tasks, total: tasks.length }),
    getSyncStatus: async () => ({ inProgress: false, syncStartedAt: null, lastSyncedAt: daysAgo(0, new Date().getHours()), lastSyncError: null, syncEnabled: true, providerType: "LINEAR" }),
  },
  suggestions: {
    list: async () => (state === "loading" ? new Promise(() => {}) : suggestions),
    getPendingCount: async () => suggestions.length,
    onCreated: () => () => {},
  },
});

const user = { id: "u1", email: "behrooz@collabute.com", name: "Behrooz Evans", organizationId: "o1", organizationName: "Collabute" };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <div className="flex h-screen w-full bg-background">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SidebarMinimal user={user as never} activeView={"tasks" as never} onViewChange={noop} onSettingsClick={noop} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <MainContentHeader onBack={params.get("view") === "detail" ? noop : undefined} pageTitle="Tasks" pageIcon={<HugeiconsIcon icon={TaskDaily02Icon} size={16} />} onOpenShortcuts={noop} />
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
            {params.get("view") === "detail" ? (
              <TaskDetail taskId="t0" onBackToTasks={noop} onRedirectToHomeChat={noop as never} />
            ) : (
              <TasksView onSelectTask={noop} onRedirectToHomeChat={noop as never} />
            )}
          </main>
        </div>
      </div>
    </div>
  </QueryClientProvider>
);
