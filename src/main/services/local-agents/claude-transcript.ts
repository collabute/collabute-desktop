import path from "node:path";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { RunEvent, StepKind } from "./types";

export const EDIT_TOOLS = new Set([
  "Edit",
  "MultiEdit",
  "Write",
  "NotebookEdit",
]);

export function stepKind(name: string): StepKind {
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

/** "Run `node test.js`", "Edit math.js", "Use flow notify". */
export function describeTool(
  name: string,
  input: Record<string, unknown>
): string {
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

const PAST: Array<[RegExp, string]> = [
  [/^Run /, "Ran "],
  [/^Edit /, "Edited "],
  [/^Read /, "Read "],
  [/^Open /, "Opened "],
  [/^Search /, "Searched "],
  [/^Use /, "Used "],
];

function pastTense(title: string): string {
  for (const [from, to] of PAST)
    if (from.test(title)) return title.replace(from, to);
  return title;
}

export type TurnEnd =
  | { status: "completed" }
  | { status: "failed"; error: string };

/**
 * Turns the Agent SDK's message stream into Flow run events. Pure apart from
 * its own state, so it's tested against a recorded transcript.
 */
export class ClaudeTranscript {
  sessionId: string | undefined;
  lastMessage = "";
  private readonly steps = new Map<string, { kind: StepKind; title: string }>();

  /** Events for one SDK message, and the turn's end when it's a result. */
  handle(message: SDKMessage): { events: RunEvent[]; turnEnd?: TurnEnd } {
    const events: RunEvent[] = [];
    switch (message.type) {
      case "system":
        if (message.subtype === "init") {
          this.sessionId = message.session_id;
          events.push({
            type: "started",
            sessionId: this.sessionId,
            model: message.model,
            auth: message.apiKeySource,
          });
        }
        break;
      case "assistant":
        if (message.parent_tool_use_id) break; // A subagent's own chatter.
        for (const block of message.message.content) {
          if (block.type === "text" && block.text.trim()) {
            this.lastMessage = block.text.trim();
            events.push({ type: "message", text: this.lastMessage });
          } else if (block.type === "tool_use") {
            const step = {
              kind: stepKind(block.name),
              title: pastTense(
                describeTool(
                  block.name,
                  (block.input ?? {}) as Record<string, unknown>
                )
              ),
            };
            this.steps.set(block.id, step);
            events.push({
              type: "step",
              id: block.id,
              ...step,
              status: "started",
            });
          }
        }
        break;
      case "user": {
        if (message.parent_tool_use_id) break;
        const content = message.message.content;
        if (!Array.isArray(content)) break;
        for (const block of content) {
          if (
            typeof block !== "object" ||
            !block ||
            !("type" in block) ||
            block.type !== "tool_result"
          )
            continue;
          const result = block as { tool_use_id: string; is_error?: boolean };
          const step = this.steps.get(result.tool_use_id) ?? {
            kind: "other" as const,
            title: "",
          };
          events.push({
            type: "step",
            id: result.tool_use_id,
            ...step,
            status: result.is_error ? "failed" : "completed",
          });
        }
        break;
      }
      case "result": {
        events.push({
          type: "usage",
          inputTokens: message.usage?.input_tokens,
          outputTokens: message.usage?.output_tokens,
          costUsd: message.total_cost_usd,
        });
        if (message.subtype === "success") {
          if (message.result?.trim()) this.lastMessage = message.result.trim();
          return { events, turnEnd: { status: "completed" } };
        }
        return {
          events,
          turnEnd: {
            status: "failed",
            error:
              message.errors?.join("; ") || message.subtype.replace(/_/g, " "),
          },
        };
      }
    }
    return { events };
  }
}
