import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";
import type { AgentJob } from "../../../shared/agent-jobs";
import {
  AgentJobsService,
  parseJobAction,
  type AgentJobsHooks,
  type NotchJobsMessage,
} from "./agent-jobs-service";
import type { UserState } from "./notify-policy";

const idle: UserState = {
  inMeeting: false,
  idleMs: 30_000,
  screenLocked: false,
  focusOn: false,
  usingVoice: false,
};

function job(over: Partial<AgentJob> = {}): AgentJob {
  return {
    id: "j1",
    title: "Draft replies",
    status: "running",
    detail: "Reading email",
    progress: 0.4,
    conversationId: "job_j1",
    spokenSummary: null,
    approval: null,
    error: null,
    watchable: false,
    createdAt: "2026-10-23T10:00:00.000Z",
    startedAt: null,
    finishedAt: null,
    ...over,
  };
}

function setup(state: Partial<UserState> = {}, canSpeak = true) {
  const said: string[] = [];
  const chips: string[] = [];
  const pushes: string[] = [];
  const requests: string[] = [];
  const opened: string[] = [];
  const watched: string[] = [];
  let chimes = 0;
  let notch: NotchJobsMessage | null = null;
  let user: UserState = { ...idle, ...state };
  const hooks: AgentJobsHooks = {
    request: async (method, path) => {
      requests.push(`${method} ${path}`);
      return method === "GET" ? { jobs: [] } : job({ status: "running" });
    },
    userState: () => user,
    announce: ({ text }) => {
      if (!canSpeak) return false;
      said.push(text);
      return true;
    },
    showChip: ({ title }) => chips.push(title),
    chime: () => {
      chimes += 1;
    },
    push: ({ title }) => pushes.push(title),
    openConversation: (id) => opened.push(id),
    watch: async (id) => {
      watched.push(id);
      return true;
    },
    setNotchJobs: (message) => {
      notch = message;
    },
    now: () => Date.parse("2026-10-23T10:05:00.000Z"),
  };
  const service = new AgentJobsService(hooks);
  return {
    service,
    said,
    chips,
    pushes,
    requests,
    opened,
    watched,
    chimes: () => chimes,
    notch: () => notch,
    setUser: (next: Partial<UserState>) => {
      user = { ...user, ...next };
    },
  };
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("agent jobs on the desktop", () => {
  it("asks a waiting question out loud when the user is free", () => {
    const t = setup();
    t.service.update(job());
    t.service.update(
      job({
        status: "needs_you",
        approval: { kind: "email", question: "Send it to Ali?" },
      })
    );
    expect(t.said).toEqual(["Send it to Ali?"]);
  });

  it("only chimes for a question while the user types", () => {
    const t = setup({ idleMs: 500 });
    t.service.update(job());
    t.service.update(
      job({
        status: "needs_you",
        approval: { kind: "email", question: "Send?" },
      })
    );
    expect(t.said).toEqual([]);
    expect(t.chimes()).toBe(1);
    expect(t.chips).toEqual(["Draft replies"]);
  });

  it("speaks a finished job's summary after a short burst window", () => {
    const t = setup();
    t.service.update(job());
    t.service.update(
      job({
        status: "done",
        spokenSummary: "Three drafts are in Gmail.",
        finishedAt: "2026-10-23T10:04:00.000Z",
      })
    );
    expect(t.said).toEqual([]);
    jest.advanceTimersByTime(1_600);
    expect(t.said).toEqual(["Three drafts are in Gmail."]);
  });

  it("folds completions that land together into one line", () => {
    const t = setup();
    t.service.update(job({ id: "a", title: "Draft replies" }));
    t.service.update(job({ id: "b", title: "Book the room" }));
    t.service.update(job({ id: "a", title: "Draft replies", status: "done" }));
    t.service.update(job({ id: "b", title: "Book the room", status: "done" }));
    jest.advanceTimersByTime(1_600);
    expect(t.said).toEqual([
      "Two things are done: Draft replies and Book the room.",
    ]);
  });

  it("holds a result during a meeting and says it after", () => {
    const t = setup({ inMeeting: true });
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "Done drafting." }));
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual([]);
    expect(t.chips).toEqual(["Draft replies"]);
    t.setUser({ inMeeting: false });
    jest.advanceTimersByTime(2_100);
    expect(t.said).toEqual(["Done drafting."]);
  });

  it("pushes to someone away and catches them up when they're back", () => {
    const t = setup({ idleMs: 10 * 60_000 });
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "All set." }));
    expect(t.pushes).toEqual(["Draft replies"]);
    jest.advanceTimersByTime(4_000);
    expect(t.said).toEqual([]);
    t.setUser({ idleMs: 5_000 });
    jest.advanceTimersByTime(2_100);
    expect(t.said).toEqual(["All set."]);
  });

  it("keeps a line until the voice agent is free", () => {
    const t = setup({}, false);
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "All set." }));
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual([]);
  });

  it("does not announce what was already finished at start-up", async () => {
    const t = setup();
    await t.service.refresh();
    expect(t.requests).toEqual(["GET /api/agent-jobs"]);
    expect(t.said).toEqual([]);
  });

  it("puts questions first in the tray and counts active jobs", () => {
    const t = setup();
    t.service.update(job({ id: "a", createdAt: "2026-10-23T10:03:00.000Z" }));
    t.service.update(
      job({
        id: "b",
        status: "needs_you",
        approval: { kind: "x", question: "OK?" },
      })
    );
    t.service.update(
      job({ id: "c", status: "done", finishedAt: "2026-10-23T10:04:00.000Z" })
    );
    t.service.update(
      job({ id: "old", status: "done", finishedAt: "2026-10-23T08:00:00.000Z" })
    );
    const message = t.notch();
    expect(message?.running).toBe(2);
    expect(message?.items.map((item) => item.id)).toEqual(["b", "a", "c"]);
  });

  it("opens a job's chat and answers through the API", async () => {
    const t = setup();
    t.service.update(job());
    await t.service.act("open", "j1");
    await t.service.act("approve", "j1");
    expect(t.opened).toEqual(["job_j1"]);
    expect(t.requests).toEqual(["POST /api/agent-jobs/j1/approve"]);
  });

  it("reads notch action ids", () => {
    expect(parseJobAction("approve:j1")).toEqual({
      action: "approve",
      jobId: "j1",
    });
    expect(parseJobAction("watch:j1")).toEqual({ action: "watch", jobId: "j1" });
    expect(parseJobAction("connect")).toBeNull();
  });

  it("offers Watch on a job running in the cloud browser, and opens it", async () => {
    const t = setup();
    t.service.update(job({ id: "w", watchable: true }));
    t.service.update(job({ id: "n", watchable: false }));
    const items = t.notch()?.items ?? [];
    expect(items.find((item) => item.id === "w")?.watchable).toBe(true);
    expect(items.find((item) => item.id === "n")?.watchable).toBeUndefined();
    await t.service.act("watch", "w");
    expect(t.watched).toEqual(["w"]);
    expect(t.requests).toEqual([]);
  });

  it("keeps a finished result marked unseen until it's opened or the tray opens", async () => {
    const t = setup({ idleMs: 500 });
    t.service.update(job({ id: "a" }));
    t.service.update(job({ id: "b" }));
    t.service.update(
      job({ id: "a", status: "done", finishedAt: "2026-10-23T10:04:00.000Z" })
    );
    t.service.update(
      job({ id: "b", status: "done", finishedAt: "2026-10-23T10:04:00.000Z" })
    );
    expect(t.notch()?.unseen).toBe(2);
    await t.service.act("open", "a");
    expect(t.notch()?.unseen).toBe(1);
    t.service.markAllSeen();
    expect(t.notch()?.unseen).toBe(0);
  });
});
