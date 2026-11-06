import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  normalizeLocalAgentsSettings,
  type LocalAgentsSettings,
} from "../../../shared/local-agents";
import { resolveBinary } from "./binaries";
import type { LocalAgentId } from "./types";

/**
 * Files written before "sends" became the default saved the old default,
 * "commands", whether or not the user chose it. Those start on the new one.
 */
const SETTINGS_VERSION = 2;

function migrate(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const { version, ...settings } = raw as Record<string, unknown>;
  if (version !== SETTINGS_VERSION && settings.autonomy === "commands")
    delete settings.autonomy;
  return settings;
}

/** The user's choices for Flow's agents on this Mac, kept in a JSON file. */
export class LocalAgentsSettingsStore {
  private cached: LocalAgentsSettings | null = null;

  constructor(private readonly file: string | (() => string)) {}

  private get path(): string {
    return typeof this.file === "function" ? this.file() : this.file;
  }

  async get(): Promise<LocalAgentsSettings> {
    if (this.cached) return this.cached;
    try {
      this.cached = normalizeLocalAgentsSettings(
        migrate(JSON.parse(await readFile(this.path, "utf8")))
      );
    } catch {
      this.cached = normalizeLocalAgentsSettings({});
    }
    return this.cached;
  }

  /** The value as of the last read; defaults before the first one. */
  current(): LocalAgentsSettings {
    return this.cached ?? normalizeLocalAgentsSettings({});
  }

  async update(
    patch: Partial<LocalAgentsSettings>
  ): Promise<LocalAgentsSettings> {
    const next = normalizeLocalAgentsSettings({
      ...(await this.get()),
      ...patch,
    });
    await mkdir(path.dirname(this.path), { recursive: true });
    await writeFile(
      this.path,
      JSON.stringify({ ...next, version: SETTINGS_VERSION }, null, 2)
    );
    this.cached = next;
    return next;
  }
}

/** The CLI's own sign-in, run in Terminal (it's interactive and opens the browser). */
const SIGN_IN_ARGS: Record<Exclude<LocalAgentId, "codex">, string[]> = {
  claude: ["auth", "login"],
  grok: ["login"],
};

const shellQuote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;

/**
 * Opens Terminal on `claude auth login` or `grok login`. A .command file
 * opens in Terminal without asking to control it.
 */
export async function openTerminalSignIn(
  id: Exclude<LocalAgentId, "codex">,
  openPath: (file: string) => Promise<string>,
  dir = os.tmpdir()
): Promise<{ success: boolean; error?: string }> {
  const binary = await resolveBinary(id);
  if (!binary) return { success: false, error: "Not installed" };
  const file = path.join(dir, `collabute-sign-in-${id}.command`);
  const command = [binary, ...SIGN_IN_ARGS[id]].map(shellQuote).join(" ");
  await writeFile(
    file,
    `#!/bin/zsh -l\nclear\n${command}\necho\necho "You can close this window and go back to Collabute."\n`
  );
  await chmod(file, 0o700);
  const error = await openPath(file);
  return error ? { success: false, error } : { success: true };
}
