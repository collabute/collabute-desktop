import { randomUUID } from "node:crypto";
import { type AgentProcess, lastLine, spawnAgent } from "./agent-process";
import {
  agentEnv,
  binaryVersion,
  compareVersions,
  resolveBinary,
} from "./binaries";
import {
  flowAgentInstructions,
  FLOW_TOOLS_SERVER,
  startFlowToolsEndpoint,
} from "./flow-tools";
import { JsonRpcPeer, RpcError } from "./json-rpc";
import { RunChannel, toLocalRun } from "./run-channel";
import type {
  ApprovalDecision,
  ApprovalRequest,
  LocalAgent,
  LocalAgentStatus,
  LocalRun,
  RunOptions,
  StepKind,
} from "./types";

/** Oldest app-server we've tested the protocol against. */
export const CODEX_MIN_VERSION = "0.163.0";
const CLIENT_INFO = {
  name: "collabute_flow",
  title: "Collabute Flow",
  version: "1.0.0",
};
const TOKEN_ENV = "COLLABUTE_FLOW_TOOLS_TOKEN";

type CodexItem = {
  id: string;
  type: string;
  text?: string;
  command?: string;
  status?: string;
  server?: string;
  tool?: string;
  changes?: Array<{ path: string; kind?: unknown }>;
  query?: string;
};

type Account =
  | { type: "apiKey" }
  | { type: "chatgpt"; email: string | null; planType: string }
  | { type: string };

type Connection = { proc: AgentProcess; rpc: JsonRpcPeer };

async function connect(
  file: string,
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<Connection> {
  const proc = spawnAgent(file, ["app-server", ...args], { cwd, env });
  const rpc = new JsonRpcPeer((line) => {
    if (!proc.child.stdin.destroyed) proc.child.stdin.write(line);
  });
  proc.child.stdout.setEncoding("utf8");
  proc.child.stdout.on("data", (chunk: string) => rpc.feed(chunk));
  void proc.exited.then(({ code, signal }) => {
    const why = lastLine(proc.stderrTail()) ?? `exit ${code ?? signal}`;
    rpc.close(new Error(`Codex stopped (${why})`));
  });
  await rpc.request(
    "initialize",
    { clientInfo: CLIENT_INFO, capabilities: { experimentalApi: false } },
    30_000
  );
  rpc.notify("initialized");
  return { proc, rpc };
}

function describeAccount(account: Account | null): string | undefined {
  if (!account) return undefined;
  if (account.type === "chatgpt" && "planType" in account) {
    const plan = String(account.planType ?? "").replace(/^./, (c) =>
      c.toUpperCase()
    );
    return [`ChatGPT ${plan}`.trim(), account.email]
      .filter(Boolean)
      .join(" · ");
  }
  if (account.type === "apiKey") return "OpenAI API key";
  return account.type;
}

function stepKind(item: CodexItem): StepKind | null {
  switch (item.type) {
    case "commandExecution":
      return "command";
    case "fileChange":
      return "edit";
    case "mcpToolCall":
    case "dynamicToolCall":
      return "tool";
    case "webSearch":
      return "search";
    case "reasoning":
      return "think";
    default:
      return null;
  }
}

function stepTitle(item: CodexItem): string {
  switch (item.type) {
    case "commandExecution":
      return `Ran ${item.command ?? "a command"}`;
    case "fileChange": {
      const files = (item.changes ?? []).map((change) =>
        change.path.split("/").pop()
      );
      return files.length ? `Edited ${files.join(", ")}` : "Edited files";
    }
    case "mcpToolCall":
      return `Used ${item.server ?? "a"} ${item.tool ?? "tool"}`;
    case "webSearch":
      return item.query ? `Searched "${item.query}"` : "Searched the web";
    case "reasoning":
      return "Thinking";
    default:
      return item.type;
  }
}

const FAILED_ITEM = new Set(["failed", "declined", "error"]);

export class CodexAgent implements LocalAgent {
  readonly id = "codex" as const;

  /** `binary` overrides discovery (tests). */
  constructor(private readonly binary?: string) {}

  private locate(): Promise<string | null> {
    return this.binary ? Promise.resolve(this.binary) : resolveBinary("codex");
  }

  async detect(): Promise<LocalAgentStatus> {
    const path = await this.locate();
    if (!path) return { id: this.id, installed: false, signedIn: null };
    const version = await binaryVersion(path);
    if (version && compareVersions(version, CODEX_MIN_VERSION) < 0) {
      return {
        id: this.id,
        installed: true,
        path,
        version,
        signedIn: null,
        error: `Update Codex to ${CODEX_MIN_VERSION} or newer`,
      };
    }
    let conn: Connection | null = null;
    try {
      conn = await connect(path, process.env.HOME ?? "/", [], await agentEnv());
      const { account } = await conn.rpc.request<{ account: Account | null }>(
        "account/read",
        { refreshToken: false }
      );
      return {
        id: this.id,
        installed: true,
        path,
        version,
        signedIn: account !== null,
        account: describeAccount(account),
      };
    } catch (error) {
      return {
        id: this.id,
        installed: true,
        path,
        version,
        signedIn: null,
        error: (error as Error).message,
      };
    } finally {
      conn?.proc.kill();
    }
  }

  /**
   * Codex's own ChatGPT sign-in. Hands the browser URL to `openUrl` and
   * resolves when the user finishes (or the 10-minute window closes).
   */
  async signIn(
    openUrl: (url: string) => void
  ): Promise<{ success: boolean; error?: string }> {
    const path = await this.locate();
    if (!path) return { success: false, error: "Codex isn't installed" };
    const conn = await connect(
      path,
      process.env.HOME ?? "/",
      [],
      await agentEnv()
    );
    try {
      const completed = new Promise<{ success: boolean; error?: string }>(
        (resolve) => {
          const timer = setTimeout(
            () => resolve({ success: false, error: "Sign-in timed out" }),
            10 * 60_000
          );
          conn.rpc.onNotification = (method, params) => {
            if (method !== "account/login/completed") return;
            clearTimeout(timer);
            const p = params as { success: boolean; error: string | null };
            resolve({
              success: p.success,
              ...(p.error ? { error: p.error } : {}),
            });
          };
        }
      );
      const login = await conn.rpc.request<{ type: string; authUrl?: string }>(
        "account/login/start",
        { type: "chatgpt" }
      );
      if (!login.authUrl)
        return { success: false, error: `Unexpected login type ${login.type}` };
      openUrl(login.authUrl);
      return await completed;
    } finally {
      conn.proc.kill();
    }
  }

  async start(options: RunOptions): Promise<LocalRun> {
    const path = await this.locate();
    if (!path) throw new Error("Codex isn't installed");
    const channel = new RunChannel();
    const aborter = new AbortController();
    const ask = (request: ApprovalRequest): Promise<ApprovalDecision> =>
      channel.ask(request, options.approve, aborter.signal);
    const endpoint = await startFlowToolsEndpoint({
      host: options.tools,
      approve: ask,
      runId: options.runId ?? randomUUID(),
      signal: aborter.signal,
    });
    const config = [
      `mcp_servers.${FLOW_TOOLS_SERVER}.url="${endpoint.url}"`,
      `mcp_servers.${FLOW_TOOLS_SERVER}.bearer_token_env_var="${TOKEN_ENV}"`,
      // ask_user waits for a person.
      `mcp_servers.${FLOW_TOOLS_SERVER}.tool_timeout_sec=900`,
    ].flatMap((value) => ["-c", value]);

    let conn: Connection;
    try {
      conn = await connect(
        path,
        options.cwd,
        config,
        await agentEnv({ [TOKEN_ENV]: endpoint.token })
      );
    } catch (error) {
      await endpoint.close();
      throw error;
    }
    const { proc, rpc } = conn;
    const items = new Map<string, CodexItem>();
    let threadId = "";
    let turnId = "";
    let lastMessage = "";
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const finish = (result: Parameters<RunChannel["finish"]>[0]) => {
      if (channel.finished) return;
      if (timeout) clearTimeout(timeout);
      aborter.abort();
      channel.finish({
        sessionId: threadId || undefined,
        summary: lastMessage || undefined,
        ...result,
      });
      proc.kill();
      void endpoint.close();
    };

    rpc.onRequest = async (method, raw) => {
      const params = (raw ?? {}) as Record<string, unknown>;
      switch (method) {
        case "item/commandExecution/requestApproval": {
          const command = String(params.command ?? "a command");
          const network = Boolean(params.networkApprovalContext);
          const decision = await ask({
            id: String(params.approvalId ?? params.itemId),
            kind: network ? "network" : "command",
            title: network
              ? `Let Codex use the network for \`${command}\``
              : `Run \`${command}\``,
            detail:
              typeof params.reason === "string" ? params.reason : undefined,
            canAllowForRun: true,
            ...(network ? {} : { command }),
          });
          return {
            decision:
              decision === "allow"
                ? "accept"
                : decision === "allow_for_run"
                  ? "acceptForSession"
                  : "decline",
          };
        }
        case "item/fileChange/requestApproval": {
          const item = items.get(String(params.itemId));
          const files = (item?.changes ?? []).map((change) =>
            change.path.split("/").pop()
          );
          const decision = await ask({
            id: String(params.itemId),
            kind: "edit",
            title: files.length ? `Edit ${files.join(", ")}` : "Edit files",
            detail:
              typeof params.reason === "string" ? params.reason : undefined,
            canAllowForRun: true,
            paths: (item?.changes ?? []).map((change) => change.path),
          });
          return {
            decision:
              decision === "allow"
                ? "accept"
                : decision === "allow_for_run"
                  ? "acceptForSession"
                  : "decline",
          };
        }
        case "execCommandApproval":
        case "applyPatchApproval": {
          // Legacy (v1) approval shapes, kept for older servers.
          const command = Array.isArray(params.command)
            ? params.command.join(" ")
            : "";
          const decision = await ask({
            id: String(params.approvalId ?? params.callId),
            kind: method === "execCommandApproval" ? "command" : "edit",
            title:
              method === "execCommandApproval"
                ? `Run \`${command}\``
                : "Edit files",
            canAllowForRun: true,
          });
          return {
            decision:
              decision === "allow"
                ? "approved"
                : decision === "allow_for_run"
                  ? "approved_for_session"
                  : { denied: { rejection: "The user declined." } },
          };
        }
        case "mcpServer/elicitation/request":
          return { action: "decline", content: null, _meta: null };
        default:
          // Extra permission profiles, auth token refresh and the like: not ours to grant.
          throw new RpcError(`Collabute doesn't handle ${method}`, -32601);
      }
    };

    rpc.onNotification = (method, raw) => {
      const params = (raw ?? {}) as Record<string, unknown>;
      switch (method) {
        case "item/started":
        case "item/completed": {
          const item = params.item as CodexItem | undefined;
          if (!item) return;
          items.set(item.id, item);
          if (item.type === "agentMessage") {
            if (method === "item/completed" && item.text) {
              lastMessage = item.text;
              channel.push({ type: "message", text: item.text });
            }
            return;
          }
          const kind = stepKind(item);
          if (!kind || (kind === "think" && method === "item/started")) return;
          channel.push({
            type: "step",
            id: item.id,
            kind,
            title: stepTitle(item),
            status:
              method === "item/started"
                ? "started"
                : FAILED_ITEM.has(String(item.status))
                  ? "failed"
                  : "completed",
          });
          return;
        }
        case "mcpServer/startupStatus/updated": {
          const p = params as {
            name?: string;
            status?: string;
            error?: string | null;
          };
          if (p.name === FLOW_TOOLS_SERVER && p.status === "failed") {
            channel.push({
              type: "warning",
              text: `Flow's tools didn't connect: ${p.error ?? "unknown error"}`,
            });
          }
          return;
        }
        case "thread/tokenUsage/updated": {
          const usage = (
            params.tokenUsage as {
              total?: { inputTokens: number; outputTokens: number };
            }
          )?.total;
          if (usage)
            channel.push({
              type: "usage",
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
            });
          return;
        }
        case "turn/completed": {
          const turn = params.turn as {
            status: string;
            error?: { message: string } | null;
          };
          finish(
            turn.status === "completed"
              ? { status: "completed" }
              : turn.status === "interrupted"
                ? { status: "interrupted" }
                : {
                    status: "failed",
                    error: turn.error?.message ?? "Codex couldn't finish",
                  }
          );
          return;
        }
        case "error": {
          const p = params as {
            error?: { message?: string };
            willRetry?: boolean;
          };
          if (!p.willRetry)
            finish({
              status: "failed",
              error: p.error?.message ?? "Codex hit an error",
            });
          return;
        }
      }
    };

    void proc.exited.then(({ code, signal }) => {
      finish({
        status: "failed",
        error: `Codex stopped (${lastLine(proc.stderrTail()) ?? `exit ${code ?? signal}`})`,
      });
    });

    try {
      const { account } = await rpc.request<{ account: Account | null }>(
        "account/read",
        { refreshToken: false }
      );
      if (!account)
        throw new Error(
          "Codex is signed out. Sign in from Settings → Agents on this Mac."
        );
      const thread = await rpc.request<{
        thread: { id: string };
        model: string;
      }>(options.resume ? "thread/resume" : "thread/start", {
        ...(options.resume
          ? { threadId: options.resume, excludeTurns: true }
          : {}),
        cwd: options.cwd,
        // Unattended, Codex works like the user's own terminal: a sandbox
        // without network would make installs and pushes fail with no one
        // to ask. Otherwise writes stay inside the project, and anything
        // else (network, other folders, untrusted commands) asks.
        sandbox: options.unattended ? "danger-full-access" : "workspace-write",
        approvalPolicy: options.unattended ? "never" : "untrusted",
        developerInstructions: [
          flowAgentInstructions(options.tools),
          options.instructions,
        ]
          .filter(Boolean)
          .join("\n\n"),
        // thread/resume doesn't take a service name.
        ...(options.resume ? {} : { serviceName: CLIENT_INFO.name }),
      });
      threadId = thread.thread.id;
      channel.push({
        type: "started",
        sessionId: threadId,
        model: thread.model,
      });
      const turn = await rpc.request<{ turn: { id: string } }>("turn/start", {
        threadId,
        input: [{ type: "text", text: options.task, text_elements: [] }],
      });
      turnId = turn.turn.id;
    } catch (error) {
      finish({ status: "failed", error: (error as Error).message });
    }

    if (options.timeoutMs) {
      timeout = setTimeout(() => {
        void rpc
          .request("turn/interrupt", { threadId, turnId }, 10_000)
          .catch(() => undefined);
        setTimeout(
          () => finish({ status: "interrupted", error: "Took too long" }),
          10_000
        ).unref();
      }, options.timeoutMs);
    }

    return toLocalRun(this.id, channel, {
      steer: async (text) => {
        if (channel.finished) throw new Error("The run has ended");
        await rpc.request("turn/steer", {
          threadId,
          expectedTurnId: turnId,
          input: [{ type: "text", text, text_elements: [] }],
        });
      },
      interrupt: async () => {
        if (channel.finished) return;
        await rpc
          .request("turn/interrupt", { threadId, turnId }, 15_000)
          .catch(() => undefined);
        // turn/completed (status interrupted) normally follows; don't hang if it doesn't.
        setTimeout(() => finish({ status: "interrupted" }), 5_000).unref();
      },
    });
  }
}
