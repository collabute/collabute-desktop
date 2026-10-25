import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  approvalQuestion,
  LocalAgentJobs,
  type MacAgentReport,
  type MacAgentStart,
} from "./local-agent-jobs";
import type { ManagedRun } from "./local-agents-service";
import { LocalProjects, repoFromRemote } from "./projects";
import { RunChannel } from "./run-channel";
import { parseLocalAgentCommand } from "./socket-protocol";
import type { ApprovalDecision, RunOptions } from "./types";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** A run the test drives: push events, ask for approvals, finish. */
function fakeRun(options: RunOptions) {
  const channel = new RunChannel();
  const steered: string[] = [];
  let interrupted = false;
  const run: ManagedRun = {
    runId: "run-1",
    agent: "claude",
    done: channel.done,
    snapshot: () => ({}) as never,
    stream: () => channel.events,
    steer: async (text) => {
      steered.push(text);
    },
    interrupt: async () => {
      interrupted = true;
      channel.finish({ status: "interrupted" });
    },
  };
  return {
    run,
    channel,
    steered,
    interrupted: () => interrupted,
    approve: (id: string, title = "Run `bun test upload.spec.ts`") =>
      options.approve(
        { id, kind: "command", title, canAllowForRun: true },
        new AbortController().signal
      ),
    options,
  };
}

function setup(projects = [{ name: "collabute-desktop", path: "/repo" }]) {
  const reports: Array<{ jobId: string; events: MacAgentReport[] }> = [];
  let current: ReturnType<typeof fakeRun> | null = null;
  const jobs = new LocalAgentJobs({
    service: {
      start: async (_id, options) => {
        current = fakeRun(options);
        return current.run;
      },
      status: async () => [
        { id: "claude", installed: true, version: "2.1.0", signedIn: true },
        { id: "codex", installed: false, signedIn: null },
        { id: "grok", installed: true, version: "1.0.70", signedIn: false },
      ],
    },
    projects: {
      list: async () =>
        projects.map((p) => ({
          ...p,
          repo: "collabute/x",
          source: "found" as const,
        })),
      resolve: async (name) => {
        const p = projects.find((project) => project.name === name);
        return p ? { ...p, repo: null, source: "found" as const } : null;
      },
    },
    report: async (jobId, events) => {
      reports.push({ jobId, events });
    },
    flushMs: 5,
  });
  const all = () => reports.flatMap((r) => r.events);
  return { jobs, reports, all, run: () => current! };
}

const start: MacAgentStart = {
  jobId: "job-1",
  agent: "claude",
  title: "Fix the upload test",
  task: "Fix the flaky upload test",
  project: "collabute-desktop",
};

describe("LocalAgentJobs", () => {
  it("reports installed agents and project names, not paths", async () => {
    const { jobs } = setup();
    expect(await jobs.presence()).toEqual({
      agents: [
        { id: "claude", version: "2.1.0", signedIn: true },
        { id: "grok", version: "1.0.70", signedIn: false },
      ],
      projects: [{ name: "collabute-desktop", repo: "collabute/x" }],
      preferred: null,
      activeJobs: [],
    });
  });

  it("runs the job in the project folder and reports start, steps and the end", async () => {
    const { jobs, all, run } = setup();
    await jobs.start(start);
    expect(run().options.cwd).toBe("/repo");
    expect(run().options.task).toBe("Fix the flaky upload test");
    expect(run().options.instructions).toContain("new git branch");
    expect(run().options.tools.browser).toBeUndefined();

    run().channel.push({
      type: "step",
      id: "s1",
      kind: "read",
      title: "Read upload.spec.ts",
      status: "started",
    });
    run().channel.push({
      type: "step",
      id: "s1",
      kind: "read",
      title: "Read upload.spec.ts",
      status: "completed",
    });
    run().channel.push({ type: "usage", inputTokens: 900, outputTokens: 120 });
    run().channel.finish({ status: "completed", summary: "Fixed the race." });
    await tick(20);

    expect(all()).toEqual([
      { type: "started", agent: "claude" },
      {
        type: "step",
        label: "Read upload.spec.ts",
        status: "started",
        key: "read",
      },
      { type: "usage", inputTokens: 900, outputTokens: 120 },
      { type: "done", status: "completed", summary: "Fixed the race." },
    ]);
    expect(jobs.has("job-1")).toBe(false);
  });

  it("asks one approval at a time and resolves the one the user answered", async () => {
    const { jobs, all, run } = setup();
    await jobs.start(start);
    const first = run().approve("a1");
    const second = run().approve("a2", "Edit `src/upload.ts`");
    await tick(10);
    expect(all().filter((e) => e.type === "needs_you")).toEqual([
      {
        type: "needs_you",
        approvalId: "a1",
        kind: "command",
        question: 'Claude wants to run "bun test upload.spec.ts". Allow it?',
      },
    ]);

    // An answer for an approval that isn't the open one is ignored.
    expect(jobs.decide("job-1", true, "a2")).toBe(false);
    expect(jobs.decide("job-1", true, "a1")).toBe(true);
    expect(await first).toBe("allow" satisfies ApprovalDecision);
    await tick(10);
    expect(
      all()
        .filter((e) => e.type === "needs_you")
        .at(-1)
    ).toMatchObject({
      approvalId: "a2",
      question: 'Claude wants to edit "src/upload.ts". Allow it?',
    });
    expect(jobs.decide("job-1", false)).toBe(true);
    expect(await second).toBe("deny");
    expect(all().filter((e) => e.type === "resumed")).toEqual([
      { type: "resumed", approved: true },
      { type: "resumed", approved: false },
    ]);
  });

  it("answers an agent's question with the user's next words", async () => {
    const { jobs, all, run } = setup();
    await jobs.start(start);
    const answer = run().options.tools.askUser("Which database?", [
      "staging",
      "local",
    ]);
    await tick(10);
    expect(all().at(-1)).toMatchObject({
      type: "needs_you",
      kind: "question",
      question: "Claude asks: Which database? (staging, local)",
    });
    await jobs.steer("job-1", "use staging");
    expect(await answer).toBe("use staging");
    // With no question open, words go to the agent.
    await jobs.steer("job-1", "add a test too");
    expect(run().steered).toEqual(["add a test too"]);
  });

  it("stops the run and denies anything it was waiting on", async () => {
    const { jobs, all, run } = setup();
    await jobs.start(start);
    const pending = run().approve("a1");
    await jobs.stop("job-1");
    expect(await pending).toBe("deny");
    expect(run().interrupted()).toBe(true);
    await tick(20);
    expect(all().at(-1)).toEqual({ type: "done", status: "interrupted" });
  });

  it("runs computer-mode jobs in the scratch folder with browser and Mac apps", async () => {
    const reports: MacAgentReport[] = [];
    let options: RunOptions | null = null;
    const mac = { call: async () => ({ ok: true }) };
    const browser = { call: async () => ({ ok: true as const, result: {} }) };
    const jobs = new LocalAgentJobs({
      service: {
        start: async (_id, runOptions) => {
          options = runOptions;
          return fakeRun(runOptions).run;
        },
        status: async () => [],
      },
      projects: { list: async () => [], resolve: async () => null },
      report: async (_jobId, events) => {
        reports.push(...events);
      },
      mac,
      browser,
      scratchDir: () => "/scratch",
      flushMs: 5,
    });
    await jobs.start({
      jobId: "job-c",
      agent: "claude",
      title: "Fill the RSVP form",
      task: "Fill the RSVP form in Safari",
      mode: "computer",
    });
    const started = options as RunOptions | null;
    expect(started?.cwd).toBe("/scratch");
    expect(started?.tools.mac).toBe(mac);
    expect(started?.tools.browser).toBe(browser);
    expect(started?.instructions).toContain("not coding");
    expect(reports[0]).toEqual({ type: "started", agent: "claude" });
  });

  it("ends the job with a reason when the project is gone", async () => {
    const { jobs, all } = setup([]);
    await jobs.start(start);
    await tick(10);
    expect(all()).toEqual([
      {
        type: "done",
        status: "failed",
        error: 'The project "collabute-desktop" isn\'t on this Mac any more.',
      },
    ]);
  });

  it("phrases approval questions for speech", () => {
    expect(
      approvalQuestion("grok", {
        id: "x",
        kind: "edit",
        title: "Write `README.md`",
        canAllowForRun: true,
      })
    ).toBe('Grok wants to write "README.md". Allow it?');
  });
});

describe("LocalProjects", () => {
  it("finds git checkouts, keeps the user's own first, and hides removed ones", async () => {
    const home = mkdtempSync(path.join(os.tmpdir(), "flow-projects-"));
    const repo = (dir: string, remote?: string) => {
      mkdirSync(path.join(home, dir, ".git"), { recursive: true });
      if (remote) {
        writeFileSync(
          path.join(home, dir, ".git", "config"),
          `[core]\n\tbare = false\n[remote "origin"]\n\turl = ${remote}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`
        );
      }
    };
    repo("Projects/api", "git@github.com:acme/api.git");
    repo("Documents/site", "https://github.com/acme/site");
    repo("code/api");
    mkdirSync(path.join(home, "Projects", "notes"), { recursive: true });
    const own = path.join(home, "elsewhere", "tool");
    mkdirSync(own, { recursive: true });

    let searchProtected = false;
    const projects = new LocalProjects({
      file: path.join(home, "projects.json"),
      home,
      searchProtected: () => searchProtected,
    });
    await projects.add(own);
    expect(
      (await projects.list()).map((p) => [p.name, p.repo, p.source])
    ).toEqual([
      ["tool", null, "added"],
      ["Projects/api", "acme/api", "found"],
      ["code/api", null, "found"],
    ]);

    searchProtected = true;
    expect(
      (await projects.list({ refresh: true })).map((p) => p.name)
    ).toContain("site");

    await projects.remove(path.join(home, "code", "api"));
    const after = await projects.list();
    expect(after.map((p) => p.name)).toEqual(["tool", "api", "site"]);
    expect((await projects.resolve("api"))?.path).toBe(
      path.join(home, "Projects", "api")
    );
  });

  it("reads owner/name from remotes", () => {
    expect(
      repoFromRemote("git@github.com:collabute/collabute-desktop.git")
    ).toBe("collabute/collabute-desktop");
    expect(repoFromRemote("https://github.com/acme/site/")).toBe("acme/site");
    expect(repoFromRemote("nonsense")).toBeNull();
  });
});

describe("parseLocalAgentCommand", () => {
  it("accepts well-formed commands and drops the rest", () => {
    expect(
      parseLocalAgentCommand("local-agent:start", { ...start, extra: 1 })
    ).toEqual({ type: "start", ...start });
    expect(
      parseLocalAgentCommand("local-agent:start", { ...start, agent: "cursor" })
    ).toBeNull();
    const { project: _project, ...noProject } = start;
    expect(parseLocalAgentCommand("local-agent:start", noProject)).toBeNull();
    expect(
      parseLocalAgentCommand("local-agent:start", {
        ...noProject,
        mode: "computer",
      })
    ).toEqual({ type: "start", ...noProject, mode: "computer" });
    expect(
      parseLocalAgentCommand("local-agent:decision", {
        jobId: "job-1",
        approved: true,
        approvalId: "a1",
      })
    ).toEqual({
      type: "decision",
      jobId: "job-1",
      approved: true,
      approvalId: "a1",
    });
    expect(
      parseLocalAgentCommand("local-agent:steer", { jobId: "j" })
    ).toBeNull();
    expect(parseLocalAgentCommand("local-agent:stop", { jobId: "j" })).toEqual({
      type: "stop",
      jobId: "j",
    });
    expect(parseLocalAgentCommand("other", { jobId: "j" })).toBeNull();
  });
});
