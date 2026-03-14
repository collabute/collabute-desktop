#!/usr/bin/env bun

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, join } from "node:path";

const envName = process.argv[2];
const platform = process.argv[3] ?? process.platform;

if (!envName) {
  console.error(
    "Usage: bun run scripts/stage-release.ts <environment> [platform]"
  );
  process.exit(1);
}

if (!["darwin", "win32"].includes(platform)) {
  console.error(`Unsupported platform: ${platform}`);
  process.exit(1);
}

const outputDir = join(process.cwd(), "out", "make", envName);

const platformMatchers: Record<string, ((name: string) => boolean)[]> = {
  darwin: [
    (name) => name === "latest-mac.yml",
    (name) => name.endsWith(".dmg"),
    (name) => name.endsWith(".zip"),
    (name) => name.endsWith(".blockmap"),
  ],
  win32: [
    (name) => name === "latest.yml",
    (name) => name.endsWith(".exe"),
    (name) => name.endsWith(".exe.blockmap"),
  ],
};

const sourceDirs =
  platform === "darwin"
    ? [join(process.cwd(), "out", "make")]
    : [join(process.cwd(), "out", "release")];

for (const sourceDir of sourceDirs) {
  if (!existsSync(sourceDir)) {
    console.error(`Release directory not found: ${sourceDir}`);
    process.exit(1);
  }
}

function walk(dir: string): string[] {
  if (dir === outputDir) {
    return [];
  }

  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (fullPath === outputDir) {
      continue;
    }
    if (entry.isDirectory()) {
      files.push(...walk(fullPath));
      continue;
    }
    if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

const stagedFiles = sourceDirs
  .flatMap((sourceDir) => walk(sourceDir))
  .filter((filePath) => {
    const name = basename(filePath);
    return platformMatchers[platform].some((matcher) => matcher(name));
  });

if (stagedFiles.length === 0) {
  console.error(
    `No release artifacts found for ${platform} in ${sourceDirs.join(", ")}`
  );
  process.exit(1);
}

if (existsSync(outputDir)) {
  const currentEntries = readdirSync(outputDir);
  for (const entry of currentEntries) {
    const fullPath = join(outputDir, entry);
    const isExistingFile = statSync(fullPath).isFile();
    const isPlatformOwned =
      platform === "darwin"
        ? entry === "latest-mac.yml" ||
          entry.endsWith(".dmg") ||
          entry.endsWith(".zip") ||
          entry.endsWith(".blockmap")
        : entry === "latest.yml" ||
          entry.endsWith(".exe") ||
          entry.endsWith(".exe.blockmap");

    if (isExistingFile && isPlatformOwned) {
      rmSync(fullPath, { force: true });
    }
  }
} else {
  mkdirSync(outputDir, { recursive: true });
}

for (const sourcePath of stagedFiles) {
  const targetPath = join(outputDir, basename(sourcePath));
  copyFileSync(sourcePath, targetPath);
  console.log(`Staged ${basename(sourcePath)}`);
}
