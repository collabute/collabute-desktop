import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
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
  flowAgentInstructions,
  flowToolHandler,
  flowTools,
  type FlowToolsContext,
  FLOW_TOOLS_SERVER,
} from "./flow-tools";
import {
  ClaudeTranscript,
  describeTool,
  EDIT_TOOLS,
} from "./claude-transcript";
import { RunChannel, toLocalRun } from "./run-channel";
import type {
  ApprovalRequest,
  LocalAgent,
  LocalAgentStatus,
  LocalRun,
  RunOptions,
} from "./types";

/** The Agent SDK pins the CLI it speaks to; older installs may miss features. */
export const CLAUDE_MIN_VERSION = "2.1.300";
/** How long to wait after a steered turn's result for a follow-up turn. */
const STEER_GRACE_MS = 4_000;

/** Read-only tools that never need the user. Flow's own tools (mcp__flow__*) ask inside when they must. */
const READ_ONLY = new Set([
  "Read",
  "Glob",
  "Grep",
  "LS",
  "TodoWrite",
  "ToolSearch",
]);
const FLOW_TOOL_PREFIX = `mcp__${FLOW_TOOLS_SERVER}__`;

function flowToolsServer(ctx: FlowToolsContext) {
  return createSdkMcpServer({
    name: FLOW_TOOLS_SERVER,
    version: "1.0.0",
    tools: flowTools(ctx.host).map((flowTool) =>
      tool(
        flowTool.name,
        flowTool.description,
        flowTool.inputSchema,
        flowToolHandler(flowTool, ctx) as never
      )
    ),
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
    const transcript = new ClaudeTranscript();
    let interrupted = false;
    // A steer sent mid-turn is usually folded into that turn, but one that
    // lands as the turn ends starts another. After a result that followed a
    // steer, wait briefly: more output means a new turn, silence means done.
    let steeredThisTurn = false;
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const finish = (result: Parameters<RunChannel["finish"]>[0]) => {
      if (channel.finished) return;
      if (timeout) clearTimeout(timeout);
      if (graceTimer) clearTimeout(graceTimer);
      prompts.end();
      channel.finish({
        sessionId: transcript.sessionId,
        summary: transcript.lastMessage || undefined,
        ...result,
      });
    };

    const canUseTool = async (
      toolName: string,
      input: Record<string, unknown>,
      context: { signal: AbortSignal; toolUseID: string }
    ): Promise<PermissionResult> => {
      // Read-only tools pass here, not via allowedTools, so this callback still sees every call.
      if (
        READ_ONLY.has(toolName) ||
        toolName.startsWith(FLOW_TOOL_PREFIX) ||
        allowedForRun.has(toolName)
      )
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
        ...(toolName === "Bash" && typeof input.command === "string"
          ? { command: input.command }
          : {}),
        ...(EDIT_TOOLS.has(toolName)
          ? {
              paths: [input.file_path, input.notebook_path].filter(
                (p): p is string => typeof p === "string"
              ),
            }
          : {}),
      };
      const decision = await channel.ask(
        request,
        options.approve,
        context.signal
      );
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
          ...(options.resume ? { resume: options.resume } : {}),
          pathToClaudeCodeExecutable: file,
          env: env as Record<string, string>,
          abortController,
          permissionMode: "default",
          canUseTool,
          mcpServers: {
            [FLOW_TOOLS_SERVER]: flowToolsServer({
              host: options.tools,
              approve: (request) =>
                channel.ask(request, options.approve, abortController.signal),
              runId: options.runId ?? randomUUID(),
              signal: abortController.signal,
            }),
          },
          // The user's own Claude settings and the project's CLAUDE.md, as in their terminal.
          settingSources: ["user", "project", "local"],
          systemPrompt: {
            type: "preset",
            preset: "claude_code",
            append: [flowAgentInstructions(options.tools), options.instructions]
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
      if (
        graceTimer &&
        (message.type === "assistant" || message.type === "user")
      ) {
        clearTimeout(graceTimer);
        graceTimer = undefined;
      }
      const { events, turnEnd } = transcript.handle(message);
      for (const event of events) channel.push(event);
      if (!turnEnd) return;
      if (turnEnd.status === "completed" && steeredThisTurn && !interrupted) {
        steeredThisTurn = false;
        graceTimer = setTimeout(() => finish(turnEnd), STEER_GRACE_MS);
        return;
      }
      finish(interrupted ? { status: "interrupted" } : turnEnd);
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
        steeredThisTurn = true;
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
