import { execFile } from "node:child_process";
import path from "node:path";
import {
  createSdkMcpServer,
  type PermissionResult,
  type Query,
  query,
  type SDKMessage,
  type SDKUserMessage,
  tool,
} from "@anthropic-ai/claude-agent-sdk";
import { lastLine } from "./agent-process";
import {
  agentEnv,
  binaryVersion,
  compareVersions,
  resolveBinary,
} from "./binaries";
import {
  FLOW_AGENT_INSTRUCTIONS,
  FLOW_TOOLS,
  FLOW_TOOLS_SERVER,
} from "./flow-tools";
import { RunChannel, toLocalRun } from "./run-channel";
import type {
  ApprovalDecision,
  ApprovalRequest,
  FlowToolsHost,
  LocalAgent,
  LocalAgentStatus,
  LocalRun,
  RunOptions,
  StepKind,
} from "./types";

/** The Agent SDK pins the CLI it speaks to; older installs may miss features. */
export const CLAUDE_MIN_VERSION = "2.1.300";

const FLOW_TOOL_NAMES = Object.keys(FLOW_TOOLS).map(
  (name) => `mcp__${FLOW_TOOLS_SERVER}__${name}`
);
/** Read-only tools that never need the user. */
const READ_ONLY = new Set([
  "Read",
  "Glob",
  "Grep",
  "LS",
  "TodoWrite",
  "ToolSearch",
  ...FLOW_TOOL_NAMES,
]);
const EDIT_TOOLS = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]);

function stepKind(name: string): StepKind {
  if (name === "Bash" || name === "BashOutput" || name === "KillShell")
    return "command";
  if (EDIT_TOOLS.has(name)) return "edit";
  if (name === "Read" || name === "LS") return "read";
  if (
    name === "Grep" ||
    name === "Glob" ||
    name === "WebSearch" ||
    name === "WebFetch"
  )
    return "search";
  return "tool";
}

function describeTool(name: string, input: Record<string, unknown>): string {
  const file =
    typeof input.file_path === "string"
      ? path.basename(input.file_path)
      : undefined;
  if (name === "Bash" && typeof input.command === "string")
    return `Run \`${input.command}\``;
  if (EDIT_TOOLS.has(name)) return file ? `Edit ${file}` : "Edit a file";
  if (name === "Read") return file ? `Read ${file}` : "Read a file";
  if (name === "WebFetch" && typeof input.url === "string")
    return `Open ${input.url}`;
  if (name === "WebSearch" && typeof input.query === "string")
    return `Search "${input.query}"`;
  if (name.startsWith("mcp__"))
    return `Use ${name.split("__").slice(1).join(" ")}`;
  return `Use ${name}`;
}

function flowToolsServer(host: FlowToolsHost) {
  return createSdkMcpServer({
    name: FLOW_TOOLS_SERVER,
    version: "1.0.0",
    tools: [
      tool(
        "notify",
        FLOW_TOOLS.notify.description,
        FLOW_TOOLS.notify.inputSchema,
        async (args) => FLOW_TOOLS.notify.run(host, args)
      ),
      tool(
        "ask_user",
        FLOW_TOOLS.ask_user.description,
        FLOW_TOOLS.ask_user.inputSchema,
        async (args) => FLOW_TOOLS.ask_user.run(host, args)
      ),
    ],
  });
}

/** Messages we feed the SDK: the task first, then any steering, then end. */
class PromptStream {
  private queue: SDKUserMessage[] = [];
  private wake: (() => void) | null = null;
  private ended = false;

  push(text: string): void {
    this.queue.push({
      type: "user",
      message: { role: "user", content: text },
      parent_tool_use_id: null,
    } as SDKUserMessage);
    this.wake?.();
  }

  end(): void {
    this.ended = true;
    this.wake?.();
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<SDKUserMessage> {
    while (true) {
      const next = this.queue.shift();
      if (next) {
        yield next;
        continue;
      }
      if (this.ended) return;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
      this.wake = null;
    }
  }
}

type AuthStatus = {
  loggedIn?: boolean;
  authMethod?: string;
  email?: string;
  subscriptionType?: string;
};

function authStatus(
  file: string,
  env: NodeJS.ProcessEnv
): Promise<AuthStatus | null> {
  return new Promise((resolve) => {
    execFile(
      file,
      ["auth", "status"],
      { env, timeout: 10_000 },
      (_error, stdout) => {
        try {
          resolve(JSON.parse(stdout.toString()) as AuthStatus);
        } catch {
          resolve(null);
        }
      }
    );
  });
}

export class ClaudeAgent implements LocalAgent {
  readonly id = "claude" as const;

  /** `binary` overrides discovery (tests). */
  constructor(private readonly binary?: string) {}

  private locate(): Promise<string | null> {
    return this.binary ? Promise.resolve(this.binary) : resolveBinary("claude");
  }

  async detect(): Promise<LocalAgentStatus> {
    const file = await this.locate();
    if (!file) return { id: this.id, installed: false, signedIn: null };
    const version = await binaryVersion(file);
    if (version && compareVersions(version, CLAUDE_MIN_VERSION) < 0) {
      return {
        id: this.id,
        installed: true,
        path: file,
        version,
        signedIn: null,
        error: `Update Claude to ${CLAUDE_MIN_VERSION} or newer`,
      };
    }
    const status = await authStatus(file, await agentEnv());
    return {
      id: this.id,
      installed: true,
      path: file,
      version,
      signedIn: status ? Boolean(status.loggedIn) : null,
      account: status?.loggedIn
        ? [
            status.authMethod === "claude.ai"
              ? "Claude subscription"
              : status.authMethod,
            status.email,
          ]
            .filter(Boolean)
            .join(" · ")
        : undefined,
    };
  }

  async start(options: RunOptions): Promise<LocalRun> {
    const file = await this.locate();
    if (!file) throw new Error("Claude isn't installed");
    const channel = new RunChannel();
    const prompts = new PromptStream();
    const abortController = new AbortController();
    const allowedForRun = new Set<string>();
    const env = await agentEnv();
    let stderr = "";
    let sessionId: string | undefined;
    let lastMessage = "";
    let interrupted = false;
    // Each steer queues another user turn; the run ends after the last result.
    let turnsLeft = 1;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const finish = (result: Parameters<RunChannel["finish"]>[0]) => {
      if (channel.finished) return;
      if (timeout) clearTimeout(timeout);
      prompts.end();
      channel.finish({
        sessionId,
        summary: lastMessage || undefined,
        ...result,
      });
    };

    const canUseTool = async (
      toolName: string,
      input: Record<string, unknown>,
      context: { signal: AbortSignal; toolUseID: string }
    ): Promise<PermissionResult> => {
      // Read-only tools pass here, not via allowedTools, so this callback still sees every call.
      if (READ_ONLY.has(toolName) || allowedForRun.has(toolName))
        return { behavior: "allow", updatedInput: input };
      const request: ApprovalRequest = {
        id: context.toolUseID,
        kind:
          toolName === "Bash"
            ? "command"
            : EDIT_TOOLS.has(toolName)
              ? "edit"
              : toolName === "WebFetch"
                ? "network"
                : "tool",
        title: describeTool(toolName, input),
        detail:
          typeof input.description === "string" ? input.description : undefined,
        // "Every command for the rest of this run" is too broad to offer for Bash.
        canAllowForRun: toolName !== "Bash",
      };
      channel.push({ type: "approval", request });
      let decision: ApprovalDecision = "deny";
      try {
        decision = await options.approve(request, context.signal);
      } finally {
        channel.push({ type: "approval_resolved", id: request.id, decision });
      }
      if (decision === "allow_for_run") allowedForRun.add(toolName);
      return decision === "deny"
        ? {
            behavior: "deny",
            message:
              "The user declined this. Don't retry it; ask through Flow if you need another way.",
          }
        : { behavior: "allow", updatedInput: input };
    };

    let q: Query;
    try {
      q = query({
        prompt: prompts,
        options: {
          cwd: options.cwd,
          pathToClaudeCodeExecutable: file,
          env: env as Record<string, string>,
          abortController,
          permissionMode: "default",
          canUseTool,
          mcpServers: { [FLOW_TOOLS_SERVER]: flowToolsServer(options.tools) },
          // The user's own Claude settings and the project's CLAUDE.md, as in their terminal.
          settingSources: ["user", "project", "local"],
          systemPrompt: {
            type: "preset",
            preset: "claude_code",
            append: [FLOW_AGENT_INSTRUCTIONS, options.instructions]
              .filter(Boolean)
              .join("\n\n"),
          },
          stderr: (data) => {
            stderr = (stderr + data).slice(-4_000);
          },
        },
      });
    } catch (error) {
      throw new Error(`Claude couldn't start: ${(error as Error).message}`);
    }

    prompts.push(options.task);

    const consume = async () => {
      try {
        for await (const message of q as AsyncIterable<SDKMessage>) {
          handle(message);
          if (channel.finished) break;
        }
        finish(
          interrupted
            ? { status: "interrupted" }
            : { status: "failed", error: lastLine(stderr) ?? "Claude stopped" }
        );
      } catch (error) {
        finish(
          interrupted
            ? { status: "interrupted" }
            : {
                status: "failed",
                error: lastLine(stderr) ?? (error as Error).message,
              }
        );
      }
    };

    const handle = (message: SDKMessage) => {
      switch (message.type) {
        case "system":
          if (message.subtype === "init") {
            sessionId = message.session_id;
            channel.push({
              type: "started",
              sessionId,
              model: message.model,
              auth: message.apiKeySource,
            });
          }
          return;
        case "assistant": {
          if (message.parent_tool_use_id) return; // Subagent chatter.
          for (const block of message.message.content) {
            if (block.type === "text" && block.text.trim()) {
              lastMessage = block.text.trim();
              channel.push({ type: "message", text: lastMessage });
            } else if (block.type === "tool_use") {
              const input = (block.input ?? {}) as Record<string, unknown>;
              channel.push({
                type: "step",
                id: block.id,
                kind: stepKind(block.name),
                title: describeTool(block.name, input)
                  .replace(/^Run /, "Ran ")
                  .replace(/^Edit /, "Edited ")
                  .replace(/^Use /, "Used "),
                status: "started",
              });
            }
          }
          return;
        }
        case "user": {
          if (message.parent_tool_use_id) return;
          const content = message.message.content;
          if (!Array.isArray(content)) return;
          for (const block of content) {
            if (
              typeof block === "object" &&
              block &&
              "type" in block &&
              block.type === "tool_result"
            ) {
              const result = block as {
                tool_use_id: string;
                is_error?: boolean;
              };
              channel.push({
                type: "step",
                id: result.tool_use_id,
                kind: "other",
                title: "",
                status: result.is_error ? "failed" : "completed",
              });
            }
          }
          return;
        }
        case "result": {
          channel.push({
            type: "usage",
            inputTokens: message.usage?.input_tokens,
            outputTokens: message.usage?.output_tokens,
            costUsd: message.total_cost_usd,
          });
          if (message.subtype === "success") {
            if (message.result?.trim()) lastMessage = message.result.trim();
            turnsLeft -= 1;
            if (turnsLeft > 0 && !interrupted) return;
            finish(
              interrupted ? { status: "interrupted" } : { status: "completed" }
            );
          } else {
            finish(
              interrupted
                ? { status: "interrupted" }
                : {
                    status: "failed",
                    error:
                      message.errors?.join("; ") ||
                      message.subtype.replace(/_/g, " "),
                  }
            );
          }
          return;
        }
      }
    };

    void consume();

    if (options.timeoutMs) {
      timeout = setTimeout(() => {
        interrupted = true;
        void q.interrupt().catch(() => abortController.abort());
        setTimeout(
          () => finish({ status: "interrupted", error: "Took too long" }),
          10_000
        ).unref();
      }, options.timeoutMs);
    }

    return toLocalRun(this.id, channel, {
      steer: async (text) => {
        if (channel.finished) throw new Error("The run has ended");
        turnsLeft += 1;
        prompts.push(text);
      },
      interrupt: async () => {
        if (channel.finished) return;
        interrupted = true;
        await q.interrupt().catch(() => abortController.abort());
        setTimeout(() => {
          abortController.abort();
          finish({ status: "interrupted" });
        }, 5_000).unref();
      },
    });
  }
}
