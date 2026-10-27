import { execFile } from "node:child_process";
import { access, constants } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { LocalAgentId } from "./types";

const COMMANDS: Record<LocalAgentId, string> = {
  codex: "codex",
  claude: "claude",
  grok: "grok",
};

/** Where installers put each CLI, for when the login shell can't tell us. */
function knownLocations(id: LocalAgentId): string[] {
  const home = os.homedir();
  const shared = [
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(home, ".local/bin"),
  ];
  const extra: Record<LocalAgentId, string[]> = {
    codex: [path.join(home, ".npm-global/bin"), path.join(home, ".bun/bin")],
    claude: [
      path.join(home, ".claude/local"),
      path.join(home, ".npm-global/bin"),
    ],
    grok: [path.join(home, ".grok/bin")],
  };
  return [...extra[id], ...shared].map((dir) => path.join(dir, COMMANDS[id]));
}

function run(
  file: string,
  args: string[],
  timeoutMs: number,
  env?: NodeJS.ProcessEnv
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: timeoutMs, env, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout.toString());
      }
    );
  });
}

const MARK = "__COLLABUTE_PATH__";
let shellPathPromise: Promise<string> | null = null;

/**
 * The PATH a terminal would have. Apps opened from Finder get a bare PATH, but
 * the CLIs (and the node, git and bun they run) live in the user's shell PATH.
 */
export function loginShellPath(): Promise<string> {
  shellPathPromise ??= (async () => {
    const shell = process.env.SHELL || os.userInfo().shell || "/bin/zsh";
    try {
      const out = await run(
        shell,
        ["-lc", `printf '${MARK}%s${MARK}' "$PATH"`],
        5_000,
        {
          HOME: os.homedir(),
          USER: os.userInfo().username,
        }
      );
      const match = out.match(new RegExp(`${MARK}(.*)${MARK}`, "s"));
      if (match?.[1]) return match[1];
    } catch {
      // Fall through to the process PATH plus the usual spots.
    }
    const dirs = new Set([
      ...(process.env.PATH ?? "").split(":"),
      "/opt/homebrew/bin",
      "/usr/local/bin",
      path.join(os.homedir(), ".local/bin"),
      "/usr/bin",
      "/bin",
      "/usr/sbin",
      "/sbin",
    ]);
    return [...dirs].filter(Boolean).join(":");
  })();
  return shellPathPromise;
}

async function isExecutable(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Absolute path to the CLI, or null when it isn't installed. */
export async function resolveBinary(id: LocalAgentId): Promise<string | null> {
  const searchPath = await loginShellPath();
  for (const dir of searchPath.split(":")) {
    if (!dir) continue;
    const candidate = path.join(dir, COMMANDS[id]);
    if (await isExecutable(candidate)) return candidate;
  }
  for (const candidate of knownLocations(id)) {
    if (await isExecutable(candidate)) return candidate;
  }
  return null;
}

export async function binaryVersion(file: string): Promise<string | undefined> {
  try {
    const out = await run(file, ["--version"], 10_000, await agentEnv());
    return out.match(/\d+\.\d+\.\d+(?:[-+.][\w.]+)?/)?.[0];
  } catch {
    return undefined;
  }
}

/** Compare dotted versions; returns <0, 0 or >0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const PASS_THROUGH = [
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "TMPDIR",
  "LANG",
  "TZ",
  // git over ssh, and corporate proxies and certificates.
  "SSH_AUTH_SOCK",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "no_proxy",
  "NODE_EXTRA_CA_CERTS",
  // Each CLI's own config location, if the user moved it.
  "CODEX_HOME",
  "CLAUDE_CONFIG_DIR",
  "GROK_HOME",
  "XDG_CONFIG_HOME",
  "XDG_DATA_HOME",
  "XDG_CACHE_HOME",
];

/**
 * Environment for an agent CLI: an allowlist, never a copy of ours. Collabute's
 * keys (AI Gateway, tokens) must not reach a process that runs shell commands,
 * and provider API keys are left out so each CLI uses the user's own login.
 */
export async function agentEnv(
  extra: Record<string, string> = {}
): Promise<NodeJS.ProcessEnv> {
  const env: NodeJS.ProcessEnv = {};
  for (const key of PASS_THROUGH) {
    const value = process.env[key];
    if (value) env[key] = value;
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith("LC_") && value) env[key] = value;
  }
  env.HOME ??= os.homedir();
  env.USER ??= os.userInfo().username;
  env.PATH = await loginShellPath();
  env.TERM = "dumb";
  env.NO_COLOR = "1";
  return { ...env, ...extra };
}
