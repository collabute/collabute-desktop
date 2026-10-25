import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * The folders Flow's agents work in. The user adds them in Settings; we also
 * find git repos in the usual places so "fix the upload test in the desktop
 * app" works on day one. Only names and repos leave the Mac (presence); paths
 * stay here.
 */
export type LocalProject = {
  name: string;
  path: string;
  /** "owner/name" from the origin remote, when there is one. */
  repo: string | null;
  source: "added" | "found";
};

type StoredProjects = { added: string[]; hidden: string[] };

/** Folders macOS asks permission for; only searched when the user asks (or in dev). */
const PROTECTED_DIRS = ["Documents", "Desktop"];
const OPEN_DIRS = [
  "Developer",
  "Projects",
  "projects",
  "code",
  "Code",
  "dev",
  "src",
  "repos",
  "GitHub",
  "github",
  "work",
  "Sites",
];
const MAX_FOUND = 100;
const FOUND_TTL_MS = 10 * 60_000;

/** "owner/name" from a git remote URL (https or ssh), or null. */
export function repoFromRemote(url: string): string | null {
  const match = /[:/]([^/:]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url.trim());
  return match ? `${match[1]}/${match[2]}` : null;
}

/** The origin remote of a checkout, read from .git/config. */
export async function readOriginRepo(dir: string): Promise<string | null> {
  try {
    const config = await readFile(path.join(dir, ".git", "config"), "utf8");
    const origin = /\[remote "origin"\]([^[]*)/.exec(config)?.[1] ?? "";
    const url = /^\s*url\s*=\s*(.+)$/m.exec(origin)?.[1];
    return url ? repoFromRemote(url) : null;
  } catch {
    return null;
  }
}

async function isGitCheckout(dir: string): Promise<boolean> {
  try {
    // A worktree or submodule has a .git file; both are fine to work in.
    await stat(path.join(dir, ".git"));
    return true;
  } catch {
    return false;
  }
}

export class LocalProjects {
  private stored: StoredProjects | null = null;
  private found: { at: number; dirs: string[] } | null = null;

  constructor(
    private readonly options: {
      /** JSON file the user's list lives in. */
      file: string | (() => string);
      home?: string;
      /** Search Documents and Desktop too (they need macOS permission). */
      searchProtected?: () => boolean;
      now?: () => number;
    }
  ) {}

  private get file(): string {
    return typeof this.options.file === "function"
      ? this.options.file()
      : this.options.file;
  }

  /** Whether Documents and Desktop are searched too (they need macOS permission). */
  get searchesProtected(): boolean {
    return this.options.searchProtected?.() ?? false;
  }

  private get home(): string {
    return this.options.home ?? os.homedir();
  }

  private async load(): Promise<StoredProjects> {
    if (this.stored) return this.stored;
    try {
      const raw = JSON.parse(
        await readFile(this.file, "utf8")
      ) as Partial<StoredProjects>;
      this.stored = {
        added: Array.isArray(raw.added)
          ? raw.added.filter((p) => typeof p === "string")
          : [],
        hidden: Array.isArray(raw.hidden)
          ? raw.hidden.filter((p) => typeof p === "string")
          : [],
      };
    } catch {
      this.stored = { added: [], hidden: [] };
    }
    return this.stored;
  }

  private async save(next: StoredProjects): Promise<void> {
    this.stored = next;
    await mkdir(path.dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(next, null, 2));
  }

  /** Git checkouts one level under the usual code folders. */
  async find(options: { refresh?: boolean } = {}): Promise<string[]> {
    const now = (this.options.now ?? Date.now)();
    if (!options.refresh && this.found && now - this.found.at < FOUND_TTL_MS) {
      return this.found.dirs;
    }
    const roots = [
      ...OPEN_DIRS,
      ...(this.options.searchProtected?.() ? PROTECTED_DIRS : []),
    ]
      .map((dir) => path.join(this.home, dir))
      .filter((dir) => existsSync(dir));
    const dirs: string[] = [];
    // macOS folders are case-insensitive: ~/Projects and ~/projects are one.
    const seenRoots = new Set<string>();
    for (const root of roots) {
      if (dirs.length >= MAX_FOUND) break;
      const info = await stat(root).catch(() => null);
      const key = info ? `${info.dev}:${info.ino}` : root;
      if (seenRoots.has(key)) continue;
      seenRoots.add(key);
      // Only folders inside: ~/Documents being a repo doesn't make it a project.
      let entries: string[] = [];
      try {
        entries = (await readdir(root, { withFileTypes: true }))
          .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
          .map((entry) => entry.name)
          .sort();
      } catch {
        continue;
      }
      for (const name of entries) {
        if (dirs.length >= MAX_FOUND) break;
        const dir = path.join(root, name);
        if (await isGitCheckout(dir)) dirs.push(dir);
      }
    }
    dirs.sort((a, b) =>
      path
        .basename(a)
        .localeCompare(path.basename(b), undefined, { sensitivity: "base" })
    );
    this.found = { at: now, dirs };
    return dirs;
  }

  /** Every project: the user's own first, then found ones they haven't hidden. */
  async list(options: { refresh?: boolean } = {}): Promise<LocalProject[]> {
    const stored = await this.load();
    const found = await this.find(options);
    const seen = new Set<string>();
    const entries: Array<{ dir: string; source: LocalProject["source"] }> = [];
    for (const dir of stored.added) {
      if (!seen.has(dir) && existsSync(dir)) {
        seen.add(dir);
        entries.push({ dir, source: "added" });
      }
    }
    for (const dir of found) {
      if (!seen.has(dir) && !stored.hidden.includes(dir)) {
        seen.add(dir);
        entries.push({ dir, source: "found" });
      }
    }
    const names = new Map<string, number>();
    for (const { dir } of entries) {
      const base = path.basename(dir);
      names.set(base, (names.get(base) ?? 0) + 1);
    }
    return Promise.all(
      entries.map(async ({ dir, source }) => {
        const base = path.basename(dir);
        // Two folders with one name: tell them apart by their parent.
        const name =
          (names.get(base) ?? 0) > 1
            ? `${path.basename(path.dirname(dir))}/${base}`
            : base;
        return { name, path: dir, repo: await readOriginRepo(dir), source };
      })
    );
  }

  async add(dir: string): Promise<void> {
    const stored = await this.load();
    const resolved = path.resolve(dir);
    await this.save({
      added: stored.added.includes(resolved)
        ? stored.added
        : [...stored.added, resolved],
      hidden: stored.hidden.filter((entry) => entry !== resolved),
    });
  }

  /** Takes a project off the list; a found one stays hidden. */
  async remove(dir: string): Promise<void> {
    const stored = await this.load();
    const resolved = path.resolve(dir);
    await this.save({
      added: stored.added.filter((entry) => entry !== resolved),
      hidden: stored.hidden.includes(resolved)
        ? stored.hidden
        : [...stored.hidden, resolved],
    });
  }

  /** Drops a folder from both lists, e.g. a check's throwaway repo. */
  async forget(dir: string): Promise<void> {
    const stored = await this.load();
    const resolved = path.resolve(dir);
    await this.save({
      added: stored.added.filter((entry) => entry !== resolved),
      hidden: stored.hidden.filter((entry) => entry !== resolved),
    });
  }

  /** The folder for a project name from presence. */
  async resolve(name: string): Promise<LocalProject | null> {
    const projects = await this.list();
    return projects.find((project) => project.name === name) ?? null;
  }
}
