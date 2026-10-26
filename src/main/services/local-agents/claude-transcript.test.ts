import { describe, expect, it } from "bun:test";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { ClaudeTranscript, describeTool, stepKind } from "./claude-transcript";
import fixture from "./fixtures/claude-fix-test.json";
import type { RunEvent } from "./types";

/**
 * fixtures/claude-fix-test.json is a real Agent SDK 0.3.310 run (Claude
 * 2.1.310, subscription login): fix a failing test, with the first Bash call
 * denied once. Account fields and ids that identify the user are stripped.
 */
function replay() {
  const transcript = new ClaudeTranscript();
  const events: RunEvent[] = [];
  let turnEnd;
  for (const message of fixture as unknown as SDKMessage[]) {
    const out = transcript.handle(message);
    events.push(...out.events);
    turnEnd = out.turnEnd ?? turnEnd;
  }
  return { transcript, events, turnEnd };
}

describe("ClaudeTranscript (recorded run)", () => {
  it("reports the session and that no API key was used", () => {
    const { events, transcript } = replay();
    expect(events[0]).toMatchObject({
      type: "started",
      model: "claude-opus-5-5",
      auth: "none",
    });
    expect(transcript.sessionId).toBeTruthy();
  });

  it("pairs every tool result with its tool call", () => {
    const { events } = replay();
    const steps = events.filter(
      (e): e is Extract<RunEvent, { type: "step" }> => e.type === "step"
    );
    const started = steps.filter((s) => s.status === "started");
    const ended = steps.filter((s) => s.status !== "started");
    expect(ended.map((s) => s.id)).toEqual(started.map((s) => s.id));
    for (const end of ended) {
      const start = started.find((s) => s.id === end.id);
      expect(end.title).toBe(start?.title ?? "");
      expect(end.kind).toBe(start?.kind ?? "other");
    }
    expect(steps.find((s) => s.kind === "edit")).toMatchObject({
      title: "Edited math.js",
    });
    expect(steps.find((s) => s.title === "Used flow notify")?.kind).toBe(
      "tool"
    );
    // The denied call and the first (failing) test run both end as failed.
    expect(
      ended.filter((s) => s.status === "failed").map((s) => s.kind)
    ).toEqual(["command", "command"]);
  });

  it("ends the turn with the final message and usage", () => {
    const { events, transcript, turnEnd } = replay();
    expect(turnEnd).toEqual({ status: "completed" });
    expect(transcript.lastMessage).toContain("The test passes now");
    const usage = events.find((e) => e.type === "usage");
    expect(usage).toMatchObject({ type: "usage" });
    expect(usage?.type === "usage" && usage.costUsd).toBeGreaterThan(0);
  });

  it("maps failed results to a readable error", () => {
    const transcript = new ClaudeTranscript();
    const out = transcript.handle({
      type: "result",
      subtype: "error_max_turns",
      usage: { input_tokens: 1, output_tokens: 1 },
      total_cost_usd: 0,
    } as unknown as SDKMessage);
    expect(out.turnEnd).toEqual({ status: "failed", error: "error max turns" });
  });
});

describe("Claude tool labels", () => {
  it("names tools for the notch", () => {
    expect(describeTool("Bash", { command: "bun test" })).toBe(
      "Run `bun test`"
    );
    expect(describeTool("Write", { file_path: "/a/b/c.ts" })).toBe("Edit c.ts");
    expect(describeTool("mcp__flow__ask_user", {})).toBe("Use flow ask_user");
    expect(stepKind("Grep")).toBe("search");
    expect(stepKind("NotebookEdit")).toBe("edit");
  });
});
