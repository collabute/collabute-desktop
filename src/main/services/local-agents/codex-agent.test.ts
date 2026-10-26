import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CodexAgent } from "./codex-agent";
import type { ApprovalRequest, RunEvent } from "./types";

/**
 * A stand-in `codex app-server` speaking the v2 protocol shapes we generated
 * from codex 0.163.0 (`codex app-server generate-ts`). It also calls Flow's
 * MCP endpoint the way Codex would, using the -c config and token env we pass.
 */
const FAKE_SERVER = String.raw`#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("codex-cli 0.163.0"); process.exit(0); }
let mode = "ok";
try { mode = fs.readFileSync(__dirname + "/mode", "utf8").trim() || "ok"; } catch {}
const config = {};
for (let i = 0; i < args.length; i++) if (args[i] === "-c") { const [k, ...v] = args[++i].split("="); config[k] = v.join("=").replace(/^"|"$/g, ""); }
const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
const waiting = new Map();
let buf = "";
process.stdin.on("data", (c) => {
  buf += c;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) onMessage(JSON.parse(line)); }
});
const ask = (method, params) => new Promise((resolve) => { const id = "srv" + Math.random(); waiting.set(id, resolve); send({ id, method, params }); });
async function callFlowNotify(text) {
  const url = config["mcp_servers.flow.url"];
  const token = process.env[config["mcp_servers.flow.bearer_token_env_var"]];
  const post = (body) => fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + token }, body: JSON.stringify(body) });
  await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake-codex", version: "0" } } });
  const res = await post({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "notify", arguments: { text } } });
  return res.status;
}
async function runTurn(params) {
  const item = { id: "c1", type: "commandExecution", command: "node test.js", status: "inProgress" };
  send({ method: "item/started", params: { threadId: "th1", turnId: "tu1", item } });
  if (mode === "slow") return; // wait for turn/interrupt
  const answer = await ask("item/commandExecution/requestApproval", { kind: "command", threadId: "th1", turnId: "tu1", itemId: "c1", startedAtMs: Date.now(), environmentId: null, command: "node test.js", reason: "Check the test" });
  const declined = answer.decision === "decline";
  send({ method: "item/completed", params: { threadId: "th1", turnId: "tu1", item: { ...item, status: declined ? "declined" : "completed" } } });
  const status = await callFlowNotify("Fixed add() in math.js");
  send({ method: "item/completed", params: { threadId: "th1", turnId: "tu1", item: { id: "m1", type: "agentMessage", text: declined ? "You declined, so I stopped." : "Fixed it. MCP " + status + " " + answer.decision } } });
  send({ method: "thread/tokenUsage/updated", params: { threadId: "th1", turnId: "tu1", tokenUsage: { total: { inputTokens: 120, outputTokens: 30 } } } });
  send({ method: "turn/completed", params: { threadId: "th1", turn: { id: "tu1", status: "completed", error: null } } });
}
function onMessage(m) {
  if (m.id !== undefined && !m.method) { const resolve = waiting.get(m.id); waiting.delete(m.id); resolve && resolve(m.result); return; }
  switch (m.method) {
    case "initialize": return send({ id: m.id, result: { userAgent: "fake", codexHome: "/tmp", platformFamily: "unix", platformOs: "macos" } });
    case "initialized": return;
    case "account/read": return send({ id: m.id, result: { account: mode === "signedout" ? null : { type: "chatgpt", email: "a@example.com", planType: "plus" }, requiresOpenaiAuth: true } });
    case "thread/start": return send({ id: m.id, result: { thread: { id: "th1" }, model: "gpt-test", cwd: m.params.cwd, approvalPolicy: m.params.approvalPolicy, sandbox: m.params.sandbox } });
    case "turn/start": send({ id: m.id, result: { turn: { id: "tu1" } } }); return void runTurn(m.params);
    case "turn/interrupt": send({ id: m.id, result: {} }); return send({ method: "turn/completed", params: { threadId: "th1", turn: { id: "tu1", status: "interrupted", error: null } } });
    default: if (m.id !== undefined) send({ id: m.id, error: { code: -32601, message: "nope" } });
  }
}
`;

let dir = "";
let fake = "";

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "fake-codex-"));
  fake = path.join(dir, "codex");
  await writeFile(fake, FAKE_SERVER);
  await chmod(fake, 0o755);
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function collect(events: AsyncIterable<RunEvent>): Promise<RunEvent[]> {
  const all: RunEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

/** agentEnv() passes an allowlist only, so the fake reads its mode from a file. */
async function withMode<T>(mode: string, fn: () => Promise<T>): Promise<T> {
  await writeFile(path.join(dir, "mode"), mode);
  try {
    return await fn();
  } finally {
    await writeFile(path.join(dir, "mode"), "ok");
  }
}

describe("CodexAgent (fake app-server)", () => {
  it("streams a turn: approval, Flow tool over MCP, message, usage, done", async () => {
    const notes: string[] = [];
    const approvals: ApprovalRequest[] = [];
    const run = await new CodexAgent(fake).start({
      task: "fix the test",
      cwd: dir,
      tools: { notify: (text) => notes.push(text), askUser: async () => "yes" },
      approve: async (request) => {
        approvals.push(request);
        return "allow_for_run";
      },
    });
    const events = await collect(run.events);
    const result = await run.done;

    expect(approvals).toHaveLength(1);
    expect(approvals[0]).toMatchObject({
      kind: "command",
      title: "Run `node test.js`",
      detail: "Check the test",
    });
    expect(notes).toEqual(["Fixed add() in math.js"]);
    expect(result.status).toBe("completed");
    // The fake echoes the MCP HTTP status and the decision we sent back.
    expect(result.summary).toBe("Fixed it. MCP 200 acceptForSession");
    expect(result.sessionId).toBe("th1");
    expect(events.find((e) => e.type === "usage")).toMatchObject({
      inputTokens: 120,
      outputTokens: 30,
    });
    expect(
      events
        .filter((e) => e.type === "step")
        .map((e) => e.type === "step" && e.status)
    ).toEqual(["started", "completed"]);
    expect(events.at(-1)?.type).toBe("done");
  });

  it("sends decline when the user says no", async () => {
    const run = await new CodexAgent(fake).start({
      task: "fix the test",
      cwd: dir,
      tools: { notify: () => {}, askUser: async () => "" },
      approve: async () => "deny",
    });
    const events = await collect(run.events);
    const step = events.filter((e) => e.type === "step").at(-1);
    expect(step).toMatchObject({ status: "failed" });
    expect((await run.done).summary).toBe("You declined, so I stopped.");
  });

  it("interrupts a running turn", async () => {
    await withMode("slow", async () => {
      const run = await new CodexAgent(fake).start({
        task: "slow",
        cwd: dir,
        tools: { notify: () => {}, askUser: async () => "" },
        approve: async () => "allow",
      });
      for await (const event of run.events) {
        if (event.type === "step") {
          await run.interrupt();
          break;
        }
      }
      expect((await run.done).status).toBe("interrupted");
    });
  });

  it("fails clearly when Codex is signed out", async () => {
    await withMode("signedout", async () => {
      const run = await new CodexAgent(fake).start({
        task: "x",
        cwd: dir,
        tools: { notify: () => {}, askUser: async () => "" },
        approve: async () => "allow",
      });
      const result = await run.done;
      expect(result.status).toBe("failed");
      expect(result.error).toContain("signed out");
    });
  });

  it("detects install, version and account", async () => {
    const status = await new CodexAgent(fake).detect();
    expect(status).toMatchObject({
      installed: true,
      signedIn: true,
      account: "ChatGPT Plus · a@example.com",
    });
  });
});
