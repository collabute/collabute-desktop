#!/usr/bin/env bun

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const envName = process.argv[2];
const expected = (process.argv[3] ?? "all").toLowerCase();
const expectedVersion =
  (process.argv[4] ?? process.env.RELEASE_VERSION)?.trim() || null;
const MANIFEST_RETRY_DELAYS_MS = [0, 5_000, 10_000, 20_000, 30_000] as const;

if (!envName) {
  console.error(
    "Usage: bun run scripts/verify-release.ts <environment> [all|mac|win] [version]"
  );
  process.exit(1);
}

function loadEnvRelease(): void {
  const envPath = join(process.cwd(), ".env.release");
  if (!existsSync(envPath)) return;

  const content = readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\"/g, '"');
    }
    process.env[key] = value;
  }
}

function normalizeBaseUrl(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.replace(/\/latest(?:-mac)?\.yml$/i, "").replace(/\/+$/, "");
}

function resolveReleaseBaseUrl(): string {
  const explicitBase = normalizeBaseUrl(process.env.COLLABUTE_UPDATE_BASE_URL);
  if (explicitBase) {
    return `${explicitBase}/${envName}`;
  }

  const directUrl = normalizeBaseUrl(process.env.COLLABUTE_UPDATE_URL);
  if (directUrl) {
    if (/(\/dev|\/uat|\/production)$/i.test(directUrl)) {
      return directUrl;
    }
    return `${directUrl}/${envName}`;
  }

  throw new Error(
    "Set COLLABUTE_UPDATE_BASE_URL or COLLABUTE_UPDATE_URL in the environment or .env.release"
  );
}

function extractPath(manifest: string): string | null {
  const match = manifest.match(/^path:\s*(.+)$/m);
  if (!match?.[1]) return null;
  return match[1].trim().replace(/^['"]|['"]$/g, "");
}

function extractVersion(manifest: string): string | null {
  const match = manifest.match(/^version:\s*(.+)$/m);
  return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? null;
}

function extractSha512(manifest: string): string | null {
  const filesSectionMatch = manifest.match(
    /^files:\s*\n(?:.*\n)*?\s+sha512:\s*(.+)$/m
  );
  const topLevelMatch = manifest.match(/^sha512:\s*(.+)$/m);
  const rawValue = filesSectionMatch?.[1] ?? topLevelMatch?.[1];
  return rawValue?.trim().replace(/^['"]|['"]$/g, "") ?? null;
}

function extractSize(manifest: string): number | null {
  const match = manifest.match(/^\s+size:\s*(\d+)$/m);
  return match?.[1] ? Number(match[1]) : null;
}

interface ManifestFileEntry {
  url: string;
  sha512: string;
  size: number;
  arch?: string;
}

// Parses every entry under the manifest's `files:` list (mac manifests can
// have one entry per architecture, each tagged `arch:`) rather than only the
// top-level path/sha512/size fields, which only ever describe one artifact.
function extractFilesList(manifest: string): ManifestFileEntry[] {
  const filesBlockMatch = manifest.match(/^files:\s*\n((?:[ \t]+.*\n?)*)/m);
  if (!filesBlockMatch?.[1]) return [];

  const chunks = filesBlockMatch[1]
    .split(/\n(?=[ \t]*-\s*url:)/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const entries: ManifestFileEntry[] = [];
  for (const chunk of chunks) {
    const url = chunk.match(/-\s*url:\s*(.+)/)?.[1]?.trim();
    const sha512 = chunk.match(/sha512:\s*(.+)/)?.[1]?.trim();
    const size = chunk.match(/size:\s*(\d+)/)?.[1];
    const arch = chunk.match(/arch:\s*(.+)/)?.[1]?.trim();

    if (!url || !sha512 || !size) continue;
    entries.push({
      url: url.replace(/^['"]|['"]$/g, ""),
      sha512: sha512.replace(/^['"]|['"]$/g, ""),
      size: Number(size),
      arch,
    });
  }

  return entries;
}

async function readManifest(url: string, label: string): Promise<string> {
  for (const [attempt, delayMs] of MANIFEST_RETRY_DELAYS_MS.entries()) {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      if (attempt === MANIFEST_RETRY_DELAYS_MS.length - 1) {
        throw new Error(
          `${label} not found (${response.status}): ${url}`
        );
      }
      continue;
    }

    const manifest = await response.text();
    const publishedVersion = extractVersion(manifest);
    if (!expectedVersion || publishedVersion === expectedVersion) {
      return manifest;
    }

    if (attempt === MANIFEST_RETRY_DELAYS_MS.length - 1) {
      throw new Error(
        `${label} version mismatch: expected ${expectedVersion}, received ${publishedVersion ?? "missing"}`
      );
    }
  }

  throw new Error(`${label} could not be verified`);
}

async function verifyArtifactHash(
  artifactUrl: string,
  expectedSha512: string,
  expectedSize: number,
  label: string
): Promise<void> {
  const response = await fetch(artifactUrl, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`${label} artifact not found (${response.status}): ${artifactUrl}`);
  }

  const artifactBuffer = Buffer.from(await response.arrayBuffer());
  const actualSha512 = createHash("sha512")
    .update(artifactBuffer)
    .digest("base64");

  if (artifactBuffer.length !== expectedSize) {
    throw new Error(
      `${label} artifact size mismatch: expected ${expectedSize}, received ${artifactBuffer.length}`
    );
  }

  if (actualSha512 !== expectedSha512) {
    throw new Error(`${label} artifact hash mismatch for ${artifactUrl}`);
  }
}

loadEnvRelease();

const releaseBaseUrl = resolveReleaseBaseUrl();
const verifyMac = expected === "all" || expected === "mac";
const verifyWin = expected === "all" || expected === "win";

console.log(`Verifying release at ${releaseBaseUrl}`);

if (verifyMac) {
  const manifestUrl = `${releaseBaseUrl}/latest-mac.yml`;
  const manifest = await readManifest(manifestUrl, "macOS manifest");
  const fileEntries = extractFilesList(manifest);
  if (fileEntries.length === 0) {
    throw new Error(`Could not read any files: entries from ${manifestUrl}`);
  }

  for (const entry of fileEntries) {
    const label = `macOS${entry.arch ? ` (${entry.arch})` : ""}`;
    await verifyArtifactHash(
      `${releaseBaseUrl}/${entry.url}`,
      entry.sha512,
      entry.size,
      label
    );
    console.log(`Verified ${label} manifest and artifact: ${entry.url}`);
  }
}

if (verifyWin) {
  const manifestUrl = `${releaseBaseUrl}/latest.yml`;
  const manifest = await readManifest(manifestUrl, "Windows manifest");
  const pathValue = extractPath(manifest);
  const expectedSha512 = extractSha512(manifest);
  const expectedSize = extractSize(manifest);
  if (!pathValue || !expectedSha512 || !expectedSize) {
    throw new Error(`Could not read path/sha512/size from ${manifestUrl}`);
  }
  await verifyArtifactHash(
    `${releaseBaseUrl}/${pathValue}`,
    expectedSha512,
    expectedSize,
    "Windows"
  );
  console.log(`Verified Windows manifest and artifact: ${pathValue}`);
}
