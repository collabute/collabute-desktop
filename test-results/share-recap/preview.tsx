import "../home-redesign/fake-time";
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Video02Icon } from "@hugeicons/core-free-icons";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { MeetingDetail } from "../../src/renderer/features/meetings/components/meeting-detail";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "light" ? "light" : "dark";
localStorage.setItem("collabute.theme", theme);
document.documentElement.dataset.theme = theme;
const state = params.get("state");
const channel = params.get("channel");

const start = new Date();
start.setHours(9, 0, 0, 0);
const iso = (min: number) => new Date(start.getTime() + min * 60000).toISOString();
const people = ["Sara Chen", "Leo Park", "Maya Ross", "Priya Nair", "Behrooz Evans"];

const brief = `## Login redirect is the only blocker for Thursday

Signed-in users still land on the login screen after the session refresh. **Sara owns the fix**; Leo pairs on session handling. Everything else for the pricing launch is on track.

> Signed-in users skip the login screen and land where they left off.

### Decisions
- Ship the pricing page Thursday, with the annual discount at **31%**.
- Keep the old checkout behind a flag for one more week.

### Open questions
- Does the redirect fix need a migration for existing sessions?
- Who tells support about the new trial length?

### Next steps
- Sara opens a PR for the redirect today.
- Maya confirms the discount copy with marketing by Wednesday.`;

const meeting = {
  id: "m1",
  title: "Engineering standup",
  source: "GOOGLE_MEET",
  status: state === "processing" ? "PROCESSING" : "COMPLETED",
  externalId: null,
  meetingUrl: "https://meet.google.com/abc",
  scheduledStart: iso(0),
  scheduledEnd: iso(30),
  actualStart: iso(0),
  actualEnd: iso(31),
  createdAt: iso(0),
  participantCount: people.length,
  taskCount: 2,
  hasTranscription: true,
  mode: "STANDARD",
  participantsPreview: people.map((name) => ({ email: `${name.split(" ")[0].toLowerCase()}@${name.startsWith("Priya") ? "northwind.io" : "acme.com"}`, displayName: name, avatarUrl: null, avatarSource: "fallback" })),
  participants: people.map((name, i) => ({ id: `p${i}`, displayName: name, email: `${name.split(" ")[0].toLowerCase()}@${name.startsWith("Priya") ? "northwind.io" : "acme.com"}`, matchedUserId: null, matchConfidence: null, joinedAt: iso(0), leftAt: iso(31) })),
  viewerAccess: { kind: "participant", sharedBy: null, canShare: true, canRegenerateSummary: true, canDelete: true },
  brief: state === "processing" ? null : brief,
  qualityScore: "productive",
  qualitySignals: null,
};

const lines: [string, number, string][] = [
  ["Sara Chen", 12, "Quick one from me. The login redirect still sends signed-in users back to the login screen after the session refresh."],
  ["Leo Park", 41, "I think the redirect runs before the session cookie is set. If we move it after, it should just work."],
  ["Behrooz Evans", 78, "Okay, so we agree: signed-in users skip the login screen and land where they left off. Sara, can you own it?"],
  ["Sara Chen", 96, "Yes, I'll have a PR up today. Leo, pair with me on the session part?"],
  ["Maya Ross", 130, "On pricing, are we still shipping Thursday? I need a yes or no on the annual discount by Wednesday."],
  ["Behrooz Evans", 151, "Thursday, and the annual discount is thirty-one percent."],
];
const transcript = {
  meetingId: "m1",
  fullText: lines.map((l) => l[2]).join(" "),
  segments: lines.map(([speaker, t, text], i) => ({ id: `s${i}`, text, startTime: t, endTime: t + 20, speakerLabel: speaker, speakerId: speaker, speakerDisplayName: speaker })),
  durationSeconds: 31 * 60,
  wordCount: 2140,
};

const suggestion = (id: string, title: string, desc: string, assignee: string) => ({
  id, type: "CREATE_TASK", status: "PENDING", title, description: desc, sourceType: "MEETING", sourceMeetingId: "m1",
  sourceContext: desc, suggestedTitle: title, suggestedDescription: desc, suggestedPriority: "medium", suggestedDueDate: null,
  targetExternalTaskId: null, proposedChanges: null, providerType: "LINEAR", connectionId: null, targetProjectId: null,
  expiresAt: null, createdAt: iso(31), suggestedAssigneeName: assignee,
});

const slackIds: Record<string, string | null> = { sara: "U1", leo: "U2", maya: "U3", priya: null, behrooz: "U5" };
installIpcMock({
  agentJobs: { list: async () => [], onChanged: () => () => {}, onUpdate: () => () => {} },
  memory: { getMeetingConnections: async () => null },
  meetingShare: {
    sendRecapEmail: async (input: { to: string[] }) => ({ success: true, sent: input.to.length, failed: [] }),
    getShareLink: async () => (params.get("link") === "public" ? { token: "p_8fK2qLm", shareUrl: "https://collabute.ai/share/p_8fK2qLm", accessMode: "public", expiresAt: iso(60 * 24 * 7) } : null),
    shareToSlack: async () => ({ success: true }),
    createShareLink: async (_id: string, mode: string) => ({
      shareUrl: mode === "public" ? "https://collabute.ai/share/p_8fK2qLm" : "https://collabute.ai/share/Vb3kQ9xT",
    }),
  },
  clipboard: { writeText: async () => {} },
  auth: { getUser: async () => ({ id: "u1", email: "behrooz@acme.com", name: "Behrooz Evans" }) },
  slack: {
    matchParticipants: async (_id: string, emails: string[]) => ({
      success: true,
      matches: emails.map((email) => {
        const key = email.split("@")[0];
        const name = people.find((p) => p.toLowerCase().startsWith(key)) ?? key;
        return { participantEmail: email, participantName: name, slackUserId: slackIds[key] ?? null, slackUserName: slackIds[key] ? name : null, slackAvatarUrl: null, matchConfidence: slackIds[key] ? "high" : "none" };
      }),
    }),
  },
  team: {
    listMembers: async () => [
      ["Dana Kim", "dana"], ["Omar Haddad", "omar"], ["Jules Martin", "jules"], ["Sara Chen", "sara"],
    ].map(([name, key], i) => ({ id: `tm${i}`, userId: `uid-${key}`, name, email: `${key}@acme.com`, role: "member", jobTitle: null, image: null, joinedAt: iso(0) })),
  },
  meetingTrail: {
    get: async () => ({ meetingId: "m1", threads: [], decisionsAvailable: true, generatedAt: iso(60), meetingSteps: [
      { type: "message", at: iso(45), channel: "slack", target: "#launch", url: "https://slack.com" },
    ] }),
  },
  meetings: {
    getDetail: async () => meeting,
    getTranscript: async () => transcript,
    getMessages: async () => [],
    getInternalShares: async () => [
      { id: "s1", scope: "direct", recipient: { userId: "uid-dana", name: "Dana Kim", email: "dana@acme.com" }, sharedBy: { userId: "u1", name: "Behrooz Evans", email: "behrooz@acme.com" }, createdAt: iso(40), canRevoke: true },
    ],
    getNotes: async () => ({ meetingId: "m1", content: "", updatedAt: iso(31), lastSyncedAt: null, syncState: "synced", remoteSupported: true }),
  },
  suggestions: {
    list: async () => [
      suggestion("t1", "Fix the post-login redirect", "Move the redirect after the session cookie is set so signed-in users land where they left off.", "Sara Chen"),
      suggestion("t2", "Confirm annual discount copy with marketing", "Pricing page ships Thursday with 31% annual discount.", "Maya Ross"),
    ],
    onCreated: () => () => {},
    getPendingCountsByMeeting: async () => ({}),
  },
  meetingActions: {
    list: async () => ({
      meetingId: "m1",
      detectedAt: iso(32),
      model: "x",
      actions: [
        { id: "a1", meetingId: "m1", intent: "DECISION", confidence: 0.9, routing: "DIRECT", status: "PENDING", span: { segmentId: "s2", startTime: 78, endTime: 96, quote: "Signed-in users skip the login screen and land where they left off." }, proposal: { kind: "LOG_DECISION", title: "Signed-in users skip the login screen" }, createdAt: iso(32) },
        { id: "a2", meetingId: "m1", intent: "FOLLOW_UP", confidence: 0.8, routing: "DIRECT", status: "PENDING", span: { segmentId: "s5", startTime: 151, endTime: 160, quote: "Thursday, and the annual discount is thirty-one percent." }, proposal: { kind: "SEND_MESSAGE", title: "Tell Maya the discount is 31%", destination: "slack" }, createdAt: iso(32) },
      ],
    }),
  },
});

const user = { id: "u1", email: "behrooz@collabute.com", name: "Behrooz Evans", organizationId: "o1", organizationName: "Collabute" };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

if (params.get("open") !== "0") {
  const openDrawer = () => {
    const button = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Share");
    if (!button) return setTimeout(openDrawer, 200);
    button.click();
    if (channel) setTimeout(() => (Array.from(document.querySelectorAll('[role="radio"]')).find((r) => r.textContent?.trim().toLowerCase() === channel) as HTMLElement | undefined)?.click(), 300);
  };
  setTimeout(openDrawer, 600);
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <div className="flex h-screen w-full bg-background">
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <SidebarMinimal user={user as never} activeView={"meetings" as never} onViewChange={noop} onSettingsClick={noop} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <MainContentHeader pageTitle="Engineering standup" pageIcon={<HugeiconsIcon icon={Video02Icon} size={16} />} onBack={noop} onOpenShortcuts={noop} />
            <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
              <MeetingDetail meetingId="m1" userName="Behrooz Evans" />
            </main>
          </div>
        </div>
      </div>
    </QueryClientProvider>
  </ThemeProvider>
);
