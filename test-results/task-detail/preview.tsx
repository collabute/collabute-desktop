import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TaskDetail } from "../../src/renderer/features/tasks/components/task-detail";
import "../../src/renderer/index.css";
const params = new URLSearchParams(location.search);
const scenario = params.get("state");
let task = {
  id: "task-preview",
  providerType: "COLLABUTE",
  externalKey: "COL–2",
  title: "Add a type-check command",
  description:
    "In the aviatzen repository, add a dedicated package script named `typecheck` that runs the project’s TypeScript compiler in no-emit mode (for example `tsc --noEmit`), respecting the existing TypeScript configuration.\n\nRun the new command to validate it, then open a pull request with the change. Do not make unrelated changes." +
    (params.has("checklist")
      ? "\n\n- [x] Review the existing TypeScript configuration\n- [ ] Add the typecheck script\n- [ ] Validate the command and open a pull request"
      : ""),
  status: "TODO",
  priority: "MEDIUM",
  assigneeExternalId: null,
  dueDate: null,
  updatedAt: "2026-09-05T10:00:00Z",
};
window.failSave = scenario === "save-error";
window.savedUpdates = [];
window.collabute = {
  externalTasks: {
    get: async () => {
      if (scenario === "loading") await new Promise(() => {});
      if (scenario === "error") throw Error("Unable to reach your tasks.");
      return task;
    },
    update: async (id, updates) => {
      await new Promise((r) => setTimeout(r, 200));
      if (window.failSave)
        throw Error("Could not save changes. Your edits are still here.");
      window.savedUpdates.push(updates);
      task = { ...task, ...updates };
      return task;
    },
  },
  team: {
    listMembers: async () => [
      { userId: "alice", name: "Alice Morgan", email: "alice@example.com" },
    ],
  },
  org: {
    getMyPermissions: async () => ({ role: "member", permissions: [] }),
    listIntegrationSettings: async () => [],
  },
  codingAgents: { getStatus: async () => ({ connected: false }) },
  githubMcp: { getStatus: async () => ({ connected: false }) },
  clipboard: {
    writeText: async (value) => navigator.clipboard.writeText(value),
  },
  shell: { openExternal: async () => ({ success: true }) },
  analytics: { track: () => {} },
} as any;
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
function Preview() {
  return (
    <div className="flex h-screen bg-sidebar text-foreground">
      <aside className="hidden w-[240px] shrink-0 p-5 min-[1024px]:block">
        <p className="text-lg font-semibold">Collabute</p>
        <p className="mt-10 rounded-lg bg-sidebar-accent px-3 py-2 text-sm">
          Tasks
        </p>
        <button
          className="mt-6 text-xs text-muted-foreground"
          onClick={() =>
            (document.documentElement.dataset.theme =
              document.documentElement.dataset.theme === "light"
                ? "dark"
                : "light")
          }
        >
          Switch theme
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="h-11 shrink-0 px-4 py-3 text-sm">Task</header>
        <main className="min-h-0 flex-1 overflow-hidden rounded-tl-[14px]">
          <TaskDetail
            taskId="task-preview"
            onBackToTasks={() => {}}
            onRedirectToHomeChat={() => {}}
          />
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <Preview />
  </QueryClientProvider>
);
