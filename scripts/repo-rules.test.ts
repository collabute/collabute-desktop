import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Repo rules that used to be prose in agent instructions. Each one is checked
 * here so an agent that never reads docs still can't break it.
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
        /(^|\/)(drizzle|prisma)\/|(^|\/)drizzle\.config\./.test(file)
      )
    ).toEqual([]);
  });
});

describe("references", () => {
  const ROOT_PATHS =
    /(?<![\w./-])((?:src|scripts|docs|native|test-results|\.github|\.cursor|\.agents|\.claude)\/[\w./-]+\.(?:md|mdc|ts|tsx|js|cjs|yml|json|swift|sh|css|html))(?![\w/-])/g;
  const texts = tracked.filter(
    (file) =>
      /\.(md|mdc|ts|tsx|css|yml|yaml|cjs|js)$/.test(file) &&
      !file.startsWith("graphify-out/") &&
      file !== "bun.lock"
  );

  // A stale path in a doc or comment sends the next reader (or agent) to a
  // file that isn't there. Paths in sibling repos aren't checked.
  it("point only at files that exist", () => {
    const missing: string[] = [];
    for (const file of texts) {
      const text = readFileSync(path.join(ROOT, file), "utf8");
      const isDoc = /\.(mdc?|ya?ml)$/.test(file);
      for (const [, target] of text.matchAll(ROOT_PATHS)) {
        if (target.includes("*") || target.includes("<")) continue;
        // Code mentions sibling repos' src/ paths and home-folder config
        // (.claude/, .cursor/); only its docs/ links are checked.
        if (!isDoc && !target.startsWith("docs/")) continue;
        if (!existsSync(path.join(ROOT, target)))
          missing.push(`${file}: ${target}`);
      }
      if (/\.mdc?$/.test(file)) {
        const prose = text.replace(/^```[\s\S]*?^```/gm, "");
        for (const [, raw] of prose.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
          const target = decodeURI(raw.replace(/^<|>$/g, ""));
          if (/^[a-z]+:/i.test(target)) continue;
          const resolved = path.resolve(ROOT, path.dirname(file), target);
          if (!resolved.startsWith(ROOT + path.sep)) continue;
          if (!existsSync(resolved)) missing.push(`${file}: ${target}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
