import { MeetingDetectedOverlay } from "../../src/renderer/features/recording/components/meeting-detected-overlay";
import { MeetingEndedOverlay } from "../../src/renderer/features/recording/components/meeting-ended-overlay";
import { useAppShortcuts } from "../../src/renderer/hooks/use-app-shortcuts";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button } from "../../src/renderer/components/ui/button";
import { Input } from "../../src/renderer/components/ui/input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "../../src/renderer/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "../../src/renderer/components/ui/dialog";
import { Tabs } from "../../src/renderer/components/ui/tabs";
import { Switch } from "../../src/renderer/components/ui/switch";
import { EmptyState } from "../../src/renderer/components/ui/empty-state";
import { PageScrollLayout } from "../../src/renderer/components/layout/page-container";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { DocumentsView } from "../../src/renderer/features/documents/components/documents-view";
import { MeetingsViewMinimal } from "../../src/renderer/features/meetings/components/meetings-view-minimal";
import { SchedulesView } from "../../src/renderer/features/schedules/components/schedules-view";
import { KeyboardShortcutsDialog } from "../../src/renderer/components/layout/keyboard-shortcuts-dialog";
import { useMediaQuery } from "../../src/renderer/hooks/use-media-query";
import { LoadingState } from "../../src/renderer/components/ui/loading-state";
import "../../src/renderer/index.css";
const noop = () => {};
const scenario = new URLSearchParams(location.search).get("state");
const waitForData = async () => {
  if (scenario === "loading") await new Promise(() => {});
  if (scenario === "error") throw new Error("Preview request failed");
};
const doc = {
  id: "doc_" + "1".repeat(32),
  name: "Product strategy.pdf",
  ownerName: "You",
  ownerId: "me",
  mediaType: "application/pdf",
  status: "ready",
  access: "private",
  availableToAi: true,
  size: 84000,
  origin: "chat",
  createdAt: "2026-09-04T10:00:00Z",
  updatedAt: "2026-09-04T10:00:00Z",
  canManage: true,
  canShare: true,
};
let docs = [
  doc,
  {
    ...doc,
    id: "doc_" + "2".repeat(32),
    name: "Customer research.docx",
    access: "workspace",
    ownerName: "Sarah Chen",
    mediaType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  {
    ...doc,
    id: "doc_" + "3".repeat(32),
    name: "Quarterly planning notes.md",
    mediaType: "text/markdown",
    availableToAi: false,
  },
];
window.collabute = {
  documents: {
    list: async () => {
      await waitForData();
      return docs;
    },
    capabilities: async () => ({
      enabled: true,
      extensions: [".pdf", ".docx", ".md", ".txt"],
      maxBytes: 10485760,
      maxFiles: 5,
    }),
    get: async (id) => ({
      ...docs.find((d) => d.id === id),
      sections: [
        {
          index: 0,
          label: "Page 1",
          content:
            "A more thoughtful workspace\n\nHelp people move from conversations to decisions. Keep the next step clear, and make the details easy to find.\n\nOur priorities\nImprove onboarding, simplify document sharing, and ship a reliable weekly brief.",
        },
      ],
    }),
    update: async (id, patch) => {
      docs = docs.map((d) => (d.id === id ? { ...d, ...patch } : d));
      return docs.find((d) => d.id === id);
    },
    delete: async (id) => {
      docs = docs.filter((d) => d.id !== id);
    },
    download: async () => {},
    onUploadProgress: () => noop,
  },
  meetings: {
    list: async () => {
      await waitForData();
      return {
        meetings: [
          "Weekly product review",
          "Customer onboarding — research and decisions for the autumn release",
          "Engineering standup",
          "Launch preparation",
        ].map((title, i) => ({
          id: "meeting-" + i,
          title,
          source: "GOOGLE_MEET",
          status: "COMPLETED",
          scheduledStart: "2026-09-04T10:00:00Z",
          actualStart: "2026-09-04T10:00:00Z",
          actualEnd: "2026-09-04T10:45:00Z",
          createdAt: "2026-09-04T10:00:00Z",
          participantCount: 4,
          participantsPreview: [],
          taskCount: 3,
          hasTranscription: true,
          mode: "TEAM",
          viewerAccess: {
            kind: "participant",
            canDelete: true,
            canShare: true,
          },
        })),
        total: 4,
        page: 1,
        totalPages: 1,
      };
    },
  },
  team: { getMembers: async () => [], listMembers: async () => [] },
  schedules: { list: async () => ({ schedules: [] }) },
  folders: { list: async () => [], getItemFolders: async () => [] },
  suggestions: {
    getPendingCountsByMeeting: async () => ({}),
    onCreated: () => noop,
  },
  meetingPrompt: {
    onShow: (fn) => {
      queueMicrotask(() =>
        fn({
          title: "Weekly product review",
          sourceApp: "Google Meet",
          eventId: "preview",
        })
      );
      return noop;
    },
    onHide: () => noop,
    startRecording: async () => ({
      success: false,
      error: "Preview: recording is disabled.",
    }),
    dismiss: async () => {},
    showActionsMenu: async () => ({ action: "dismiss" }),
  },
  meetingEndPrompt: {
    onShow: (fn) => {
      queueMicrotask(() =>
        fn({
          title: "Weekly product review",
          reason: "left_signal",
          endsAt: new Date(Date.now() + 60000).toISOString(),
        })
      );
      return noop;
    },
    onHide: () => noop,
    cancel: async () => {},
  },
  analytics: { track: noop },
} as any;
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
function Demo() {
  const compact = useMediaQuery("(max-width: 1023px)");
  const [help, setHelp] = useState(false);
  const [view, setView] = useState("Overview");
  const [theme, setTheme] = useState(
    document.documentElement.dataset.theme === "light" ? "light" : "dark"
  );
  const [tab, setTab] = useState("all");
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(true);
  useAppShortcuts({
    enabled: true,
    canGoBack: view !== "Overview",
    onBack: () => setView("Overview"),
    onNewChat: () => setView("Overview"),
    onOpenSettings: () => setOpen(true),
    onOpenHelp: () => setHelp(true),
  });
  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside
        className={
          (compact ? "w-14 p-1" : "w-56 p-5") +
          " shrink-0 border-r border-border bg-sidebar"
        }
      >
        <p className="mb-8 text-lg font-semibold">
          {compact ? "C" : "Collabute"}
        </p>
        {[
          "Overview",
          "Meetings",
          "Documents",
          "Routines",
          "Loading",
          "Recording",
        ].map((v) => (
          <button
            key={v}
            aria-label={v}
            title={v}
            onClick={() => setView(v)}
            className={
              "mb-1 block w-full rounded-lg px-3 py-2 text-left text-sm " +
              (view === v ? "bg-muted font-medium" : "text-muted-foreground")
            }
          >
            {compact ? v[0] : v}
          </button>
        ))}
        <Button
          className="mt-10"
          variant="outline"
          onClick={() => {
            const t = theme === "dark" ? "light" : "dark";
            setTheme(t);
            document.documentElement.dataset.theme = t;
          }}
        >
          {compact ? "◐" : "Switch theme"}
        </Button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <MainContentHeader
          pageTitle={view}
          onOpenShortcuts={() => setHelp(true)}
        />
        <KeyboardShortcutsDialog open={help} onOpenChange={setHelp} />
        <main className="min-h-0 flex-1">
          {view === "Recording" ? (
            <PageScrollLayout>
              <h1 className="ui-page-title">Recording prompts</h1>
              <div className="h-[64px] w-[400px] max-w-full">
                <MeetingDetectedOverlay />
              </div>
              <div className="h-[64px] w-[400px] max-w-full">
                <MeetingEndedOverlay />
              </div>
            </PageScrollLayout>
          ) : view === "Loading" ? (
            <PageScrollLayout>
              <LoadingState label="Loading your meetings…" />
            </PageScrollLayout>
          ) : view === "Documents" ? (
            <DocumentsView userId="me" onAsk={() => setView("Overview")} />
          ) : view === "Meetings" ? (
            <MeetingsViewMinimal onSelectMeeting={noop} />
          ) : view === "Routines" ? (
            <SchedulesView
              onSelectSchedule={noop}
              onCreateSchedule={() => setOpen(true)}
            />
          ) : (
            <PageScrollLayout>
              <div>
                <h1 className="text-2xl font-medium tracking-tight">
                  Good morning, Behrooz
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Your work, with a little more clarity.
                </p>
              </div>
              <Tabs
                tabs={[
                  { id: "all", label: "Overview" },
                  { id: "recent", label: "Recent activity" },
                  { id: "saved", label: "Saved" },
                ]}
                activeTab={tab}
                onChange={setTab}
                ariaLabel="Overview sections"
              />
              <div className="grid gap-5 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Weekly product review</CardTitle>
                    <CardDescription>
                      Today · 10:00 AM · 4 participants
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <p className="text-sm leading-relaxed">
                      Review launch progress and agree on next steps for the
                      customer onboarding experience.
                    </p>
                  </CardContent>
                  <CardFooter className="mt-5 gap-2">
                    <Button onClick={() => setOpen(true)}>View meeting</Button>
                    <Button variant="ghost">Ask AI</Button>
                  </CardFooter>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Available to AI</CardTitle>
                    <CardDescription>
                      Control how your documents support your work.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    <label className="flex items-center justify-between text-sm">
                      Search your documents
                      <Switch checked={checked} onCheckedChange={setChecked} />
                    </label>
                    <Input
                      aria-label="Search documents"
                      placeholder="Search documents…"
                    />
                    <p className="text-xs text-muted-foreground">
                      Only documents you can access are included.
                    </p>
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardContent className="space-y-4">
                  <p className="text-sm font-medium">
                    What would you like to work on?
                  </p>
                  <textarea
                    data-chat-composer
                    aria-label="Message"
                    placeholder="Ask about your meetings, tasks, or documents…"
                    className="h-16 w-full resize-none rounded-[var(--radius-control)] border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline">Choose documents</Button>
                    <Button variant="secondary">Summarize this week</Button>
                    <Button variant="destructive">Remove</Button>
                  </div>
                </CardContent>
              </Card>
              <EmptyState
                title="You're up to date"
                description="New updates will appear here when there's something to review."
              />
            </PageScrollLayout>
          )}
        </main>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Share meeting</DialogTitle>
          <DialogDescription>
            Choose who can view this meeting and its notes.
          </DialogDescription>
          <Input
            className="my-5"
            aria-label="Email address"
            placeholder="name@company.com"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setOpen(false)}>Save changes</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Demo />
  </QueryClientProvider>
);
