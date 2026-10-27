import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { GrokAgent, grokApprovalTitle, grokStepTitle } from "./grok-agent";
import type { ApprovalRequest, RunEvent } from "./types";

const ACP_SDK = pathToFileURL(
  path.resolve(
    __dirname,
    "../../../../node_modules/@agentclientprotocol/sdk/dist/v1/stable/acp.js"
  )
).href;

/**
 * A stand-in `grok agent stdio` built on the ACP SDK's agent side, behaving
 * like Grok Build 1.0.70 did in L0: tool names without `kind`, permission
 * options including allow_always, stray string-id responses on stdout, and
 * Flow's tools reached over the http MCP server we pass in session/new.
 */
const FAKE_AGENT = String.raw`#!/usr/bin/env node
import fs from "node:fs";
import { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("grok 1.0.70 (fake) [stable]"); process.exit(0); }
if (args[0] === "models") { console.log("You are logged in with grok.com.\n\nDefault model: grok-4.7"); process.exit(0); }
const acp = await import("__ACP_SDK__");
const mode = (() => { try { return fs.readFileSync(here + "/mode", "utf8").trim(); } catch { return "ok"; } })();
// Grok's own internal replies, which the adapter must drop.
process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: "skills-reload", result: {} }) + "\n");
let mcp = null;
let cancelled = null;
const app = acp.agent({ name: "fake-grok" })
  .onRequest(acp.methods.agent.initialize, () => ({ protocolVersion: acp.PROTOCOL_VERSION, agentCapabilities: { mcpCapabilities: { http: true } }, authMethods: [] }))
  .onRequest(acp.methods.agent.session.new, ({ params }) => { mcp = params.mcpServers[0]; fs.writeFileSync(here + "/last-session.json", JSON.stringify(params)); return { sessionId: "s1" }; })
  .onNotification(acp.methods.agent.session.cancel, () => { cancelled?.(); })
  .onRequest(acp.methods.agent.session.prompt, async ({ params, client }) => {
    fs.appendFileSync(here + "/prompts.log", JSON.stringify(params.prompt[0].text) + "\n");
    const update = (u) => client.notify(acp.methods.client.session.update, { sessionId: "s1", update: u });
    await update({ sessionUpdate: "tool_call", toolCallId: "t1", title: "run_terminal_command", status: "pending" });
    if (mode === "slow") { await new Promise((r) => { cancelled = r; }); return { stopReason: "cancelled" }; }
    const permission = await client.request(acp.methods.client.session.requestPermission, {
      sessionId: "s1",
      toolCall: { toolCallId: "t1", title: "Execute " + String.fromCharCode(96) + "node test.js" + String.fromCharCode(96), kind: "execute" },
      options: [{ optionId: "yes", name: "Allow", kind: "allow_once" }, { optionId: "always", name: "Always", kind: "allow_always" }, { optionId: "no", name: "Reject", kind: "reject_once" }],
    });
    const picked = permission.outcome.outcome === "selected" ? permission.outcome.optionId : "cancelled";
    await update({ sessionUpdate: "tool_call_update", toolCallId: "t1", status: picked === "no" ? "failed" : "completed" });
    const headers = Object.fromEntries(mcp.headers.map((h) => [h.name, h.value]));
    const post = (body) => fetch(mcp.url, { method: "POST", headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify(body) });
    const mcpStatus = (await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "notify", arguments: { text: "Fixed add in math.js" } } })).status;
    await update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Picked " + picked + ", " } });
    await update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "MCP " + mcpStatus + "." } });
    return { stopReason: "end_turn" };
  });
app.connect(acp.ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
`;

let dir = "";
let fake = "";

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "fake-grok-"));
  fake = path.join(dir, "grok");
  // .mjs semantics without an extension: a package.json marks the folder ESM.
  await writeFile(path.join(dir, "package.json"), '{"type":"module"}');
  await writeFile(fake, FAKE_AGENT.replace("__ACP_SDK__", ACP_SDK));
  await chmod(fake, 0o755);
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function setMode(mode: string): Promise<void> {
  await writeFile(path.join(dir, "mode"), mode);
}

const noTools = { notify: () => {}, askUser: async () => "" };

async function collect(events: AsyncIterable<RunEvent>): Promise<RunEvent[]> {
  const all: RunEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

describe("GrokAgent (fake ACP agent)", () => {
  it("runs a turn: permission (never allow_always), Flow tool over MCP, message", async () => {
    await setMode("ok");
    const notes: string[] = [];
    const approvals: ApprovalRequest[] = [];
    const run = await new GrokAgent(fake).start({
      task: "fix the test",
      cwd: dir,
      tools: { notify: (text) => notes.push(text), askUser: async () => "" },
      approve: async (request) => {
        approvals.push(request);
        return "allow_for_run";
      },
    });
    const events = await collect(run.events);
    const result = await run.done;

    expect(approvals).toEqual([
      expect.objectContaining({
        kind: "command",
        title: "Run `node test.js`",
        canAllowForRun: false,
      }),
    ]);
    expect(notes).toEqual(["Fixed add in math.js"]);
    expect(result).toMatchObject({
      status: "completed",
      summary: "Picked yes, MCP 200.",
      sessionId: "s1",
    });
    const steps = events.filter((e) => e.type === "step");
    expect(steps.map((e) => e.type === "step" && [e.kind, e.status])).toEqual([
      ["command", "started"],
      ["command", "completed"],
    ]);
    // The first prompt carries Flow's instructions and the task.
    const prompts = await Bun.file(path.join(dir, "prompts.log")).text();
    expect(prompts).toContain("Flow, the user's voice assistant");
    expect(prompts).toContain("Task: fix the test");
    const session = await Bun.file(path.join(dir, "last-session.json")).json();
    expect(session.mcpServers[0]).toMatchObject({ type: "http", name: "flow" });
    expect(session.mcpServers[0].headers[0].value).toStartWith("Bearer ");
  });

  it("rejects when the user declines", async () => {
    await setMode("ok");
    const run = await new GrokAgent(fake).start({
      task: "x",
      cwd: dir,
      tools: noTools,
      approve: async () => "deny",
    });
    expect((await run.done).summary).toBe("Picked no, MCP 200.");
  });

  it("cancels a running turn", async () => {
    await setMode("slow");
    const run = await new GrokAgent(fake).start({
      task: "x",
      cwd: dir,
      tools: noTools,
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

  it("detects install and sign-in", async () => {
    expect(await new GrokAgent(fake).detect()).toMatchObject({
      installed: true,
      version: "1.0.70",
      signedIn: true,
    });
  });
});

describe("grokStepTitle", () => {
  it("turns Grok's tool names and titles into notch lines", () => {
    expect(grokStepTitle("run_terminal_command", { command: "echo hi" })).toBe(
      "Ran `echo hi`"
    );
    expect(grokStepTitle("Execute `echo hi`", {})).toBe("Ran `echo hi`");
    expect(grokStepTitle("read_file", { target_file: "/tmp/r/a.txt" })).toBe(
      "Read a.txt"
    );
    expect(grokStepTitle("Read `/tmp/r/a.txt`", {})).toBe("Read a.txt");
    expect(grokStepTitle("search_replace", { file_path: "/x/math.js" })).toBe(
      "Edited math.js"
    );
    expect(grokStepTitle("use_tool", { tool_name: "flow__notify" })).toBe(
      "Used flow notify"
    );
    expect(grokStepTitle("flow__notify", {})).toBe("Used flow notify");
    expect(grokStepTitle("search_tool", { query: "flow" })).toBe(
      'Searched "flow"'
    );
    expect(grokStepTitle('Search tools: "flow"', {})).toBe(
      'Search tools: "flow"'
    );
  });
});

describe("grokApprovalTitle", () => {
  it("shortens paths and says Run", () => {
    expect(grokApprovalTitle("Execute `node test.js`")).toBe(
      "Run `node test.js`"
    );
    expect(grokApprovalTitle("Edit `/var/folders/x/T/flow-l0-1/math.js`")).toBe(
      "Edit math.js"
    );
    expect(grokApprovalTitle("flow__notify")).toBe("flow__notify");
    expect(grokApprovalTitle(undefined)).toBe("Let Grok use a tool");
  });

  it("shortens Grok's path titles for steps", () => {
    expect(grokStepTitle("Edit `/tmp/r/math.js`", {})).toBe("Edited math.js");
    expect(grokStepTitle("List `/tmp/r`", {})).toBe("Listed r");
  });
});
