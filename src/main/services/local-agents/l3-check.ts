import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AgentJob } from "../../../shared/agent-jobs";
import type { VoiceTurnEvent } from "../../../shared/voice-agent";
import { makeRepo } from "./l0-check";
import type { LocalProjects } from "./projects";
import type { LocalAgentCommand } from "./socket-protocol";
import { LOCAL_AGENT_LABELS, type LocalAgentId } from "./types";

/**
 * Voice checks on DEV (COLLABUTE_LOCAL_AGENTS_L3_CHECK=claude, with
 * COLLABUTE_LOCAL_AGENTS_L3_SCENARIO=fix or steer_stop). A throwaway repo with
 * a failing test becomes a project and everything goes through Flow as if
 * spoken:
 *
 * - fix (L3): "Get Claude to fix the failing test…" → the job runs on this
 *   Mac → it ends with the line Flow speaks.
 * - steer_stop (L4): a longer job, then "Tell Claude to also…" and "Stop
 *   Claude" as voice turns, which must reach the run.
 * - lost_start, then lost_check (L4): a long job, the app is quit mid-run
 *   (by hand), and on the next launch (COLLABUTE_LOCAL_AGENTS_L3_JOB=<id>)
 *   the server must fail it with a line Flow says.
 *
 * Questions are answered as the notch does: a spoken "yeah, go ahead" goes
 * through Flow's yes/no reader, then to approve.
 */
export type L3Scenario =
  | "fix"
  | "steer_stop"
  | "lost_start"
  | "lost_check"
  | "real";

/**
 * real: a task on one of the user's real projects, said as
 * COLLABUTE_LOCAL_AGENTS_REAL_TASK, with COLLABUTE_LOCAL_AGENTS_REAL_STEER said
 * once it's under way. Questions are answered yes, as the user would at the
 * notch. Passes when the job ends done.
 */
export type L3RealTask = { say: string; steer?: string };

export type L3Report = {
  agent: LocalAgentId;
  scenario: L3Scenario;
  ok: boolean;
  spoken: Array<{ said: string; flow?: string }>;
  jobId?: string;
  statuses: string[];
  steps: string[];
  approvals: string[];
  commands: string[];
  spokenEnd?: string;
  fixed: boolean;
  seconds: number;
  notes: string[];
};

export type L3CheckDeps = {
  projects: Pick<LocalProjects, "add" | "forget">;
  /** Sends presence now and resolves once the server has it. */
  reportPresence(): Promise<void>;
  voiceTurn(
    transcript: string,
    conversationId?: string
  ): AsyncIterable<VoiceTurnEvent>;
  /** Flow's yes/no reader for a spoken answer to a question. */
  classify(question: string, transcript: string): Promise<"yes" | "no" | null>;
  onJob(listener: (job: AgentJob) => void): () => void;
  /** Socket commands this Mac received, oldest first. */
  commands(): LocalAgentCommand[];
  request(method: "GET" | "POST", path: string): Promise<unknown>;
  log(line: string): void;
};

const FINAL = new Set(["done", "failed", "cancelled"]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runL3Check(
  deps: L3CheckDeps,
  agent: LocalAgentId,
  scenario: L3Scenario = "fix",
  timeoutMs = 8 * 60_000,
  real?: L3RealTask
): Promise<L3Report> {
  const started = Date.now();
  const label = LOCAL_AGENT_LABELS[agent];
  const report: L3Report = {
    agent,
    scenario,
    ok: false,
    spoken: [],
    statuses: [],
    steps: [],
    approvals: [],
    commands: [],
    fixed: false,
    seconds: 0,
    notes: [],
  };
  if (scenario === "lost_check") return checkLostJob(deps, report, started);
  const commandsBefore = deps.commands().length;
  // A real task works in the user's own project; the others in a throwaway repo.
  const parent =
    scenario === "real"
      ? null
      : await mkdtemp(path.join(os.tmpdir(), "flow-l3-"));
  const dir = parent ? path.join(parent, "flow-l3-demo") : "";
  if (parent) {
    await makeRepo(dir);
    await deps.projects.add(dir);
  }
  let stopWatching = () => {};

  // The notch keeps one conversation going across turns; so does this.
  let conversationId: string | undefined;
  const say = async (transcript: string) => {
    deps.log(`saying: ${transcript}`);
    const turn: { said: string; flow?: string } = { said: transcript };
    report.spoken.push(turn);
    for await (const event of deps.voiceTurn(transcript, conversationId)) {
      // Like the notch: the turn is over at its reply.
      if (event.type === "reply") {
        turn.flow = event.spoken;
        conversationId = event.conversationId || conversationId;
        break;
      }
      if (event.type === "error")
        report.notes.push(`voice turn: ${event.error}`);
    }
    deps.log(`Flow said: ${turn.flow ?? "(nothing)"}`);
  };

  try {
    await deps.reportPresence();

    let latest: AgentJob | null = null;
    let finish: (job: AgentJob) => void = () => {};
    const finished = new Promise<AgentJob>((resolve) => {
      finish = resolve;
    });
    let jobId: string | null = null;
    const answered = new Set<string>();
    const handle = (job: AgentJob) => {
      if (!job.title.startsWith(`${label} ·`)) return;
      if (jobId && job.id !== jobId) return;
      if (!jobId && Date.parse(job.createdAt) < started) return;
      jobId ??= job.id;
      latest = job;
      report.jobId = job.id;
      if (report.statuses.at(-1) !== job.status)
        report.statuses.push(job.status);
      if (job.detail && report.steps.at(-1) !== job.detail)
        report.steps.push(job.detail);
      const question = job.approval?.question;
      // lost_start leaves its question open: the app dies while the run waits.
      if (
        scenario !== "lost_start" &&
        job.status === "needs_you" &&
        question &&
        !answered.has(question)
      ) {
        answered.add(question);
        report.approvals.push(question);
        void (async () => {
          // What happens when the user says it out loud at the notch.
          const answer = await deps.classify(question, "yeah, go ahead");
          deps.log(`"${question}" → ${answer}`);
          if (answer !== "yes")
            report.notes.push(`yes/no reader said ${answer}`);
          await deps.request(
            "POST",
            `/api/agent-jobs/${encodeURIComponent(job.id)}/${answer === "no" ? "deny" : "approve"}`
          );
        })().catch((error: Error) =>
          report.notes.push(`answer failed: ${error.message}`)
        );
      }
      if (FINAL.has(job.status)) finish(job);
    };
    stopWatching = deps.onJob(handle);

    await say(
      scenario === "real" && real
        ? real.say
        : scenario === "fix"
          ? `Get ${label} to fix the failing test in my flow-l3-demo project.`
          : scenario === "lost_start"
            ? `Get ${label} to delete the file math.js in my flow-l3-demo project with rm.`
            : `Get ${label} to add a subtract function with its own test to math.js in my flow-l3-demo project, then run all the tests.`
    );
    if (!jobId) {
      // The push may have raced the turn; the list has it either way.
      const body = (await deps.request("GET", "/api/agent-jobs")) as {
        jobs?: AgentJob[];
      };
      for (const job of body.jobs ?? []) handle(job);
    }
    if (!jobId) {
      report.notes.push("no job was started");
      return report;
    }

    if (scenario === "lost_start") {
      // Waiting on the user for over a minute, then the app is quit by hand.
      await sleep(70_000);
      report.ok = (latest as AgentJob | null)?.status === "needs_you";
      deps.log(
        `QUIT THE APP NOW; then relaunch with COLLABUTE_LOCAL_AGENTS_L3_JOB=${jobId}`
      );
      return report;
    }

    if (scenario === "real" && real?.steer) {
      // Once it's working, add to the task the way the user would.
      const goingBy = Date.now() + 120_000;
      while (
        Date.now() < goingBy &&
        (latest as AgentJob | null)?.status !== "running"
      )
        await sleep(1_000);
      await sleep(20_000);
      await say(real.steer);
    }

    if (scenario === "steer_stop") {
      // Let it get going, then talk to it the way the user would.
      const goingBy = Date.now() + 60_000;
      while (
        Date.now() < goingBy &&
        (latest as AgentJob | null)?.status !== "running"
      )
        await sleep(500);
      await sleep(3_000);
      await say(`Tell ${label} to also add a multiply function with a test.`);
      await sleep(2_000);
      await say(`Stop ${label}.`);
    }

    const timeout = new Promise<null>((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      timer.unref?.();
    });
    const job = await Promise.race([finished, timeout]);
    report.commands = deps
      .commands()
      .slice(commandsBefore)
      .map((command) => command.type);
    if (!job) {
      report.notes.push("timed out");
      await deps
        .request("POST", `/api/agent-jobs/${encodeURIComponent(jobId)}/cancel`)
        .catch(() => undefined);
      return report;
    }
    report.spokenEnd = job.spokenSummary ?? undefined;
    if (job.error) report.notes.push(`error: ${job.error}`);
    if (scenario === "real") {
      report.ok = job.status === "done" && Boolean(report.spokenEnd);
    } else if (scenario === "fix") {
      const math = await readFile(path.join(dir, "math.js"), "utf8").catch(
        () => ""
      );
      report.fixed = /a\s*\+\s*b/.test(math);
      report.ok =
        job.status === "done" && report.fixed && Boolean(report.spokenEnd);
    } else {
      report.ok =
        job.status === "cancelled" &&
        report.commands.includes("start") &&
        report.commands.includes("steer") &&
        report.commands.includes("stop");
    }
    return report;
  } finally {
    stopWatching();
    report.seconds = Math.round((Date.now() - started) / 1000);
    if (parent) {
      await deps.projects.forget(dir).catch(() => undefined);
      await deps.reportPresence().catch(() => undefined);
      await rm(parent, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

/** After a relaunch: the job the quit app was running must end, with a reason Flow says. */
async function checkLostJob(
  deps: L3CheckDeps,
  report: L3Report,
  started: number
): Promise<L3Report> {
  const jobId = process.env.COLLABUTE_LOCAL_AGENTS_L3_JOB;
  report.jobId = jobId;
  if (!jobId) {
    report.notes.push("set COLLABUTE_LOCAL_AGENTS_L3_JOB");
    return report;
  }
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    const body = (await deps.request("GET", "/api/agent-jobs")) as {
      jobs?: AgentJob[];
    };
    const job = body.jobs?.find((candidate) => candidate.id === jobId);
    if (job && report.statuses.at(-1) !== job.status)
      report.statuses.push(job.status);
    if (job && FINAL.has(job.status)) {
      report.spokenEnd = job.spokenSummary ?? undefined;
      report.ok = job.status === "failed" && Boolean(job.spokenSummary);
      break;
    }
    await sleep(3_000);
  }
  report.seconds = Math.round((Date.now() - started) / 1000);
  return report;
}
