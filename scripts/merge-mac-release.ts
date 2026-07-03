#!/usr/bin/env bun

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const envName = process.argv[2];
const stagedDirs = process.argv.slice(3);

if (!envName || stagedDirs.length === 0) {
  console.error(
    "Usage: bun run scripts/merge-mac-release.ts <environment> <staged-dir> [<staged-dir> ...]"
  );
  process.exit(1);
}

interface MacArtifactMetadata {
  url: string;
  sha512: string;
  size: number;
  version: string;
  arch: string;
}

const outputDir = join(process.cwd(), "out", "make", envName);
mkdirSync(outputDir, { recursive: true });

const metadataEntries: MacArtifactMetadata[] = [];

for (const stagedDir of stagedDirs) {
  if (!existsSync(stagedDir)) {
    console.error(`Staged release directory not found: ${stagedDir}`);
    process.exit(1);
  }

  const entries = readdirSync(stagedDir, { withFileTypes: true }).filter(
    (entry) => entry.isFile()
  );
  const metadataFiles = entries.filter((entry) =>
    entry.name.endsWith(".metadata.json")
  );

  if (metadataFiles.length === 0) {
    console.error(
      `No macOS artifact metadata (*.metadata.json) found in ${stagedDir}`
    );
    process.exit(1);
  }

  for (const metadataFile of metadataFiles) {
    const metadata = JSON.parse(
      readFileSync(join(stagedDir, metadataFile.name), "utf-8")
    ) as MacArtifactMetadata;
    metadataEntries.push(metadata);
  }

  // Copy every real release artifact (dmg/zip/blockmap) from this arch's
  // staged dir into the combined output dir. The metadata sidecars
  // themselves are CI-only plumbing and are not uploaded to Blob.
  for (const entry of entries) {
    if (entry.name.endsWith(".metadata.json")) continue;
    copyFileSync(join(stagedDir, entry.name), join(outputDir, entry.name));
    console.log(`Copied ${entry.name}`);
  }
}

if (metadataEntries.length === 0) {
  console.error("No macOS artifact metadata found across any staged directory");
  process.exit(1);
}

const versions = new Set(metadataEntries.map((entry) => entry.version));
if (versions.size > 1) {
  console.error(
    `Mismatched versions across macOS artifacts: ${[...versions].join(", ")}`
  );
  process.exit(1);
}

const archs = metadataEntries.map((entry) => entry.arch);
if (new Set(archs).size !== archs.length) {
  console.error(`Duplicate architecture entries found: ${archs.join(", ")}`);
  process.exit(1);
}

// arm64 first when present, so the top-level path/sha512 fields (kept for
// back-compat with anything reading the single-artifact shape) consistently
// point at the arm64 build.
metadataEntries.sort((a, b) =>
  a.arch === "arm64" ? -1 : b.arch === "arm64" ? 1 : 0
);

const primary = metadataEntries[0];
const lines = [`version: ${primary.version}`, "files:"];
for (const entry of metadataEntries) {
  lines.push(`  - url: ${entry.url}`);
  lines.push(`    sha512: ${entry.sha512}`);
  lines.push(`    size: ${entry.size}`);
  lines.push(`    arch: ${entry.arch}`);
}
lines.push(`path: ${primary.url}`);
lines.push(`sha512: ${primary.sha512}`);
lines.push(`releaseDate: ${new Date().toISOString()}`);

writeFileSync(join(outputDir, "latest-mac.yml"), `${lines.join("\n")}\n`);
console.log(
  `Wrote combined latest-mac.yml for architecture(s): ${archs.join(", ")}`
);
