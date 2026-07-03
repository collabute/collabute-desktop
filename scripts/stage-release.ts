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
    (name) => name.endsWith(".metadata.json"),
  ],
  win32: [
    (name) => name === "latest.yml",
    (name) => /^Collabute-windows-.*-Setup\.exe$/i.test(name),
    (name) => /^Collabute-windows-.*-Setup\.exe\.blockmap$/i.test(name),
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

function collectReleaseFiles(sourceDir: string): string[] {
  if (platform === "win32") {
    return readdirSync(sourceDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(sourceDir, entry.name));
  }

  return walk(sourceDir);
}

const stagedFiles = sourceDirs
  .flatMap((sourceDir) => collectReleaseFiles(sourceDir))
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
          entry.endsWith(".blockmap") ||
          entry.endsWith(".metadata.json")
        : entry === "latest.yml" ||
          /^Collabute-windows-.*-Setup\.exe$/i.test(entry) ||
          /^Collabute-windows-.*-Setup\.exe\.blockmap$/i.test(entry);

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
