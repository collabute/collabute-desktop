import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LocalAgentId } from "./types";

/**
 * What this Mac remembers about each job's run, so a follow-up ("now also fix
 * the lint") continues the same agent session in the same folder instead of
 * starting over. Kept on disk: follow-ups can come after a restart.
 */
export type JobSession = {
  agent: LocalAgentId;
  /** The agent's own session (Claude session, Codex thread, Grok session). */
  sessionId?: string;
  cwd: string;
  project?: string;
  mode: "code" | "computer";
  task: string;
  /** The agent's last message. */
  summary?: string;
  at: number;
};

const KEEP = 50;

export class JobSessions {
  private cache: Record<string, JobSession> | null = null;
  private writing: Promise<void> = Promise.resolve();

  /** The file is read when first needed (userData may move during startup). */
  constructor(private readonly locate: () => string) {}

  private get file(): string {
    return this.locate();
  }

  private async load(): Promise<Record<string, JobSession>> {
    if (this.cache) return this.cache;
    try {
      const parsed = JSON.parse(await readFile(this.file, "utf8")) as unknown;
      this.cache =
        parsed && typeof parsed === "object"
          ? (parsed as Record<string, JobSession>)
          : {};
    } catch {
      this.cache = {};
    }
    return this.cache;
  }

  async get(jobId: string): Promise<JobSession | null> {
    return (await this.load())[jobId] ?? null;
  }

  /** Creates or updates a job's record; the oldest go past 50. */
  async put(
    jobId: string,
    patch: Partial<JobSession> &
      Pick<JobSession, "agent" | "cwd" | "mode" | "task">
  ): Promise<void> {
    const all = await this.load();
    all[jobId] = { ...all[jobId], ...patch, at: Date.now() };
    const kept = Object.entries(all)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, KEEP);
    this.cache = Object.fromEntries(kept);
    const body = JSON.stringify(this.cache);
    this.writing = this.writing
      .catch(() => undefined)
      .then(async () => {
        await mkdir(path.dirname(this.file), { recursive: true });
        const temp = `${this.file}.tmp`;
        await writeFile(temp, body, "utf8");
        await rename(temp, this.file);
      });
    await this.writing.catch(() => undefined);
  }
}
