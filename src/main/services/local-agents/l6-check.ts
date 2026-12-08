import type { AgentJob } from "../../../shared/agent-jobs";
import type { VoiceTurnEvent } from "../../../shared/voice-agent";
import { LOCAL_AGENT_LABELS, type LocalAgentId } from "./types";

/**
 * L6 check (COLLABUTE_LOCAL_AGENTS_L6_CHECK=claude): five computer-mode tasks
 * by voice on DEV, each in a real Mac app, while the mouse position is
 * sampled the whole time. Passes when every task did what it said, checked
 * by reading the app ourselves. Flow may move the mouse (the user decided
 * so on 2026-12-08), so cursor moves are reported, not failed.
 *
 * Needs the Mac unlocked (macOS hides windows from Accessibility while it's
 * locked) and Accessibility permission for the app.
 */
export type L6TaskReport = {
  name: string;
  said: string;
  flowStart?: string;
  flowEnd?: string;
  status?: string;
  approvals: string[];
  ok: boolean;
  seconds: number;
  notes: string[];
};

export type L6Report = {
  agent: LocalAgentId;
  ok: boolean;
  /** The cursor moved while the physical mouse was still: software moved it. Reported only. */
  cursorMoved: boolean;
  /** Cursor moves made by the user's own hand (ignored). */
  handMoves: number;
  cursorSamples: number;
  tasks: L6TaskReport[];
  notes: string[];
};

export type L6CheckDeps = {
  voiceTurn(
    transcript: string,
    conversationId?: string
  ): AsyncIterable<VoiceTurnEvent>;
  classify(question: string, transcript: string): Promise<"yes" | "no" | null>;
  onJob(listener: (job: AgentJob) => void): () => void;
  request(method: "GET" | "POST", path: string): Promise<unknown>;
  /** The notch helper's Accessibility bridge. */
  ax(
    op: string,
    args?: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
  log(line: string): void;
  /** Socket commands this Mac received, oldest first (for the locked-screen run). */
  commands?(): Array<{ type: string; mode?: string }>;
};

type Task = {
  name: string;
  say: (label: string) => string;
  /** Checks the result by reading the app ourselves (and Flow's last line). */
  verify: (deps: L6CheckDeps, flowEnd: string) => Promise<string | null>;
  cleanup?: (deps: L6CheckDeps) => Promise<void>;
};

const FINAL = new Set(["done", "failed", "cancelled"]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readApp(deps: L6CheckDeps, app: string): Promise<string> {
  const tree = await deps.ax("tree", { app, maxNodes: 1500 });
  return tree.ok === true ? String(tree.tree ?? "") : "";
}

const TASKS: Task[] = [
  {
    name: "calculator",
    say: (label) =>
      `Get ${label} to work out 128 times 47 with the Calculator app on my Mac, pressing its buttons, and tell me the result.`,
    verify: async (deps, flowEnd) => {
      const tree = await readApp(deps, "Calculator");
      if (!/6[,.]?016/.test(tree)) return "Calculator doesn't show 6016";
      return /6[,.]?016/.test(flowEnd) ? null : "Flow didn't say 6016";
    },
  },
  {
    name: "textedit",
    say: (label) =>
      `Get ${label} to open TextEdit on my Mac, start a new document and write "Flow was here" in it. Don't save it.`,
    verify: async (deps) =>
      (await readApp(deps, "TextEdit")).includes("Flow was here")
        ? null
        : "TextEdit doesn't show the text",
  },
  {
    name: "safari_form",
    say: (label) =>
      `Get ${label} to open https://httpbin.org/forms/post in Safari on my Mac, fill in the customer name as Flow check, pick a medium pizza, and submit the order.`,
    verify: async (deps) => {
      const tree = await readApp(deps, "Safari");
      return /"custname":\s*"Flow check"|Flow check/.test(tree) &&
        /form|custname/i.test(tree)
        ? null
        : "Safari doesn't show the submitted form";
    },
  },
  {
    name: "apps",
    say: (label) =>
      `Ask ${label} which apps are open on my Mac right now, using the Mac tools.`,
    verify: async (deps, flowEnd) => {
      // Flow's line names some of what's really open (usually the front app).
      const open = await deps.ax("apps");
      const names = ((open.apps as Array<{ name?: string }> | undefined) ?? [])
        .map((app) => (app.name ?? "").replace(/[^\p{L}\p{N} ]/gu, "").trim())
        .filter((name) => name.length > 1);
      return names.some((name) =>
        flowEnd.toLowerCase().includes(name.toLowerCase())
      )
        ? null
        : "Flow's answer names none of the open apps";
    },
  },
  {
    name: "safari_read",
    say: (label) =>
      `Get ${label} to tell me the title of the page that's open in Safari on my Mac.`,
    verify: async (_deps, flowEnd) =>
      /httpbin|post|form/i.test(flowEnd)
        ? null
        : "Flow didn't say the page title",
  },
];

export async function runL6Check(
  deps: L6CheckDeps,
  agent: LocalAgentId
): Promise<L6Report> {
  const label = LOCAL_AGENT_LABELS[agent];
  const report: L6Report = {
    agent,
    ok: false,
    cursorMoved: false,
    handMoves: 0,
    cursorSamples: 0,
    tasks: [],
    notes: [],
  };

  const trusted = await deps.ax("trusted");
  if (trusted.trusted !== true) {
    report.notes.push("Collabute has no Accessibility permission");
    return report;
  }
  const locked = await deps.ax("tree", { app: "Finder" });
  if (locked.code === "SCREEN_LOCKED") {
    return runLocked(deps, label, report);
  }

  // The cursor, sampled all along, to report whether software moved it:
  // macOS's hardware idle time doesn't reset for software-made moves.
  let last = await deps.ax("mouse");
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      await sleep(300);
      const point = await deps.ax("mouse");
      report.cursorSamples += 1;
      if (point.x !== last.x || point.y !== last.y) {
        if (Number(point.handIdle) < 1.5) report.handMoves += 1;
        else report.cursorMoved = true;
      }
      last = point;
    }
  })();

  let conversationId: string | undefined;
  try {
    for (const task of TASKS) {
      const started = Date.now();
      const entry: L6TaskReport = {
        name: task.name,
        said: task.say(label),
        approvals: [],
        ok: false,
        seconds: 0,
        notes: [],
      };
      report.tasks.push(entry);
      deps.log(`${task.name}: ${entry.said}`);

      let jobId: string | null = null;
      let finish: (job: AgentJob) => void = () => {};
      const finished = new Promise<AgentJob>((resolve) => {
        finish = resolve;
      });
      const answered = new Set<string>();
      const stop = deps.onJob((job) => {
        if (
          !job.title.startsWith(`${label} ·`) ||
          Date.parse(job.createdAt) < started
        )
          return;
        if (jobId && job.id !== jobId) return;
        jobId ??= job.id;
        const question = job.approval?.question;
        if (job.status === "needs_you" && question && !answered.has(question)) {
          answered.add(question);
          entry.approvals.push(question);
          void (async () => {
            const answer = await deps.classify(question, "yes, go ahead");
            await deps.request(
              "POST",
              `/api/agent-jobs/${encodeURIComponent(job.id)}/${answer === "no" ? "deny" : "approve"}`
            );
          })().catch((error: Error) =>
            entry.notes.push(`answer failed: ${error.message}`)
          );
        }
        if (FINAL.has(job.status)) finish(job);
      });
      try {
        for await (const event of deps.voiceTurn(entry.said, conversationId)) {
          if (event.type === "reply") {
            entry.flowStart = event.spoken;
            conversationId = event.conversationId || conversationId;
            break;
          }
          if (event.type === "error")
            entry.notes.push(`voice turn: ${event.error}`);
        }
        if (!jobId) {
          await sleep(3_000);
          const body = (await deps.request("GET", "/api/agent-jobs")) as {
            jobs?: AgentJob[];
          };
          const job = body.jobs?.find(
            (candidate) =>
              candidate.title.startsWith(`${label} ·`) &&
              Date.parse(candidate.createdAt) >= started
          );
          if (job) jobId = job.id;
          if (job && FINAL.has(job.status)) finish(job);
        }
        if (!jobId) {
          entry.notes.push("no job was started");
          continue;
        }
        const job = await Promise.race([
          finished,
          sleep(5 * 60_000).then(() => null),
        ]);
        if (!job) {
          entry.notes.push("timed out");
          await deps
            .request(
              "POST",
              `/api/agent-jobs/${encodeURIComponent(jobId)}/cancel`
            )
            .catch(() => undefined);
          continue;
        }
        entry.status = job.status;
        entry.flowEnd = job.spokenSummary ?? undefined;
        if (job.error) entry.notes.push(`error: ${job.error}`);
        const problem =
          job.status === "done"
            ? await task.verify(deps, entry.flowEnd ?? "")
            : `job ${job.status}`;
        if (problem) entry.notes.push(problem);
        entry.ok = !problem;
      } finally {
        stop();
        entry.seconds = Math.round((Date.now() - started) / 1000);
        deps.log(
          `${task.name}: ${entry.ok ? "pass" : "FAIL"} (${entry.seconds}s)`
        );
      }
    }
  } finally {
    sampling = false;
    await sampler;
  }
  report.ok = report.tasks.every((task) => task.ok);
  return report;
}

/**
 * With the screen locked no app can be used, but the whole path still can:
 * a voice request becomes a computer-mode job, the run on this Mac calls the
 * Mac tools, the helper answers SCREEN_LOCKED, and Flow says so. Passes when
 * the job ran in computer mode and its end says the Mac is locked.
 */
async function runLocked(
  deps: L6CheckDeps,
  label: string,
  report: L6Report
): Promise<L6Report> {
  report.notes.push(
    "The Mac is locked: ran the locked-screen path; real-app tasks need it unlocked"
  );
  const started = Date.now();
  const before = deps.commands?.().length ?? 0;
  const entry: L6TaskReport = {
    name: "locked_calculator",
    said: `Get ${label} to work out 128 times 47 with the Calculator app on my Mac, pressing its buttons, and tell me the result.`,
    approvals: [],
    ok: false,
    seconds: 0,
    notes: [],
  };
  report.tasks.push(entry);
  let finish: (job: AgentJob) => void = () => {};
  const finished = new Promise<AgentJob>((resolve) => {
    finish = resolve;
  });
  let jobId: string | null = null;
  const stop = deps.onJob((job) => {
    if (
      !job.title.startsWith(`${label} ·`) ||
      Date.parse(job.createdAt) < started
    )
      return;
    if (jobId && job.id !== jobId) return;
    jobId ??= job.id;
    if (job.status === "needs_you" && job.approval) {
      entry.approvals.push(job.approval.question);
      void deps
        .request(
          "POST",
          `/api/agent-jobs/${encodeURIComponent(job.id)}/approve`
        )
        .catch(() => undefined);
    }
    if (FINAL.has(job.status)) finish(job);
  });
  try {
    for await (const event of deps.voiceTurn(entry.said)) {
      if (event.type === "reply") {
        entry.flowStart = event.spoken;
        break;
      }
      if (event.type === "error")
        entry.notes.push(`voice turn: ${event.error}`);
    }
    const job = await Promise.race([
      finished,
      sleep(5 * 60_000).then(() => null),
    ]);
    if (!job) {
      entry.notes.push(jobId ? "timed out" : "no job was started");
      return report;
    }
    entry.status = job.status;
    entry.flowEnd = job.spokenSummary ?? undefined;
    const start = (deps.commands?.() ?? [])
      .slice(before)
      .find((command) => command.type === "start");
    const computer = start?.mode === "computer";
    if (!computer) entry.notes.push("the job didn't start in computer mode");
    const saidLocked = /lock/i.test(
      `${entry.flowEnd ?? ""} ${job.error ?? ""}`
    );
    if (!saidLocked) entry.notes.push("Flow didn't say the Mac is locked");
    entry.ok = computer && saidLocked;
    report.ok = entry.ok;
    return report;
  } finally {
    stop();
    entry.seconds = Math.round((Date.now() - started) / 1000);
  }
}
