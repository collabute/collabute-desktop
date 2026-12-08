import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ExecResult } from "./executor";

const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

/** Runs a command with optional stdin; never throws. */
export function runCommand(
  file: string,
  args: string[],
  options: { input?: string; timeoutMs: number }
): Promise<ExecResult> {
  return new Promise((resolve) => {
    const child = execFile(
      file,
      args,
      {
        timeout: options.timeoutMs,
        maxBuffer: MAX_OUTPUT_BYTES,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        const failed = error as
          | (Error & { code?: unknown; killed?: boolean })
          | null;
        resolve({
          code: failed
            ? typeof failed.code === "number"
              ? failed.code
              : 1
            : 0,
          stdout: String(stdout ?? ""),
          stderr: String(stderr ?? (failed ? failed.message : "")),
          timedOut: failed?.killed === true,
        });
      }
    );
    child.stdin?.on("error", () => {
      // The command exited before reading its input; the callback reports it.
    });
    child.stdin?.end(options.input ?? "");
  });
}

/** AppleScript through osascript, the script on stdin; stdout is its result. */
export function runAppleScript(
  script: string,
  timeoutMs: number
): Promise<ExecResult> {
  return runCommand("/usr/bin/osascript", [], { input: script, timeoutMs });
}

/**
 * The Shortcuts CLI: `shortcuts list` when `name` is "", else runs that
 * shortcut with the text as its input. Its output comes back as stdout.
 */
export async function runShortcut(
  name: string,
  input: string | undefined,
  timeoutMs: number
): Promise<ExecResult> {
  if (!name) {
    return runCommand("/usr/bin/shortcuts", ["list"], { timeoutMs });
  }
  const dir = await mkdtemp(path.join(os.tmpdir(), "collabute-shortcut-"));
  try {
    const args = ["run", name];
    if (input !== undefined) {
      const inputPath = path.join(dir, "input.txt");
      await writeFile(inputPath, input, "utf8");
      args.push("--input-path", inputPath);
    }
    const outputPath = path.join(dir, "output");
    args.push("--output-path", outputPath);
    const result = await runCommand("/usr/bin/shortcuts", args, { timeoutMs });
    const output = await readFile(outputPath, "utf8").catch(() => "");
    return { ...result, stdout: output || result.stdout };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
