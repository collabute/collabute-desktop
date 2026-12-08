import { approvalParts } from "../../../shared/agent-jobs";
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
import { JobSessions } from "./job-sessions";
import type { ManagedRun } from "./local-agents-service";
import { LocalProjects, repoFromRemote } from "./projects";
import { RunChannel } from "./run-channel";
import type { Autonomy } from "./run-policy";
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

function setup(
  projects = [{ name: "collabute-desktop", path: "/repo" }],
  // Most tests drive the approval queue, so commands ask unless a test says not.
  autonomy: Autonomy | null = "commands"
) {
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
    ...(autonomy ? { autonomy: () => autonomy } : {}),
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

  it("says Flow can control this Mac, even with no agent or project", async () => {
    const jobs = new LocalAgentJobs({
      service: {
        start: async () => {
          throw new Error("no agents");
        },
        status: async () => {
          throw new Error("couldn't look");
        },
      },
      projects: { list: async () => [], resolve: async () => null },
      report: async () => {},
      macControl: async () => ({
        version: 1,
        accessibility: true,
        screenRecording: false,
      }),
    });
    expect(await jobs.presence()).toEqual({
      agents: [],
      projects: [],
      preferred: null,
      activeJobs: [],
      macControl: { version: 1, accessibility: true, screenRecording: false },
    });
  });

  it("leaves Mac control out where it isn't there", async () => {
    const { jobs } = setup();
    expect(await jobs.presence()).not.toHaveProperty("macControl");
    const windows = new LocalAgentJobs({
      service: { start: async () => ({}) as never, status: async () => [] },
      projects: { list: async () => [], resolve: async () => null },
      report: async () => {},
      macControl: async () => null,
    });
    expect(await windows.presence()).not.toHaveProperty("macControl");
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

  it("by default runs everything without asking, except a send", async () => {
    const { jobs, all, run } = setup(undefined, null);
    await jobs.start(start);
    expect(await run().approve("a1", "Run `git push`")).toBe("allow");
    await tick(10);
    expect(all().filter((e) => e.type === "needs_you")).toEqual([]);
    const send = run().options.approve(
      {
        id: "s1",
        kind: "send",
        title: 'Press "Send" on mail.google.com',
        canAllowForRun: false,
      },
      new AbortController().signal
    );
    await tick(10);
    expect(all().filter((e) => e.type === "needs_you")).toMatchObject([
      { approvalId: "s1", kind: "send" },
    ]);
    expect(jobs.decide("job-1", true, "s1")).toBe(true);
    expect(await send).toBe("allow");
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
      platform: "darwin",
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

  it("never gives computer-mode jobs the Mac tools off macOS", async () => {
    let options: RunOptions | null = null;
    const jobs = new LocalAgentJobs({
      service: {
        start: async (_id, runOptions) => {
          options = runOptions;
          return fakeRun(runOptions).run;
        },
        status: async () => [],
      },
      projects: { list: async () => [], resolve: async () => null },
      report: async () => {},
      mac: { call: async () => ({ ok: true }) },
      platform: "win32",
      scratchDir: () => "/scratch",
      flushMs: 5,
    });
    await jobs.start({
      jobId: "job-w",
      agent: "claude",
      title: "Fill the form",
      task: "Fill the form",
      mode: "computer",
    });
    expect((options as RunOptions | null)?.tools.mac).toBeUndefined();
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
    // What it acts on comes with it, for the notch; only the question is said.
    const script = `tell application "Finder"\n${"x".repeat(5_000)}`;
    const question = approvalQuestion("claude", {
      id: "y",
      kind: "send",
      title: "Run an AppleScript",
      detail: script,
      canAllowForRun: false,
    });
    expect(
      question.startsWith("Claude wants to run an AppleScript. Allow it?\n\n“")
    ).toBe(true);
    expect(approvalParts(question)).toEqual({
      ask: "Claude wants to run an AppleScript. Allow it?",
      preview: `${script.slice(0, 4_000)}… (+${script.length - 4_000} more characters)`,
    });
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

describe("Follow-ups", () => {
  function followUpSetup() {
    const dir = mkdtempSync(path.join(os.tmpdir(), "flow-sessions-"));
    const sessions = new JobSessions(() => path.join(dir, "sessions.json"));
    const runs: Array<{ agent: string } & ReturnType<typeof fakeRun>> = [];
    let failNextResume = false;
    const reports: MacAgentReport[] = [];
    const jobs = new LocalAgentJobs({
      service: {
        start: async (agent, options) => {
          if (options.resume && failNextResume) {
            failNextResume = false;
            throw new Error("No conversation found with session ID");
          }
          const run = { agent, ...fakeRun(options) };
          runs.push(run);
          return run.run;
        },
        status: async () => [],
      },
      projects: {
        list: async () => [],
        resolve: async (name) =>
          name === "collabute-desktop"
            ? { name, path: "/repo", repo: null, source: "found" as const }
            : null,
      },
      report: async (_jobId, events) => {
        reports.push(...events);
      },
      sessions,
      flushMs: 5,
    });
    const finishFirst = async () => {
      await jobs.start(start);
      runs[0]!.channel.push({ type: "started", sessionId: "sess-1" });
      runs[0]!.channel.finish({
        status: "completed",
        summary: "Fixed the upload test on fix/upload.",
        sessionId: "sess-1",
      });
      await tick(30);
    };
    return {
      jobs,
      runs,
      reports,
      sessions,
      dir,
      finishFirst,
      failResume: () => (failNextResume = true),
    };
  }

  const followUp: MacAgentStart = {
    jobId: "job-2",
    agent: "claude",
    title: "Open the PR",
    task: "Now open a PR for it",
    continues: "job-1",
  };

  it("remembers each job's session, folder and result on disk", async () => {
    const { finishFirst, dir } = followUpSetup();
    await finishFirst();
    const again = new JobSessions(() => path.join(dir, "sessions.json"));
    expect(await again.get("job-1")).toMatchObject({
      agent: "claude",
      sessionId: "sess-1",
      cwd: "/repo",
      mode: "code",
      task: "Fix the flaky upload test",
      summary: "Fixed the upload test on fix/upload.",
    });
  });

  it("continues the same agent session in the same folder", async () => {
    const { jobs, runs, finishFirst } = followUpSetup();
    await finishFirst();
    await jobs.start(followUp);
    expect(runs[1]!.options.resume).toBe("sess-1");
    expect(runs[1]!.options.cwd).toBe("/repo");
    expect(runs[1]!.options.task).toBe("Now open a PR for it");
  });

  it("hands another agent the earlier work instead of the session", async () => {
    const { jobs, runs, finishFirst } = followUpSetup();
    await finishFirst();
    await jobs.start({ ...followUp, agent: "codex", task: "Review it" });
    expect(runs[1]!.options.resume).toBeUndefined();
    expect(runs[1]!.options.cwd).toBe("/repo");
    expect(runs[1]!.options.task).toContain(
      "The earlier task: Fix the flaky upload test"
    );
    expect(runs[1]!.options.task).toContain(
      "How it ended: Fixed the upload test on fix/upload."
    );
    expect(runs[1]!.options.task).toEndWith("Now: Review it");
  });

  it("starts fresh with the earlier work when the session can't be continued", async () => {
    const { jobs, runs, reports, finishFirst, failResume } = followUpSetup();
    await finishFirst();
    failResume();
    await jobs.start(followUp);
    expect(runs).toHaveLength(2);
    expect(runs[1]!.options.resume).toBeUndefined();
    expect(runs[1]!.options.task).toContain("The earlier task:");
    // No failure reached the server.
    await tick(20);
    expect(
      reports.filter((r) => r.type === "done" && r.status === "failed")
    ).toEqual([]);
  });

  it("starts fresh when a continued run fails before doing anything", async () => {
    const { jobs, runs, finishFirst } = followUpSetup();
    await finishFirst();
    await jobs.start(followUp);
    runs[1]!.channel.finish({ status: "failed", error: "session not found" });
    await tick(20);
    expect(runs).toHaveLength(3);
    expect(runs[2]!.options.resume).toBeUndefined();
    expect(runs[2]!.options.task).toEndWith("Now: Now open a PR for it");
  });

  it("uses the server's copy of the earlier work when this Mac never ran it", async () => {
    const { jobs, runs } = followUpSetup();
    await jobs.start({
      ...followUp,
      project: "collabute-desktop",
      previous: { task: "Fix the login bug", summary: "Done on fix/login." },
    });
    expect(runs[0]!.options.resume).toBeUndefined();
    expect(runs[0]!.options.cwd).toBe("/repo");
    expect(runs[0]!.options.task).toContain(
      "The earlier task: Fix the login bug"
    );
  });

  it("asks for a project when the earlier run isn't on this Mac", async () => {
    const { jobs, reports } = followUpSetup();
    await jobs.start(followUp);
    await tick(20);
    expect(reports.at(-1)).toMatchObject({
      type: "done",
      status: "failed",
      error:
        "That earlier run isn't on this Mac. Say which project to work in.",
    });
  });

  it("parses a follow-up start without a project", () => {
    expect(
      parseLocalAgentCommand("local-agent:start", {
        jobId: "job-2",
        agent: "claude",
        title: "Open the PR",
        task: "Now open a PR for it",
        continues: "job-1",
        previous: { task: "Fix it", summary: "Fixed." },
      })
    ).toEqual({
      type: "start",
      jobId: "job-2",
      agent: "claude",
      title: "Open the PR",
      task: "Now open a PR for it",
      continues: "job-1",
      previous: { task: "Fix it", summary: "Fixed." },
    });
  });
});
