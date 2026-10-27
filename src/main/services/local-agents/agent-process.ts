import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";

/** A spawned agent CLI with the tail of its stderr kept for error messages. */
export type AgentProcess = {
  child: ChildProcessWithoutNullStreams;
  stderrTail(): string;
  /** Resolves when the process exits, with its code or signal. */
  exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
  kill(): void;
};

const TAIL_BYTES = 4_000;

export function spawnAgent(
  file: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv }
): AgentProcess {
  const child = spawn(file, args, {
    cwd: options.cwd,
    env: options.env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let tail = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    tail = (tail + chunk).slice(-TAIL_BYTES);
  });
  const exited = new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolve) => {
    child.once("exit", (code, signal) => resolve({ code, signal }));
    child.once("error", () => resolve({ code: null, signal: null }));
  });
  return {
    child,
    stderrTail: () => tail.trim(),
    exited,
    kill: () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGTERM");
      // Give it a moment to clean up, then make sure.
      setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null)
          child.kill("SIGKILL");
      }, 3_000).unref();
    },
  };
}

/** Last meaningful stderr line, for a one-line error. */
export function lastLine(text: string): string | undefined {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .pop();
}
