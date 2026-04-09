#!/usr/bin/env bun

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const envName = process.argv[2];

if (!envName) {
  console.error("Usage: bun run scripts/refresh-windows-manifest.ts <environment>");
  process.exit(1);
}

const outputDir = join(process.cwd(), "out", "make", envName);
const manifestPath = join(outputDir, "latest.yml");

if (!existsSync(outputDir)) {
  console.error(`Build output directory not found: ${outputDir}`);
  process.exit(1);
}

const setupFileName = readdirSync(outputDir).find((entry) =>
  /^Collabute-windows-.*-Setup\.exe$/i.test(entry)
);

if (!setupFileName) {
  console.error(`No Windows setup executable found in ${outputDir}`);
  process.exit(1);
}

const setupFilePath = join(outputDir, setupFileName);
const setupBuffer = readFileSync(setupFilePath);
const size = statSync(setupFilePath).size;
const sha512 = createHash("sha512").update(setupBuffer).digest("base64");

const existingManifest = existsSync(manifestPath)
  ? readFileSync(manifestPath, "utf-8")
  : "";
const versionMatch = existingManifest.match(/^version:\s*(.+)$/m);
const version =
  versionMatch?.[1]?.trim().replace(/^['"]|['"]$/g, "") ??
  process.env.RELEASE_VERSION ??
  "";

if (!version) {
  console.error(`Could not determine release version for ${manifestPath}`);
  process.exit(1);
}

const manifestContent = [
  `version: ${version}`,
  "files:",
  `  - url: ${setupFileName}`,
  `    sha512: ${sha512}`,
  `    size: ${size}`,
  `path: ${setupFileName}`,
  `sha512: ${sha512}`,
  `releaseDate: '${new Date().toISOString()}'`,
  "",
].join("\n");

writeFileSync(manifestPath, manifestContent, "utf-8");
console.log(`Refreshed ${manifestPath} for ${setupFileName}`);
