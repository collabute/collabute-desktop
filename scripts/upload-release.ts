#!/usr/bin/env bun
/**
 * Upload release files to Vercel Blob.
 *
 * Prerequisites:
 *   - BLOB_READ_WRITE_TOKEN in .env.release (from Vercel dashboard)
 *
 * Usage:
 *   bun run scripts/upload-release.ts [environment]
 *   # environment: dev, uat, production (default: production)
 *   # Files are read from out/make/{environment}/
 *   # Uploaded to Vercel Blob under {environment}/ prefix
 */

import { put } from "@vercel/blob";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";

const ENV = process.argv[2] ?? "production";
const VALID_ENVS = ["dev", "uat", "production"] as const;
if (!VALID_ENVS.includes(ENV as (typeof VALID_ENVS)[number])) {
  console.error(`❌ Invalid environment: ${ENV}. Use: dev, uat, production`);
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

loadEnvRelease();

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.error("❌ Missing BLOB_READ_WRITE_TOKEN. Add it to .env.release");
  process.exit(1);
}

const BUILD_OUT_DIR = join("out", "make", ENV);
const LATEST_MAC_YML = join(BUILD_OUT_DIR, "latest-mac.yml");

function findZip(): string | null {
  if (!existsSync(BUILD_OUT_DIR)) return null;
  const files = readdirSync(BUILD_OUT_DIR).filter((f: string) =>
    f.endsWith(".zip")
  );
  return files.length > 0 ? join(BUILD_OUT_DIR, files[0]) : null;
}

function findDmg(): string | null {
  if (!existsSync(BUILD_OUT_DIR)) return null;
  const files = readdirSync(BUILD_OUT_DIR).filter((f: string) =>
    f.endsWith(".dmg")
  );
  return files.length > 0 ? join(BUILD_OUT_DIR, files[0]) : null;
}

async function main(): Promise<void> {
  const zipPath = findZip();
  const dmgPath = findDmg();

  if (!existsSync(LATEST_MAC_YML)) {
    console.error("❌ latest-mac.yml not found. Run build first.");
    process.exit(1);
  }
  if (!zipPath || !existsSync(zipPath)) {
    console.error("❌ ZIP file not found. Run build first.");
    process.exit(1);
  }

  console.log(`📤 Uploading ${ENV} release files to Vercel Blob...\n`);

  const opts = {
    access: "public" as const,
    allowOverwrite: true,
    token,
  };

  const pathPrefix = `${ENV}/`;

  // Upload latest-mac.yml
  console.log(`📄 Uploading ${pathPrefix}latest-mac.yml...`);
  const ymlBlob = await put(
    `${pathPrefix}latest-mac.yml`,
    readFileSync(LATEST_MAC_YML),
    { ...opts, contentType: "text/yaml" }
  );

  const baseUrl = ymlBlob.url.replace(/\/latest-mac\.yml$/, "");

  // Upload ZIP (multipart for large files)
  const zipFilename = basename(zipPath);
  console.log(`📦 Uploading ${pathPrefix}${zipFilename}...`);
  await put(`${pathPrefix}${zipFilename}`, readFileSync(zipPath), {
    ...opts,
    contentType: "application/zip",
    multipart: true,
  });

  // Upload DMG if present
  if (dmgPath && existsSync(dmgPath)) {
    const dmgFilename = basename(dmgPath);
    console.log(`💿 Uploading ${pathPrefix}${dmgFilename}...`);
    await put(`${pathPrefix}${dmgFilename}`, readFileSync(dmgPath), {
      ...opts,
      contentType: "application/x-apple-diskimage",
      multipart: true,
    });
  }

  console.log("\n✅ Upload complete!\n");
  console.log(`📋 For ${ENV} builds, COLLABUTE_UPDATE_URL is: ${baseUrl}`);
  console.log(
    "   (Set COLLABUTE_UPDATE_BASE_URL in .env.release; build appends /{env})\n"
  );
  console.log("🔗 Public URLs:");
  console.log(`   ${baseUrl}/latest-mac.yml`);
  console.log(`   ${baseUrl}/${zipFilename}`);
}

main().catch((err) => {
  console.error("❌ Upload failed:", err.message);
  process.exit(1);
});
