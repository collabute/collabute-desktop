import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { Readable, Transform, Writable } from "node:stream";
import * as acp from "@agentclientprotocol/sdk";
import { lastLine, spawnAgent } from "./agent-process";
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
import { RunChannel, toLocalRun } from "./run-channel";
import type {
  ApprovalKind,
  ApprovalRequest,
  LocalAgent,
  LocalAgentStatus,
  LocalRun,
  RunOptions,
  StepKind,
} from "./types";

export const GROK_MIN_VERSION = "1.0.70";

const KIND_TO_STEP: Record<string, StepKind> = {
  read: "read",
  edit: "edit",
  delete: "edit",
  move: "edit",
  search: "search",
  execute: "command",
  think: "think",
  fetch: "search",
};

const KIND_TO_APPROVAL: Record<string, ApprovalKind> = {
  edit: "edit",
  delete: "edit",
  move: "edit",
  execute: "command",
  fetch: "network",
};

/** Grok names its tools (run_terminal_command, search_replace) and may omit `kind`. */
export function stepKindOf(
  kind: string | null | undefined,
  title: string | null | undefined
): StepKind {
  if (kind && KIND_TO_STEP[kind]) return KIND_TO_STEP[kind];
  const name = (title ?? "").toLowerCase();
  if (/terminal|command|shell|bash|exec/.test(name)) return "command";
  if (/replace|write|edit|patch|create_file|delete/.test(name)) return "edit";
  if (/read|view|list_dir/.test(name)) return "read";
  if (/search|grep|glob|find|fetch|web/.test(name)) return "search";
  return "tool";
}

const base = (file: string) => file.split("/").pop() ?? file;
const PAST_VERB: Record<string, string> = {
  Read: "Read",
  Edit: "Edited",
  List: "Listed",
  Delete: "Deleted",
  Move: "Moved",
  Write: "Wrote",
};

/** The shell line or files a permission request is about, from ACP's rawInput and locations. */
export function grokApprovalTarget(
  rawInput: unknown,
  locations: ReadonlyArray<{ path: string }> | null | undefined
): Pick<ApprovalRequest, "command" | "paths"> {
  const input =
    rawInput && typeof rawInput === "object"
      ? (rawInput as Record<string, unknown>)
      : {};
  const command = Array.isArray(input.command)
    ? input.command.filter((part) => typeof part === "string").join(" ")
    : typeof input.command === "string"
      ? input.command
      : undefined;
  const paths = [
    ...(locations ?? []).map((location) => location.path),
    ...[input.path, input.file_path, input.target_file].filter(
      (value): value is string => typeof value === "string"
    ),
  ];
  return {
    ...(command ? { command } : {}),
    ...(paths.length ? { paths: [...new Set(paths)] } : {}),
  };
}

/** Grok's permission titles ("Execute `x`", "Edit `/long/path/a.js`") in our words. */
export function grokApprovalTitle(title: string | null | undefined): string {
  const raw = title ?? "Let Grok use a tool";
  if (/^Execute /.test(raw)) return raw.replace(/^Execute /, "Run ");
  const onPath = raw.match(/^(Read|Edit|List|Delete|Move|Write) `(.+)`$/);
  return onPath ? `${onPath[1]} ${base(onPath[2]!)}` : raw;
}

/**
 * A notch-ready title for a Grok tool call. The first `tool_call` carries only
 * the tool name (`run_terminal_command`); the details are in `rawInput`.
 * Later updates bring Grok's own titles ("Execute `echo hi`", "Read `/a/b`"),
 * which we shorten the same way.
 */
export function grokStepTitle(
  title: string | null | undefined,
  rawInput: unknown
): string {
  const input = (
    rawInput && typeof rawInput === "object" ? rawInput : {}
  ) as Record<string, unknown>;
  const raw = title ?? "";
  if (/^Execute `/.test(raw)) return raw.replace(/^Execute /, "Ran ");
  const onPath = raw.match(/^(Read|Edit|List|Delete|Move|Write) `(.+)`$/);
  if (onPath) return `${PAST_VERB[onPath[1]!]} ${base(onPath[2]!)}`;
  if (raw && !/^[a-z0-9_]+$/.test(raw) && !/__/.test(raw)) return raw;
  if (typeof input.command === "string") return `Ran \`${input.command}\``;
  const file = [input.target_file, input.file_path, input.path].find(
    (v): v is string => typeof v === "string"
  );
  if (file)
    return /read|view/.test(raw)
      ? `Read ${base(file)}`
      : `Edited ${base(file)}`;
  const tool =
    typeof input.tool_name === "string"
      ? input.tool_name
      : /__/.test(raw)
        ? raw
        : undefined;
  if (tool) return `Used ${tool.replace(/__/g, " ")}`;
  if (typeof input.query === "string") return `Searched "${input.query}"`;
  return raw.replace(/_/g, " ");
}

/**
 * Grok writes replies to its own internal requests (ids like "skills-reload")
 * to stdout. Our requests use numeric ids, so drop string-id responses before
 * the ACP client logs them as unknown.
 */
export function dropForeignResponses(): Transform {
  let buffer = "";
  const keep = (line: string): boolean => {
    if (!line.trim()) return false;
    try {
      const message = JSON.parse(line) as { id?: unknown; method?: unknown };
      return !(message.method === undefined && typeof message.id === "string");
    } catch {
      return true;
    }
  };
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      const out = lines
        .filter(keep)
        .map((line) => `${line}\n`)
        .join("");
      done(null, out ? Buffer.from(out) : undefined);
    },
    flush(done) {
      done(null, keep(buffer) ? Buffer.from(`${buffer}\n`) : undefined);
    },
  });
}

function signedInFromModels(
  file: string,
  env: NodeJS.ProcessEnv
): Promise<boolean | null> {
  return new Promise((resolve) => {
    execFile(
      file,
      ["models"],
      { env, timeout: 15_000 },
      (_error, stdout, stderr) => {
        const out = `${stdout}${stderr}`;
        if (/logged in/i.test(out)) resolve(true);
        else if (/not logged in|log in|sign in|login/i.test(out))
          resolve(false);
        else resolve(null);
      }
    );
  });
}

/** Grok Build over the Agent Client Protocol (`grok agent stdio`). */
export class GrokAgent implements LocalAgent {
  readonly id = "grok" as const;

  /** `binary` overrides discovery (tests). */
  constructor(private readonly binary?: string) {}

  private locate(): Promise<string | null> {
    return this.binary ? Promise.resolve(this.binary) : resolveBinary("grok");
  }

  async detect(): Promise<LocalAgentStatus> {
    const file = await this.locate();
    if (!file) return { id: this.id, installed: false, signedIn: null };
    const version = await binaryVersion(file);
    if (version && compareVersions(version, GROK_MIN_VERSION) < 0) {
      return {
        id: this.id,
        installed: true,
        path: file,
        version,
        signedIn: null,
        error: `Update Grok to ${GROK_MIN_VERSION} or newer`,
      };
    }
    const signedIn = await signedInFromModels(file, await agentEnv());
    return {
      id: this.id,
      installed: true,
      path: file,
      version,
      signedIn,
      account: signedIn ? "grok.com" : undefined,
    };
  }

  async start(options: RunOptions): Promise<LocalRun> {
    const file = await this.locate();
    if (!file) throw new Error("Grok isn't installed");
    const channel = new RunChannel();
    const aborter = new AbortController();
    const endpoint = await startFlowToolsEndpoint({
      host: options.tools,
      approve: (request) =>
        channel.ask(request, options.approve, aborter.signal),
      runId: options.runId ?? randomUUID(),
      signal: aborter.signal,
    });
    const proc = spawnAgent(file, ["agent", "stdio"], {
      cwd: options.cwd,
      env: await agentEnv(),
    });
    /** Tool kinds the user allowed for the rest of this run. */
    const allowedKinds = new Set<string>();
    const steers: string[] = [];
    const steps = new Map<string, { kind: StepKind; title: string }>();
    let sessionId = "";
    let currentMessage = "";
    let lastMessage = "";
    let interrupted = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const flushMessage = () => {
      const text = currentMessage.trim();
      currentMessage = "";
      if (!text) return;
      lastMessage = text;
      channel.push({ type: "message", text });
    };

    const finish = (result: Parameters<RunChannel["finish"]>[0]) => {
      if (channel.finished) return;
      if (timeout) clearTimeout(timeout);
      flushMessage();
      aborter.abort();
      channel.finish({
        sessionId: sessionId || undefined,
        summary: lastMessage || undefined,
        ...result,
      });
      connection.close();
      proc.kill();
      void endpoint.close();
    };

    const app = acp
      .client({ name: "collabute_flow" })
      .onRequest(
        acp.methods.client.session.requestPermission,
        async ({ params, signal }) => {
          const call = params.toolCall;
          const kind = call.kind ?? "other";
          const pick = (wanted: acp.PermissionOptionKind[]) =>
            params.options.find((option) => wanted.includes(option.kind))
              ?.optionId;
          // Flow's own tools (notify, ask_user) never need a second approval.
          const ownTool = `${call.title ?? ""} ${call.name ?? ""}`.includes(
            `${FLOW_TOOLS_SERVER}__`
          );
          if (ownTool || allowedKinds.has(kind)) {
            const optionId = pick(["allow_once"]);
            if (optionId) return { outcome: { outcome: "selected", optionId } };
          }
          const request: ApprovalRequest = {
            id: call.toolCallId,
            kind: KIND_TO_APPROVAL[kind] ?? "tool",
            title: grokApprovalTitle(call.title),
            canAllowForRun: kind !== "execute",
            ...grokApprovalTarget(call.rawInput, call.locations),
          };
          const decision = await channel.ask(
            request,
            options.approve,
            AbortSignal.any([signal, aborter.signal])
          );
          if (decision === "allow_for_run") allowedKinds.add(kind);
          // Never pick "allow always": Grok may save that to the user's config.
          const optionId =
            decision === "deny"
              ? pick(["reject_once", "reject_always"])
              : pick(["allow_once"]);
          return optionId
            ? { outcome: { outcome: "selected", optionId } }
            : { outcome: { outcome: "cancelled" } };
        }
      )
      .onNotification(acp.methods.client.session.update, ({ params }) => {
        const update = params.update;
        if (process.env.COLLABUTE_LOCAL_AGENTS_DEBUG === "1") {
          console.error(
            `[grok update ${new Date().toISOString().slice(11, 19)}]`,
            JSON.stringify(update).slice(0, 300)
          );
        }
        switch (update.sessionUpdate) {
          case "agent_message_chunk":
            if (update.content.type === "text")
              currentMessage += update.content.text;
            return;
          case "tool_call": {
            flushMessage();
            const step = {
              kind: stepKindOf(update.kind, update.title),
              title: grokStepTitle(update.title, update.rawInput),
            };
            steps.set(update.toolCallId, step);
            channel.push({
              type: "step",
              id: update.toolCallId,
              ...step,
              status:
                update.status === "failed"
                  ? "failed"
                  : update.status === "completed"
                    ? "completed"
                    : "started",
            });
            return;
          }
          case "tool_call_update": {
            // Updates often carry only the status; keep what tool_call said,
            // and take a better title when one arrives.
            const known = steps.get(update.toolCallId);
            const step = {
              kind: update.kind
                ? stepKindOf(update.kind, update.title)
                : (known?.kind ?? stepKindOf(null, update.title)),
              title: update.title
                ? grokStepTitle(update.title, update.rawInput)
                : (known?.title ?? ""),
            };
            steps.set(update.toolCallId, step);
            if (update.status === "completed" || update.status === "failed") {
              channel.push({
                type: "step",
                id: update.toolCallId,
                ...step,
                status: update.status,
              });
            }
            return;
          }
          case "usage_update":
            if (update.cost?.amount !== undefined)
              channel.push({ type: "usage", costUsd: update.cost.amount });
            return;
        }
      });

    const connection = app.connect(
      acp.ndJsonStream(
        Writable.toWeb(proc.child.stdin) as WritableStream<Uint8Array>,
        Readable.toWeb(
          proc.child.stdout.pipe(dropForeignResponses())
        ) as ReadableStream<Uint8Array>
      )
    );
    const agent = connection.agent;

    void proc.exited.then(({ code, signal }) => {
      finish({
        status: interrupted ? "interrupted" : "failed",
        error: `Grok stopped (${lastLine(proc.stderrTail()) ?? `exit ${code ?? signal}`})`,
      });
    });

    const prompt = async (text: string): Promise<acp.StopReason> => {
      const response = await agent.request(acp.methods.agent.session.prompt, {
        sessionId,
        prompt: [{ type: "text", text }],
      });
      flushMessage();
      return response.stopReason;
    };

    const runTurns = async () => {
      try {
        const init = await agent.request(acp.methods.agent.initialize, {
          protocolVersion: acp.PROTOCOL_VERSION,
          clientCapabilities: {
            fs: { readTextFile: false, writeTextFile: false },
            terminal: false,
          },
          clientInfo: {
            name: "collabute_flow",
            title: "Collabute Flow",
            version: "1.0.0",
          },
        });
        const httpMcp = init.agentCapabilities?.mcpCapabilities?.http === true;
        if (
          options.resume &&
          !init.agentCapabilities?.sessionCapabilities?.resume
        )
          throw new Error("This Grok version can't continue a session");
        const sessionParams: acp.NewSessionRequest = {
          cwd: options.cwd,
          mcpServers: httpMcp
            ? [
                {
                  type: "http",
                  name: FLOW_TOOLS_SERVER,
                  url: endpoint.url,
                  headers: [
                    {
                      name: "Authorization",
                      value: `Bearer ${endpoint.token}`,
                    },
                  ],
                },
              ]
            : [],
        };
        if (options.resume) {
          await agent.request(acp.methods.agent.session.resume, {
            sessionId: options.resume,
            ...sessionParams,
          });
          sessionId = options.resume;
        } else {
          const session = await agent.request(
            acp.methods.agent.session.new,
            sessionParams
          );
          sessionId = session.sessionId;
        }
        channel.push({ type: "started", sessionId });
        // ACP has no system-prompt field; Flow's instructions lead the first prompt.
        const first = [
          flowAgentInstructions(options.tools),
          options.instructions,
          `Task: ${options.task}`,
        ]
          .filter(Boolean)
          .join("\n\n");
        let stop = await prompt(first);
        // ACP can't add input to a running turn, so steering runs as the next turn.
        while (stop === "end_turn" && steers.length > 0 && !interrupted) {
          stop = await prompt(steers.splice(0).join("\n\n"));
        }
        if (interrupted || stop === "cancelled")
          finish({ status: "interrupted" });
        else if (stop === "end_turn") finish({ status: "completed" });
        else
          finish({
            status: "failed",
            error: `Grok stopped: ${stop.replace(/_/g, " ")}`,
          });
      } catch (error) {
        const message = (error as Error).message;
        finish({
          status: interrupted ? "interrupted" : "failed",
          error: /auth/i.test(message)
            ? "Grok is signed out. Run `grok login`, then try again."
            : message,
        });
      }
    };
    void runTurns();

    const cancel = async () => {
      if (!sessionId) return;
      await agent
        .notify(acp.methods.agent.session.cancel, { sessionId })
        .catch(() => undefined);
    };

    if (options.timeoutMs) {
      timeout = setTimeout(() => {
        interrupted = true;
        void cancel();
        setTimeout(
          () => finish({ status: "interrupted", error: "Took too long" }),
          10_000
        ).unref();
      }, options.timeoutMs);
    }

    return toLocalRun(this.id, channel, {
      steer: async (text) => {
        if (channel.finished) throw new Error("The run has ended");
        steers.push(text);
      },
      interrupt: async () => {
        if (channel.finished) return;
        interrupted = true;
        await cancel();
        setTimeout(() => finish({ status: "interrupted" }), 5_000).unref();
      },
    });
  }
}
