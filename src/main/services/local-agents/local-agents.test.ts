import { describe, expect, it } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { agentEnv, compareVersions } from "./binaries";
import { startFlowToolsEndpoint } from "./flow-tools";
import { dropForeignResponses, stepKindOf } from "./grok-agent";
import { JsonRpcPeer, RpcError } from "./json-rpc";
import {
  LocalAgentsService,
  MAX_CONCURRENT_RUNS,
} from "./local-agents-service";
import { RunChannel, toLocalRun } from "./run-channel";
import type {
  LocalAgent,
  LocalAgentId,
  LocalAgentStatus,
  RunEvent,
} from "./types";

describe("JsonRpcPeer", () => {
  it("matches responses, answers server requests and routes notifications", async () => {
    const sent: Array<Record<string, unknown>> = [];
    const peer = new JsonRpcPeer((line) => sent.push(JSON.parse(line)));
    const notes: string[] = [];
    peer.onNotification = (method) => notes.push(method);
    peer.onRequest = async (method, params) => ({ echo: method, params });

    const pending = peer.request<{ ok: boolean }>("thread/start", {
      cwd: "/x",
    });
    expect(sent[0]).toEqual({
      id: 1,
      method: "thread/start",
      params: { cwd: "/x" },
    });
    // Split across chunks, like a pipe delivers it.
    peer.feed('{"id":1,"res');
    peer.feed('ult":{"ok":true}}\n{"method":"turn/started","params":{}}\n');
    expect(await pending).toEqual({ ok: true });
    expect(notes).toEqual(["turn/started"]);

    peer.feed('{"id":"srv1","method":"item/x","params":{"a":1}}\n');
    await Bun.sleep(0);
    expect(sent.at(-1)).toEqual({
      id: "srv1",
      result: { echo: "item/x", params: { a: 1 } },
    });
  });

  it("turns error replies and closes into rejections", async () => {
    const peer = new JsonRpcPeer(() => {});
    const failing = peer.request("x");
    peer.feed('{"id":1,"error":{"code":-32601,"message":"nope"}}\n');
    await expect(failing).rejects.toBeInstanceOf(RpcError);
    const hanging = peer.request("y");
    peer.close(new Error("gone"));
    await expect(hanging).rejects.toThrow("gone");
    await expect(peer.request("z")).rejects.toThrow("gone");
  });

  it("ignores lines that aren't JSON", () => {
    const peer = new JsonRpcPeer(() => {});
    expect(() => peer.feed("WARN something\n")).not.toThrow();
  });
});

describe("RunChannel", () => {
  it("buffers events for a late reader and ends after done", async () => {
    const channel = new RunChannel();
    channel.push({ type: "message", text: "a" });
    channel.finish({ status: "completed", summary: "a" });
    channel.push({ type: "message", text: "ignored" });
    channel.finish({ status: "failed" });
    const seen: RunEvent["type"][] = [];
    for await (const event of channel.events) seen.push(event.type);
    expect(seen).toEqual(["message", "done"]);
    expect(await channel.done).toEqual({ status: "completed", summary: "a" });
  });
});

describe("binaries", () => {
  it("compares versions", () => {
    expect(compareVersions("0.163.0", "0.163.0")).toBe(0);
    expect(compareVersions("0.164.0", "0.163.9")).toBeGreaterThan(0);
    expect(compareVersions("2.1.99", "2.1.300")).toBeLessThan(0);
  });

  it("never hands Collabute secrets or provider keys to an agent", async () => {
    const keys = [
      "AI_GATEWAY_API_KEY",
      "COLLABUTE_API_URL",
      "ANTHROPIC_API_KEY",
      "OPENAI_API_KEY",
      "XAI_API_KEY",
    ];
    for (const key of keys) process.env[key] = "secret";
    try {
      const env = await agentEnv({ EXTRA: "1" });
      for (const key of keys) expect(env[key]).toBeUndefined();
      expect(env.HOME).toBeTruthy();
      expect(env.PATH).toContain("/");
      expect(env.EXTRA).toBe("1");
    } finally {
      for (const key of keys) delete process.env[key];
    }
  });
});

describe("Flow tools endpoint", () => {
  it("rejects requests without the run's token and serves MCP with it", async () => {
    const notes: string[] = [];
    const endpoint = await startFlowToolsEndpoint({
      host: { notify: (text) => notes.push(text), askUser: async () => "Yes" },
      approve: async () => "deny",
      runId: "run-1",
    });
    try {
      const post = (token: string, body: unknown) =>
        fetch(endpoint.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
      expect((await post("wrong", {})).status).toBe(401);
      const call = await post(endpoint.token, {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "ask_user",
          arguments: { question: "Push?", options: ["Yes", "No"] },
        },
      });
      expect(call.status).toBe(200);
      expect(await call.text()).toContain("The user answered: Yes");
      await post(endpoint.token, {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "notify", arguments: { text: "hi" } },
      });
      expect(notes).toEqual(["hi"]);
    } finally {
      await endpoint.close();
    }
  });
});

describe("Grok helpers", () => {
  it("maps Grok's tool names to step kinds", () => {
    expect(stepKindOf(null, "run_terminal_command")).toBe("command");
    expect(stepKindOf(undefined, "search_replace")).toBe("edit");
    expect(stepKindOf("execute", "anything")).toBe("command");
    expect(stepKindOf(null, "read_file")).toBe("read");
    expect(stepKindOf(null, "use_tool")).toBe("tool");
  });

  it("drops Grok's replies to its own string-id requests", async () => {
    const lines = [
      '{"id":"skills-reload","result":{}}',
      '{"id":3,"result":{"ok":true}}',
      '{"method":"session/update","params":{}}',
      '{"id":"perm-1","method":"session/request_permission","params":{}}',
    ];
    const out: string[] = [];
    const stream = Readable.from([`${lines.join("\n")}\n`]).pipe(
      dropForeignResponses()
    );
    for await (const chunk of stream) out.push(chunk.toString());
    expect(out.join("").trim().split("\n")).toEqual(lines.slice(1));
  });
});

describe("LocalAgentsService", () => {
  function fakeAgent(
    id: LocalAgentId,
    detect?: () => Promise<LocalAgentStatus>
  ): LocalAgent & { channels: RunChannel[] } {
    const channels: RunChannel[] = [];
    return {
      id,
      channels,
      detect:
        detect ??
        (async () => {
          throw new Error("boom");
        }),
      start: async () => {
        const channel = new RunChannel();
        channels.push(channel);
        return toLocalRun(id, channel, {
          steer: async () => {},
          interrupt: async () => channel.finish({ status: "interrupted" }),
        });
      },
    };
  }

  const options = {
    task: "fix the upload test",
    cwd: "/tmp",
    tools: { notify: () => {}, askUser: async () => "" },
    approve: async () => "allow" as const,
  };

  function service(
    extra: Partial<ConstructorParameters<typeof LocalAgentsService>[0]> = {}
  ) {
    const agents = {
      codex: fakeAgent("codex"),
      claude: fakeAgent("claude"),
      grok: fakeAgent("grok"),
    };
    return { agents, service: new LocalAgentsService({ agents, ...extra }) };
  }

  it("limits concurrent runs and keeps the Mac awake per run", async () => {
    const awake: string[] = [];
    let next = 0;
    const { agents, service: s } = service({
      keepAwake: {
        start: () => (awake.push(`start${next}`), next++),
        stop: (id) => awake.push(`stop${id}`),
      },
    });
    const runs = [];
    for (let i = 0; i < MAX_CONCURRENT_RUNS; i++)
      runs.push(await s.start("codex", options));
    await expect(s.start("codex", options)).rejects.toThrow("Already running");
    agents.codex.channels[0]?.finish({ status: "completed" });
    await runs[0]?.done;
    await Bun.sleep(5);
    expect(s.activeRuns).toBe(MAX_CONCURRENT_RUNS - 1);
    await s.interruptAll();
    await Bun.sleep(5);
    expect(s.activeRuns).toBe(0);
    expect(awake).toEqual(["start0", "start1", "stop0", "stop1"]);
  });

  it("tracks a snapshot through approval, steps and done, and replays to late readers", async () => {
    const { agents, service: s } = service();
    const changes: string[] = [];
    s.onChange((snap) => changes.push(snap.state));
    const run = await s.start("claude", { ...options, jobId: "job-1" });
    const channel = agents.claude.channels[0]!;
    const request = {
      id: "a1",
      kind: "command" as const,
      title: "Run `bun test`",
      canAllowForRun: false,
    };
    channel.push({ type: "started", sessionId: "s1", model: "m" });
    channel.push({
      type: "step",
      id: "1",
      kind: "command",
      title: "Ran `bun test`",
      status: "started",
    });
    channel.push({ type: "approval", request });
    await Bun.sleep(5);
    expect(run.snapshot()).toMatchObject({
      state: "needs_you",
      pendingApproval: request,
      lastStep: "Ran `bun test`",
      steps: 1,
      jobId: "job-1",
    });
    expect(s.findByJob("job-1")?.runId).toBe(run.runId);
    channel.push({ type: "approval_resolved", id: "a1", decision: "allow" });
    channel.push({ type: "usage", inputTokens: 5 });
    channel.push({ type: "usage", outputTokens: 7 });
    channel.finish({ status: "completed", summary: "Done." });
    await run.done;
    await Bun.sleep(5);
    expect(run.snapshot()).toMatchObject({
      state: "completed",
      summary: "Done.",
      usage: { inputTokens: 5, outputTokens: 7 },
    });
    expect(run.snapshot().pendingApproval).toBeUndefined();
    expect(changes).toContain("needs_you");
    expect(changes.at(-1)).toBe("completed");
    // A reader that arrives after the end still sees everything.
    const replayed: string[] = [];
    for await (const event of run.stream()) replayed.push(event.type);
    expect(replayed).toEqual([
      "started",
      "step",
      "approval",
      "approval_resolved",
      "usage",
      "usage",
      "done",
    ]);
    expect(s.list().map((r) => r.runId)).toEqual([run.runId]);
  });

  it("lets two readers follow the same run live", async () => {
    const { agents, service: s } = service();
    const run = await s.start("grok", options);
    const read = async () => {
      const seen: string[] = [];
      for await (const event of run.stream()) seen.push(event.type);
      return seen;
    };
    const both = Promise.all([read(), read()]);
    const channel = agents.grok.channels[0]!;
    channel.push({ type: "message", text: "hi" });
    channel.finish({ status: "completed" });
    expect(await both).toEqual([
      ["message", "done"],
      ["message", "done"],
    ]);
  });

  it("writes a JSONL log per run and keeps the newest", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "la-logs-"));
    try {
      const { agents, service: s } = service({ logsDir: () => dir });
      const run = await s.start("codex", options);
      agents.codex.channels[0]!.push({ type: "message", text: "working" });
      agents.codex.channels[0]!.finish({ status: "completed" });
      await run.done;
      await Bun.sleep(30);
      const files = await readdir(path.join(dir, "local-agents"));
      expect(files).toHaveLength(1);
      const lines = (
        await readFile(path.join(dir, "local-agents", files[0]!), "utf8")
      )
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      expect(lines.map((line) => line.type)).toEqual([
        "run",
        "message",
        "done",
      ]);
      expect(lines[0]).toMatchObject({
        agent: "codex",
        task: "fix the upload test",
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("caches detection and survives an agent that throws", async () => {
    let calls = 0;
    const ok = async (): Promise<LocalAgentStatus> => (
      calls++, { id: "codex", installed: true, signedIn: true }
    );
    const s = new LocalAgentsService({
      agents: {
        codex: fakeAgent("codex", ok),
        claude: fakeAgent("claude"),
        grok: fakeAgent("grok"),
      },
    });
    const [a, b] = await Promise.all([s.status(), s.status()]);
    expect(a).toBe(b);
    await s.status();
    expect(calls).toBe(1);
    await s.status({ refresh: true });
    expect(calls).toBe(2);
    expect(
      a.filter((status) => status.error === "boom" && !status.installed)
    ).toHaveLength(2);
  });
});
