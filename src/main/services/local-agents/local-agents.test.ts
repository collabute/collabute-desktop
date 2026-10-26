import { describe, expect, it } from "bun:test";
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
import type { LocalAgent, LocalAgentId, RunEvent } from "./types";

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
      notify: (text) => notes.push(text),
      askUser: async () => "Yes",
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
    id: LocalAgentId
  ): LocalAgent & { channels: RunChannel[] } {
    const channels: RunChannel[] = [];
    return {
      id,
      channels,
      detect: async () => {
        throw new Error("boom");
      },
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

  it("limits concurrent runs, keeps the Mac awake per run, and survives detect errors", async () => {
    const awake: string[] = [];
    let next = 0;
    const codex = fakeAgent("codex");
    const service = new LocalAgentsService(
      {
        start: () => (awake.push(`start${next}`), next++),
        stop: (id) => awake.push(`stop${id}`),
      },
      { codex, claude: fakeAgent("claude"), grok: fakeAgent("grok") }
    );
    const options = {
      task: "t",
      cwd: "/tmp",
      tools: { notify: () => {}, askUser: async () => "" },
      approve: async () => "allow" as const,
    };
    const runs = [];
    for (let i = 0; i < MAX_CONCURRENT_RUNS; i++)
      runs.push(await service.start("codex", options));
    await expect(service.start("codex", options)).rejects.toThrow(
      "Already running"
    );
    codex.channels[0]?.finish({ status: "completed" });
    await runs[0]?.done;
    await Bun.sleep(0);
    expect(service.activeRuns).toBe(MAX_CONCURRENT_RUNS - 1);
    await service.interruptAll();
    await Bun.sleep(0);
    expect(service.activeRuns).toBe(0);
    expect(awake).toEqual(["start0", "start1", "stop0", "stop1"]);
    const statuses = await service.detectAll();
    expect(
      statuses.every((status) => status.error === "boom" && !status.installed)
    ).toBe(true);
  });
});
