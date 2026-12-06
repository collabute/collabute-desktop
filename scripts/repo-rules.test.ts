import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Repo rules that used to be prose in AGENTS.md and .cursor/rules. Each one is
 * checked here so an agent that never reads the docs still can't break it.
 */
const ROOT = path.resolve(import.meta.dir, "..");
const tracked = execFileSync("git", ["ls-files"], {
  cwd: ROOT,
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

describe("database", () => {
  // The gateway owns the schema and applies migrations when it starts.
  it("has no migrations or ORM schema tooling in this repo", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(ROOT, "package.json"), "utf8")
    );
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(
      deps.filter((dep) =>
        /^(drizzle-kit|drizzle-orm|prisma|@prisma\/|knex|typeorm|sequelize)/.test(
          dep
        )
      )
    ).toEqual([]);
    expect(
      tracked.filter((file) =>
        /(^|\/)(migrations|drizzle)\/|(^|\/)drizzle\.config\.|\.sql$/.test(file)
      )
    ).toEqual([]);
  });
});

describe("agent instructions", () => {
  const docs = tracked.filter((file) =>
    /^(AGENTS\.md|CLAUDE\.md|\.cursor\/.+\.mdc?|\.agents\/skills\/[^/]+\/SKILL\.md|docs\/copy-guide\.md|docs\/design-tokens\.md|docs\/release-pipeline\.md)$/.test(
      file
    )
  );

  it("are found", () => {
    expect(docs).toContain("AGENTS.md");
  });

  // A stale path sends an agent to a file that isn't there.
  it.each(docs)("%s links only to files that exist", (doc) => {
    const text = readFileSync(path.join(ROOT, doc), "utf8");
    const dir = path.dirname(path.join(ROOT, doc));
    const missing: string[] = [];
    for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/i.test(target)) continue; // URLs
      const resolved = path.resolve(dir, target);
      if (!resolved.startsWith(ROOT + path.sep)) continue; // sibling repos
      if (!existsSync(resolved)) missing.push(target);
    }
    for (const [, target] of text.matchAll(
      /`((?:src|scripts|docs|native|test-results|\.github)\/[\w./-]+\.\w+)`/g
    )) {
      if (!existsSync(path.join(ROOT, target))) missing.push(target);
    }
    expect(missing).toEqual([]);
  });
});
