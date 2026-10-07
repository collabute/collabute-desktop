#!/usr/bin/env bun

import { put } from "@vercel/blob";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ENV = process.argv[2] ?? "production";
const VALID_ENVS = ["dev", "uat", "production"] as const;
const MODE = process.argv[3] ?? "all";
const VALID_MODES = ["all", "artifacts-only", "manifest-only"] as const;

if (!VALID_ENVS.includes(ENV as (typeof VALID_ENVS)[number])) {
  console.error(`Invalid environment: ${ENV}. Use: dev, uat, production`);
  process.exit(1);
}

if (!VALID_MODES.includes(MODE as (typeof VALID_MODES)[number])) {
  console.error(
    `Invalid upload mode: ${MODE}. Use: all, artifacts-only, manifest-only`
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

function isUploadableFile(name: string): boolean {
  const uploadable =
    name === "latest-mac.yml" ||
    name === "latest.yml" ||
    name.endsWith(".zip") ||
    name.endsWith(".dmg") ||
    name.endsWith(".exe") ||
    name.endsWith(".blockmap");

  if (!uploadable) return false;

  const isManifest = name === "latest-mac.yml" || name === "latest.yml";
  if (MODE === "artifacts-only") return !isManifest;
  if (MODE === "manifest-only") return isManifest;
  return true;
}

function contentTypeFor(name: string): string {
  if (name.endsWith(".yml")) return "text/yaml";
  if (name.endsWith(".zip")) return "application/zip";
  if (name.endsWith(".dmg")) return "application/x-apple-diskimage";
  return "application/octet-stream";
}

loadEnvRelease();

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.error("Missing BLOB_READ_WRITE_TOKEN. Add it to .env.release");
  process.exit(1);
}

const BUILD_OUT_DIR = join("out", "make", ENV);
if (!existsSync(BUILD_OUT_DIR)) {
  console.error(`Build output directory not found: ${BUILD_OUT_DIR}`);
  process.exit(1);
}

const files = readdirSync(BUILD_OUT_DIR)
  .filter((entry) => isUploadableFile(entry))
  .filter((entry) => statSync(join(BUILD_OUT_DIR, entry)).isFile())
  .sort((left, right) => {
    const rank = (name: string) => {
      if (name === "latest-mac.yml" || name === "latest.yml") return 1;
      return 0;
    };
    return rank(left) - rank(right) || left.localeCompare(right);
  });

if (files.length === 0) {
  console.error(`No release artifacts found in ${BUILD_OUT_DIR}`);
  process.exit(1);
}

console.log(
  `Uploading ${ENV} release files (${MODE}) from ${BUILD_OUT_DIR}...`
);

const pathPrefix = `${ENV}/`;
let baseUrl: string | null = null;
const uploadedUrls: string[] = [];

for (const fileName of files) {
  const filePath = join(BUILD_OUT_DIR, fileName);
  const isManifest = fileName === "latest-mac.yml" || fileName === "latest.yml";
  console.log(`Uploading ${pathPrefix}${fileName}`);

  const blob = await put(`${pathPrefix}${fileName}`, readFileSync(filePath), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: isManifest,
    cacheControlMaxAge: isManifest ? 60 : 31_536_000,
    token,
    contentType: contentTypeFor(fileName),
    multipart: !isManifest,
  });

  uploadedUrls.push(blob.url);
  if (!baseUrl) {
    baseUrl = blob.url.replace(new RegExp(`/${fileName}$`), "");
  }
}

const dmgUrl = uploadedUrls.find((url) => url.endsWith(".dmg"));
const zipUrl = uploadedUrls.find((url) => url.endsWith(".zip"));

console.log("");
console.log("Upload complete");
if (baseUrl) {
  console.log(`Update base URL for ${ENV}: ${baseUrl}`);
}
if (dmgUrl) {
  console.log(`macOS DMG: ${dmgUrl}`);
}
if (zipUrl) {
  console.log(`macOS ZIP: ${zipUrl}`);
}
console.log("Public URLs:");
for (const url of uploadedUrls) {
  console.log(`  ${url}`);
}
