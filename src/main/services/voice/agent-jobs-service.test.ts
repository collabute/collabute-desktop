import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";
import type { AgentJob } from "../../../shared/agent-jobs";
import {
  AgentJobsService,
  LOOKUP_TIMEOUT_MS,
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

function setup(
  state: Partial<UserState> = {},
  canSpeak = true,
  tellLive?: (text: string) => boolean,
  inLiveCall?: () => boolean
) {
  const said: string[] = [];
  const cards: Array<{ detail?: string; preview?: string }> = [];
  const chips: string[] = [];
  const pushes: string[] = [];
  const requests: string[] = [];
  const opened: string[] = [];
  const watched: string[] = [];
  let chimes = 0;
  let notch: NotchJobsMessage | null = null;
  let user: UserState = { ...idle, ...state };
  let listed: AgentJob[] = [];
  let clock = Date.parse("2026-10-23T10:05:00.000Z");
  const hooks: AgentJobsHooks = {
    request: async (method, path) => {
      requests.push(`${method} ${path}`);
      return method === "GET" ? { jobs: listed } : job({ status: "running" });
    },
    userState: () => user,
    announce: ({ text, detail, preview }) => {
      if (!canSpeak) return false;
      said.push(text);
      cards.push({ detail, preview });
      return true;
    },
    ...(tellLive ? { tellLive } : {}),
    ...(inLiveCall ? { inLiveCall } : {}),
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
    now: () => clock,
  };
  const service = new AgentJobsService(hooks);
  return {
    service,
    said,
    cards,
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
    setListed: (jobs: AgentJob[]) => {
      listed = jobs;
    },
    advanceClock: (ms: number) => {
      clock += ms;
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

  it("says only the question, and shows what the approval acts on", () => {
    const t = setup();
    t.service.update(job());
    t.service.update(
      job({
        status: "needs_you",
        approval: {
          kind: "send",
          question: 'Claude wants to run an AppleScript. Allow it?\n\n“tell application "Mail" to send”',
        },
      })
    );
    expect(t.said).toEqual(["Claude wants to run an AppleScript. Allow it?"]);
    expect(t.cards).toEqual([
      {
        detail: "Claude wants to run an AppleScript. Allow it?",
        preview: 'tell application "Mail" to send',
      },
    ]);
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

  it("hands a finished job to an open Flow Live call right away", () => {
    const live: string[] = [];
    const t = setup({ usingVoice: true }, true, (text) => {
      live.push(text);
      return true;
    });
    t.service.update(job());
    t.service.update(
      job({ status: "done", spokenSummary: "The prompt is in Conductor." })
    );
    expect(live).toEqual(["The prompt is in Conductor."]);
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual([]);
  });

  it("holds the line until the live call is free, then hands it over", () => {
    const live: string[] = [];
    let busy = true;
    const t = setup({ usingVoice: true }, true, (text) => {
      if (busy) return false;
      live.push(text);
      return true;
    });
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "All set." }));
    expect(live).toEqual([]);
    busy = false;
    jest.advanceTimersByTime(2_100);
    expect(live).toEqual(["All set."]);
    jest.advanceTimersByTime(10_000);
    expect(live).toEqual(["All set."]);
    expect(t.said).toEqual([]);
  });

  it("during a busy live call, sends no card or push and says the line once, live", () => {
    const live: string[] = [];
    let busy = true;
    const t = setup(
      { idleMs: 10 * 60_000 },
      true,
      (text) => {
        if (busy) return false;
        live.push(text);
        return true;
      },
      () => true
    );
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "All set." }));
    expect(t.pushes).toEqual([]);
    expect(t.chips).toEqual([]);
    jest.advanceTimersByTime(10_000);
    expect(live).toEqual([]);
    expect(t.said).toEqual([]);
    busy = false;
    jest.advanceTimersByTime(2_100);
    expect(live).toEqual(["All set."]);
    // The same job finishing again is never said a second time.
    t.service.update(job({ status: "running" }));
    t.service.update(job({ status: "done", spokenSummary: "All set." }));
    jest.advanceTimersByTime(10_000);
    expect(live).toEqual(["All set."]);
    expect(t.said).toEqual([]);
  });

  it("says a line held for a live call out loud once the call ends", () => {
    let open = true;
    const t = setup({}, true, () => false, () => open);
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "Report sent." }));
    jest.advanceTimersByTime(4_100);
    expect(t.said).toEqual([]);
    open = false;
    jest.advanceTimersByTime(2_100);
    expect(t.said).toEqual(["Report sent."]);
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual(["Report sent."]);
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

  it("says nothing about the jobs in the first list after launch", async () => {
    const t = setup();
    t.setListed([
      job({ id: "a", status: "done", spokenSummary: "Helium has your data." }),
      job({
        id: "b",
        status: "failed",
        finishedAt: "2026-10-23T10:04:00.000Z",
      }),
      job({
        id: "c",
        status: "needs_you",
        approval: { kind: "terminal", question: "Run the import?" },
      }),
    ]);
    await t.service.refresh();
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual([]);
    expect(t.pushes).toEqual([]);
    expect(t.notch()?.items.map((item) => item.id)).toContain("c");
  });

  it("on reconnect, says only what changed for a job it already knew", async () => {
    const t = setup();
    t.setListed([job({ id: "a", title: "Draft replies" })]);
    await t.service.refresh();
    t.setListed([
      job({ id: "a", title: "Draft replies", status: "done" }),
      job({ id: "z", title: "Old import", status: "done" }),
    ]);
    await t.service.refresh();
    jest.advanceTimersByTime(1_600);
    expect(t.said).toEqual(["Draft replies is done."]);
  });

  it("shows a run lost to an app restart quietly", () => {
    const t = setup();
    t.service.update(job());
    t.service.update(
      job({
        status: "failed",
        detail: "The app closed mid-run",
        spokenSummary: "The Collabute app closed while Codex was working.",
      })
    );
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual([]);
    expect(t.chips).toEqual(["Draft replies"]);
  });

  it("does not read out a result that finished long ago", () => {
    const t = setup();
    t.service.update(job());
    t.service.update(
      job({ status: "done", finishedAt: "2026-10-23T08:00:00.000Z" })
    );
    jest.advanceTimersByTime(10_000);
    expect(t.said).toEqual([]);
  });

  it("drops a held line once it is too old to say", () => {
    const t = setup({ inMeeting: true });
    t.service.update(job());
    t.service.update(job({ status: "done", spokenSummary: "Done drafting." }));
    t.advanceClock(45 * 60_000);
    t.setUser({ inMeeting: false });
    jest.advanceTimersByTime(2_100);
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
      job({
        id: "old",
        status: "done",
        finishedAt: "2026-10-23T08:00:00.000Z",
      })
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
    expect(parseJobAction("watch:j1")).toEqual({
      action: "watch",
      jobId: "j1",
    });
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

  it("leaves nothing on the notch once results are older than the tray keeps", () => {
    const t = setup({ idleMs: 500 });
    t.service.update(
      job({
        id: "old",
        status: "done",
        finishedAt: "2026-10-23T09:00:00.000Z",
      })
    );
    t.service.update(
      job({
        id: "new",
        status: "done",
        finishedAt: "2026-10-23T10:04:00.000Z",
      })
    );
    expect(t.notch()).toEqual({
      running: 0,
      progress: 0,
      items: [expect.objectContaining({ id: "new", status: "done" })],
    });
  });
});

describe("AgentJobsService.lookup (a chat card's job by id)", () => {
  function lookupSetup(respond: (path: string) => Promise<unknown>): {
    service: AgentJobsService;
    requests: string[];
    published: () => AgentJob[];
    notch: () => NotchJobsMessage | null;
    said: string[];
  } {
    const requests: string[] = [];
    const said: string[] = [];
    let published: AgentJob[] = [];
    let notch: NotchJobsMessage | null = null;
    const service = new AgentJobsService({
      request: async (method, path) => {
        requests.push(`${method} ${path}`);
        return respond(path);
      },
      userState: () => idle,
      announce: ({ text }) => {
        said.push(text);
        return true;
      },
      showChip: () => {},
      chime: () => {},
      push: () => {},
      openConversation: () => {},
      setNotchJobs: (message) => {
        notch = message;
      },
      onJobsChanged: (jobs) => {
        published = jobs;
      },
    });
    return {
      service,
      requests,
      published: () => published,
      notch: () => notch,
      said,
    };
  }

  it("fetches a job missing from the list, adds it quietly and publishes", async () => {
    const older = job({ id: "old", status: "done", detail: "Merged" });
    const { service, requests, published, said } = lookupSetup(
      async () => older
    );
    expect(await service.lookup("old")).toEqual({
      status: "found",
      job: older,
    });
    expect(requests).toEqual(["GET /api/agent-jobs/old"]);
    expect(published().map((entry) => entry.id)).toEqual(["old"]);
    expect(said).toEqual([]);
    // Later pushes keep it current.
    service.update(job({ id: "old", status: "done", detail: "Merged #12" }));
    expect(published()[0]?.detail).toBe("Merged #12");
  });

  it("answers from the list without a request when it has the job", async () => {
    const { service, requests } = lookupSetup(async () => ({}));
    service.update(job({ id: "j1" }));
    expect((await service.lookup("j1")).status).toBe("found");
    expect(requests).toEqual([]);
  });

  it("is not_found on 404 and error on anything else", async () => {
    const missing = lookupSetup(async (path) => {
      throw new Error(`GET ${path} failed (404)`);
    });
    expect(await missing.service.lookup("gone")).toEqual({
      status: "not_found",
    });

    for (const failure of [
      new Error("GET /api/agent-jobs/x failed (502)"),
      new Error("Not signed in"),
      new TypeError("fetch failed"),
    ]) {
      const offline = lookupSetup(async () => {
        throw failure;
      });
      expect(await offline.service.lookup("x")).toEqual({ status: "error" });
    }
    const malformed = lookupSetup(async () => ({ nope: true }));
    expect(await malformed.service.lookup("x")).toEqual({ status: "error" });
  });

  it("counts as an error when the server doesn't answer in time", async () => {
    const hung = lookupSetup(() => new Promise(() => {}));
    const answer = hung.service.lookup("slow");
    jest.advanceTimersByTime(LOOKUP_TIMEOUT_MS - 1);
    let settled = false;
    void answer.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    jest.advanceTimersByTime(1);
    expect(await answer).toEqual({ status: "error" });
    expect(hung.published()).toEqual([]);
  });

  it("leaves a looked-up job out of the notch until a push confirms it", async () => {
    const stale = job({ id: "old", status: "running", title: "Old run" });
    const { service, notch, published } = lookupSetup(async () => stale);
    await service.lookup("old");
    expect(published().map((entry) => entry.id)).toEqual(["old"]);
    expect(notch()).toMatchObject({ running: 0, items: [] });

    service.update(job({ id: "old", status: "running", title: "Old run" }));
    expect(notch()?.running).toBe(1);
    expect(notch()?.items.map((item) => item.id)).toEqual(["old"]);
  });
});

describe("AgentJobsService.reset (sign-out, account switch)", () => {
  it("drops every job, including looked-up ones, and clears the notch", async () => {
    let published: AgentJob[] = [];
    let notch: NotchJobsMessage | null = null;
    const service = new AgentJobsService({
      request: async (_method, path) =>
        path === "/api/agent-jobs"
          ? { jobs: [job({ id: "a1" })] }
          : job({ id: "a-old", status: "done" }),
      userState: () => idle,
      announce: () => true,
      showChip: () => {},
      chime: () => {},
      push: () => {},
      openConversation: () => {},
      setNotchJobs: (message) => {
        notch = message;
      },
      onJobsChanged: (jobs) => {
        published = jobs;
      },
    });
    await service.refresh();
    await service.lookup("a-old");
    expect(
      service
        .list()
        .map((entry) => entry.id)
        .sort()
    ).toEqual(["a-old", "a1"]);

    service.reset();
    expect(service.list()).toEqual([]);
    expect(published).toEqual([]);
    expect(notch).toMatchObject({ running: 0, items: [] });
  });

  it("ignores a lookup or list that lands after the reset", async () => {
    let answerLookup!: (value: unknown) => void;
    let answerList!: (value: unknown) => void;
    const service = new AgentJobsService({
      request: (_method, path) =>
        new Promise((resolve) => {
          if (path === "/api/agent-jobs") answerList = resolve;
          else answerLookup = resolve;
        }),
      userState: () => idle,
      announce: () => true,
      showChip: () => {},
      chime: () => {},
      push: () => {},
      openConversation: () => {},
      setNotchJobs: () => {},
    });
    const lookup = service.lookup("a-old");
    const refresh = service.refresh();
    service.reset();
    answerLookup(job({ id: "a-old" }));
    answerList({ jobs: [job({ id: "a1" })] });
    expect(await lookup).toEqual({ status: "error" });
    await refresh;
    expect(service.list()).toEqual([]);
  });

  it("drops an action's answer that lands after the reset", async () => {
    let answer!: (value: unknown) => void;
    const service = new AgentJobsService({
      request: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      userState: () => idle,
      announce: () => true,
      showChip: () => {},
      chime: () => {},
      push: () => {},
      openConversation: () => {},
      setNotchJobs: () => {},
    });
    service.update(
      job({
        id: "a1",
        status: "needs_you",
        approval: { kind: "command", question: "Allow?" },
      })
    );
    const acting = service.act("approve", "a1");
    service.reset();
    answer(job({ id: "a1", status: "running" }));
    await acting;
    expect(service.list()).toEqual([]);
  });
});
