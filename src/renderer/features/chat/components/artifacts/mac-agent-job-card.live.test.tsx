import { afterEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import type { AgentJob, AgentJobLookup } from "@shared/agent-jobs";
import type { Artifact } from "@renderer/features/chat/components/types";
import {
  AGENT_JOBS_LIST_RETRY_MS,
  getAgentJobsSnapshot,
  resetAgentJobsStore,
} from "@renderer/features/activity/lib/agent-jobs-store";
import { MAC_AGENT_JOB_RETRY_MS, MacAgentJobCard } from "./mac-agent-job-card";

function job(overrides: Partial<AgentJob> = {}): AgentJob {
  return {
    id: "job-1",
    title: "Fix the flaky upload test",
    status: "running",
    detail: null,
    progress: null,
    conversationId: "job_job-1",
    spokenSummary: null,
    approval: null,
    error: null,
    watchable: false,
    createdAt: "2026-11-12T10:00:00.000Z",
    startedAt: "2026-11-12T10:00:05.000Z",
    finishedAt: null,
    ...overrides,
  };
}

function artifact(jobId = "job-1", restored = false): Artifact {
  return {
    id: `call-${jobId}`,
    type: "mac_agent_job",
    status: "complete",
    toolName: "delegateToAgent",
    data: {
      jobId,
      agent: "Claude Code",
      title: "Fix the upload test",
      ...(restored ? { restored: true } : {}),
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

type Timer = { fn: () => void; ms: number; repeat: boolean };

const globals = globalThis as Record<string, unknown>;
// DOM globals Base UI's Button and React's event system read.
const DOM_GLOBALS = [
  "HTMLElement",
  "HTMLButtonElement",
  "Element",
  "Node",
  "Event",
  "MouseEvent",
  "getComputedStyle",
] as const;
const saved: Record<string, unknown> = {
  window: globals.window,
  document: globals.document,
  IS_REACT_ACT_ENVIRONMENT: globals.IS_REACT_ACT_ENVIRONMENT,
  ...Object.fromEntries(DOM_GLOBALS.map((name) => [name, globals[name]])),
};
const realNow = Date.now;
const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
  Date.now = realNow;
  Object.assign(globals, saved);
});

/**
 * Mounts cards against a fake `window.collabute.agentJobs` and fake window
 * timers, so the test drives pushes, lookups and ticks itself.
 */
async function mount(
  artifacts: Artifact[],
  options: { list?: AgentJob[] | (() => Promise<AgentJob[]>) } = {}
) {
  const win = new Window();
  const timers = new Map<number, Timer>();
  let nextTimer = 1;
  Object.assign(win, {
    setTimeout: (fn: () => void, ms = 0) => {
      timers.set(nextTimer, { fn, ms, repeat: false });
      return nextTimer++;
    },
    clearTimeout: (id: number) => timers.delete(id),
    setInterval: (fn: () => void, ms = 0) => {
      timers.set(nextTimer, { fn, ms, repeat: true });
      return nextTimer++;
    },
    clearInterval: (id: number) => timers.delete(id),
  });

  const pushes: Array<(jobs: AgentJob[]) => void> = [];
  let listCalls = 0;
  let unsubscribed = 0;
  const lookups: Array<{
    jobId: string;
    answer: (result: AgentJobLookup) => void;
  }> = [];
  const acts: Array<{
    action: string;
    jobId: string;
    done: () => void;
  }> = [];
  Object.assign(win, {
    collabute: {
      agentJobs: {
        list: async () => {
          listCalls += 1;
          const list = options.list;
          return typeof list === "function" ? list() : (list ?? []);
        },
        onChange: (callback: (jobs: AgentJob[]) => void) => {
          pushes.push(callback);
          return () => {
            unsubscribed += 1;
          };
        },
        get: (jobId: string) => {
          const answer = deferred<AgentJobLookup>();
          lookups.push({ jobId, answer: answer.resolve });
          return answer.promise;
        },
        act: (action: string, jobId: string) => {
          const done = deferred<{ success: boolean }>();
          acts.push({
            action,
            jobId,
            done: () => done.resolve({ success: true }),
          });
          return done.promise;
        },
      },
    },
  });
  const winGlobals = win as unknown as Record<string, unknown>;
  Object.assign(globals, {
    window: win,
    document: win.document,
    IS_REACT_ACT_ENVIRONMENT: true,
    ...Object.fromEntries(
      DOM_GLOBALS.map((name) => [
        name,
        name === "getComputedStyle"
          ? win.getComputedStyle.bind(win)
          : winGlobals[name],
      ])
    ),
  });

  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const container = win.document.createElement("div");
  win.document.body.appendChild(container);
  const root = createRoot(container as never);
  await act(async () => {
    root.render(
      <>
        {artifacts.map((entry) => (
          <MacAgentJobCard key={entry.id} artifact={entry} />
        ))}
      </>
    );
  });
  const flush = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  await flush();

  let unmounted = false;
  const unmount = async () => {
    if (unmounted) return;
    unmounted = true;
    await act(async () => root.unmount());
    await win.happyDOM.close();
  };
  cleanups.push(unmount);

  return {
    html: () => container.innerHTML,
    button: (label: string) =>
      container.querySelector(`button[aria-label="${label}"]`) as
        | (HTMLButtonElement & { click: () => void })
        | null,
    subscriptions: () => pushes.length,
    listCalls: () => listCalls,
    unsubscribed: () => unsubscribed,
    push: (jobs: AgentJob[]) =>
      act(async () => {
        for (const callback of pushes) callback(jobs);
      }),
    lookups,
    answerLookup: async (index: number, result: AgentJobLookup) => {
      await act(async () => lookups[index]!.answer(result));
      await flush();
    },
    acts,
    timers,
    fire: async (timer: Timer) => {
      await act(async () => timer.fn());
      await flush();
    },
    click: async (label: string) => {
      await act(async () => {
        const target = container.querySelector(
          `button[aria-label="${label}"]`
        ) as { click: () => void } | null;
        if (!target) throw new Error(`no button "${label}"`);
        target.click();
      });
    },
    flush,
    act,
    unmount,
  };
}

describe("MacAgentJobCard (live)", () => {
  it("shares one job subscription across cards and moves on each push", async () => {
    const view = await mount([artifact("job-1"), artifact("job-2")], {
      list: [job(), job({ id: "job-2", title: "Open the PR" })],
    });
    expect(view.subscriptions()).toBe(1);
    expect(view.html()).toContain('data-job-state="running"');

    await view.push([
      job({
        status: "needs_you",
        approval: { kind: "command", question: "Allow bun test?" },
      }),
      job({ id: "job-2", title: "Open the PR" }),
    ]);
    expect(view.html()).toContain('data-job-state="needs_you"');
    expect(view.html()).toContain("Allow bun test?");

    await view.push([
      job({ status: "done", detail: "Fixed on fix/upload-test" }),
      job({ id: "job-2", title: "Open the PR" }),
    ]);
    expect(view.html()).toContain("Fixed on fix/upload-test");

    await view.unmount();
    expect(view.unsubscribed()).toBe(1);
  });

  it("looks up a job missing from the list and follows it once found", async () => {
    const view = await mount([artifact("job-1", true)]);
    expect(view.lookups.map((entry) => entry.jobId)).toEqual(["job-1"]);
    expect(view.html()).toContain('data-job-state="checking"');

    await view.answerLookup(0, {
      status: "found",
      job: job({ status: "done", detail: "Merged" }),
    });
    expect(view.html()).toContain('data-job-state="done"');
    expect(view.html()).toContain("Merged");
  });

  it("says no longer available only after a 404", async () => {
    const view = await mount([artifact("job-1", true)]);
    await view.answerLookup(0, { status: "not_found" });
    expect(view.html()).toContain('data-job-state="unavailable"');
    expect(view.html()).toContain("No longer available");
  });

  it("stays checking while offline, retries later, and clears the retry on unmount", async () => {
    const view = await mount([artifact("job-1", true)]);
    await view.answerLookup(0, { status: "error" });
    expect(view.html()).toContain('data-job-state="checking"');
    expect(view.html()).not.toContain("No longer available");

    const retries = [...view.timers.values()].filter(
      (timer) => timer.ms === MAC_AGENT_JOB_RETRY_MS && !timer.repeat
    );
    expect(retries).toHaveLength(1);
    await view.fire(retries[0]!);
    expect(view.lookups).toHaveLength(2);

    await view.answerLookup(1, { status: "error" });
    expect(
      [...view.timers.values()].some(
        (timer) => timer.ms === MAC_AGENT_JOB_RETRY_MS
      )
    ).toBe(true);
    await view.unmount();
    expect(
      [...view.timers.values()].some(
        (timer) => timer.ms === MAC_AGENT_JOB_RETRY_MS
      )
    ).toBe(false);
  });

  it("ticks the elapsed time while running and stops on unmount", async () => {
    Date.now = () => Date.parse("2026-11-12T10:01:05.000Z");
    const view = await mount([artifact()], { list: [job()] });
    expect(view.html()).toContain("Working · 1:00");

    const ticker = [...view.timers.values()].find(
      (timer) => timer.repeat && timer.ms === 1_000
    );
    expect(ticker).toBeDefined();
    Date.now = () => Date.parse("2026-11-12T10:01:07.000Z");
    await view.fire(ticker!);
    expect(view.html()).toContain("Working · 1:02");

    await view.unmount();
    expect([...view.timers.values()].some((timer) => timer.repeat)).toBe(false);
  });

  it("approves, denies and stops this job, disabled while busy", async () => {
    const waiting = job({
      status: "needs_you",
      approval: { kind: "command", question: "Allow bun test?" },
    });
    const view = await mount([artifact()], { list: [waiting] });
    const approve = "Approve Fix the flaky upload test";
    const deny = "Deny Fix the flaky upload test";

    await view.click(approve);
    expect(view.acts.map(({ action, jobId }) => [action, jobId])).toEqual([
      ["approve", "job-1"],
    ]);
    expect(view.button(approve)?.disabled).toBe(true);
    expect(view.button(deny)?.disabled).toBe(true);
    await view.act(async () => view.acts[0]!.done());
    await view.flush();
    expect(view.button(approve)?.disabled).toBe(false);

    await view.click(deny);
    expect(view.acts[1]).toMatchObject({ action: "deny", jobId: "job-1" });
    await view.act(async () => view.acts[1]!.done());
    await view.flush();

    await view.push([job()]);
    await view.click("Stop Fix the flaky upload test");
    expect(view.acts[2]).toMatchObject({ action: "cancel", jobId: "job-1" });
    expect(view.button("Stop Fix the flaky upload test")?.disabled).toBe(true);
  });

  it("shows a job started this turn as Starting until a push brings it", async () => {
    const view = await mount([artifact()]);
    expect(view.html()).toContain('data-job-state="starting"');
    expect(view.html()).toContain("Starting");

    await view.push([job()]);
    expect(view.html()).toContain('data-job-state="running"');
  });

  it("shows a job started this turn as Starting until the lookup finds it", async () => {
    const view = await mount([artifact()]);
    expect(view.html()).toContain('data-job-state="starting"');
    await view.answerLookup(0, { status: "found", job: job() });
    expect(view.html()).toContain('data-job-state="running"');
  });

  it("forgets the last account's jobs on sign-out and drops answers from before", async () => {
    let call = 0;
    let nextList!: (jobs: AgentJob[]) => void;
    const view = await mount([artifact("job-1"), artifact("job-2", true)], {
      list: () => {
        call += 1;
        if (call === 1) return Promise.resolve([job()]);
        return new Promise<AgentJob[]>((resolve) => {
          nextList = resolve;
        });
      },
    });
    expect(view.html()).toContain('data-job-state="running"');
    expect(view.lookups.map((entry) => entry.jobId)).toEqual(["job-2"]);

    await view.act(async () => resetAgentJobsStore());
    await view.flush();
    // job-1 is gone; nothing is looked up until the new list arrives.
    expect(view.html()).not.toContain('data-job-state="running"');
    expect(view.lookups).toHaveLength(1);
    expect(view.listCalls()).toBe(2);

    // The next account's list (main cleared its own on the switch).
    await view.act(async () => nextList([]));
    await view.flush();
    expect(view.lookups.map((entry) => entry.jobId)).toEqual([
      "job-2",
      "job-1",
      "job-2",
    ]);

    // The answer to the lookup from before the reset is ignored.
    await view.answerLookup(0, {
      status: "found",
      job: job({ id: "job-2", status: "done", detail: "Old account" }),
    });
    expect(view.html()).not.toContain("Old account");

    await view.answerLookup(2, { status: "not_found" });
    expect(view.html()).toContain('data-job-state="unavailable"');
  });

  it("loads the list again after a switch, retrying until it gets one", async () => {
    let call = 0;
    const view = await mount([artifact("job-1", true)], {
      list: async () => {
        call += 1;
        if (call === 1) return [job()];
        if (call === 2) throw new Error("main busy");
        return [];
      },
    });
    expect(view.html()).toContain('data-job-state="running"');

    // Switch account; main never pushes, and the first fetch fails.
    await view.act(async () => resetAgentJobsStore());
    await view.flush();
    expect(view.listCalls()).toBe(2);
    expect(getAgentJobsSnapshot().loaded).toBe(false);
    expect(view.lookups).toHaveLength(0);

    const retry = [...view.timers.values()].find(
      (timer) => timer.ms === AGENT_JOBS_LIST_RETRY_MS && !timer.repeat
    );
    expect(retry).toBeDefined();
    await view.fire(retry!);
    expect(view.listCalls()).toBe(3);
    expect(getAgentJobsSnapshot().loaded).toBe(true);
    // Loaded again: the card looks its job up for the new account.
    expect(view.lookups.map((entry) => entry.jobId)).toEqual(["job-1"]);
  });

  it("stops retrying the list once nothing is subscribed", async () => {
    let call = 0;
    const view = await mount([artifact("job-1", true)], {
      list: async () => {
        call += 1;
        if (call === 1) return [];
        throw new Error("main busy");
      },
    });
    await view.act(async () => resetAgentJobsStore());
    await view.flush();
    expect(
      [...view.timers.values()].some(
        (timer) => timer.ms === AGENT_JOBS_LIST_RETRY_MS
      )
    ).toBe(true);
    await view.unmount();
    expect(
      [...view.timers.values()].some(
        (timer) => timer.ms === AGENT_JOBS_LIST_RETRY_MS
      )
    ).toBe(false);
  });
});
