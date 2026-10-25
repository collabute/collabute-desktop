import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { LocalAgentsService } from "./local-agents-service";
import type {
  ApprovalRequest,
  FlowBrowser,
  LocalAgentId,
  LocalAgentStatus,
  RunResult,
} from "./types";

/**
 * L0 end-to-end check: for each signed-in agent, run a real task in a
 * throwaway git repo and prove start → stream → approval → Flow tool → result,
 * then a second run that we interrupt. Used by `scripts/local-agents-l0.ts`
 * and by the dev app (COLLABUTE_LOCAL_AGENTS_CHECK=1).
 */

export type ScenarioReport = {
  name: "fix_test" | "interrupt" | "steer" | "browser";
  passed: boolean;
  status?: RunResult["status"];
  durationMs: number;
  approvals: string[];
  flowToolCalls: string[];
  steps: number;
  summary?: string;
  error?: string;
  notes: string[];
};

export type AgentReport = {
  status: LocalAgentStatus;
  scenarios: ScenarioReport[];
};

const FIX_TASK =
  "The test in test.js fails. Run `node test.js` to see the failure, fix the bug in math.js, " +
  "run `node test.js` again to confirm it passes, then call the flow `notify` tool with a one-line summary.";

const STEER_TASK =
  "Run `sleep 3 && echo one` as a shell command and report the output.";
const STEER_TEXT =
  "Also run `echo steered-ok` as its own shell command and report that output too.";

const BROWSER_TASK =
  'Using the flow browser tools, open https://httpbin.org/forms/post, type "Flow check" into the Customer name field, ' +
  "then click the Submit order button. Then say in one sentence what the page shows.";

const TASKS: Record<ScenarioReport["name"], string> = {
  fix_test: "",
  interrupt: "",
  steer: STEER_TASK,
  browser: BROWSER_TASK,
};

const SLOW_TASK =
  "Run these shell commands one at a time, each as its own command: `sleep 4 && echo one`, " +
  "`sleep 4 && echo two`, `sleep 4 && echo three`, `sleep 4 && echo four`. Report each output.";

function exec(file: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { cwd }, (error) =>
      error ? reject(error) : resolve()
    );
  });
}

/** A git repo with one failing test (math.js subtracts); in `dir` when given. */
export async function makeRepo(dir?: string): Promise<string> {
  if (dir) await mkdir(dir, { recursive: true });
  else dir = await mkdtemp(path.join(os.tmpdir(), "flow-l0-"));
  await writeFile(
    path.join(dir, "math.js"),
    "exports.add = (a, b) => a - b;\n"
  );
  await writeFile(
    path.join(dir, "test.js"),
    'const assert = require("node:assert");\nconst { add } = require("./math");\nassert.strictEqual(add(2, 3), 5);\nconsole.log("ok");\n'
  );
  await exec("git", ["init", "-q"], dir);
  await exec("git", ["add", "."], dir);
  await exec(
    "git",
    [
      "-c",
      "user.name=Flow",
      "-c",
      "user.email=flow@collabute.ai",
      "commit",
      "-qm",
      "init",
    ],
    dir
  );
  return dir;
}

async function runScenario(
  service: LocalAgentsService,
  id: LocalAgentId,
  name: ScenarioReport["name"],
  log: (line: string) => void,
  browser?: FlowBrowser
): Promise<ScenarioReport> {
  const cwd = await makeRepo();
  const started = Date.now();
  const report: ScenarioReport = {
    name,
    passed: false,
    durationMs: 0,
    approvals: [],
    flowToolCalls: [],
    steps: 0,
    notes: [],
  };
  try {
    const run = await service.start(id, {
      task:
        name === "fix_test"
          ? FIX_TASK
          : name === "interrupt"
            ? SLOW_TASK
            : TASKS[name],
      cwd,
      timeoutMs: 6 * 60_000,
      tools: {
        notify: (text) => {
          report.flowToolCalls.push(`notify: ${text}`);
          log(`  [${id}] flow.notify: ${text}`);
        },
        askUser: async (question, options) => {
          report.flowToolCalls.push(`ask_user: ${question}`);
          return options[0] ?? "Yes";
        },
        ...(browser ? { browser } : {}),
      },
      approve: async (request: ApprovalRequest) => {
        report.approvals.push(`${request.kind}: ${request.title}`);
        log(`  [${id}] approval → allow: ${request.title}`);
        return "allow";
      },
    });
    let interruptSent = false;
    let interruptedAt = 0;
    let steered = false;
    let sawSteeredStep = false;
    for await (const event of run.stream()) {
      if (event.type === "step" && event.status === "started") {
        report.steps += 1;
        log(`  [${id}] step: ${event.title}`);
        if (/steered-ok/.test(event.title)) sawSteeredStep = true;
        if (name === "steer" && !steered) {
          steered = true;
          log(`  [${id}] steering`);
          void run
            .steer(STEER_TEXT)
            .catch((error: unknown) =>
              report.notes.push(`steer failed: ${(error as Error).message}`)
            );
        }
        if (
          name === "interrupt" &&
          event.kind === "command" &&
          !interruptSent
        ) {
          interruptSent = true;
          interruptedAt = Date.now();
          log(`  [${id}] interrupting`);
          void run.interrupt();
        }
      } else if (event.type === "started") {
        report.notes.push(
          `session ${event.sessionId ?? "?"}${event.model ? `, model ${event.model}` : ""}${event.auth ? `, auth ${event.auth}` : ""}`
        );
      } else if (event.type === "warning") {
        report.notes.push(`warning: ${event.text}`);
      } else if (event.type === "usage") {
        const bits = [
          event.inputTokens !== undefined ? `${event.inputTokens} in` : "",
          event.outputTokens !== undefined ? `${event.outputTokens} out` : "",
          event.costUsd !== undefined ? `~$${event.costUsd.toFixed(4)}` : "",
        ].filter(Boolean);
        if (bits.length) report.notes.push(`usage ${bits.join(", ")}`);
      }
    }
    const result = await run.done;
    report.status = result.status;
    report.summary = result.summary;
    report.error = result.error;
    if (name === "fix_test") {
      const fixed = (
        await readFile(path.join(cwd, "math.js"), "utf8")
      ).includes("a + b");
      if (!fixed) report.notes.push("math.js not fixed");
      if (report.approvals.length === 0)
        report.notes.push("no approval was requested");
      if (report.flowToolCalls.length === 0)
        report.notes.push("flow tool not called");
      report.passed =
        result.status === "completed" &&
        fixed &&
        report.flowToolCalls.length > 0;
    } else if (name === "browser") {
      const asked = report.approvals.some((approval) =>
        approval.startsWith("send:")
      );
      if (!asked)
        report.notes.push("the Submit click never asked for approval");
      report.passed = result.status === "completed" && asked;
    } else if (name === "steer") {
      const mentioned = /steered-ok/.test(result.summary ?? "");
      if (!sawSteeredStep) report.notes.push("no step ran the steered command");
      report.passed =
        result.status === "completed" && (sawSteeredStep || mentioned);
    } else {
      // Time from our interrupt to the run actually stopping.
      const stopMs = interruptedAt ? Date.now() - interruptedAt : 0;
      if (interruptedAt)
        report.notes.push(
          `stopped ${Math.round(stopMs / 1000)}s after interrupt`
        );
      report.passed =
        interruptSent && result.status === "interrupted" && stopMs < 30_000;
      if (!interruptSent)
        report.notes.push("never saw a command step to interrupt");
    }
  } catch (error) {
    report.error = (error as Error).message;
  } finally {
    report.durationMs = Date.now() - started;
    await rm(cwd, { recursive: true, force: true }).catch(() => undefined);
  }
  return report;
}

export async function runL0Check(
  service: LocalAgentsService,
  options: {
    agents?: LocalAgentId[];
    log?: (line: string) => void;
    /** The user's Chrome through Flow; adds the browser scenario. */
    browser?: FlowBrowser;
    /** Run only these scenarios. */
    scenarios?: ScenarioReport["name"][];
  } = {}
): Promise<AgentReport[]> {
  const log = options.log ?? ((line: string) => console.log(line));
  const statuses = await service.detectAll();
  const reports: AgentReport[] = [];
  for (const status of statuses) {
    if (options.agents && !options.agents.includes(status.id)) continue;
    log(
      `${status.id}: ${status.installed ? `installed ${status.version ?? "?"} at ${status.path}` : "not installed"}; ` +
        `signed in: ${status.signedIn}${status.account ? ` (${status.account})` : ""}${status.error ? `; ${status.error}` : ""}`
    );
    const report: AgentReport = { status, scenarios: [] };
    reports.push(report);
    if (!status.installed || status.signedIn === false) continue;
    const names = [
      "fix_test",
      "interrupt",
      "steer",
      ...(options.browser ? (["browser"] as const) : []),
    ] as const;
    for (const name of names) {
      if (options.scenarios && !options.scenarios.includes(name)) continue;
      log(`${status.id} › ${name}`);
      const scenario = await runScenario(
        service,
        status.id,
        name,
        log,
        options.browser
      );
      log(
        `${status.id} › ${name}: ${scenario.passed ? "PASS" : "FAIL"} (${scenario.status ?? "error"}, ${Math.round(scenario.durationMs / 1000)}s)` +
          `${scenario.error ? ` — ${scenario.error}` : ""}${scenario.notes.length ? ` [${scenario.notes.join("; ")}]` : ""}`
      );
      report.scenarios.push(scenario);
    }
  }
  return reports;
}
