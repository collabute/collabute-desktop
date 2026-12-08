import { realpathSync } from "node:fs";
import path from "node:path";
import {
  LOCAL_AGENT_LABELS,
  type ApprovalRequest,
  type LocalAgentId,
} from "./types";

/**
 * What Flow lets an agent do without asking, and how a failed run is said
 * out loud. Every approval Flow speaks interrupts the user, so plain reads
 * shouldn't need one; anything that runs code, changes git history or
 * reaches outside the project still does.
 */

/**
 * "sends" (the default): everything goes ahead except a press that sends,
 * posts, pays, books or deletes for the user. "commands": edits inside the
 * project go ahead; commands, pushes and PRs still ask. "edits": ask before
 * edits and commands.
 */
export type Autonomy = "sends" | "commands" | "edits";

const READ_ONLY_COMMANDS = new Set([
  "cat",
  "head",
  "tail",
  "ls",
  "pwd",
  "echo",
  "wc",
  "grep",
  "rg",
  "find",
  "which",
  "stat",
  "du",
  "cut",
  "tr",
  "true",
]);

const READ_ONLY_GIT = new Set([
  "status",
  "diff",
  "log",
  "show",
  "branch",
  "ls-files",
  "rev-parse",
  "remote",
  "blame",
  "describe",
  "shortlog",
]);

/** Splits a shell line into simple commands; null when it does more than run commands. */
function simpleCommands(command: string): string[][] | null {
  // Redirects, substitutions, subshells, backgrounding and variables can all write or run things.
  if (/[<>`$(){}]|(?<!&)&(?!&)|\\/.test(command)) return null;
  const segments = command.split(/&&|\|\||;|\||\n/);
  const words: string[][] = [];
  for (const segment of segments) {
    const parts = segment.trim().match(/'[^']*'|"[^"]*"|\S+/g) ?? [];
    if (parts.length === 0) continue;
    words.push(parts.map((part) => part.replace(/^(['"])(.*)\1$/, "$2")));
  }
  return words.length ? words : null;
}

/** True for a shell line that only reads: `cat a.js; git diff | head`. */
export function isReadOnlyCommand(command: string | undefined): boolean {
  if (!command?.trim()) return false;
  const commands = simpleCommands(command);
  if (!commands) return false;
  return commands.every(([name, ...args]) => {
    if (name === "git") {
      const sub = args.find((arg) => !arg.startsWith("-"));
      if (!sub || !READ_ONLY_GIT.has(sub)) return false;
      // Renaming or deleting branches, adding remotes: not reads.
      if (
        sub === "branch" &&
        args.some((arg) => /^-(d|D|m|M|c|C)$|^--(delete|move|copy)/.test(arg))
      )
        return false;
      if (
        sub === "remote" &&
        args.some((arg) => !arg.startsWith("-") && arg !== "remote")
      )
        return args.includes("-v") && args.length <= 2;
      return !args.some((arg) => /^--output/.test(arg));
    }
    if (!READ_ONLY_COMMANDS.has(name)) return false;
    if (name === "find")
      return !args.some((arg) =>
        /^-(exec|execdir|ok|okdir|delete|fprint|fprintf|fls)$/.test(arg)
      );
    // ripgrep's --pre runs a program on every file.
    if (name === "rg") return !args.some((arg) => /^--pre/.test(arg));
    return true;
  });
}

/** The real path (symlinks resolved, e.g. /var → /private/var), for files that may not exist yet. */
function realPath(file: string): string {
  try {
    return realpathSync.native(file);
  } catch {
    const parent = path.dirname(file);
    return parent === file
      ? file
      : path.join(realPath(parent), path.basename(file));
  }
}

/** True when every path is inside the project folder. */
export function insideProject(
  paths: string[] | undefined,
  cwd: string
): boolean {
  if (!paths?.length) return false;
  const root = realPath(path.resolve(cwd));
  return paths.every((file) => {
    const resolved = realPath(path.resolve(root, file));
    return resolved === root || resolved.startsWith(`${root}${path.sep}`);
  });
}

/**
 * An approval Flow can answer itself, or null to ask the user. A computer
 * mode run (the user's apps, not code) never runs a shell command, or
 * edits or writes a file outside its own workspace (`cwd`), without the
 * user's OK, whatever the setting.
 */
export function autoDecision(
  request: ApprovalRequest,
  cwd: string,
  autonomy: Autonomy,
  mode: "code" | "computer" = "code"
): "allow" | null {
  // Acting for the user out in the world is still theirs to OK.
  if (request.kind === "send") return null;
  if (mode === "computer" && request.kind === "command") return null;
  // An edit with no paths counts as outside: where it writes can't be told.
  if (
    mode === "computer" &&
    (request.kind === "edit" || request.paths?.length) &&
    !insideProject(request.paths, cwd)
  )
    return null;
  if (autonomy === "sends") return "allow";
  if (request.kind === "command" && isReadOnlyCommand(request.command))
    return "allow";
  if (
    request.kind === "edit" &&
    autonomy === "commands" &&
    insideProject(request.paths, cwd)
  )
    return "allow";
  return null;
}

/** A failed run's error, as one short true line Flow can say. */
export function friendlyRunError(agent: LocalAgentId, error: string): string {
  const label = LOCAL_AGENT_LABELS[agent];
  const text = error.replace(/\s+/g, " ").trim();
  if (
    /usage limit|rate.?limit|\b429\b|quota|limit reached|too many requests|out of (credits|usage)/i.test(
      text
    )
  ) {
    const reset =
      /(?:resets?|try again)\s+((?:at|in|after)\s+[^.;,]{1,40})/i.exec(
        text
      )?.[1];
    return `${label} hit your plan's limit.${reset ? ` It resets ${reset.trim()}.` : ""}`;
  }
  if (
    /not logged in|logged out|please (log|sign) ?in|\/login|unauthori[sz]ed|\b401\b|invalid (api key|token)|authenticat/i.test(
      text
    )
  )
    return `${label} is signed out on this Mac. Sign in again from Settings.`;
  if (
    /ENOENT|not installed|command not found|no such file/i.test(text) &&
    /spawn|binary|cli|executable/i.test(text)
  )
    return `${label} isn't installed on this Mac any more.`;
  if (/timed? ?out|timeout/i.test(text))
    return `${label} took too long, so I stopped it.`;
  if (/Already running \d+ agents/i.test(text)) return text;
  return text.length > 300 ? `${text.slice(0, 299)}…` : text;
}
