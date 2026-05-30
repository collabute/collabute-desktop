#!/usr/bin/env bun

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const envName = process.argv[2];
const expected = (process.argv[3] ?? "all").toLowerCase();

if (!envName) {
  console.error(
    "Usage: bun run scripts/verify-release.ts <environment> [all|mac|win]"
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

async function assertUrl(url: string, label: string): Promise<string> {
  const response = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`${label} not found (${response.status}): ${url}`);
  }
  return response.text();
}

async function verifyArtifactMatchesManifest(
  artifactUrl: string,
  manifest: string,
  label: string
): Promise<void> {
  const expectedSha512 = extractSha512(manifest);
  const expectedSize = extractSize(manifest);

  if (!expectedSha512 || !expectedSize) {
    throw new Error(`${label} manifest is missing sha512 or size metadata`);
  }

  const response = await fetch(
    `${artifactUrl}${artifactUrl.includes("?") ? "&" : "?"}t=${Date.now()}`,
    { cache: "no-store" }
  );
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
  const manifest = await assertUrl(manifestUrl, "macOS manifest");
  const pathValue = extractPath(manifest);
  if (!pathValue) {
    throw new Error(`Could not read path from ${manifestUrl}`);
  }
  await verifyArtifactMatchesManifest(
    `${releaseBaseUrl}/${pathValue}`,
    manifest,
    "macOS"
  );
  console.log(`Verified macOS manifest and artifact: ${pathValue}`);
}

if (verifyWin) {
  const manifestUrl = `${releaseBaseUrl}/latest.yml`;
  const manifest = await assertUrl(manifestUrl, "Windows manifest");
  const pathValue = extractPath(manifest);
  if (!pathValue) {
    throw new Error(`Could not read path from ${manifestUrl}`);
  }
  await verifyArtifactMatchesManifest(
    `${releaseBaseUrl}/${pathValue}`,
    manifest,
    "Windows"
  );
  console.log(`Verified Windows manifest and artifact: ${pathValue}`);
}
