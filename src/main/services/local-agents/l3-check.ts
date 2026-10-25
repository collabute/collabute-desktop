import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AgentJob } from "../../../shared/agent-jobs";
import type { VoiceTurnEvent } from "../../../shared/voice-agent";
import { makeRepo } from "./l0-check";
import type { LocalProjects } from "./projects";
import { LOCAL_AGENT_LABELS, type LocalAgentId } from "./types";

/**
 * L3 check (COLLABUTE_LOCAL_AGENTS_L3_CHECK=claude): the whole loop on DEV, as
 * if spoken. A throwaway repo with a failing test becomes a project, a voice
 * turn asks Flow to have the agent fix it, and we follow the job: the server
 * starts it on this Mac, approvals go through the API (as the notch would),
 * and the job ends with the line Flow speaks.
 */
export type L3Report = {
  agent: LocalAgentId;
  ok: boolean;
  spokenStart?: string;
  jobId?: string;
  statuses: string[];
  steps: string[];
  approvals: string[];
  spokenEnd?: string;
  fixed: boolean;
  seconds: number;
  notes: string[];
};

export type L3CheckDeps = {
  projects: Pick<LocalProjects, "add" | "forget">;
  /** Sends presence now and resolves once the server has it. */
  reportPresence(): Promise<void>;
  voiceTurn(transcript: string): AsyncIterable<VoiceTurnEvent>;
  onJob(listener: (job: AgentJob) => void): () => void;
  request(method: "GET" | "POST", path: string): Promise<unknown>;
  log(line: string): void;
};

const FINAL = new Set(["done", "failed", "cancelled"]);

export async function runL3Check(
  deps: L3CheckDeps,
  agent: LocalAgentId,
  timeoutMs = 8 * 60_000
): Promise<L3Report> {
  const started = Date.now();
  const label = LOCAL_AGENT_LABELS[agent];
  const report: L3Report = {
    agent,
    ok: false,
    statuses: [],
    steps: [],
    approvals: [],
    fixed: false,
    seconds: 0,
    notes: [],
  };
  const parent = await mkdtemp(path.join(os.tmpdir(), "flow-l3-"));
  const dir = path.join(parent, "flow-l3-demo");
  await makeRepo(dir);
  await deps.projects.add(dir);
  let stopWatching = () => {};
  try {
    await deps.reportPresence();

    // Jobs that show up from here on; the turn's tool result names ours.
    const seen = new Map<string, AgentJob>();
    let finish: (job: AgentJob) => void = () => {};
    const finished = new Promise<AgentJob>((resolve) => {
      finish = resolve;
    });
    let jobId: string | null = null;
    const approving = new Set<string>();
    const handle = (job: AgentJob) => {
      if (!job.title.startsWith(`${label} ·`)) return;
      seen.set(job.id, job);
      if (jobId && job.id !== jobId) return;
      jobId ??= job.id;
      report.jobId = job.id;
      if (report.statuses.at(-1) !== job.status)
        report.statuses.push(job.status);
      if (job.detail && report.steps.at(-1) !== job.detail)
        report.steps.push(job.detail);
      if (
        job.status === "needs_you" &&
        job.approval &&
        !approving.has(job.approval.question)
      ) {
        // What the notch's Allow button does.
        approving.add(job.approval.question);
        report.approvals.push(job.approval.question);
        deps.log(`approving: ${job.approval.question}`);
        void deps
          .request(
            "POST",
            `/api/agent-jobs/${encodeURIComponent(job.id)}/approve`
          )
          .catch((error: Error) =>
            report.notes.push(`approve failed: ${error.message}`)
          );
      }
      if (FINAL.has(job.status)) finish(job);
    };
    stopWatching = deps.onJob(handle);

    const transcript = `Get ${label} to fix the failing test in my flow-l3-demo project.`;
    deps.log(`saying: ${transcript}`);
    for await (const event of deps.voiceTurn(transcript)) {
      // Like the notch: the turn is over at its reply.
      if (event.type === "reply") {
        report.spokenStart = event.spoken;
        break;
      }
      if (event.type === "error")
        report.notes.push(`voice turn: ${event.error}`);
    }
    deps.log(`Flow said: ${report.spokenStart ?? "(nothing)"}`);
    if (!jobId) {
      // The push may have raced the turn; the list has it either way.
      const body = (await deps.request("GET", "/api/agent-jobs")) as {
        jobs?: AgentJob[];
      };
      const job = body.jobs?.find(
        (candidate) =>
          candidate.title.startsWith(`${label} ·`) &&
          Date.parse(candidate.createdAt) >= started
      );
      if (job) handle(job);
    }
    if (!jobId) {
      report.notes.push("no job was started");
      return report;
    }

    const timeout = new Promise<null>((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      timer.unref?.();
    });
    const job = await Promise.race([finished, timeout]);
    if (!job) {
      report.notes.push("timed out");
      await deps
        .request("POST", `/api/agent-jobs/${encodeURIComponent(jobId)}/cancel`)
        .catch(() => undefined);
      return report;
    }
    report.spokenEnd = job.spokenSummary ?? undefined;
    const math = await readFile(path.join(dir, "math.js"), "utf8").catch(
      () => ""
    );
    report.fixed = /a\s*\+\s*b/.test(math);
    report.ok =
      job.status === "done" && report.fixed && Boolean(report.spokenEnd);
    if (job.error) report.notes.push(`error: ${job.error}`);
    return report;
  } finally {
    stopWatching();
    report.seconds = Math.round((Date.now() - started) / 1000);
    await deps.projects.forget(dir).catch(() => undefined);
    await deps.reportPresence().catch(() => undefined);
    await rm(parent, { recursive: true, force: true }).catch(() => undefined);
  }
}
